import { defineAnimationClip, deg, smoothstepScalar } from '@3d/skeletal/clip'
import { STEVE_PIXEL_SCALE, SteveBoneName } from '../mesh'

const MAX_THIGH_PITCH = deg(36)

/**
 * Crouching reach toward an adjacent ground tile (used before pickup snap and before place snap).
 * Keeps `thigh.pitch + shin.pitch == 0` with exact root compensation so shoe soles stay flat on y = 0.
 */
export const reachDownClip = /* @__PURE__ */ defineAnimationClip<SteveBoneName>({
  blendInTicks: 4,
  ambientWeight: 0.1,
  evaluate(progress, pose) {
    const t = smoothstepScalar(0, 0.85, progress)
    const thighPitch = t * MAX_THIGH_PITCH
    const b = pose.bones

    pose.localRootOffset[0] = -6 * Math.sin(thighPitch) * STEVE_PIXEL_SCALE
    pose.localRootOffset[1] = -6 * (1 - Math.cos(thighPitch)) * STEVE_PIXEL_SCALE

    b.LeftThigh.pitch = b.RightThigh.pitch = thighPitch
    b.LeftShin.pitch = b.RightShin.pitch = -thighPitch

    b.Torso.pitch = t * deg(-46)
    b.Head.pitch = t * deg(26)

    b.LeftUpperArm.pitch = b.RightUpperArm.pitch = t * deg(68)
    b.LeftUpperArm.yaw = -(b.RightUpperArm.yaw = t * deg(8))
    b.LeftUpperArm.roll = -(b.RightUpperArm.roll = t * deg(4))
    b.LeftForearm.pitch = b.RightForearm.pitch = t * deg(14)
    b.LeftForearm.yaw = -(b.RightForearm.yaw = t * deg(6))
  },
})
