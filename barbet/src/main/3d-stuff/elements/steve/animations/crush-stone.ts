import {
  PICKAXE_FOREARM_ROLL_RAD,
  PICKAXE_LEFT_HAND_OFFSET_X,
  PICKAXE_RIGHT_HAND_Z,
} from '@3d/elements/steve-tools/models/pickaxe'
import { BoneAngles, defineAnimationClip, deg, KeyframeEasing } from '@3d/skeletal/clip'
import { STEVE_ARM_OFFSET_Z, STEVE_ELBOW_Y, STEVE_PIXEL_SCALE, STEVE_SHOULDER_Y, SteveBoneName } from '../mesh'

type Vec3 = readonly [number, number, number]
type Mat3 = readonly [number, number, number, number, number, number, number, number, number]

const UPPER_ARM_LENGTH = STEVE_SHOULDER_Y - STEVE_ELBOW_Y
const FOREARM_LENGTH = 5.4 * STEVE_PIXEL_SCALE
const FOREARM_SIN_BETA = Math.sin(PICKAXE_FOREARM_ROLL_RAD)
const FOREARM_COS_BETA = Math.cos(PICKAXE_FOREARM_ROLL_RAD)
const RIGHT_ELBOW_Z = PICKAXE_RIGHT_HAND_Z + FOREARM_LENGTH * FOREARM_SIN_BETA
const UPPER_ARM_DZ = RIGHT_ELBOW_Z - STEVE_ARM_OFFSET_Z
const UPPER_ARM_XY = Math.sqrt(Math.max(1e-6, UPPER_ARM_LENGTH * UPPER_ARM_LENGTH - UPPER_ARM_DZ * UPPER_ARM_DZ))
const FOREARM_XY = FOREARM_LENGTH * FOREARM_COS_BETA

const LEFT_ELBOW_POLE: Vec3 = [-0.28, -0.42, -1.0]

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

const normalize = (v: Vec3): Vec3 => {
  const len = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / len, v[1] / len, v[2] / len]
}

const mat3FromColumns = (c0: Vec3, c1: Vec3, c2: Vec3): Mat3 => [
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

const mulTransposeMat3 = (a: Mat3, b: Mat3): Mat3 => [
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

const mat3ToEuler = (m: Mat3): BoneAngles => {
  const m00 = m[0]
  const m10 = m[1]
  const m20 = m[2]
  const m11 = m[4]
  const m02 = m[6]
  const m12 = m[7]
  const m22 = m[8]

  const sinPitch = Math.max(-1, Math.min(1, m10))
  const pitch = Math.asin(sinPitch)
  if (Math.abs(sinPitch) < 0.9999) {
    return {
      pitch,
      yaw: Math.atan2(-m20, m00),
      roll: Math.atan2(-m12, m11),
    }
  }
  return {
    pitch,
    yaw: Math.atan2(m02, m22),
    roll: 0,
  }
}

const buildLimbBasis = (unitDown: Vec3, refZ: Vec3): Mat3 => {
  const col1: Vec3 = [-unitDown[0], -unitDown[1], -unitDown[2]]
  const col0 = normalize(cross(col1, refZ))
  const col2 = normalize(cross(col0, col1))
  return mat3FromColumns(col0, col1, col2)
}

interface ScalarKeyframe {
  readonly at: number
  readonly v: number
  readonly easing?: KeyframeEasing
}

const applyEasing = (t: number, easing: KeyframeEasing = KeyframeEasing.Smoothstep): number => {
  const c = Math.max(0, Math.min(1, t))
  switch (easing) {
    case KeyframeEasing.Linear:
      return c
    case KeyframeEasing.EaseIn:
      return c * c
    case KeyframeEasing.EaseOut:
      return 1 - (1 - c) * (1 - c)
    case KeyframeEasing.SineInOut:
      return 0.5 - 0.5 * Math.cos(Math.PI * c)
    default:
      return c * c * (3 - 2 * c)
  }
}

const sampleTrack = (keys: readonly ScalarKeyframe[], progress: number): number => {
  if (progress <= keys[0]!.at) return keys[0]!.v
  for (let i = 1; i < keys.length; ++i) {
    const next = keys[i]!
    if (progress <= next.at) {
      const prev = keys[i - 1]!
      const span = next.at - prev.at
      const raw = span > 1e-6 ? (progress - prev.at) / span : 1
      return prev.v + (next.v - prev.v) * applyEasing(raw, next.easing)
    }
  }
  return keys[keys.length - 1]!.v
}

// Frame 0 and Frame 1 share the exact same braced athletic mining stance so multi-hit repeats loop with zero pop.
// Feet remain strictly planted on the tile while grounded (zero horizontal sliding); weight shift comes from
// knee flex + torso arch, lifting the entire pickaxe head cleanly above Steve's crown before smashing the boulder
// and jolting his whole body slightly upward on rock impact.
const TORSO_PITCH_TRACK: readonly ScalarKeyframe[] = [
  { at: 0.0, v: deg(-8) },
  { at: 0.11, v: deg(-14), easing: KeyframeEasing.Smoothstep },
  { at: 0.44, v: deg(24), easing: KeyframeEasing.SineInOut },
  { at: 0.52, v: deg(27), easing: KeyframeEasing.Smoothstep },
  { at: 0.59, v: deg(-38), easing: KeyframeEasing.EaseIn },
  { at: 0.66, v: deg(-31), easing: KeyframeEasing.EaseOut },
  { at: 0.76, v: deg(-23), easing: KeyframeEasing.Smoothstep },
  { at: 1.0, v: deg(-8), easing: KeyframeEasing.Smoothstep },
]

const HEAD_PITCH_TRACK: readonly ScalarKeyframe[] = [
  { at: 0.0, v: deg(8) },
  { at: 0.11, v: deg(12), easing: KeyframeEasing.Smoothstep },
  { at: 0.44, v: deg(4), easing: KeyframeEasing.SineInOut },
  { at: 0.52, v: deg(6), easing: KeyframeEasing.Smoothstep },
  { at: 0.59, v: deg(20), easing: KeyframeEasing.EaseIn },
  { at: 0.66, v: deg(18), easing: KeyframeEasing.EaseOut },
  { at: 0.76, v: deg(14), easing: KeyframeEasing.Smoothstep },
  { at: 1.0, v: deg(8), easing: KeyframeEasing.Smoothstep },
]

const UPPER_ARM_ANGLE_TRACK: readonly ScalarKeyframe[] = [
  { at: 0.0, v: deg(14) },
  { at: 0.11, v: deg(8), easing: KeyframeEasing.Smoothstep },
  { at: 0.28, v: deg(56), easing: KeyframeEasing.SineInOut },
  { at: 0.44, v: deg(88), easing: KeyframeEasing.SineInOut },
  { at: 0.52, v: deg(94), easing: KeyframeEasing.Smoothstep },
  { at: 0.59, v: deg(38), easing: KeyframeEasing.EaseIn },
  { at: 0.66, v: deg(40), easing: KeyframeEasing.EaseOut },
  { at: 0.76, v: deg(30), easing: KeyframeEasing.Smoothstep },
  { at: 1.0, v: deg(14), easing: KeyframeEasing.Smoothstep },
]

// Kept <= 90 deg in Torso space (which becomes ~117 deg world space under Torso +27 deg arch),
// keeping the entire iron head + rear hammer poll well clear in front of and above Steve's crown + fluffy hair,
// while keeping the right upper arm naturally aligned with the left arm (never popping above the hands/shoulder).
const HANDLE_ALPHA_TRACK: readonly ScalarKeyframe[] = [
  { at: 0.0, v: deg(72) },
  { at: 0.11, v: deg(64), easing: KeyframeEasing.Smoothstep },
  { at: 0.28, v: deg(84), easing: KeyframeEasing.SineInOut },
  { at: 0.44, v: deg(88), easing: KeyframeEasing.SineInOut },
  { at: 0.52, v: deg(90), easing: KeyframeEasing.Smoothstep },
  { at: 0.59, v: deg(28), easing: KeyframeEasing.EaseIn },
  { at: 0.66, v: deg(42), easing: KeyframeEasing.EaseOut },
  { at: 0.76, v: deg(62), easing: KeyframeEasing.Smoothstep },
  { at: 1.0, v: deg(72), easing: KeyframeEasing.Smoothstep },
]

const KNEE_BEND_TRACK: readonly ScalarKeyframe[] = [
  { at: 0.0, v: deg(14) },
  { at: 0.11, v: deg(24), easing: KeyframeEasing.Smoothstep },
  { at: 0.44, v: deg(4), easing: KeyframeEasing.SineInOut },
  { at: 0.52, v: deg(2), easing: KeyframeEasing.Smoothstep },
  { at: 0.59, v: deg(24), easing: KeyframeEasing.EaseIn },
  { at: 0.66, v: deg(18), easing: KeyframeEasing.EaseOut },
  { at: 0.76, v: deg(22), easing: KeyframeEasing.Smoothstep },
  { at: 1.0, v: deg(14), easing: KeyframeEasing.Smoothstep },
]

const IMPACT_HOP_Y_TRACK: readonly ScalarKeyframe[] = [
  { at: 0.0, v: 0 },
  { at: 0.59, v: 0.0, easing: KeyframeEasing.Linear },
  { at: 0.66, v: 0.145, easing: KeyframeEasing.EaseOut },
  { at: 0.76, v: 0.0, easing: KeyframeEasing.EaseIn },
  { at: 1.0, v: 0 },
]

const assignAngles = (target: BoneAngles, angles: BoneAngles): void => {
  target.pitch = angles.pitch
  target.yaw = angles.yaw
  target.roll = angles.roll
}

/**
 * Heavy two-handed hammer-pickaxe smash for crushing large boulders (`FoliageType.Stone`).
 * Keeps feet strictly planted during wind-up (zero ground sliding), hoists the entire pickaxe head
 * cleanly above Steve's crown, drives into the boulder face, and pops Steve's whole body cleanly
 * straight upward from the impact shock before landing straight back down on bent knees.
 */
export const crushStoneClip = /* @__PURE__ */ defineAnimationClip<SteveBoneName>({
  blendInTicks: 4,
  ambientWeight: 0,
  evaluate(progress, pose) {
    const b = pose.bones
    const torsoPitch = sampleTrack(TORSO_PITCH_TRACK, progress)
    const headPitch = sampleTrack(HEAD_PITCH_TRACK, progress)
    const uaAngle = sampleTrack(UPPER_ARM_ANGLE_TRACK, progress)
    const alpha = sampleTrack(HANDLE_ALPHA_TRACK, progress)
    const kneeBend = sampleTrack(KNEE_BEND_TRACK, progress)
    const impactHopY = sampleTrack(IMPACT_HOP_Y_TRACK, progress)

    // Exact planted-foot knee compensation (matches reach-down.ts): zero horizontal foot drift grounded OR airborne!
    pose.localRootOffset[0] = -6 * Math.sin(kneeBend) * STEVE_PIXEL_SCALE
    pose.localRootOffset[1] = -6 * (1 - Math.cos(kneeBend)) * STEVE_PIXEL_SCALE + impactHopY

    b.LeftThigh.pitch = b.RightThigh.pitch = kneeBend
    b.LeftShin.pitch = b.RightShin.pitch = -kneeBend
    b.LeftThigh.roll = deg(3)
    b.RightThigh.roll = deg(-3)

    b.Torso.pitch = torsoPitch
    b.Head.pitch = headPitch

    // Right arm: exact sagittal-plane pickaxe kinematics (right palm at z = +PICKAXE_RIGHT_HAND_Z)
    const ex = UPPER_ARM_XY * Math.sin(uaAngle)
    const ey = STEVE_SHOULDER_Y - UPPER_ARM_XY * Math.cos(uaAngle)
    const rightUpperDown: Vec3 = [
      ex / UPPER_ARM_LENGTH,
      (ey - STEVE_SHOULDER_Y) / UPPER_ARM_LENGTH,
      UPPER_ARM_DZ / UPPER_ARM_LENGTH,
    ]
    const rRightUpper = buildLimbBasis(rightUpperDown, [0, 0, 1])

    const cosA = Math.cos(alpha)
    const sinA = Math.sin(alpha)
    const hx = ex + FOREARM_XY * sinA
    const hy = ey - FOREARM_XY * cosA

    const rRightForeInTorso = mat3FromColumns(
      [cosA, sinA, 0],
      [-FOREARM_COS_BETA * sinA, FOREARM_COS_BETA * cosA, FOREARM_SIN_BETA],
      [FOREARM_SIN_BETA * sinA, -FOREARM_SIN_BETA * cosA, FOREARM_COS_BETA],
    )
    const rRightForeLocal = mulTransposeMat3(rRightUpper, rRightForeInTorso)
    assignAngles(b.RightUpperArm, mat3ToEuler(rRightUpper))
    assignAngles(b.RightForearm, mat3ToEuler(rRightForeLocal))

    // Left arm: exact 2-bone analytical IK placing left palm directly onto the wooden handle below right hand
    const lx = hx + PICKAXE_LEFT_HAND_OFFSET_X * cosA
    const ly = hy + PICKAXE_LEFT_HAND_OFFSET_X * sinA
    const lz = -PICKAXE_RIGHT_HAND_Z

    const vx = lx
    const vy = ly - STEVE_SHOULDER_Y
    const vz = lz + STEVE_ARM_OFFSET_Z
    const rawDist = Math.hypot(vx, vy, vz) || 1e-6
    const minDist = Math.abs(UPPER_ARM_LENGTH - FOREARM_LENGTH) + 0.002
    const maxDist = UPPER_ARM_LENGTH + FOREARM_LENGTH - 0.002
    const dist = Math.max(minDist, Math.min(maxDist, rawDist))

    const ev: Vec3 = [vx / rawDist, vy / rawDist, vz / rawDist]
    const poleDot = LEFT_ELBOW_POLE[0] * ev[0] + LEFT_ELBOW_POLE[1] * ev[1] + LEFT_ELBOW_POLE[2] * ev[2]
    const ep = normalize([
      LEFT_ELBOW_POLE[0] - poleDot * ev[0],
      LEFT_ELBOW_POLE[1] - poleDot * ev[1],
      LEFT_ELBOW_POLE[2] - poleDot * ev[2],
    ])

    const a = (UPPER_ARM_LENGTH * UPPER_ARM_LENGTH + dist * dist - FOREARM_LENGTH * FOREARM_LENGTH) / (2 * dist)
    const h = Math.sqrt(Math.max(0, UPPER_ARM_LENGTH * UPPER_ARM_LENGTH - a * a))

    const leftElbowX = a * ev[0] + h * ep[0]
    const leftElbowY = STEVE_SHOULDER_Y + a * ev[1] + h * ep[1]
    const leftElbowZ = -STEVE_ARM_OFFSET_Z + a * ev[2] + h * ep[2]

    const leftUpperDown = normalize([leftElbowX, leftElbowY - STEVE_SHOULDER_Y, leftElbowZ + STEVE_ARM_OFFSET_Z])
    const leftForeDown = normalize([lx - leftElbowX, ly - leftElbowY, lz - leftElbowZ])

    const rLeftUpper = buildLimbBasis(leftUpperDown, [0, 0, 1])
    const leftForeCol1: Vec3 = [-leftForeDown[0], -leftForeDown[1], -leftForeDown[2]]
    const handleDotY = cosA * leftForeCol1[0] + sinA * leftForeCol1[1]
    const leftForeCol0 = normalize([
      cosA - handleDotY * leftForeCol1[0],
      sinA - handleDotY * leftForeCol1[1],
      -handleDotY * leftForeCol1[2],
    ])
    const leftForeCol2 = normalize(cross(leftForeCol0, leftForeCol1))
    const rLeftForeInTorso = mat3FromColumns(leftForeCol0, leftForeCol1, leftForeCol2)
    const rLeftForeLocal = mulTransposeMat3(rLeftUpper, rLeftForeInTorso)

    assignAngles(b.LeftUpperArm, mat3ToEuler(rLeftUpper))
    assignAngles(b.LeftForearm, mat3ToEuler(rLeftForeLocal))
  },
})
