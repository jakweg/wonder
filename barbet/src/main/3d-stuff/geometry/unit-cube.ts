export type Vec3 = readonly [number, number, number]
export type Quaternion = readonly [number, number, number, number]

export const VERTICES_PER_CUBE = 36

export interface CubeFace {
  readonly normal: Vec3
  readonly corners: readonly [Vec3, Vec3, Vec3, Vec3]
}

// Unit cube faces [-0.5, +0.5]^3 with CCW outward-facing winding ((v1 - v0) x (v2 - v0) == normal)
export const UNIT_CUBE_FACES: readonly CubeFace[] = [
  {
    // +X (canonical forward face where Direction.PositiveX = 0)
    normal: [1, 0, 0],
    corners: [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
  },
  {
    // -X (back)
    normal: [-1, 0, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0.5],
      [-0.5, 0.5, -0.5],
    ],
  },
  {
    // +Y (top)
    normal: [0, 1, 0],
    corners: [
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
      [0.5, 0.5, -0.5],
      [-0.5, 0.5, -0.5],
    ],
  },
  {
    // -Y (bottom)
    normal: [0, -1, 0],
    corners: [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
  },
  {
    // +Z (right side when facing +X)
    normal: [0, 0, 1],
    corners: [
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0.5],
      [-0.5, 0.5, 0.5],
    ],
  },
  {
    // -Z (left side when facing +X)
    normal: [0, 0, -1],
    corners: [
      [0.5, -0.5, -0.5],
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, -0.5],
      [0.5, 0.5, -0.5],
    ],
  },
]

export const QUAD_TRIANGLE_CORNERS = [0, 1, 2, 0, 2, 3] as const

const multiplyQuaternions = (a: Quaternion, b: Quaternion): Quaternion => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]

/**
 * Composes `q_Y(ry) * q_Z(rz) * q_X(rx)` into a unit quaternion `[x, y, z, w]`,
 * matching right-handed `RotateY(yaw) * RotateZ(pitch) * RotateX(roll)`.
 */
export const eulerRadiansToQuaternion = (rotation: Vec3): Quaternion => {
  const [rx, ry, rz] = rotation
  const qx: Quaternion = [Math.sin(rx * 0.5), 0, 0, Math.cos(rx * 0.5)]
  const qz: Quaternion = [0, 0, Math.sin(rz * 0.5), Math.cos(rz * 0.5)]
  const qy: Quaternion = [0, Math.sin(ry * 0.5), 0, Math.cos(ry * 0.5)]
  const combined = multiplyQuaternions(qy, multiplyQuaternions(qz, qx))
  const length = Math.hypot(combined[0], combined[1], combined[2], combined[3]) || 1
  return [combined[0] / length, combined[1] / length, combined[2] / length, combined[3] / length]
}

export const rotateVec3ByQuaternion = (vector: Vec3, quaternion: Quaternion): Vec3 => {
  const [vx, vy, vz] = vector
  const [qx, qy, qz, qw] = quaternion

  const tx = 2 * (qy * vz - qz * vy)
  const ty = 2 * (qz * vx - qx * vz)
  const tz = 2 * (qx * vy - qy * vx)

  return [vx + qw * tx + (qy * tz - qz * ty), vy + qw * ty + (qz * tx - qx * tz), vz + qw * tz + (qx * ty - qy * tx)]
}
