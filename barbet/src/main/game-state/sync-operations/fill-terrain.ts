import { GameStateImplementation } from '@game'
import { BlockId } from '../world/block'

interface Props {
  game: GameStateImplementation
  x: number
  z: number
  sx: number
  sz: number
  fillWith: BlockId
  replace?: BlockId
}

export default (props: Props): void => {
  const terrain = props.game.terrain

  const fillWith = props.fillWith
  const replace = props.replace

  for (let x = props.x, tx = props.x + props.sx; x < tx; x++)
    for (let z = props.z, tz = props.z + props.sz; z < tz; z++)
      if (replace !== undefined) terrain.replaceBlock(x, z, fillWith, replace)
      else terrain.setBlock_safe(x, z, fillWith)

  props.game.metaData.markWorldChanged()
}
