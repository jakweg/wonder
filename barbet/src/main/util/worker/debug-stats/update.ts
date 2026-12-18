import { createNewBuffer } from '../../shared-memory'
import { createFramesMeterBuffer, FRAMES_COUNT_UPDATE, FramesMeter } from './frames-meter'
import TimeMeter, { createTimeMeterBuffer } from './time-meter'
import { UpdatePhase } from './update-phase'

export const enum UpdateScalarField {
  GameLoadTimeMs,
  SIZE,
}

export interface SharedUpdateStats {
  scalarsBuffer: SharedArrayBuffer
  updateTimesBuffer: SharedArrayBuffer
  framesBuffer: SharedArrayBuffer
}

export const createUpdateDebugStats = () => {
  const scalarsBuffer = createNewBuffer(UpdateScalarField.SIZE * Float32Array.BYTES_PER_ELEMENT)
  const updateTimesBuffer = createTimeMeterBuffer(UpdatePhase.SIZE)
  const framesBuffer = createFramesMeterBuffer(FRAMES_COUNT_UPDATE)

  return {
    scalars: new Float32Array(scalarsBuffer),
    updateTimes: new Float32Array(updateTimesBuffer),
    frameSamples: new Float32Array(framesBuffer),
    pass(): SharedUpdateStats {
      return { scalarsBuffer, updateTimesBuffer, framesBuffer }
    },
  }
}

export type UpdateDebugStats = ReturnType<typeof createUpdateDebugStats>

export class UpdateDebugDataCollector {
  private readonly scalars: Float32Array
  public readonly frames: FramesMeter
  public readonly timeMeter: TimeMeter<UpdatePhase>

  public constructor(shared: SharedUpdateStats) {
    this.scalars = new Float32Array(shared.scalarsBuffer)
    this.frames = new FramesMeter(FRAMES_COUNT_UPDATE, shared.framesBuffer)
    this.timeMeter = new TimeMeter<UpdatePhase>(UpdatePhase.SIZE, shared.updateTimesBuffer)
  }

  public setLoadingGameTime(ms: number): void {
    this.scalars[UpdateScalarField.GameLoadTimeMs] = ms
  }

  public beginTick(): void {
    this.frames.frameStarted()
    this.timeMeter.beginSession(UpdatePhase.LockMutex)
  }

  public endTick(): void {
    this.timeMeter.endSession()
    this.frames.frameEnded()
  }
}
