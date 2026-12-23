import { createNewBuffer } from '../../shared-memory'
import { DrawPhase } from './draw-phase'
import { createFramesMeterBuffer, FRAMES_COUNT_RENDERING, FramesMeter } from './frames-meter'
import TimeMeter, { createTimeMeterBuffer } from './time-meter'

const RENDERER_NAME_BUFFER_BYTES = 256

export const enum RenderCounterField {
  VisibleChunksCount,
  VisibleChunksNearCount,
  VisibleChunksMidCount,
  VisibleChunksFarCount,
  SIZE,
}

export interface SharedRenderStats {
  rendererNameBuffer: SharedArrayBuffer
  countersBuffer: SharedArrayBuffer
  drawTimesBuffer: SharedArrayBuffer
  framesBuffer: SharedArrayBuffer
}

export const createRenderDebugStats = () => {
  const rendererNameBuffer = createNewBuffer(RENDERER_NAME_BUFFER_BYTES)
  const rendererNameBytes = new Uint8Array(rendererNameBuffer)
  const countersBuffer = createNewBuffer(RenderCounterField.SIZE * Int32Array.BYTES_PER_ELEMENT)
  const drawTimesBuffer = createTimeMeterBuffer(DrawPhase.SIZE)
  const framesBuffer = createFramesMeterBuffer(FRAMES_COUNT_RENDERING)

  return {
    rendererNameBytes,
    counters: new Int32Array(countersBuffer),
    drawTimes: new Float32Array(drawTimesBuffer),
    frameSamples: new Float32Array(framesBuffer),
    readRendererName(): string {
      const length = rendererNameBytes[0]!
      if (length === 0) return '?'
      let result = ''
      for (let i = 0; i < length; ++i) {
        result += String.fromCharCode(rendererNameBytes[i + 1]!)
      }
      return result
    },
    pass(): SharedRenderStats {
      return { rendererNameBuffer, countersBuffer, drawTimesBuffer, framesBuffer }
    },
  }
}

export type RenderDebugStats = ReturnType<typeof createRenderDebugStats>

export class RenderDebugDataCollector {
  private readonly rendererNameBytes: Uint8Array
  private readonly counters: Int32Array
  public readonly frames: FramesMeter
  public readonly timeMeter: TimeMeter<DrawPhase>

  public constructor(shared: SharedRenderStats) {
    this.rendererNameBytes = new Uint8Array(shared.rendererNameBuffer)
    this.counters = new Int32Array(shared.countersBuffer)
    this.frames = new FramesMeter(FRAMES_COUNT_RENDERING, shared.framesBuffer)
    this.timeMeter = new TimeMeter<DrawPhase>(DrawPhase.SIZE, shared.drawTimesBuffer)
  }

  public setRendererName(name: string): void {
    const text = name || '?'
    const length = Math.min(RENDERER_NAME_BUFFER_BYTES - 1, text['length'])
    for (let i = 0; i < length; ++i) {
      const code = text.charCodeAt(i)
      this.rendererNameBytes[i + 1] = code >= 32 && code <= 126 ? code : 63
    }
    this.rendererNameBytes[0] = length
  }

  public setVisibleChunkCounts(total: number, near: number, mid: number, far: number): void {
    this.counters[RenderCounterField.VisibleChunksCount] = total | 0
    this.counters[RenderCounterField.VisibleChunksNearCount] = near | 0
    this.counters[RenderCounterField.VisibleChunksMidCount] = mid | 0
    this.counters[RenderCounterField.VisibleChunksFarCount] = far | 0
  }
}
