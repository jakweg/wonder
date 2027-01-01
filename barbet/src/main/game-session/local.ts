import { CreateGameArguments } from '@entry/feature-environments/loader'
import { UICanvas } from 'src/main/ui/canvas-background'
import { GameSession } from '.'
import { createGenericSession } from './generic'

interface Props {
  gameArgs: CreateGameArguments
  canvas: UICanvas
}

const LOCAL_PLAYER_ID = '~'

export const createLocalSession = async (props: Props): Promise<GameSession> => {
  let generic!: Awaited<ReturnType<typeof createGenericSession>>
  generic = await createGenericSession({
    gameArgs: props.gameArgs,
    canvas: props.canvas,
    sendActionsCallback: (tick, actions) => generic.forwardPlayerActions(tick, LOCAL_PLAYER_ID, actions),
  })
  generic.setLatencyMilliseconds(0)

  return {
    game: generic.game,
    isMultiplayer: () => false,
    isPaused: () => !generic.isRunning(),
    pause: generic.stop,
    resume: tps => {
      generic.start([LOCAL_PLAYER_ID], tps)
    },
    terminate: generic.terminate,
    dispatchAction: generic.dispatchAction,
  }
}
