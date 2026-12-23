import { Camera } from '@3d/camera'
import ChunkVisibilityIndex from '@3d/chunk-visibility'
import { GlobalRenderFlag } from '@3d/common-shader'
import { createElements } from '@3d/elements'
import { makeShaderGlobals, ShaderGlobals } from '@3d/global-gpu-resources'
import RenderHelperWorkScheduler, { newHelperScheduler } from '@3d/pipeline/work-scheduler'
import { newAnimationFrameCaller, newContextWrapper, newFramesLimiter } from '@3d/pipeline/wrappers'
import { createWorldTerrainSnapshot, WorldTerrainSnapshot } from '@3d/world-terrain-snapshot'
import { createGameStateForRenderer, GameState } from '@game'
import { PASS } from '@game/game-state-piece'
import { createStateUpdaterControllerFromReceived, STANDARD_GAME_TICK_RATE } from '@game/state-updater'
import { gameMutexFrom, isInWorker } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { DrawPhase } from '@utils/worker/debug-stats/draw-phase'
import { RenderDebugDataCollector, SharedRenderStats } from '@utils/worker/debug-stats/render'
import { UICanvas } from 'src/main/ui/canvas-background'

export type RenderingSessionStartArgs = {
  passedMutex: Parameters<typeof gameMutexFrom>[0]
  passedGame: unknown
  updater: unknown
  cameraBuffer: SharedArrayBuffer
  canvas: UICanvas
  sharedStats: SharedRenderStats
}

interface NewRenderingPipeline {
  readonly gl: WebGL2RenderingContext
  readonly visibility: ChunkVisibilityIndex
  readonly terrainSnapshot: WorldTerrainSnapshot
}

interface NewRenderingPipelineElement {
  /** Called inside `GameMutex` only when a new simulation tick is synced from `game` state. */
  updateWorldSync(): void
  uploadToGpu(): void
  draw(): void
}

interface NewRenderingPipelineElementCreatorArgs {
  pipeline: NewRenderingPipeline
  game: GameState
  globals: ShaderGlobals
  scheduler: RenderHelperWorkScheduler
}

export type NewRenderingPipelineElementCreator = (
  args: NewRenderingPipelineElementCreatorArgs,
) => NewRenderingPipelineElement

export const createRenderingSession = async (args: RenderingSessionStartArgs) => {
  const stats = new RenderDebugDataCollector(args.sharedStats)
  const cancelShowInfoObserve = CONFIG.observe('debug/show-info', show => stats.timeMeter.setEnabled(show))
  const cancelShowGraphsObserve = CONFIG.observe('debug/show-graphs', show => stats.frames.setEnabled(show))
  const mutex = gameMutexFrom(args.passedMutex)
  const decodedGame = createGameStateForRenderer(args.passedGame)
  const worldSizeLevel = decodedGame.world.sizeLevel
  const decodedUpdater = createStateUpdaterControllerFromReceived(args.updater)
  const gameTickEstimation = () => decodedUpdater.estimateCurrentGameTickTime()
  const scheduler = await newHelperScheduler(mutex)
  const visibility = ChunkVisibilityIndex.create(worldSizeLevel)
  let forceWorldSync = false
  const cancelDisableCullingObserve = CONFIG.observe('debug/disable-culling', disabled => {
    visibility.setCullingDisabled(disabled)
    forceWorldSync = true
  })
  const cancelLodOverrideObserve = CONFIG.observe('debug/lod-override', override => {
    visibility.setLodOverride(override)
    forceWorldSync = true
  })
  let renderFlags = 0
  const cancelFoliageVariationsObserve = CONFIG.observe('debug/foliage-variations', enabled => {
    renderFlags = enabled
      ? renderFlags | GlobalRenderFlag.FoliageVariations
      : renderFlags & ~GlobalRenderFlag.FoliageVariations
  })
  const cancelShowTileBordersObserve = CONFIG.observe('rendering/show-tile-borders', enabled => {
    renderFlags = enabled
      ? renderFlags | GlobalRenderFlag.ShowTileBorders
      : renderFlags & ~GlobalRenderFlag.ShowTileBorders
  })
  const cancelAmbientOcclusionObserve = CONFIG.observe('rendering/ambient-occlusion', enabled => {
    renderFlags = enabled
      ? renderFlags | GlobalRenderFlag.AmbientOcclusion
      : renderFlags & ~GlobalRenderFlag.AmbientOcclusion
  })
  const terrainSnapshot = createWorldTerrainSnapshot(worldSizeLevel)
  const camera = Camera.newUsingBuffer(args.cameraBuffer)
  const context = await newContextWrapper(args.canvas, camera)
  const globals = makeShaderGlobals(context.rawContext)

  let requestedPositionRead: { x: number; y: number; resolve: (value: number) => void } | null = null

  stats.setRendererName(context.getRendererName())
  scheduler.setWorld(decodedGame.world[PASS]())

  const pipeline: NewRenderingPipeline = {
    gl: context.rawContext,
    visibility,
    terrainSnapshot,
  }

  const pipelineElements: NewRenderingPipelineElement[] = createElements({
    pipeline,
    game: decodedGame,
    globals,
    scheduler,
  })

  const drawScene = () => {
    for (const e of pipelineElements) e.draw()
  }

  let lastTrueRenderedTick = -1
  let consecutiveMutexTimeouts = 0

  const performRender = async (elapsedSeconds: number, secondsSinceFirstRender: number) => {
    stats.frames.frameStarted()
    stats.timeMeter.beginSession(DrawPhase.LockMutex)

    let gameTickValue = gameTickEstimation()
    const intEstimation = Math.floor(gameTickValue)
    let shouldSyncWorld = false

    if (forceWorldSync || intEstimation > lastTrueRenderedTick) {
      const timeoutMs = consecutiveMutexTimeouts ** 2 * 2 + 1 // keep at least 1ms timeout for acquire
      const acquired = isInWorker ? mutex.tryEnterForRender(timeoutMs) : await mutex.tryEnterForRenderAsync(timeoutMs)
      gameTickValue = gameTickEstimation()

      if (acquired) {
        consecutiveMutexTimeouts = 0
        const currentTick = decodedGame.currentTick
        if (forceWorldSync || currentTick !== lastTrueRenderedTick) {
          forceWorldSync = false
          lastTrueRenderedTick = currentTick
          shouldSyncWorld = true
        } else {
          // TODO: collect late-timer event count in render debug stats
          // Late timer: estimation crossed into the next tick before update-worker committed it.
          // Release mutex immediately so update-worker can acquire it ASAP, and fall back to an extrapolated frame.
          mutex.exitRender()
        }
      } else {
        // TODO: collect consecutiveMutexTimeouts / extrapolated frame count in render debug stats
        consecutiveMutexTimeouts++
      }
    }

    stats.timeMeter.nowStart(DrawPhase.CameraCull)
    const terrainHeight = CONFIG.get('rendering/terrain-height')
    try {
      if (shouldSyncWorld) {
        terrainSnapshot.syncFromGameWithMutexHeld(decodedGame)
      }

      context.updateCamera(elapsedSeconds, terrainSnapshot, terrainHeight)
      context.syncCameraAspectRatio()
      camera.updateMatrix()
      const visibleChunks = visibility.update(
        camera.combinedMatrix,
        camera.eye,
        terrainSnapshot.chunkMaxHeight,
        terrainHeight,
      )
      stats.setVisibleChunkCounts(
        visibleChunks,
        visibility.getNearChunkIds().length,
        visibility.getMidChunkIds().length,
        visibility.getFarChunkIds().length,
      )

      stats.timeMeter.nowStart(DrawPhase.WorldSync)
      if (shouldSyncWorld) {
        for (const e of pipelineElements) e.updateWorldSync()
      }
    } finally {
      if (shouldSyncWorld) {
        mutex.exitRender()
      }
    }

    stats.timeMeter.nowStart(DrawPhase.GpuUpload)

    globals.update(
      camera,
      secondsSinceFirstRender,
      gameTickValue / STANDARD_GAME_TICK_RATE,
      gameTickValue,
      terrainHeight,
      worldSizeLevel,
      renderFlags,
    )

    for (const e of pipelineElements) e.uploadToGpu()

    stats.timeMeter.nowStart(DrawPhase.DrawScene)
    context.prepareForDraw()
    drawScene()

    stats.timeMeter.nowStart(DrawPhase.Finalize)
    context.finalizeDisplay(drawScene, requestedPositionRead)

    stats.timeMeter.endSession()
    stats.frames.frameEnded()
  }

  const limiter = newFramesLimiter(args.canvas.frontendVariables)
  const caller = newAnimationFrameCaller(dt => limiter.shouldRender(dt), performRender)

  caller?.start()

  return {
    stats,
    terminate() {
      cancelShowInfoObserve()
      cancelShowGraphsObserve()
      cancelDisableCullingObserve()
      cancelLodOverrideObserve()
      cancelFoliageVariationsObserve()
      cancelShowTileBordersObserve()
      cancelAmbientOcclusionObserve()
      caller.stop()
      limiter.cleanUp()
      scheduler.terminate()
      globals.cleanUp()
      requestedPositionRead?.resolve(0)
    },
    requestPositionalRead(x: number, y: number): Promise<number> {
      // resolve old prommise if exists with NO_VALUE
      requestedPositionRead?.resolve?.(0)
      return new Promise(resolve => {
        const self = (requestedPositionRead = {
          x,
          y,
          resolve: value => {
            if (requestedPositionRead === self) requestedPositionRead = null
            resolve(value)
          },
        })
      })
    },
  }
}
