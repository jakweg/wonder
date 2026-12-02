import { CreateGameArguments } from '@entry/feature-environments/loader'
import { Status } from '@game/state-updater'
import { SaveMethod } from '@game/world/world-saver'
import { can, MemberPermissions } from '@seampan/room-snapshot'
import { spawnNew } from '@utils/new-worker/specs/network'
import IndexedState from '@utils/state/indexed-state'
import { UICanvas } from 'src/main/ui/canvas-background'
import { Operation } from '.'
import ActionsBroadcastHelper from '../network/actions-broadcast-helper'
import { ConnectionStatus, defaults, NetworkStateField } from '../network/state'
import { createGenericSession } from './generic'

interface Props {
  canvasProvider: () => UICanvas
}

type NetworkWorker = Awaited<ReturnType<typeof spawnNew>>
type GenericSession = Awaited<ReturnType<typeof createGenericSession>>

interface SessionHolder {
  ws: NetworkWorker | null
  generic: GenericSession | null
}

const createAsyncQueue = <T>() => {
  const buffered: T[] = []
  const waiters: ((value: T) => void)[] = []
  return {
    push(value: T) {
      const waiter = waiters.shift()
      if (waiter) waiter(value)
      else buffered.push(value)
    },
    next(): Promise<T> {
      if (buffered.length > 0) return Promise.resolve(buffered.shift()!)
      return new Promise<T>(resolve => waiters.push(resolve))
    },
  }
}

export type RemoteSession = Awaited<ReturnType<typeof createRemoteSession>>

const loadWebsocket = async (holder: SessionHolder) => {
  const state = IndexedState.fromObject(defaults)
  const gameStates = createAsyncQueue<string>()
  const operations = createAsyncQueue<Operation | null>()

  const ws = await spawnNew({
    onStateUpload(data) {
      state.replaceFromArray(data)
    },
    onConnectionDropped() {
      operations.push(null)
    },
    onGameState({ serializedState }) {
      gameStates.push(serializedState)
    },
    onPlayerActions({ tick, from, actions }) {
      holder.generic?.forwardPlayerActions(tick, from, actions)
    },
    onGotOperation(operation) {
      operations.push(operation)
    },
  })

  return { ws, state, gameStates, operations }
}

const loadGenericSession = async (props: Props, holder: SessionHolder) => {
  const sendActionsCallback: ConstructorParameters<typeof ActionsBroadcastHelper>[0] = (tick, actions) => {
    void holder.ws?.functions.broadcastMyActions({ tick, actions })
  }

  const generic = await createGenericSession({
    canvasProvider: props.canvasProvider,
    sendActionsCallback,
  })

  return generic
}

export const createRemoteSession = async (props: Props) => {
  const holder: SessionHolder = { ws: null, generic: null }
  const [{ ws, state, gameStates, operations }, generic] = await Promise['all']([
    loadWebsocket(holder),
    loadGenericSession(props, holder),
  ])
  holder.ws = ws
  holder.generic = generic

  state.observe(NetworkStateField.LatencyMilliseconds, ticks => generic.setLatencyMilliseconds(ticks))

  const broadcastOperation = (operation: Operation): void => {
    void ws.functions.broadcastOperation(operation)
  }

  return {
    isMultiplayer: () => true,
    getState: () => state,
    async connect(to: string): Promise<void> {
      const connectionStatus = state.get(NetworkStateField.ConnectionStatus)
      if (connectionStatus !== ConnectionStatus.Disconnected && connectionStatus !== ConnectionStatus.Error)
        throw new Error('Already connected')

      if (!(await ws.functions.connect({ address: to })).success) throw new Error('failed to establish connection')
    },
    async joinRoom(id: string): Promise<void> {
      if (state.get(NetworkStateField.ConnectionStatus) !== ConnectionStatus.Connected) throw new Error('not connected')

      if (!(await ws.functions.joinRoom({ roomId: id })).ok) throw new Error('failed to join room')
    },
    async createNewGame(args: CreateGameArguments): Promise<void> {
      await generic.createNewGame(args)
    },
    async waitForGameFromNetwork(): Promise<void> {
      const serializedState = await gameStates.next()
      await generic.createNewGame({ stringToRead: serializedState })
    },
    async lockRoom(lock: boolean) {
      if (state.get(NetworkStateField.ConnectionStatus) !== ConnectionStatus.Connected) throw new Error('not connected')
      await ws.functions.setPreventJoins({ prevent: !!lock })
    },
    async broadcastGameToOthers() {
      const result = await generic.getEnvironment().saveGame({ method: SaveMethod.ToString2 })

      if (result.method !== SaveMethod.ToString2) throw new Error()
      await ws.functions.broadcastGameState({ serializedState: result.serializedState })
    },
    resume(tps: number) {
      broadcastOperation({ type: 'start', tps })
    },
    pause(): boolean {
      const previousStatus = generic.getCurrentGame()?.updater.getCurrentStatus()

      broadcastOperation({ type: 'pause' })

      return previousStatus === Status.Running
    },
    setRoomLatencyMilliseconds(ticks: number) {
      void ws.functions.setLatencyMilliseconds({ ms: ticks })
    },
    async listenForOperations() {
      while (state.get(NetworkStateField.ConnectionStatus) === ConnectionStatus.Connected) {
        const operation = await operations.next()
        if (!operation) break

        switch (operation.type) {
          case 'start':
            const playerIds = Object.entries(state.get(NetworkStateField.PlayersInRoom) ?? {})
              .filter(p => can(p[1]['role'], MemberPermissions.SendInputActions))
              .map(e => e[0])

            generic.start(playerIds, operation.tps)
            break
          case 'pause':
            generic.stop()
            break
        }
      }
    },
    isPaused() {
      return !generic.isRunning()
    },
    terminate(): void {
      ws.terminate()
      generic.terminate()
    },
    getCurrentGame: generic.getCurrentGame,
  }
}
