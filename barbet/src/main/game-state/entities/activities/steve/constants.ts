export const IDLE_ACTION_INTERVAL_MIN = 25
export const IDLE_ACTION_INTERVAL_MAX = 95
export const IDLE_GLANCE_RETURN_CENTER_CHANCE = 30
export const WALK_STEPS_MIN = 1
export const WALK_STEPS_MAX = 5
export const GATHERER_SEARCH_RADIUS = 24
export const WORK_CENTER_DROP_RADIUS = 12
export const GATHERER_IDLE_RETRY_TICKS = 60
/** 1-in-N chance per pickaxe swing (`nextInt(N) === 0`) to crack loose one Stone item. */
export const STONE_CRUSH_EXTRACT_CHANCE_DENOMINATOR = 5
/** 1-in-N chance per shovel scoop (`nextInt(N) === 0`) to dig loose one Clay item. */
export const CLAY_DIG_EXTRACT_CHANCE_DENOMINATOR = 4
/** Inclusive bounded random axe swings required to fell a mature tree. */
export const TREE_CHOP_MIN_SWINGS = 6
export const TREE_CHOP_MAX_SWINGS = 9
