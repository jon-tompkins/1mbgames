import type { GameEvent } from './types'

export class Sfx {
  private ctx: AudioContext | null = null
  muted = false
  private gatlingAt = 0

  unlock() {
    if (this.muted) return
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  private ac(): AudioContext | null {
    if (this.muted) return null
    this.unlock()
    return this.ctx
  }

  private beep(freq: number, dur: number, type: OscillatorType, gain: number, slide?: number) {
    const ctx = this.ac()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slide && slide > 0) osc.frequency.exponentialRampToValueAtTime(Math.max(48, slide), t + dur)
    amp.gain.setValueAtTime(gain, t)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(amp)
    amp.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  private noise(dur: number, gain: number, freq: number) {
    const ctx = this.ac()
    if (!ctx) return
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = freq
    const amp = ctx.createGain()
    amp.gain.value = gain
    source.connect(filter)
    filter.connect(amp)
    amp.connect(ctx.destination)
    source.start()
  }

  ui() {
    this.beep(680, 0.04, 'square', 0.025)
  }

  consume(events: GameEvent[]) {
    for (const event of events) {
      if (event.t === 'shoot') {
        if (event.kind === 'gatling') {
          const now = performance.now()
          if (now - this.gatlingAt > 50) {
            this.gatlingAt = now
            this.beep(920, 0.025, 'square', 0.012)
          }
        } else if (event.kind === 'mortar') this.noise(0.16, 0.07, 380)
        else if (event.kind === 'frost') this.beep(880, 0.09, 'sine', 0.028, 1480)
        else if (event.kind === 'sniper') {
          this.noise(0.04, 0.05, 2200)
          this.beep(160, 0.09, 'triangle', 0.035)
        } else this.beep(540, 0.055, 'square', 0.028, 190)
      } else if (event.t === 'coin') this.beep(980, 0.05, 'square', 0.025, 1320)
      else if (event.t === 'leak') this.beep(98, 0.22, 'sawtooth', 0.035)
      else if (event.t === 'wave') {
        this.beep(523, 0.08, 'triangle', 0.03)
        this.beep(659, 0.1, 'triangle', 0.03)
        if (event.boss) this.beep(196, 0.2, 'sawtooth', 0.03)
      } else if (event.t === 'build' || event.t === 'upgrade') this.beep(420, 0.07, 'triangle', 0.035)
      else if (event.t === 'sell') this.beep(300, 0.06, 'triangle', 0.03)
      else if (event.t === 'ability') {
        if (event.kind === 'bomb') this.noise(0.22, 0.09, 280)
        else if (event.kind === 'glue') this.noise(0.1, 0.05, 900)
        else {
          this.beep(130, 0.1, 'sine', 0.045)
          this.beep(86, 0.16, 'sine', 0.04)
        }
      } else if (event.t === 'win') {
        for (const freq of [523, 659, 784, 1046]) this.beep(freq, 0.14, 'triangle', 0.035)
      } else if (event.t === 'lose') this.beep(330, 0.28, 'triangle', 0.04, 90)
    }
  }
}
