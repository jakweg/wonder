import { SHOVEL_LEFT_HAND_OFFSET_X, SHOVEL_RIGHT_FOREARM_IN_TOOL } from '@3d/elements/steve-tools/models/shovel'
import { defineAnimationClip, deg, KeyframeEasing, sampleScalarTrack } from '@3d/skeletal/clip'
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
const LEFT_ELBOW_POLE: Vec3 = [-0.35, -0.25, -1.0]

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

// Fixed staggered right-handed 3/4 shoveling foot anchors (left foot leading, right foot braced behind, 0 slide)
const LEFT_FOOT = makeFootStance([0.12, 0, -0.13], -22)
const RIGHT_FOOT = makeFootStance([-0.11, 0, 0.14], -34)

interface DigClayKeyframe {
  readonly at: number
  readonly easing?: KeyframeEasing
  readonly rootX: number
  readonly rootY: number
  readonly torsoYaw: number
  readonly torsoPitch: number
  readonly shaftPitch: number
  readonly shaftYaw: number
  readonly gripX: number
  readonly gripY: number
  readonly gripZ: number
}

// Frame 0 and Frame 1 share the exact same braced 3/4 digging stance for seamless multi-dig loops.
// Stages: ready (0.00) -> cock (0.16) -> deep ground plunge (0.36) -> clay bite (0.48) -> low pry (0.68) -> recover (0.84) -> ready (1.00).
const DIG_KEYFRAMES: readonly DigClayKeyframe[] = [
  {
    at: 0.0,
    rootX: 0.01,
    rootY: -0.05,
    torsoYaw: deg(-25),
    torsoPitch: deg(-18),
    shaftPitch: deg(-47),
    shaftYaw: deg(34),
    gripX: 0.47,
    gripY: 0.88,
    gripZ: 0.16,
  },
  {
    at: 0.16,
    easing: KeyframeEasing.Smoothstep,
    rootX: -0.02,
    rootY: -0.04,
    torsoYaw: deg(-27),
    torsoPitch: deg(-14),
    shaftPitch: deg(-53),
    shaftYaw: deg(35),
    gripX: 0.46,
    gripY: 0.91,
    gripZ: 0.17,
  },
  {
    at: 0.36,
    easing: KeyframeEasing.EaseIn,
    rootX: 0.06,
    rootY: -0.14,
    torsoYaw: deg(-23),
    torsoPitch: deg(-33),
    shaftPitch: deg(-56),
    shaftYaw: deg(33),
    gripX: 0.47,
    gripY: 0.82,
    gripZ: 0.13,
  },
  {
    at: 0.48,
    easing: KeyframeEasing.Smoothstep,
    rootX: 0.07,
    rootY: -0.15,
    torsoYaw: deg(-22),
    torsoPitch: deg(-35),
    shaftPitch: deg(-52),
    shaftYaw: deg(32),
    gripX: 0.48,
    gripY: 0.81,
    gripZ: 0.13,
  },
  {
    at: 0.68,
    easing: KeyframeEasing.SineInOut,
    rootX: -0.02,
    rootY: -0.07,
    torsoYaw: deg(-28),
    torsoPitch: deg(-22),
    shaftPitch: deg(-33),
    shaftYaw: deg(34),
    gripX: 0.47,
    gripY: 0.82,
    gripZ: 0.16,
  },
  {
    at: 0.84,
    easing: KeyframeEasing.Smoothstep,
    rootX: -0.01,
    rootY: -0.05,
    torsoYaw: deg(-26),
    torsoPitch: deg(-19),
    shaftPitch: deg(-40),
    shaftYaw: deg(34),
    gripX: 0.47,
    gripY: 0.85,
    gripZ: 0.16,
  },
  {
    at: 1.0,
    easing: KeyframeEasing.Smoothstep,
    rootX: 0.01,
    rootY: -0.05,
    torsoYaw: deg(-25),
    torsoPitch: deg(-18),
    shaftPitch: deg(-47),
    shaftYaw: deg(34),
    gripX: 0.47,
    gripY: 0.88,
    gripZ: 0.16,
  },
]

/**
 * Grounded, rotated 3/4 right-handed shovel dig for extracting riverside clay (`FoliageType.Clay`).
 * Steve braces in a staggered sideways stance (zero foot slide), grips the stick with staggered hands
 * (right hand high on the D-handle, left hand low on the wooden shaft), stabs steeply down into the
 * clay/ground, and prys clay loose low in the deposit.
 */
export const digClayClip = /* @__PURE__ */ defineAnimationClip<SteveBoneName>({
  blendInTicks: 4,
  ambientWeight: 0,
  evaluate(progress, pose) {
    const b = pose.bones
    const s = (pick: (k: DigClayKeyframe) => number): number => sampleScalarTrack(DIG_KEYFRAMES, progress, pick)

    const rootX = s(k => k.rootX)
    const rootY = s(k => k.rootY)
    const torsoYaw = s(k => k.torsoYaw)
    const torsoPitch = s(k => k.torsoPitch)
    const shaftPitch = s(k => k.shaftPitch)
    const shaftYaw = s(k => k.shaftYaw)

    pose.localRootOffset[0] = rootX
    pose.localRootOffset[1] = rootY
    pose.localRootOffset[2] = 0

    // 1. Staggered 3/4 legs locked cleanly to fixed ground anchors (0 foot slide)
    const hipY = STEVE_HIP_Y + rootY
    solveTwoBoneLimbWorld({
      upperBone: b.LeftThigh,
      lowerBone: b.LeftShin,
      parentWorldRot: IDENTITY_MAT3,
      originWorld: [rootX, hipY, -STEVE_LEG_OFFSET_Z],
      targetWorld: LEFT_FOOT.anchor,
      upperLen: STEVE_LEG_SEGMENT_LENGTH,
      lowerLen: STEVE_LEG_SEGMENT_LENGTH,
      poleWorld: LEFT_FOOT.kneePole,
      upperSideRef: LEFT_FOOT.side,
      lowerForwardHint: LEFT_FOOT.forward,
    })
    solveTwoBoneLimbWorld({
      upperBone: b.RightThigh,
      lowerBone: b.RightShin,
      parentWorldRot: IDENTITY_MAT3,
      originWorld: [rootX, hipY, STEVE_LEG_OFFSET_Z],
      targetWorld: RIGHT_FOOT.anchor,
      upperLen: STEVE_LEG_SEGMENT_LENGTH,
      lowerLen: STEVE_LEG_SEGMENT_LENGTH,
      poleWorld: RIGHT_FOOT.kneePole,
      upperSideRef: RIGHT_FOOT.side,
      lowerForwardHint: RIGHT_FOOT.forward,
    })

    // 2. Rotated 3/4 torso + counter-turned head keeping gaze locked down on the clay blade
    b.Torso.yaw = torsoYaw
    b.Torso.pitch = torsoPitch
    b.Torso.roll = 0
    b.Head.yaw = -torsoYaw * 0.85
    b.Head.pitch = -torsoPitch * 0.45 - deg(12)
    b.Head.roll = 0

    const rTorsoWorld = mat3FromEuler(torsoPitch, torsoYaw, 0)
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

    // 3. Level-blade shovel frame (col0 = shaft toward blade, col1 = concave scoop up, col2 = blade right)
    const cosSp = Math.cos(shaftPitch)
    const dirShaft: Vec3 = [cosSp * Math.cos(shaftYaw), Math.sin(shaftPitch), -cosSp * Math.sin(shaftYaw)]
    const bladeRight = normalizeVec3(crossVec3(dirShaft, [0, 1, 0]))
    const rShovelWorld = mat3FromColumns(dirShaft, normalizeVec3(crossVec3(bladeRight, dirShaft)), bladeRight)

    // 4. Right (higher/drive) arm gripping the top D-handle: project ideal elbow onto exact upper-arm reach sphere
    const rRightForeWorld = mulMat3(rShovelWorld, SHOVEL_RIGHT_FOREARM_IN_TOOL)
    const rightForeUp: Vec3 = [rRightForeWorld[3], rRightForeWorld[4], rRightForeWorld[5]]
    const desiredGrip: Vec3 = [s(k => k.gripX), s(k => k.gripY), s(k => k.gripZ)]
    const idealElbow = addScaledVec3(desiredGrip, rightForeUp, STEVE_FOREARM_LENGTH)
    const rightUpperDown = normalizeVec3(addScaledVec3(idealElbow, rightShoulderWorld, -1))
    const rRightUpperWorld = buildLimbBasis(rightUpperDown, torsoRight)

    assignBoneAngles(b.RightUpperArm, mat3ToEuler(mulTransposeMat3(rTorsoWorld, rRightUpperWorld)))
    assignBoneAngles(b.RightForearm, mat3ToEuler(mulTransposeMat3(rRightUpperWorld, rRightForeWorld)))

    const rightElbowWorld = addScaledVec3(rightShoulderWorld, rightUpperDown, STEVE_UPPER_ARM_LENGTH)
    const rightPalmWorld = addScaledVec3(rightElbowWorld, rightForeUp, -STEVE_FOREARM_LENGTH)

    // 5. Left (lower/fulcrum) arm: 2-bone analytical IK welded down on the wooden shaft at x = +0.23
    solveTwoBoneLimbWorld({
      upperBone: b.LeftUpperArm,
      lowerBone: b.LeftForearm,
      parentWorldRot: rTorsoWorld,
      originWorld: leftShoulderWorld,
      targetWorld: addScaledVec3(rightPalmWorld, dirShaft, SHOVEL_LEFT_HAND_OFFSET_X),
      upperLen: STEVE_UPPER_ARM_LENGTH,
      lowerLen: STEVE_FOREARM_LENGTH,
      poleWorld: LEFT_ELBOW_POLE,
      upperSideRef: torsoRight,
      lowerForwardHint: dirShaft,
    })
  },
})
