import { Direction } from '@utils/direction'
import { RequestType } from './request'

export interface PathResult {
  readonly type: RequestType.FindPath
  readonly found: boolean
  readonly directions: readonly Direction[]
}

export interface ItemResult {
  readonly type: RequestType.FindItem
  readonly found: boolean
  readonly foundAtX: number
  readonly foundAtZ: number
}

export interface FoliageResult {
  readonly type: RequestType.FindFoliage
  readonly found: boolean
  readonly foundAtX: number
  readonly foundAtZ: number
}

export interface DropTileResult {
  readonly type: RequestType.FindDropTile
  readonly found: boolean
  readonly foundAtX: number
  readonly foundAtZ: number
}

export interface ResultMetadata {
  readonly id: number
  computedAt: number
}

export interface ResultByRequestType {
  readonly [RequestType.FindPath]: ResultMetadata & PathResult
  readonly [RequestType.FindItem]: ResultMetadata & ItemResult
  readonly [RequestType.FindFoliage]: ResultMetadata & FoliageResult
  readonly [RequestType.FindDropTile]: ResultMetadata & DropTileResult
}

export type Result = ResultByRequestType[RequestType]

export const encode = (res: Result, destination: Int32Array, offset: number): number => {
  const initialOffset = offset

  destination[offset++] = res.type
  destination[offset++] = res.id
  destination[offset++] = res.computedAt

  switch (res.type) {
    case RequestType.FindPath: {
      destination[offset++] = res.found ? 1 : 0
      destination[offset++] = res.directions.length
      for (const dir of res.directions) destination[offset++] = dir
      break
    }
    case RequestType.FindItem:
    case RequestType.FindFoliage:
    case RequestType.FindDropTile: {
      destination[offset++] = res.found ? 1 : 0
      destination[offset++] = res.foundAtX
      destination[offset++] = res.foundAtZ
      break
    }
  }
  return offset - initialOffset
}

export const decode = (source: Int32Array, offset: number): [Result, number] => {
  const initialOffset = offset
  let object: Result

  const type = source[offset++]!
  const id = source[offset++]!
  const computedAt = source[offset++]!

  switch (type) {
    case RequestType.FindPath: {
      const found = source[offset++]! === 1
      const directionsLength = source[offset++]!
      const directions: Direction[] = []
      for (let i = 0; i < directionsLength; i++) {
        directions.push(source[offset++]! as Direction)
      }
      object = {
        id,
        type,
        computedAt,
        found,
        directions,
      }
      break
    }
    case RequestType.FindItem:
    case RequestType.FindFoliage:
    case RequestType.FindDropTile: {
      const found = source[offset++]! === 1
      object = {
        id,
        type,
        found,
        computedAt,
        foundAtX: source[offset++]!,
        foundAtZ: source[offset++]!,
      }
      break
    }
    default:
      throw new Error()
  }
  return [object, offset - initialOffset]
}
