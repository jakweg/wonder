import { CODE_STATS_LINES_COUNT, COMMIT_HASH, DEBUG } from '@build'
import { sharedMemoryIsAvailable } from '@utils/shared-memory'
import { Element, MountNode } from 'src/main/ui/framework'

export default () => {
  const firstLine = `Build ${COMMIT_HASH} (${DEBUG ? 'debug' : 'production'}) • Lines of code: ${CODE_STATS_LINES_COUNT}`
  const secondLine = `Shared memory: ${sharedMemoryIsAvailable ? '' : 'un'}available • Offscreen canvas: ${
    !!(window as any).OffscreenCanvas ? '' : 'un'
  }available`

  Element('p', { classNames: ['_css_build-info'] }, () => {
    MountNode(document['createTextNode'](firstLine))
    Element('br')
    MountNode(document['createTextNode'](secondLine))
  })
}
