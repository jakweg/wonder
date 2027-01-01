import { CreateGameArguments } from '@entry/feature-environments/loader'
import { SaveMethod } from '@game/world/world-saver'
import { can, MemberPermissions } from '@seampan/room-snapshot'
import IndexedState from '@utils/state/indexed-state'
import { spawnNew } from '@utils/worker/specs/network'
import { UICanvas } from 'src/main/ui/canvas-background'
import { GameSession, Operation } from '.'
import { ConnectionStatus, defaults, NetworkStateField } from '../network/state'
import { createGenericSession } from './generic'

type GenericSession = Awaited<ReturnType<typeof createGenericSession>>

export interface RemoteSession extends GameSession {
  broadcastGameToOthers(): Promise<void>
  listenForOperations(): Promise<void>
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

export const createRemoteConnection = async () => {
  const state = IndexedState.fromObject(defaults)
  const gameStates = createAsyncQueue<string>()
  const operations = createAsyncQueue<Operation | null>()

  let activeGeneric: GenericSession | null = null
  let unsubscribeLatency: (() => void) | null = null
  let sessionUsed = false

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
      activeGeneric?.forwardPlayerActions(tick, from, actions)
    },
    onGotOperation(operation) {
      operations.push(operation)
    },
  })

  const terminate = (): void => {
    sessionUsed = true
    unsubscribeLatency?.()
    unsubscribeLatency = null
    operations.push(null)
    ws.terminate()
    activeGeneric?.terminate()
    activeGeneric = null
  }

  const createSession = async (gameArgs: CreateGameArguments, canvas: UICanvas): Promise<RemoteSession> => {
    if (sessionUsed) throw new Error('Game already started')
    sessionUsed = true

    const generic = (activeGeneric = await createGenericSession({
      gameArgs,
      canvas,
      sendActionsCallback: (tick, actions) => ws.rpc.broadcastMyActions({ tick, actions }),
    }))

    unsubscribeLatency = state.observe(NetworkStateField.LatencyMilliseconds, ms => generic.setLatencyMilliseconds(ms))

    return {
      game: generic.game,
      isMultiplayer: () => true,
      async broadcastGameToOthers() {
        const result = await generic.game.saveGame({ method: SaveMethod.ToString2 })
        if (result.method !== SaveMethod.ToString2) throw new Error()
        ws.rpc.broadcastGameState({ serializedState: result.serializedState })
      },
      resume: tps => ws.rpc.broadcastOperation({ type: 'start', tps }),
      pause(): boolean {
        const wasRunning = generic.isRunning()
        ws.rpc.broadcastOperation({ type: 'pause' })
        return wasRunning
      },
      async listenForOperations() {
        while (state.get(NetworkStateField.ConnectionStatus) === ConnectionStatus.Connected) {
          const operation = await operations.next()
          if (!operation) break

          switch (operation.type) {
            case 'start': {
              const playerIds = Object.entries(state.get(NetworkStateField.PlayersInRoom) ?? {})
                .filter(p => can(p[1]['role'], MemberPermissions.SendInputActions))
                .map(e => e[0])

              generic.start(playerIds, operation.tps)
              break
            }
            case 'pause':
              generic.stop()
              break
          }
        }
      },
      isPaused: () => !generic.isRunning(),
      terminate,
      dispatchAction: generic.dispatchAction,
    }
  }

  return {
    getState: () => state,
    async connect(to: string): Promise<void> {
      const connectionStatus = state.get(NetworkStateField.ConnectionStatus)
      if (connectionStatus !== ConnectionStatus.Disconnected && connectionStatus !== ConnectionStatus.Error)
        throw new Error('Already connected')

      if (!(await ws.rpc.connect({ address: to })).success) throw new Error('failed to establish connection')
    },
    async joinRoom(id: string): Promise<void> {
      if (state.get(NetworkStateField.ConnectionStatus) !== ConnectionStatus.Connected) throw new Error('not connected')

      if (!(await ws.rpc.joinRoom({ roomId: id })).ok) throw new Error('failed to join room')
    },
    lockRoom(lock: boolean) {
      if (state.get(NetworkStateField.ConnectionStatus) !== ConnectionStatus.Connected) throw new Error('not connected')
      ws.rpc.setPreventJoins({ prevent: !!lock })
    },
    setRoomLatencyMilliseconds: (ms: number) => ws.rpc.setLatencyMilliseconds({ ms }),
    createSession,
    async waitForGameFromNetwork(canvas: UICanvas): Promise<RemoteSession> {
      const serializedState = await gameStates.next()
      return await createSession({ stringToRead: serializedState }, canvas)
    },
    terminate,
  }
}
