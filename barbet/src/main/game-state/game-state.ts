import { createEntityActivitiesRunner } from '@game/entities/activities/runner'
import {
  createEntityStore,
  GeneralEntityStore,
  GeneralEntityStoreReadonly,
  INTERNAL_REMOVE_MARKED_ENTITIES,
} from '@game/entities/store'
import SeededRandom from '@seampan/seeded-random'
import { GameMutex, isInWorker } from '@utils/game-mutex'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { createNewBuffer } from '@utils/shared-memory'
import { UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import { DelayedComputer, deserializeDelayedComputer } from './delayed-computer'
import { GroundItemsIndex } from './ground-items-index'
import { execute, ScheduledAction } from './scheduled-actions'
import { ReceiveActionsQueue } from './scheduled-actions/queue'
import { SurfaceResourcesIndex } from './surface-resources/surface-resources-index'
import { TileMetaDataIndex } from './tile-meta-data-index'
import { World } from './world/world'
import { PASS, SERIALIZE } from './game-state-piece'

export interface GameState {
  readonly metaData: Int32Array
  readonly world: World
  readonly groundItems: GroundItemsIndex
  readonly entities: GeneralEntityStoreReadonly
  readonly tileMetaDataIndex: TileMetaDataIndex
  readonly surfaceResources: SurfaceResourcesIndex

  readonly currentTick: number
}

export const enum MetadataField {
  CurrentTick,
  LastWorldChange,
  LastBuildingsChange,
  SIZE,
}

export const createGameStateForRenderer = (object: any): GameState => {
  return {
    metaData: new Int32Array(object.metadata),
    world: World.fromReceived(object.world),
    groundItems: GroundItemsIndex.fromReceived(object.groundItems),
    entities: createEntityStore(true, { rendererReceived: object.entities }),
    tileMetaDataIndex: TileMetaDataIndex.fromReceived(object.tileMetaDataIndex),
    surfaceResources: SurfaceResourcesIndex.fromReceived(object.surfaceResources),

    get currentTick(): number {
      return this.metaData[MetadataField.CurrentTick]!
    },
  }
}

export class GameStateImplementation implements GameState {
  /** @deprecated remove it? it may be used in the future */
  public readonly actionsQueue: ReceiveActionsQueue = ReceiveActionsQueue.create()
  private readonly activitiesRunner = createEntityActivitiesRunner()
  private isRunningLogic: boolean = false

  private constructor(
    public readonly metaData: Int32Array,
    public readonly world: World,
    public readonly groundItems: GroundItemsIndex,
    public readonly entities: GeneralEntityStore,
    public readonly tileMetaDataIndex: TileMetaDataIndex,
    public readonly delayedComputer: DelayedComputer,
    public readonly surfaceResources: SurfaceResourcesIndex,
    public readonly seededRandom: SeededRandom,
    private readonly mutex: GameMutex,
  ) {}

  public get currentTick(): number {
    return this.metaData[MetadataField.CurrentTick]!
  }

  public static createNew(
    world: World,
    groundItems: GroundItemsIndex,
    entities: GeneralEntityStore,
    tileMetaDataIndex: TileMetaDataIndex,
    delayedComputer: DelayedComputer,
    surfaceResources: SurfaceResourcesIndex,
    seededRandom: SeededRandom,
    mutex: GameMutex,
  ): GameStateImplementation {
    return new GameStateImplementation(
      new Int32Array(createNewBuffer(MetadataField.SIZE * Int32Array.BYTES_PER_ELEMENT)),
      world,
      groundItems,
      entities,
      tileMetaDataIndex,
      delayedComputer,
      surfaceResources,
      seededRandom,
      mutex,
    )
  }

  public static deserialize(object: any, mutex: GameMutex): GameStateImplementation {
    const world = World.deserialize(object['world'])
    const tileMetaDataIndex = TileMetaDataIndex.deserialize(object['tileMetaDataIndex'], world.rawHeightData)
    return new GameStateImplementation(
      decodeArray(object['metadata'], true, Int32Array),
      world,
      GroundItemsIndex.deserialize(object['groundItems']),
      createEntityStore(false, { serializedState: object['entities'] }),
      tileMetaDataIndex,
      deserializeDelayedComputer(object['delayedComputer']),
      SurfaceResourcesIndex.deserialize(object['surfaceResources']),
      SeededRandom.fromSeed(object['random']),
      mutex,
    )
  }

  public passForRenderer(): unknown {
    return {
      metadata: this.metaData['buffer'],
      world: this.world[PASS](),
      groundItems: this.groundItems.pass(),
      entities: this.entities[PASS](),
      surfaceResources: this.surfaceResources.pass(),
      tileMetaDataIndex: this.tileMetaDataIndex.pass(),
    }
  }

  public serialize(): any {
    if (this.delayedComputer == null) throw new Error('Missing delayedComputer')
    return {
      'metadata': encodeArray(this.metaData),
      'world': this.world[SERIALIZE](),
      'groundItems': this.groundItems.serialize(),
      'entities': this.entities[SERIALIZE](),
      'surfaceResources': this.surfaceResources.serialize(),
      'tileMetaDataIndex': this.tileMetaDataIndex.serialize(),
      'delayedComputer': this.delayedComputer.serialize(),
      'random': this.seededRandom.getCurrentSeed(),
    }
  }

  public async advanceActivities(additionalActions: ScheduledAction[], stats: UpdateDebugDataCollector) {
    if (this.isRunningLogic) throw new Error()
    this.isRunningLogic = true
    stats.frames.frameStarted()

    stats.timeMeter.beginSession(UpdatePhase.LockMutex)
    if (isInWorker) this.mutex.enterForUpdate()
    else await this.mutex.enterForUpdateAsync()

    const currentTick = ++this.metaData[MetadataField.CurrentTick]! | 0

    stats.timeMeter.nowStart(UpdatePhase.ScheduledActions)
    for (const action of additionalActions) {
      execute(action, this)
    }

    stats.timeMeter.nowStart(UpdatePhase.EntityActivities)
    this.activitiesRunner.advanceActivities(this)

    stats.timeMeter.nowStart(UpdatePhase.ActionsQueue)
    this.actionsQueue.executeAllUntilEmpty(this)

    this.entities[INTERNAL_REMOVE_MARKED_ENTITIES]()

    this.mutex.exitUpdate()
    this.isRunningLogic = false

    stats.timeMeter.nowStart(UpdatePhase.DelayedComputer)
    this.delayedComputer.tick(this)

    stats.timeMeter.endSessionAndGetRawResults()
    stats.frames.frameEnded(0)
  }
}
