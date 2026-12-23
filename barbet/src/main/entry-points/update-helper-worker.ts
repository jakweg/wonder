import { createGameStateForRenderer } from '@game'
import { executeDelayedComputerRequest } from '@game/delayed-computer/execute'
import { createDelayedComputerSharedState } from '@game/delayed-computer/multi-threaded-computer'
import { bind } from '@utils/worker/specs/update-helper'

bind({
  startHandlingRequests({ game, sharedEngineBuffer }) {
    const _game = createGameStateForRenderer(game)
    const state = createDelayedComputerSharedState(sharedEngineBuffer)
    state.consumeRequests(req => executeDelayedComputerRequest(_game, req))
  },
})
