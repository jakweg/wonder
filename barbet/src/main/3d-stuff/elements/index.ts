import fallenTrees from '@3d/elements/fallen-trees/fallen-trees'
import foliage from '@3d/elements/foliage/foliage'
import groundItems from '@3d/elements/ground-items/ground-items'
import slime from '@3d/elements/slime/slime'
import steveHeldItems from '@3d/elements/steve-held-items/steve-held-items'
import steveTools from '@3d/elements/steve-tools/steve-tools'
import steve from '@3d/elements/steve/steve'
import terrain from '@3d/elements/terrain/terrain'
import workCenterFlags from '@3d/elements/work-center-flags/work-center-flags'
import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'

export const createElements = (args: Parameters<NewRenderingPipelineElementCreator>[0]) => {
  return [
    terrain(args),
    groundItems(args),
    foliage(args),
    fallenTrees(args),
    slime(args),
    steve(args),
    steveHeldItems(args),
    steveTools(args),
    workCenterFlags(args),
  ] satisfies ReturnType<NewRenderingPipelineElementCreator>[]
}
