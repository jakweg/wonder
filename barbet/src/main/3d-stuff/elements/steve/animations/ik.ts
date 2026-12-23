import { BoneAngles } from '@3d/skeletal/clip'
import { STEVE_ELBOW_Y, STEVE_PIXEL_SCALE, STEVE_SHOULDER_Y } from '../mesh'

export type Vec3 = readonly [number, number, number]
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number]

export const STEVE_UPPER_ARM_LENGTH = STEVE_SHOULDER_Y - STEVE_ELBOW_Y
export const STEVE_FOREARM_LENGTH = 5.4 * STEVE_PIXEL_SCALE
export const STEVE_LEG_SEGMENT_LENGTH = 6 * STEVE_PIXEL_SCALE

export const IDENTITY_MAT3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

export const addScaledVec3 = (a: Vec3, b: Vec3, scale = 1): Vec3 => [
  a[0] + b[0] * scale,
  a[1] + b[1] * scale,
  a[2] + b[2] * scale,
]

export const crossVec3 = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export const normalizeVec3 = (v: Vec3): Vec3 => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / len, v[1] / len, v[2] / len]
}

export const mat3FromColumns = (c0: Vec3, c1: Vec3, c2: Vec3): Mat3 => [
  c0[0],
  c0[1],
  c0[2],
  c1[0],
  c1[1],
  c1[2],
  c2[0],
  c2[1],
  c2[2],
]

export const transposeMat3 = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]

export const mulMat3 = (a: Mat3, b: Mat3): Mat3 => [
  a[0] * b[0] + a[3] * b[1] + a[6] * b[2],
  a[1] * b[0] + a[4] * b[1] + a[7] * b[2],
  a[2] * b[0] + a[5] * b[1] + a[8] * b[2],
  a[0] * b[3] + a[3] * b[4] + a[6] * b[5],
  a[1] * b[3] + a[4] * b[4] + a[7] * b[5],
  a[2] * b[3] + a[5] * b[4] + a[8] * b[5],
  a[0] * b[6] + a[3] * b[7] + a[6] * b[8],
  a[1] * b[6] + a[4] * b[7] + a[7] * b[8],
  a[2] * b[6] + a[5] * b[7] + a[8] * b[8],
]

export const mulTransposeMat3 = (a: Mat3, b: Mat3): Mat3 => [
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  a[3] * b[0] + a[4] * b[1] + a[5] * b[2],
  a[6] * b[0] + a[7] * b[1] + a[8] * b[2],
  a[0] * b[3] + a[1] * b[4] + a[2] * b[5],
  a[3] * b[3] + a[4] * b[4] + a[5] * b[5],
  a[6] * b[3] + a[7] * b[4] + a[8] * b[5],
  a[0] * b[6] + a[1] * b[7] + a[2] * b[8],
  a[3] * b[6] + a[4] * b[7] + a[5] * b[8],
  a[6] * b[6] + a[7] * b[7] + a[8] * b[8],
]

export const mulMat3Vec3 = (m: Mat3, v: Vec3): Vec3 => [
  m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
  m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
  m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
]

/** Builds `RotateY(yaw) * RotateZ(pitch) * RotateX(roll)` matching `eulerToQuaternion`. */
export const mat3FromEuler = (pitch: number, yaw: number, roll: number): Mat3 => {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  const cr = Math.cos(roll)
  const sr = Math.sin(roll)

  return [
    cy * cp,
    sp,
    -sy * cp,
    -cy * sp * cr + sy * sr,
    cp * cr,
    sy * sp * cr + cy * sr,
    cy * sp * sr + sy * cr,
    -cp * sr,
    -sy * sp * sr + cy * cr,
  ]
}

export const mat3ToEuler = (m: Mat3): BoneAngles => {
  const sinPitch = Math.max(-1, Math.min(1, m[1]))
  const pitch = Math.asin(sinPitch)
  if (Math.abs(sinPitch) < 0.9999) {
    return {
      pitch,
      yaw: Math.atan2(-m[2], m[0]),
      roll: Math.atan2(-m[7], m[4]),
    }
  }
  return {
    pitch,
    yaw: Math.atan2(m[6], m[8]),
    roll: 0,
  }
}

export const buildLimbBasis = (unitDown: Vec3, sideRefZ: Vec3): Mat3 => {
  const col1: Vec3 = [-unitDown[0], -unitDown[1], -unitDown[2]]
  const col0 = normalizeVec3(crossVec3(col1, sideRefZ))
  const col2 = normalizeVec3(crossVec3(col0, col1))
  return mat3FromColumns(col0, col1, col2)
}

const buildLimbBasisFromForward = (unitDown: Vec3, forwardHint: Vec3): Mat3 => {
  const col1: Vec3 = [-unitDown[0], -unitDown[1], -unitDown[2]]
  const dot = forwardHint[0] * col1[0] + forwardHint[1] * col1[1] + forwardHint[2] * col1[2]
  const col0 = normalizeVec3(addScaledVec3(forwardHint, col1, -dot))
  const col2 = normalizeVec3(crossVec3(col0, col1))
  return mat3FromColumns(col0, col1, col2)
}

export const assignBoneAngles = (target: BoneAngles, angles: BoneAngles): void => {
  target.pitch = angles.pitch
  target.yaw = angles.yaw
  target.roll = angles.roll
}

export interface TwoBoneLimbIkInput {
  readonly upperBone: BoneAngles
  readonly lowerBone: BoneAngles
  readonly parentWorldRot: Mat3
  readonly originWorld: Vec3
  readonly targetWorld: Vec3
  readonly upperLen: number
  readonly lowerLen: number
  readonly poleWorld: Vec3
  /** Preferred local `+Z` side vector for the upper bone (keeps shoulder/hip sleeves twist-free). */
  readonly upperSideRef: Vec3
  /** Preferred local `+X` forward vector for the lower bone (e.g. handle direction or foot forward). */
  readonly lowerForwardHint: Vec3
}

/** Exact 3D analytical 2-bone IK solver for a Steve limb chain (`upper -> lower`) in world space. */
export const solveTwoBoneLimbWorld = (input: TwoBoneLimbIkInput): void => {
  const {
    upperBone,
    lowerBone,
    parentWorldRot,
    originWorld,
    targetWorld,
    upperLen,
    lowerLen,
    poleWorld,
    upperSideRef,
    lowerForwardHint,
  } = input

  const diff = addScaledVec3(targetWorld, originWorld, -1)
  const rawDist = Math.hypot(diff[0], diff[1], diff[2]) || 1e-6
  const dist = Math.max(Math.abs(upperLen - lowerLen) + 0.002, Math.min(upperLen + lowerLen - 0.002, rawDist))

  const ev: Vec3 = [diff[0] / rawDist, diff[1] / rawDist, diff[2] / rawDist]
  const poleDot = poleWorld[0] * ev[0] + poleWorld[1] * ev[1] + poleWorld[2] * ev[2]
  const ep = normalizeVec3(addScaledVec3(poleWorld, ev, -poleDot))

  const a = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * dist)
  const h = Math.sqrt(Math.max(0, upperLen * upperLen - a * a))

  const jointWorld = addScaledVec3(addScaledVec3(originWorld, ev, a), ep, h)
  const upperDown = normalizeVec3(addScaledVec3(jointWorld, originWorld, -1))
  const lowerDown = normalizeVec3(addScaledVec3(targetWorld, jointWorld, -1))

  const rUpperWorld = buildLimbBasis(upperDown, upperSideRef)
  const rLowerWorld = buildLimbBasisFromForward(lowerDown, lowerForwardHint)

  assignBoneAngles(upperBone, mat3ToEuler(mulTransposeMat3(parentWorldRot, rUpperWorld)))
  assignBoneAngles(lowerBone, mat3ToEuler(mulTransposeMat3(rUpperWorld, rLowerWorld)))
}
