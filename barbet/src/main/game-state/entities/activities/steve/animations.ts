import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { ItemCarryStyle } from '@game/items/carry-style'

export const selectSteveIdleAnimation = (carryStyle: ItemCarryStyle): SteveAnimationId => {
  switch (carryStyle) {
    case ItemCarryStyle.OneHand:
      return SteveAnimationId.CarryOneHandIdle
    case ItemCarryStyle.TwoHands:
      return SteveAnimationId.CarryTwoHandsIdle
    case ItemCarryStyle.Shoulder:
      return SteveAnimationId.CarryShoulderIdle
    default:
      return SteveAnimationId.Idle
  }
}

export const selectSteveWalkAnimation = (heightDelta: number, carryStyle: ItemCarryStyle): SteveAnimationId => {
  switch (carryStyle) {
    case ItemCarryStyle.OneHand:
      if (heightDelta > 0) return SteveAnimationId.CarryOneHandWalkUp
      if (heightDelta < 0) return SteveAnimationId.CarryOneHandWalkDown
      return SteveAnimationId.CarryOneHandWalk
    case ItemCarryStyle.TwoHands:
      if (heightDelta > 0) return SteveAnimationId.CarryTwoHandsWalkUp
      if (heightDelta < 0) return SteveAnimationId.CarryTwoHandsWalkDown
      return SteveAnimationId.CarryTwoHandsWalk
    case ItemCarryStyle.Shoulder:
      if (heightDelta > 0) return SteveAnimationId.CarryShoulderWalkUp
      if (heightDelta < 0) return SteveAnimationId.CarryShoulderWalkDown
      return SteveAnimationId.CarryShoulderWalk
    default:
      if (heightDelta > 0) return SteveAnimationId.WalkUp
      if (heightDelta < 0) return SteveAnimationId.WalkDown
      return SteveAnimationId.Walk
  }
}

export const isSteveIdleAnimation = (animationId: SteveAnimationId): boolean => {
  return (
    animationId === SteveAnimationId.Idle ||
    animationId === SteveAnimationId.CarryOneHandIdle ||
    animationId === SteveAnimationId.CarryTwoHandsIdle ||
    animationId === SteveAnimationId.CarryShoulderIdle
  )
}
