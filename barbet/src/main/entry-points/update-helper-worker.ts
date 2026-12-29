import { createGameState } from '@game'
import { executeDelayedComputerRequest } from '@game/delayed-computer/execute'
import { createSharedJobQueue } from '@game/delayed-computer/multi-threaded-computer'
import { bind } from '@utils/worker/specs/update-helper'

bind({
  startHandlingRequests({ game, sharedEngineBuffer }) {
    const _game = createGameState(true, { rendererReceived: game })
    const jobQueue = createSharedJobQueue(sharedEngineBuffer)
    jobQueue.consumeRequests(req => executeDelayedComputerRequest(_game, req))
  },
})
