import { registerClipRecord } from '@3d/skeletal/pose-atlas'
import {
  getSteveAnimationDuration,
  isSteveAnimationLooping,
  SteveAnimationId,
} from '@game/entities/stores/steve-animation-id'
import { steveSkeleton } from '../mesh'
import { carryOneHandClips, carryShoulderClips, carryTwoHandsClips } from './carry'
import { chopTreeClip } from './chop-tree'
import { crushStoneClip } from './crush-stone'
import { digClayClip } from './dig-clay'
import { idleClip } from './idle'
import { reachDownClip } from './reach-down'
import { walkClip, walkDownClip, walkUpClip } from './walk'
import { wavingHandLeftClip, wavingHandRightClip } from './waving-hand'

export const stevePoseAtlasAllocation = registerClipRecord(
  steveSkeleton,
  SteveAnimationId.SIZE,
  {
    [SteveAnimationId.Idle]: idleClip,
    [SteveAnimationId.Walk]: walkClip,
    [SteveAnimationId.WalkUp]: walkUpClip,
    [SteveAnimationId.WalkDown]: walkDownClip,
    [SteveAnimationId.WavingHandRight]: wavingHandRightClip,
    [SteveAnimationId.WavingHandLeft]: wavingHandLeftClip,
    [SteveAnimationId.CarryOneHandIdle]: carryOneHandClips.idle,
    [SteveAnimationId.CarryOneHandWalk]: carryOneHandClips.walk,
    [SteveAnimationId.CarryOneHandWalkUp]: carryOneHandClips.walkUp,
    [SteveAnimationId.CarryOneHandWalkDown]: carryOneHandClips.walkDown,
    [SteveAnimationId.CarryTwoHandsIdle]: carryTwoHandsClips.idle,
    [SteveAnimationId.CarryTwoHandsWalk]: carryTwoHandsClips.walk,
    [SteveAnimationId.CarryTwoHandsWalkUp]: carryTwoHandsClips.walkUp,
    [SteveAnimationId.CarryTwoHandsWalkDown]: carryTwoHandsClips.walkDown,
    [SteveAnimationId.CarryShoulderIdle]: carryShoulderClips.idle,
    [SteveAnimationId.CarryShoulderWalk]: carryShoulderClips.walk,
    [SteveAnimationId.CarryShoulderWalkUp]: carryShoulderClips.walkUp,
    [SteveAnimationId.CarryShoulderWalkDown]: carryShoulderClips.walkDown,
    [SteveAnimationId.ReachDown]: reachDownClip,
    [SteveAnimationId.CrushStone]: crushStoneClip,
    [SteveAnimationId.DigClay]: digClayClip,
    [SteveAnimationId.ChopTree]: chopTreeClip,
  },
  getSteveAnimationDuration,
  isSteveAnimationLooping,
)
