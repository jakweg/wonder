import groundItems from '@3d/elements/ground-items/ground-items'
import slime from '@3d/elements/slime/slime'
import steve from '@3d/elements/steve/steve'
import steveHeldItems from '@3d/elements/steve-held-items/steve-held-items'
import terrain from '@3d/elements/terrain/terrain'
import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'

export const createElements = (args: Parameters<NewRenderingPipelineElementCreator>[0]) => {
  return [
    terrain(args),
    groundItems(args),
    slime(args),
    steve(args),
    steveHeldItems(args),
  ] satisfies ReturnType<NewRenderingPipelineElementCreator>[]
}
