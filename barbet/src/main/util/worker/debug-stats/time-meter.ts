import { createNewBuffer } from '../../shared-memory'
import { REQUESTED_MEASUREMENTS } from './requested-measurements'

const currentTime = () => performance['now']()

export const enum HeaderFields {
  SESSION_INDEX,
  SAMPLES_PER_SESSION,
  RATE_PER_SECOND,
  SIZE,
}

export const createTimeMeterBuffer = (count: number): SharedArrayBuffer =>
  createNewBuffer(Float32Array.BYTES_PER_ELEMENT * (count * 2 + HeaderFields.SIZE) * REQUESTED_MEASUREMENTS['length'])

abstract class TimeMeterGeneric<T extends number> {
  private lastReset: number = 0
  private isFirstWindow: boolean = true
  private usingShifted: boolean = true
  private measuredSamples: number = 0

  public constructor(
    private readonly count: T,
    private readonly durationMs: number,
    protected readonly measurements: Float32Array,
  ) {
    this.measurements.fill(0)
  }

  public resetPartial(): void {
    this.lastReset = 0
    this.isFirstWindow = true
    this.measuredSamples = 0
    const activeStart = HeaderFields.SIZE + (this.usingShifted ? this.count : 0)
    this.measurements.fill(0, activeStart, activeStart + this.count)
  }

  public submitTime(step: T, value: number): void {
    this.handleSubmitTime(value, step + (this.usingShifted ? this.count : 0) + HeaderFields.SIZE)
  }

  protected abstract handleSubmitTime(value: number, index: number): void

  public endSession(now: number): void {
    this.measuredSamples++
    if (this.lastReset === 0) {
      this.lastReset = now
      return
    }
    const elapsed = now - this.lastReset
    if (elapsed >= this.durationMs) {
      const completedIntervals = this.isFirstWindow ? this.measuredSamples - 1 : this.measuredSamples
      this.lastReset = now
      this.isFirstWindow = false
      this.usingShifted = !this.usingShifted
      const nextStart = HeaderFields.SIZE + (this.usingShifted ? this.count : 0)
      this.measurements.fill(0, nextStart, nextStart + this.count)
      this.measurements[HeaderFields.SAMPLES_PER_SESSION] = this.measuredSamples
      this.measurements[HeaderFields.RATE_PER_SECOND] = elapsed > 0 ? (completedIntervals * 1000) / elapsed : 0
      const nextSession = (this.measurements[HeaderFields.SESSION_INDEX]! + 1) | 0
      this.measurements[HeaderFields.SESSION_INDEX] = nextSession > 0xffff ? 2 : nextSession
      this.measuredSamples = 0
    }
  }
}

class TimeMeterSum<T extends number> extends TimeMeterGeneric<T> {
  protected handleSubmitTime(value: number, index: number): void {
    this.measurements[index]! += value
  }
}

class TimeMeterMax<T extends number> extends TimeMeterGeneric<T> {
  protected handleSubmitTime(value: number, index: number): void {
    if (this.measurements[index]! < value) this.measurements[index] = value
  }
}

export default class TimeMeter<T extends number> {
  private readonly measurements: TimeMeterGeneric<T>[] = []

  private enabled: boolean = false
  private sessionActive: boolean = false
  private currentStep: T = 0 as T
  private currentStepStart: number = 0

  public constructor(
    private readonly count: T,
    buffer: SharedArrayBuffer = createTimeMeterBuffer(count),
  ) {
    const blockElements = this.count * 2 + HeaderFields.SIZE
    const bytesOffset = blockElements * Float32Array.BYTES_PER_ELEMENT

    this.measurements = REQUESTED_MEASUREMENTS['map'](
      (m, i) =>
        new (m.isSum ? TimeMeterSum : TimeMeterMax)<T>(
          this.count,
          m.intervalMilliseconds,
          new Float32Array(buffer, bytesOffset * i, blockElements),
        ),
    )
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return
    this.enabled = enabled
    this.sessionActive = false
    if (enabled) {
      for (const m of this.measurements) m.resetPartial()
    }
  }

  public beginSession(firstStep: T): void {
    if (!this.enabled) {
      this.sessionActive = false
      return
    }
    this.currentStep = firstStep
    this.currentStepStart = currentTime()
    this.sessionActive = true
  }

  public nowStart(nextStep: T): void {
    if (!this.sessionActive || !this.enabled) return
    const now = currentTime()
    const duration = now - this.currentStepStart
    const currentStep = this.currentStep

    for (const m of this.measurements) m.submitTime(currentStep, duration)

    this.currentStep = nextStep
    this.currentStepStart = now
  }

  public endSession(): void {
    if (!this.sessionActive || !this.enabled) return
    this.nowStart(0 as T)
    this.sessionActive = false
    const now = currentTime()
    for (const m of this.measurements) m.endSession(now)
  }
}
