import { createNewBuffer } from '../../shared-memory'

export const FRAMES_COUNT_RENDERING = 240
export const FRAMES_COUNT_UPDATE = 180

export const createFramesMeterBuffer = (frameSamplesCount: number): SharedArrayBuffer =>
  createNewBuffer((frameSamplesCount * 2 + 1) * Float32Array.BYTES_PER_ELEMENT)

export class FramesMeter {
  private readonly frameSamples: Float32Array
  private enabled: boolean = false
  private frameActive: boolean = false
  private currentFrameSample: number = 0
  private frameStart: number = 0
  private previousFrameStart: number = 0
  private currentIntervalMs: number = 0

  public constructor(
    private readonly frameSamplesCount: number,
    buffer: SharedArrayBuffer = createFramesMeterBuffer(frameSamplesCount),
  ) {
    this.frameSamples = new Float32Array(buffer)
    this.frameSamples.fill(0)
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return
    this.enabled = enabled
    this.frameActive = false
    if (enabled) {
      this.frameSamples.fill(0)
      this.currentFrameSample = 0
      this.previousFrameStart = 0
    }
  }

  public frameStarted(): void {
    if (!this.enabled) {
      this.frameActive = false
      return
    }
    const now = performance['now']()
    this.currentIntervalMs = this.previousFrameStart > 0 ? now - this.previousFrameStart : 0
    this.previousFrameStart = now
    this.frameStart = now
    this.frameActive = true
  }

  public frameEnded(): void {
    if (!this.frameActive || !this.enabled) return
    this.frameActive = false
    const duration = performance['now']() - this.frameStart
    const base = this.currentFrameSample * 2 + 1
    this.frameSamples[base] = duration
    this.frameSamples[base + 1] = this.currentIntervalMs
    if (++this.currentFrameSample === this.frameSamplesCount) this.currentFrameSample = 0
    this.frameSamples[0] = this.currentFrameSample
  }
}
