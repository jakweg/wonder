import {
  PICKAXE_FOREARM_ROLL_RAD,
  PICKAXE_LEFT_HAND_OFFSET_X,
  PICKAXE_RIGHT_HAND_Z,
} from '@3d/elements/steve-tools/models/pickaxe'
import { defineAnimationClip, deg, KeyframeEasing, sampleScalarTrack } from '@3d/skeletal/clip'
import { STEVE_ARM_OFFSET_Z, STEVE_PIXEL_SCALE, STEVE_SHOULDER_Y, SteveBoneName } from '../mesh'
import {
  assignBoneAngles,
  buildLimbBasis,
  IDENTITY_MAT3,
  mat3FromColumns,
  mat3ToEuler,
  mulTransposeMat3,
  solveTwoBoneLimbWorld,
  STEVE_FOREARM_LENGTH,
  STEVE_UPPER_ARM_LENGTH,
  Vec3,
} from './ik'

const FOREARM_SIN_BETA = Math.sin(PICKAXE_FOREARM_ROLL_RAD)
const FOREARM_COS_BETA = Math.cos(PICKAXE_FOREARM_ROLL_RAD)
const RIGHT_ELBOW_Z = PICKAXE_RIGHT_HAND_Z + STEVE_FOREARM_LENGTH * FOREARM_SIN_BETA
const UPPER_ARM_DZ = RIGHT_ELBOW_Z - STEVE_ARM_OFFSET_Z
const UPPER_ARM_XY = Math.sqrt(
  Math.max(1e-6, STEVE_UPPER_ARM_LENGTH * STEVE_UPPER_ARM_LENGTH - UPPER_ARM_DZ * UPPER_ARM_DZ),
)
const FOREARM_XY = STEVE_FOREARM_LENGTH * FOREARM_COS_BETA
const LEFT_ELBOW_POLE: Vec3 = [-0.28, -0.42, -1.0]

interface BodyKeyframe {
  readonly at: number
  readonly easing?: KeyframeEasing
  readonly torsoPitch: number
  readonly headPitch: number
  readonly kneeBend: number
}

interface ArmKeyframe {
  readonly at: number
  readonly easing?: KeyframeEasing
  readonly uaAngle: number
  readonly alpha: number
}

interface HopKeyframe {
  readonly at: number
  readonly easing?: KeyframeEasing
  readonly hopY: number
}

// Frame 0 and Frame 1 share the exact same braced athletic mining stance so multi-hit repeats loop with zero pop.
const BODY_KEYFRAMES: readonly BodyKeyframe[] = [
  { at: 0.0, torsoPitch: deg(-8), headPitch: deg(8), kneeBend: deg(14) },
  { at: 0.11, easing: KeyframeEasing.Smoothstep, torsoPitch: deg(-14), headPitch: deg(12), kneeBend: deg(24) },
  { at: 0.44, easing: KeyframeEasing.SineInOut, torsoPitch: deg(24), headPitch: deg(4), kneeBend: deg(4) },
  { at: 0.52, easing: KeyframeEasing.Smoothstep, torsoPitch: deg(27), headPitch: deg(6), kneeBend: deg(2) },
  { at: 0.59, easing: KeyframeEasing.EaseIn, torsoPitch: deg(-38), headPitch: deg(20), kneeBend: deg(24) },
  { at: 0.66, easing: KeyframeEasing.EaseOut, torsoPitch: deg(-31), headPitch: deg(18), kneeBend: deg(18) },
  { at: 0.76, easing: KeyframeEasing.Smoothstep, torsoPitch: deg(-23), headPitch: deg(14), kneeBend: deg(22) },
  { at: 1.0, easing: KeyframeEasing.Smoothstep, torsoPitch: deg(-8), headPitch: deg(8), kneeBend: deg(14) },
]

// alpha <= 90 deg in Torso space (~117 deg world under Torso +27 deg arch) keeps the iron head & poll clear of crown + fluffy hair.
const ARM_KEYFRAMES: readonly ArmKeyframe[] = [
  { at: 0.0, uaAngle: deg(14), alpha: deg(72) },
  { at: 0.11, easing: KeyframeEasing.Smoothstep, uaAngle: deg(8), alpha: deg(64) },
  { at: 0.28, easing: KeyframeEasing.SineInOut, uaAngle: deg(56), alpha: deg(84) },
  { at: 0.44, easing: KeyframeEasing.SineInOut, uaAngle: deg(88), alpha: deg(88) },
  { at: 0.52, easing: KeyframeEasing.Smoothstep, uaAngle: deg(94), alpha: deg(90) },
  { at: 0.59, easing: KeyframeEasing.EaseIn, uaAngle: deg(38), alpha: deg(28) },
  { at: 0.66, easing: KeyframeEasing.EaseOut, uaAngle: deg(40), alpha: deg(42) },
  { at: 0.76, easing: KeyframeEasing.Smoothstep, uaAngle: deg(30), alpha: deg(62) },
  { at: 1.0, easing: KeyframeEasing.Smoothstep, uaAngle: deg(14), alpha: deg(72) },
]

const HOP_KEYFRAMES: readonly HopKeyframe[] = [
  { at: 0.0, hopY: 0 },
  { at: 0.59, easing: KeyframeEasing.Linear, hopY: 0.0 },
  { at: 0.66, easing: KeyframeEasing.EaseOut, hopY: 0.145 },
  { at: 0.76, easing: KeyframeEasing.EaseIn, hopY: 0.0 },
  { at: 1.0, hopY: 0 },
]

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
    const torsoPitch = sampleScalarTrack(BODY_KEYFRAMES, progress, k => k.torsoPitch)
    const headPitch = sampleScalarTrack(BODY_KEYFRAMES, progress, k => k.headPitch)
    const kneeBend = sampleScalarTrack(BODY_KEYFRAMES, progress, k => k.kneeBend)
    const uaAngle = sampleScalarTrack(ARM_KEYFRAMES, progress, k => k.uaAngle)
    const alpha = sampleScalarTrack(ARM_KEYFRAMES, progress, k => k.alpha)
    const impactHopY = sampleScalarTrack(HOP_KEYFRAMES, progress, k => k.hopY)

    // Exact planted-foot knee compensation (matches reach-down.ts): zero horizontal foot drift grounded or airborne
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
      ex / STEVE_UPPER_ARM_LENGTH,
      (ey - STEVE_SHOULDER_Y) / STEVE_UPPER_ARM_LENGTH,
      UPPER_ARM_DZ / STEVE_UPPER_ARM_LENGTH,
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
    assignBoneAngles(b.RightUpperArm, mat3ToEuler(rRightUpper))
    assignBoneAngles(b.RightForearm, mat3ToEuler(mulTransposeMat3(rRightUpper, rRightForeInTorso)))

    // Left arm: exact 2-bone analytical IK placing left palm directly onto the wooden handle below right hand
    solveTwoBoneLimbWorld({
      upperBone: b.LeftUpperArm,
      lowerBone: b.LeftForearm,
      parentWorldRot: IDENTITY_MAT3,
      originWorld: [0, STEVE_SHOULDER_Y, -STEVE_ARM_OFFSET_Z],
      targetWorld: [
        hx + PICKAXE_LEFT_HAND_OFFSET_X * cosA,
        hy + PICKAXE_LEFT_HAND_OFFSET_X * sinA,
        -PICKAXE_RIGHT_HAND_Z,
      ],
      upperLen: STEVE_UPPER_ARM_LENGTH,
      lowerLen: STEVE_FOREARM_LENGTH,
      poleWorld: LEFT_ELBOW_POLE,
      upperSideRef: [0, 0, 1],
      lowerForwardHint: [cosA, sinA, 0],
    })
  },
})
