import { createRenderingSession } from '@3d/new-render-context'
import { GameMutex, gameMutexFrom } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { bind } from '@utils/worker/specs/render'

let mutex: GameMutex
let session: Awaited<ReturnType<typeof createRenderingSession>> | null = null

bind({
  setGameMutex(data) {
    mutex = gameMutexFrom(data)
  },
  setNewSettings(settings) {
    CONFIG.update(settings)
  },
  terminateGame(args) {
    session?.terminate()
    session = null
    if (args.terminateEverything) close()
  },
  async startRenderingSession(args) {
    session = await createRenderingSession(args)
  },
  async queryEntityAtPosition({ x, y }) {
    const result = await session?.requestPositionalRead(x, y)
    return result ?? 0
  },
})
