import { AXE_LEFT_HAND_OFFSET_X, AXE_RIGHT_FOREARM_IN_TOOL } from '@3d/elements/steve-tools/models/axe'
import { BoneAngles, defineAnimationClip, deg } from '@3d/skeletal/clip'
import { STEVE_ARM_OFFSET_Z, STEVE_HIP_Y, STEVE_LEG_OFFSET_Z, STEVE_SHOULDER_Y, SteveBoneName } from '../mesh'
import {
  addScaledVec3,
  assignBoneAngles,
  buildLimbBasis,
  crossVec3,
  IDENTITY_MAT3,
  mat3FromColumns,
  mat3FromEuler,
  mat3ToEuler,
  mulMat3,
  mulMat3Vec3,
  mulTransposeMat3,
  normalizeVec3,
  solveTwoBoneLimbWorld,
  STEVE_FOREARM_LENGTH,
  STEVE_LEG_SEGMENT_LENGTH,
  STEVE_UPPER_ARM_LENGTH,
  Vec3,
} from './ik'

const SHOULDER_REL_Y = STEVE_SHOULDER_Y - STEVE_HIP_Y
const LEFT_ELBOW_POLE: Vec3 = [-0.3, -0.4, -1.0]

const makeFootStance = (anchor: Vec3, yawDeg: number) => {
  const yaw = deg(yawDeg)
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    anchor,
    forward: [cos, 0, -sin] as Vec3,
    side: [sin, 0, cos] as Vec3,
    kneePole: [cos, 0.12, -sin] as Vec3,
  }
}

type FootStance = ReturnType<typeof makeFootStance>

const solveStanceLeg = (upperBone: BoneAngles, lowerBone: BoneAngles, hipOrigin: Vec3, foot: FootStance): void => {
  solveTwoBoneLimbWorld({
    upperBone,
    lowerBone,
    parentWorldRot: IDENTITY_MAT3,
    originWorld: hipOrigin,
    targetWorld: foot.anchor,
    upperLen: STEVE_LEG_SEGMENT_LENGTH,
    lowerLen: STEVE_LEG_SEGMENT_LENGTH,
    poleWorld: foot.kneePole,
    upperSideRef: foot.side,
    lowerForwardHint: foot.forward,
  })
}

// Wide staggered 3/4 lumberjack stance stepped slightly back for full arm's-length axe clearance (0 slide)
const RIGHT_FOOT = makeFootStance([0.02, 0, 0.16], 18)
const LEFT_FOOT = makeFootStance([-0.24, 0, -0.17], 34)

interface ChopPoseParams {
  readonly rootX: number
  readonly rootY: number
  readonly torsoYaw: number
  readonly torsoPitch: number
  readonly torsoRoll: number
  readonly shaftPitch: number
  readonly shaftYaw: number
  readonly bladeRoll: number
  readonly gripX: number
  readonly gripY: number
  readonly gripZ: number
}

// End-point poses interpolated by one continuous cyclic swing curve (zero mid-windup or post-hit stalls):
// - HIT_POSE (u = 0): deep front-knee lunge, cutting bit biting cleanly into front trunk bark (x ≈ 0.85)
// - WINDUP_POSE (u = 1): deep rear-foot coil, axe drawn high & wide behind left shoulder
const HIT_POSE: ChopPoseParams = {
  rootX: -0.08,
  rootY: -0.14,
  torsoYaw: deg(-20),
  torsoPitch: deg(-13),
  torsoRoll: deg(6),
  shaftPitch: deg(-10),
  shaftYaw: deg(24),
  bladeRoll: deg(43),
  gripX: 0.325,
  gripY: 0.75,
  gripZ: -0.01,
}

const WINDUP_POSE: ChopPoseParams = {
  rootX: -0.19,
  rootY: -0.05,
  torsoYaw: deg(34),
  torsoPitch: deg(13),
  torsoRoll: deg(-10),
  shaftPitch: deg(38),
  shaftYaw: deg(90),
  bladeRoll: deg(48),
  gripX: 0.15,
  gripY: 0.99,
  gripZ: -0.25,
}

// Timing split across [0, 1]:
// - [0.48, 0.60] (strike): accelerating whip from full coil (u = 1) straight into trunk impact (u = 0)
// - [0.60, 1.00] U [0.00, 0.48] (single unbroken recovery -> wind-up): smooth quarter-sine from impact (u = 0)
//   to full coil (u = 1) with C∞ continuity across the 1.0 -> 0.0 loop seam and zero intermediate slowdowns
const STRIKE_START = 0.48
const STRIKE_END = 0.6
const STRIKE_SPAN = STRIKE_END - STRIKE_START
const RECOVERY_SPAN = 1 - STRIKE_SPAN

const evaluateSwingBlend = (progress: number): number => {
  if (progress >= STRIKE_START && progress <= STRIKE_END) {
    const p = (progress - STRIKE_START) / STRIKE_SPAN
    return 1 - p ** 2.2
  }
  const wrapped = progress > STRIKE_END ? progress - STRIKE_END : progress + (1 - STRIKE_END)
  const s = wrapped / RECOVERY_SPAN
  return Math.sin(s * (Math.PI * 0.5))
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/**
 * Two-handed diagonal-horizontal lumberjack felling chop (`SteveToolType.Axe`).
 * Uses a single continuous cyclic curve (crisp rebound -> unbroken wind-up -> explosive strike)
 * so consecutive swings loop smoothly with zero intermediate slowdowns.
 */
export const chopTreeClip = /* @__PURE__ */ defineAnimationClip<SteveBoneName>({
  blendInTicks: 4,
  ambientWeight: 0,
  evaluate(progress, pose) {
    const b = pose.bones
    const u = evaluateSwingBlend(progress)

    const rootX = lerp(HIT_POSE.rootX, WINDUP_POSE.rootX, u)
    const rootY = lerp(HIT_POSE.rootY, WINDUP_POSE.rootY, u)
    const torsoYaw = lerp(HIT_POSE.torsoYaw, WINDUP_POSE.torsoYaw, u)
    const torsoPitch = lerp(HIT_POSE.torsoPitch, WINDUP_POSE.torsoPitch, u)
    const torsoRoll = lerp(HIT_POSE.torsoRoll, WINDUP_POSE.torsoRoll, u)
    const shaftPitch = lerp(HIT_POSE.shaftPitch, WINDUP_POSE.shaftPitch, u)
    const shaftYaw = lerp(HIT_POSE.shaftYaw, WINDUP_POSE.shaftYaw, u)
    const bladeRoll = lerp(HIT_POSE.bladeRoll, WINDUP_POSE.bladeRoll, u)

    pose.localRootOffset[0] = rootX
    pose.localRootOffset[1] = rootY
    pose.localRootOffset[2] = 0

    // 1. Wide staggered 3/4 legs locked cleanly to fixed ground anchors (0 foot slide)
    const hipY = STEVE_HIP_Y + rootY
    solveStanceLeg(b.LeftThigh, b.LeftShin, [rootX, hipY, -STEVE_LEG_OFFSET_Z], LEFT_FOOT)
    solveStanceLeg(b.RightThigh, b.RightShin, [rootX, hipY, STEVE_LEG_OFFSET_Z], RIGHT_FOOT)

    // 2. Coiling torso + counter-turned head keeping gaze locked straight on the tree trunk
    b.Torso.yaw = torsoYaw
    b.Torso.pitch = torsoPitch
    b.Torso.roll = torsoRoll
    b.Head.yaw = -torsoYaw * 0.85
    b.Head.pitch = -torsoPitch * 0.55 - deg(4)
    b.Head.roll = -torsoRoll * 0.5

    const rTorsoWorld = mat3FromEuler(torsoPitch, torsoYaw, torsoRoll)
    const torsoRight: Vec3 = [rTorsoWorld[6], rTorsoWorld[7], rTorsoWorld[8]]
    const hipWorld: Vec3 = [rootX, hipY, 0]
    const rightShoulderWorld = addScaledVec3(
      hipWorld,
      mulMat3Vec3(rTorsoWorld, [0, SHOULDER_REL_Y, STEVE_ARM_OFFSET_Z]),
    )
    const leftShoulderWorld = addScaledVec3(
      hipWorld,
      mulMat3Vec3(rTorsoWorld, [0, SHOULDER_REL_Y, -STEVE_ARM_OFFSET_Z]),
    )

    // 3. Diagonal-chopping axe basis (col0 = haft to head, col1 = cutting bit leading swing, col2 = cheek normal)
    const cosSp = Math.cos(shaftPitch)
    const dirShaft: Vec3 = [cosSp * Math.cos(shaftYaw), Math.sin(shaftPitch), -cosSp * Math.sin(shaftYaw)]
    const sideRight = normalizeVec3(crossVec3(dirShaft, [0, 1, 0]))
    const perpUp = normalizeVec3(crossVec3(sideRight, dirShaft))
    const cosBr = Math.cos(bladeRoll)
    const sinBr = Math.sin(bladeRoll)
    const bladeForward: Vec3 = [
      cosBr * sideRight[0] - sinBr * perpUp[0],
      cosBr * sideRight[1] - sinBr * perpUp[1],
      cosBr * sideRight[2] - sinBr * perpUp[2],
    ]
    const bladeSide = normalizeVec3(crossVec3(dirShaft, bladeForward))
    const rAxeWorld = mat3FromColumns(dirShaft, bladeForward, bladeSide)

    // 4. Right (anchor) arm gripping near pommel at x = 0: project ideal elbow onto exact upper-arm reach sphere
    const rRightForeWorld = mulMat3(rAxeWorld, AXE_RIGHT_FOREARM_IN_TOOL)
    const rightForeUp: Vec3 = [rRightForeWorld[3], rRightForeWorld[4], rRightForeWorld[5]]
    const desiredGrip: Vec3 = [
      lerp(HIT_POSE.gripX, WINDUP_POSE.gripX, u),
      lerp(HIT_POSE.gripY, WINDUP_POSE.gripY, u),
      lerp(HIT_POSE.gripZ, WINDUP_POSE.gripZ, u),
    ]
    const idealElbow = addScaledVec3(desiredGrip, rightForeUp, STEVE_FOREARM_LENGTH)
    const rightUpperDown = normalizeVec3(addScaledVec3(idealElbow, rightShoulderWorld, -1))
    const rRightUpperWorld = buildLimbBasis(rightUpperDown, torsoRight)

    assignBoneAngles(b.RightUpperArm, mat3ToEuler(mulTransposeMat3(rTorsoWorld, rRightUpperWorld)))
    assignBoneAngles(b.RightForearm, mat3ToEuler(mulTransposeMat3(rRightUpperWorld, rRightForeWorld)))

    const rightElbowWorld = addScaledVec3(rightShoulderWorld, rightUpperDown, STEVE_UPPER_ARM_LENGTH)
    const rightPalmWorld = addScaledVec3(rightElbowWorld, rightForeUp, -STEVE_FOREARM_LENGTH)

    // 5. Left (guide) arm: 2-bone analytical IK welded higher up the haft at x = AXE_LEFT_HAND_OFFSET_X
    solveTwoBoneLimbWorld({
      upperBone: b.LeftUpperArm,
      lowerBone: b.LeftForearm,
      parentWorldRot: rTorsoWorld,
      originWorld: leftShoulderWorld,
      targetWorld: addScaledVec3(rightPalmWorld, dirShaft, AXE_LEFT_HAND_OFFSET_X),
      upperLen: STEVE_UPPER_ARM_LENGTH,
      lowerLen: STEVE_FOREARM_LENGTH,
      poleWorld: LEFT_ELBOW_POLE,
      upperSideRef: torsoRight,
      lowerForwardHint: dirShaft,
    })
  },
})
