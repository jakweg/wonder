import { AnimationClipSpec, defineAnimationClip, deg, SampledClipPose } from '@3d/skeletal/clip'
import { SteveBoneName } from '../mesh'
import { idleClip } from './idle'
import { walkClip, walkDownClip, walkUpClip } from './walk'

type CarryPoseApplier = (pose: SampledClipPose<SteveBoneName>, strideSwing: number) => void

const composeCarryClip = (
  baseClip: AnimationClipSpec<SteveBoneName>,
  ambientWeight: number,
  applyPose: CarryPoseApplier,
): AnimationClipSpec<SteveBoneName> => {
  const isWalking = baseClip.stepMovement === true
  return defineAnimationClip<SteveBoneName>({
    blendInTicks: isWalking ? 4 : 6,
    stepMovement: isWalking,
    ambientWeight,
    evaluate(progress, pose) {
      baseClip.evaluate?.(progress, pose)
      applyPose(pose, isWalking ? Math.sin(progress * Math.PI * 2) : 0)
    },
  })
}

const createCarryLocomotionSet = (
  idleAmbientWeight: number,
  walkAmbientWeight: number,
  applyPose: CarryPoseApplier,
) => ({
  idle: composeCarryClip(idleClip, idleAmbientWeight, applyPose),
  walk: composeCarryClip(walkClip, walkAmbientWeight, applyPose),
  walkUp: composeCarryClip(walkUpClip, walkAmbientWeight, applyPose),
  walkDown: composeCarryClip(walkDownClip, walkAmbientWeight, applyPose),
})

// Right hand holds item forward at waist height; left arm stays free to swing with locomotion.
const applyOneHandPose: CarryPoseApplier = (pose, strideSwing) => {
  const { RightUpperArm, RightForearm } = pose.bones
  RightUpperArm.pitch = deg(20) + strideSwing * deg(4)
  RightUpperArm.yaw = deg(4)
  RightUpperArm.roll = deg(-4)
  RightForearm.pitch = deg(42) + Math.abs(strideSwing) * deg(3)
  RightForearm.yaw = deg(4)
}

// Both arms reach forward to cradle heavy items centered at TwoHands anchor (+7.4, 16.0, 0) px.
const applyTwoHandsPose: CarryPoseApplier = (pose, strideSwing) => {
  const bob = Math.abs(strideSwing)
  const { Torso, Head, LeftUpperArm, LeftForearm, RightUpperArm, RightForearm } = pose.bones

  Torso.pitch += deg(4)
  Head.pitch -= deg(3)

  LeftUpperArm.pitch = RightUpperArm.pitch = deg(34) - bob * deg(2)
  LeftUpperArm.yaw = -(RightUpperArm.yaw = deg(14))
  LeftUpperArm.roll = -(RightUpperArm.roll = deg(6))
  LeftForearm.pitch = RightForearm.pitch = deg(26) + bob * deg(3)
  LeftForearm.yaw = -(RightForearm.yaw = deg(12))

  if (pose.localRootOffset[1] > 0) {
    pose.localRootOffset[1] *= 0.85
  }
}

// Right arm raises to steady a timber log resting atop the right shoulder (anchor 0, 24.0, +7.4 px);
// torso leans slightly left for counterbalance while the left arm swings freely.
const applyShoulderPose: CarryPoseApplier = (pose, strideSwing) => {
  const bob = Math.abs(strideSwing)
  const { Torso, Head, RightUpperArm, RightForearm } = pose.bones

  Torso.roll += deg(-3.5)
  Torso.pitch += deg(1.5)
  Head.roll += deg(3.0)
  Head.pitch -= deg(1.0)

  RightUpperArm.pitch = deg(50) + bob * deg(2)
  RightUpperArm.yaw = deg(-6)
  RightUpperArm.roll = deg(-20)
  RightForearm.pitch = deg(104) - bob * deg(2)
  RightForearm.roll = deg(6)
}

export const carryOneHandClips = /* @__PURE__ */ createCarryLocomotionSet(0.6, 0.15, applyOneHandPose)
export const carryTwoHandsClips = /* @__PURE__ */ createCarryLocomotionSet(0.25, 0.1, applyTwoHandsPose)
export const carryShoulderClips = /* @__PURE__ */ createCarryLocomotionSet(0.25, 0.1, applyShoulderPose)
