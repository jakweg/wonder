import {
  eulerRadiansToQuaternion,
  QUAD_TRIANGLE_CORNERS,
  rotateVec3ByQuaternion,
  UNIT_CUBE_FACES,
  Vec3,
  VERTICES_PER_CUBE,
} from '@3d/geometry/unit-cube'

export const ZERO_ROTATION: Vec3 = [0, 0, 0]

export interface ItemCuboid {
  readonly color: number
  readonly size: Vec3
  readonly offset: Vec3
  readonly rotation: Vec3
}

export interface GroundPilePlacement {
  /** Local offset in pile space before tile yaw & jitter; item's y=0 base rests at offset[1] */
  readonly offset: Vec3
  /** Local Euler radians [rollX, yawY, pitchZ] matching eulerRadiansToQuaternion */
  readonly rotation: Vec3
}

/** Indexed by (count - 1): 0 => 1 item, 1 => 2 items, 2 => 3 items */
export type GroundPileLayout = readonly [
  readonly [GroundPilePlacement],
  readonly [GroundPilePlacement, GroundPilePlacement],
  readonly [GroundPilePlacement, GroundPilePlacement, GroundPilePlacement],
]

const SINGLE_ORIGIN_PLACEMENT: GroundPilePlacement = {
  offset: [0, 0, 0],
  rotation: ZERO_ROTATION,
}

export const EMPTY_GROUND_PILE_LAYOUT: GroundPileLayout = [
  [SINGLE_ORIGIN_PLACEMENT],
  [SINGLE_ORIGIN_PLACEMENT, SINGLE_ORIGIN_PLACEMENT],
  [SINGLE_ORIGIN_PLACEMENT, SINGLE_ORIGIN_PLACEMENT, SINGLE_ORIGIN_PLACEMENT],
]

export interface BakedItemGeometry {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly colors: Uint8Array
  readonly vertexCount: number
}

const createEmptyItemGeometry = (): BakedItemGeometry => ({
  positions: new Float32Array(0),
  normals: new Float32Array(0),
  colors: new Uint8Array(0),
  vertexCount: 0,
})

export const EMPTY_ITEM_GEOMETRY: BakedItemGeometry = /* @__PURE__ */ createEmptyItemGeometry()

/**
 * Expands declarative item cuboids into CCW outward-facing triangles with exact unit normals and RGB vertex colors.
 * Ground coordinate convention: origin `(0, 0, 0)` sits at the center-bottom of a tile (`y >= 0`),
 * fitting comfortably within `x, z ∈ [-0.42, +0.42]`, with canonical forward `+X`.
 */
export const bakeItemCuboids = (cuboids: readonly ItemCuboid[]): BakedItemGeometry => {
  const vertexCount = cuboids.length * VERTICES_PER_CUBE
  const positions = new Float32Array(vertexCount * 3)
  const normals = new Float32Array(vertexCount * 3)
  const colors = new Uint8Array(vertexCount * 3)

  let vertexIndex = 0

  for (let cuboidIndex = 0; cuboidIndex < cuboids.length; ++cuboidIndex) {
    const cuboid = cuboids[cuboidIndex]!
    const [sx, sy, sz] = cuboid.size
    const [ox, oy, oz] = cuboid.offset
    const [rx, ry, rz] = cuboid.rotation
    const hasRotation = rx !== 0 || ry !== 0 || rz !== 0
    const quaternion = hasRotation ? eulerRadiansToQuaternion(cuboid.rotation) : null

    const red = (cuboid.color >> 16) & 0xff
    const green = (cuboid.color >> 8) & 0xff
    const blue = cuboid.color & 0xff

    for (let faceIndex = 0; faceIndex < UNIT_CUBE_FACES.length; ++faceIndex) {
      const face = UNIT_CUBE_FACES[faceIndex]!
      let normal: Vec3 = face.normal
      if (quaternion !== null) {
        const rotatedNormal = rotateVec3ByQuaternion(face.normal, quaternion)
        const normalLength = Math.hypot(rotatedNormal[0], rotatedNormal[1], rotatedNormal[2]) || 1
        normal = [rotatedNormal[0] / normalLength, rotatedNormal[1] / normalLength, rotatedNormal[2] / normalLength]
      }

      for (let cornerStep = 0; cornerStep < QUAD_TRIANGLE_CORNERS.length; ++cornerStep) {
        const corner = face.corners[QUAD_TRIANGLE_CORNERS[cornerStep]!]!
        const scaled: Vec3 = [corner[0] * sx, corner[1] * sy, corner[2] * sz]
        const rotated = quaternion !== null ? rotateVec3ByQuaternion(scaled, quaternion) : scaled

        const base = vertexIndex * 3
        positions[base + 0] = rotated[0] + ox
        positions[base + 1] = rotated[1] + oy
        positions[base + 2] = rotated[2] + oz

        normals[base + 0] = normal[0]
        normals[base + 1] = normal[1]
        normals[base + 2] = normal[2]

        colors[base + 0] = red
        colors[base + 1] = green
        colors[base + 2] = blue

        vertexIndex++
      }
    }
  }

  return {
    positions,
    normals,
    colors,
    vertexCount,
  }
}

export const transformItemGeometry = (geometry: BakedItemGeometry, offset: Vec3, rotation: Vec3): BakedItemGeometry => {
  const quaternion = eulerRadiansToQuaternion(rotation)
  const positions = new Float32Array(geometry.positions.length)
  const normals = new Float32Array(geometry.normals.length)

  for (let i = 0; i < geometry.vertexCount; ++i) {
    const base = i * 3
    const rotatedPos = rotateVec3ByQuaternion(
      [geometry.positions[base + 0]!, geometry.positions[base + 1]!, geometry.positions[base + 2]!],
      quaternion,
    )
    positions[base + 0] = rotatedPos[0] + offset[0]
    positions[base + 1] = rotatedPos[1] + offset[1]
    positions[base + 2] = rotatedPos[2] + offset[2]

    const rotatedNormal = rotateVec3ByQuaternion(
      [geometry.normals[base + 0]!, geometry.normals[base + 1]!, geometry.normals[base + 2]!],
      quaternion,
    )
    const length = Math.hypot(rotatedNormal[0], rotatedNormal[1], rotatedNormal[2]) || 1
    normals[base + 0] = rotatedNormal[0] / length
    normals[base + 1] = rotatedNormal[1] / length
    normals[base + 2] = rotatedNormal[2] / length
  }

  return {
    positions,
    normals,
    colors: geometry.colors,
    vertexCount: geometry.vertexCount,
  }
}
