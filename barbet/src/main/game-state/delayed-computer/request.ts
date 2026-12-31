import { FoliageType } from '../foliage'
import { ItemType } from '../items'

export const enum RequestType {
  FindPath,
  FindItem,
  FindFoliage,
  FindDropTile,
  FindFallenTree,
}

export interface PathRequest {
  readonly type: RequestType.FindPath
  readonly startX: number
  readonly startZ: number
  readonly destinationXCenter: number
  readonly destinationZCenter: number
  readonly destinationXMin: number
  readonly destinationXMax: number
  readonly destinationZMin: number
  readonly destinationZMax: number
  readonly onlyCardinalAdjacent: boolean
}

export interface ItemRequest {
  readonly type: RequestType.FindItem
  readonly searchCenterX: number
  readonly searchCenterZ: number
  readonly filterType: ItemType
}

export interface FoliageRequest {
  readonly type: RequestType.FindFoliage
  readonly startX: number
  readonly startZ: number
  readonly searchCenterX: number
  readonly searchCenterZ: number
  readonly maxRadius: number
  readonly foliageType: FoliageType
  readonly anyTree?: boolean
}

export interface DropTileRequest {
  readonly type: RequestType.FindDropTile
  readonly searchCenterX: number
  readonly searchCenterZ: number
  readonly maxRadius: number
  readonly itemType: ItemType
}

export interface FallenTreeRequest {
  readonly type: RequestType.FindFallenTree
  readonly startX: number
  readonly startZ: number
  readonly searchCenterX: number
  readonly searchCenterZ: number
  readonly maxRadius: number
}

export type RequestPayload = PathRequest | ItemRequest | FoliageRequest | DropTileRequest | FallenTreeRequest
export type Request = { readonly id: number } & RequestPayload

export const encode = (req: Request, destination: Int32Array, offset: number): number => {
  const initialOffset = offset

  destination[offset++] = req.id
  destination[offset++] = req.type
  switch (req.type) {
    case RequestType.FindPath: {
      destination[offset++] = req.startX
      destination[offset++] = req.startZ
      destination[offset++] = req.destinationXCenter
      destination[offset++] = req.destinationZCenter
      destination[offset++] = req.destinationXMin
      destination[offset++] = req.destinationXMax
      destination[offset++] = req.destinationZMin
      destination[offset++] = req.destinationZMax
      destination[offset++] = req.onlyCardinalAdjacent ? 1 : 0
      break
    }
    case RequestType.FindItem: {
      destination[offset++] = req.searchCenterX
      destination[offset++] = req.searchCenterZ
      destination[offset++] = req.filterType
      break
    }
    case RequestType.FindFoliage: {
      destination[offset++] = req.startX
      destination[offset++] = req.startZ
      destination[offset++] = req.searchCenterX
      destination[offset++] = req.searchCenterZ
      destination[offset++] = req.maxRadius
      destination[offset++] = req.foliageType
      destination[offset++] = req.anyTree ? 1 : 0
      break
    }
    case RequestType.FindDropTile: {
      destination[offset++] = req.searchCenterX
      destination[offset++] = req.searchCenterZ
      destination[offset++] = req.maxRadius
      destination[offset++] = req.itemType
      break
    }
    case RequestType.FindFallenTree: {
      destination[offset++] = req.startX
      destination[offset++] = req.startZ
      destination[offset++] = req.searchCenterX
      destination[offset++] = req.searchCenterZ
      destination[offset++] = req.maxRadius
      break
    }
  }
  return offset - initialOffset
}

export const decode = (source: Int32Array, offset: number): [Request, number] => {
  const initialOffset = offset
  let object: Request
  const id = source[offset++]!
  const type = source[offset++]!

  switch (type) {
    case RequestType.FindPath: {
      object = {
        id,
        type,
        startX: source[offset++]!,
        startZ: source[offset++]!,
        destinationXCenter: source[offset++]!,
        destinationZCenter: source[offset++]!,
        destinationXMin: source[offset++]!,
        destinationXMax: source[offset++]!,
        destinationZMin: source[offset++]!,
        destinationZMax: source[offset++]!,
        onlyCardinalAdjacent: source[offset++]! === 1,
      }
      break
    }
    case RequestType.FindItem: {
      object = {
        id,
        type,
        searchCenterX: source[offset++]!,
        searchCenterZ: source[offset++]!,
        filterType: source[offset++]!,
      }
      break
    }
    case RequestType.FindFoliage: {
      object = {
        id,
        type,
        startX: source[offset++]!,
        startZ: source[offset++]!,
        searchCenterX: source[offset++]!,
        searchCenterZ: source[offset++]!,
        maxRadius: source[offset++]!,
        foliageType: source[offset++]!,
        anyTree: source[offset++]! === 1,
      }
      break
    }
    case RequestType.FindDropTile: {
      object = {
        id,
        type,
        searchCenterX: source[offset++]!,
        searchCenterZ: source[offset++]!,
        maxRadius: source[offset++]!,
        itemType: source[offset++]!,
      }
      break
    }
    case RequestType.FindFallenTree: {
      object = {
        id,
        type,
        startX: source[offset++]!,
        startZ: source[offset++]!,
        searchCenterX: source[offset++]!,
        searchCenterZ: source[offset++]!,
        maxRadius: source[offset++]!,
      }
      break
    }
    default:
      throw new Error()
  }
  return [object, offset - initialOffset]
}
