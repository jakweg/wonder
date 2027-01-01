import { CreateGameArguments, createGameInEnvironment } from '@entry/feature-environments/loader'
import { ScheduledAction } from '@game/scheduled-actions'
import { Status } from '@game/state-updater'
import { UICanvas } from 'src/main/ui/canvas-background'
import ActionsBroadcastHelper from '../network/actions-broadcast-helper'
import { TickQueueAction, TickQueueActionType } from '../network/tick-queue-action'

interface Props {
  gameArgs: CreateGameArguments
  canvas: UICanvas
  sendActionsCallback: ConstructorParameters<typeof ActionsBroadcastHelper>[0]
}

export const createGenericSession = async (props: Props) => {
  const actionsHelper = new ActionsBroadcastHelper(props.sendActionsCallback)

  const game = await createGameInEnvironment({
    gameArgs: props.gameArgs,
    canvas: props.canvas,
    onTickCompleted: tick => actionsHelper.tickDone(tick),
  })

  actionsHelper.initializeFromTick(game.updater.getExecutedTicksCount())

  let latencyMilliseconds = 0
  let tpsForLatency = 0
  const calculateAndSetLatencyTicks = () => {
    const ms = Math.max(10, Math.min(2000, latencyMilliseconds)) | 0
    const tps = Math.max(1, tpsForLatency) | 0

    const msPerTick = 1000 / tps
    const ticks = Math.max(1, Math.ceil(ms / msPerTick) | 0) + 1

    actionsHelper.setLatencyTicksCount(ticks)
  }

  return {
    game,
    forwardPlayerActions: (tick: number, player: string, actions: TickQueueAction[]) =>
      game.appendPlayerActions(tick, player, actions),
    setLatencyMilliseconds(ms: number) {
      latencyMilliseconds = ms
      calculateAndSetLatencyTicks()
    },
    start(playerIds: string[], tps: number): void {
      game.setPlayerIds(playerIds)
      actionsHelper.tickDone(game.updater.getExecutedTicksCount())
      game.updater.start(tps)

      tpsForLatency = tps
      calculateAndSetLatencyTicks()
    },
    stop(): boolean {
      const previousStatus = game.updater.getCurrentStatus()
      game.updater.stop()
      return previousStatus === Status.Running
    },
    isRunning: (): boolean => game.updater.getCurrentStatus() === Status.Running,
    terminate: () => game.terminate(),
    dispatchAction(action: ScheduledAction): void {
      actionsHelper.enqueueAction({
        type: TickQueueActionType.GameAction,
        action,
      })
    },
  }
}
