import { createRenderingSession } from '@3d/new-render-context'
import CONFIG from '@utils/persistence/observable-settings'
import { bind } from '@utils/worker/specs/render'

let session: Awaited<ReturnType<typeof createRenderingSession>> | null = null

bind({
  setNewSettings(settings) {
    CONFIG.update(settings)
  },
  terminate() {
    session?.terminate()
    close()
  },
  async startRenderingSession(args) {
    if (session !== null) throw new Error('Rendering session already started')
    session = await createRenderingSession(args)
  },
  async queryEntityAtPosition({ x, y }) {
    return (await session?.requestPositionalRead(x, y)) ?? 0
  },
})
