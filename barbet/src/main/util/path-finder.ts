import { PathRequest } from '@game/delayed-computer/request'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from './direction'
import { MinHeap } from './min-heap'

/**
 * Checks if a single tile is walkable.
 */
export type WalkableTester = (x: number, z: number) => boolean

/**
 * Returns the non-negative total traversal cost to step from (fromX, fromZ) in the given 8-way direction,
 * or a negative value when the step is blocked. Costs must be >= CARDINAL_STEP_COST (cardinal) or
 * >= DIAGONAL_STEP_COST (diagonal) to keep the octile heuristic admissible and consistent.
 */
export type StepCostEvaluator = (fromX: number, fromZ: number, direction: Direction) => number

export const MAX_EXPANDED_NODES = 2048
export const CARDINAL_STEP_COST = 10
export const DIAGONAL_STEP_COST = 14

interface PathNode {
  readonly x: number
  readonly z: number
  readonly costG: number
  readonly costH: number
  readonly costF: number
  readonly parent: PathNode | null
  readonly directionFromParent: Direction
}

const calculateTileKey = (x: number, z: number): number => (x << 16) | (z & 0xffff)

const calculateOctileDistance = (offsetX: number, offsetZ: number): number => {
  return Math.abs(offsetX - offsetZ) * CARDINAL_STEP_COST + Math.min(offsetX, offsetZ) * DIAGONAL_STEP_COST
}

const calculateHeuristic = (x: number, z: number, req: PathRequest): number => {
  if (req.onlyCardinalAdjacent) {
    const octile = calculateOctileDistance(Math.abs(x - req.destinationXCenter), Math.abs(z - req.destinationZCenter))
    return Math.max(0, octile - CARDINAL_STEP_COST)
  }

  const clampedX = Math.max(req.destinationXMin, Math.min(req.destinationXMax, x))
  const clampedZ = Math.max(req.destinationZMin, Math.min(req.destinationZMax, z))
  return calculateOctileDistance(Math.abs(x - clampedX), Math.abs(z - clampedZ))
}

const isGoalTile = (x: number, z: number, req: PathRequest, isValidGoalTile: WalkableTester): boolean => {
  if (req.onlyCardinalAdjacent) {
    return Math.abs(x - req.destinationXCenter) + Math.abs(z - req.destinationZCenter) === 1 && isValidGoalTile(x, z)
  }
  return x >= req.destinationXMin && x <= req.destinationXMax && z >= req.destinationZMin && z <= req.destinationZMax
}

const hasAnyWalkableGoalTile = (req: PathRequest, isValidGoalTile: WalkableTester): boolean => {
  if (req.onlyCardinalAdjacent) {
    const cx = req.destinationXCenter
    const cz = req.destinationZCenter
    return (
      isValidGoalTile(cx - 1, cz) ||
      isValidGoalTile(cx + 1, cz) ||
      isValidGoalTile(cx, cz - 1) ||
      isValidGoalTile(cx, cz + 1)
    )
  }

  for (let x = req.destinationXMin; x <= req.destinationXMax; x++) {
    for (let z = req.destinationZMin; z <= req.destinationZMax; z++) {
      if (isValidGoalTile(x, z)) return true
    }
  }
  return false
}

const reconstructPath = (goalNode: PathNode): Direction[] => {
  const directions: Direction[] = []
  let node: PathNode | null = goalNode
  while (node !== null && node.parent !== null) {
    directions.push(node.directionFromParent)
    node = node.parent
  }
  directions.reverse()
  return directions
}

export const findPathDirectionsToArea = (
  req: PathRequest,
  getStepCost: StepCostEvaluator,
  isValidGoalTile: WalkableTester,
): Direction[] | null => {
  if (isGoalTile(req.startX, req.startZ, req, isValidGoalTile)) {
    return []
  }

  if (!hasAnyWalkableGoalTile(req, isValidGoalTile)) {
    return null
  }

  const openHeap = new MinHeap<PathNode>((a, b) => a.costF < b.costF || (a.costF === b.costF && a.costH < b.costH))
  // TODO: Since at most MAX_EXPANDED_NODES (2048) entries are visited, keys are <= 31 bits,
  // and entries are never deleted, replace closedNodes + bestCostG with a custom fixed-size
  // open-addressed typed-array table storing closed state and bestCostG together for faster, zero-GC lookups.
  const closedNodes = new Set<number>()
  const bestCostG = new Map<number, number>()

  const startKey = calculateTileKey(req.startX, req.startZ)
  const startH = calculateHeuristic(req.startX, req.startZ, req)
  bestCostG.set(startKey, 0)
  openHeap.push({
    x: req.startX,
    z: req.startZ,
    costG: 0,
    costH: startH,
    costF: startH,
    parent: null,
    directionFromParent: Direction.PositiveX,
  })

  let expandedNodes = 0
  while (openHeap.size > 0) {
    const current = openHeap.pop()!
    const currentKey = calculateTileKey(current.x, current.z)
    if (closedNodes.has(currentKey)) continue

    if (isGoalTile(current.x, current.z, req, isValidGoalTile)) {
      return reconstructPath(current)
    }

    if (++expandedNodes > MAX_EXPANDED_NODES) {
      return null
    }
    closedNodes.add(currentKey)

    for (let direction = 0; direction < 8; direction++) {
      const dir = direction as Direction
      const stepCost = getStepCost(current.x, current.z, dir)
      if (stepCost < 0) continue

      const deltaX = getChangeInXByRotation(dir)
      const deltaZ = getChangeInZByRotation(dir)
      const nextX = current.x + deltaX
      const nextZ = current.z + deltaZ
      const nextKey = calculateTileKey(nextX, nextZ)
      if (closedNodes.has(nextKey)) continue

      const nextCostG = current.costG + stepCost
      const previousBestG = bestCostG.get(nextKey)
      if (previousBestG !== undefined && nextCostG >= previousBestG) continue

      bestCostG.set(nextKey, nextCostG)
      const nextCostH = calculateHeuristic(nextX, nextZ, req)
      openHeap.push({
        x: nextX,
        z: nextZ,
        costG: nextCostG,
        costH: nextCostH,
        costF: nextCostG + nextCostH,
        parent: current,
        directionFromParent: dir,
      })
    }
  }

  return null
}
