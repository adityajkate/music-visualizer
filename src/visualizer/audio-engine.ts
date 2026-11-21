export interface EnergyData {
  bass: number
  mid: number
  treble: number
  overall: number
}

export type SynthPreset = "synthwave" | "cyberpunk" | "ambient" | "arcade" | "custom"

export class AudioEngine {
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private gainNode: GainNode | null = null
  private isRunning = false
  private timerId: number | null = null
  private sourceNode: AudioBufferSourceNode | null = null
  private audioBuffer: AudioBuffer | null = null
  private freqData: Uint8Array<ArrayBuffer>
  private timeData: Uint8Array<ArrayBuffer>
  private preset: SynthPreset = "synthwave"
  private step = 0
  private isCustomAudio = false
  private syntheticPhase = 0

  constructor() {
    this.freqData = new Uint8Array(128)
    this.timeData = new Uint8Array(128)
    this.timeData.fill(128)
  }

  private initContext(): boolean {
    if (this.ctx) return true
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return false

    try {
      this.ctx = new AudioCtx()
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 256
      this.analyser.smoothingTimeConstant = 0.8
      this.gainNode = this.ctx.createGain()
      this.gainNode.gain.value = 0.7
      this.gainNode.connect(this.analyser)
      this.analyser.connect(this.ctx.destination)
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount)
      this.timeData = new Uint8Array(this.analyser.frequencyBinCount)
      return true
    } catch {
      return false
    }
  }

  public async start(): Promise<void> {
    this.isRunning = true
    const hasAudio = this.initContext()
    if (hasAudio && this.ctx && this.ctx.state === "suspended") {
      await this.ctx.resume()
    }

    if (this.isCustomAudio && this.audioBuffer) {
      this.playCustomBuffer()
      return
    }

    this.startSynthLoop()
  }

  public stop(): void {
    this.isRunning = false
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.stop()
        this.sourceNode.disconnect()
      } catch {
        /* audio source already disconnected */
      }
      this.sourceNode = null
    }
  }

  public setVolume(volume0to100: number): void {
    const val = Math.max(0, Math.min(100, volume0to100)) / 100
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(val, this.ctx.currentTime, 0.05)
    }
  }

  public setSmoothing(smoothing0to1: number): void {
    const val = Math.max(0, Math.min(0.99, smoothing0to1))
    if (this.analyser) {
      this.analyser.smoothingTimeConstant = val
    }
  }

  public setPreset(preset: SynthPreset): void {
    this.preset = preset
    if (preset === "custom") {
      if (this.audioBuffer) {
        this.isCustomAudio = true
        if (this.timerId !== null) {
          window.clearInterval(this.timerId)
          this.timerId = null
        }
        if (this.isRunning) {
          this.playCustomBuffer()
        }
      }
      return
    }

    this.isCustomAudio = false
    if (this.sourceNode) {
      try {
        this.sourceNode.stop()
      } catch {
        /* source already ended */
      }
      this.sourceNode = null
    }
    if (this.isRunning) {
      this.startSynthLoop()
    }
  }

  public async loadAudioFile(file: File): Promise<void> {
    if (!this.initContext() || !this.ctx) return
    const arrayBuffer = await file.arrayBuffer()
    this.audioBuffer = await this.ctx.decodeAudioData(arrayBuffer)
    this.isCustomAudio = true
    this.preset = "custom"

    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }

    if (this.isRunning) {
      this.playCustomBuffer()
    }
  }

  public hasCustomAudio(): boolean {
    return this.audioBuffer !== null
  }

  private playCustomBuffer(): void {
    if (!this.ctx || !this.audioBuffer || !this.gainNode) return
    if (this.sourceNode) {
      try {
        this.sourceNode.stop()
      } catch {
        /* audio buffer playback already stopped */
      }
      this.sourceNode = null
    }
    this.sourceNode = this.ctx.createBufferSource()
    this.sourceNode.buffer = this.audioBuffer
    this.sourceNode.loop = true
    this.sourceNode.connect(this.gainNode)
    this.sourceNode.start(0)
  }

  private startSynthLoop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
    }

    const interval = this.preset === "ambient" ? 220 : this.preset === "arcade" ? 110 : 140
    this.timerId = window.setInterval(() => {
      if (!this.isRunning) return
      this.playStep()
      this.step = (this.step + 1) % 16
    }, interval)
  }

  private playStep(): void {
    if (!this.ctx || !this.gainNode) return
    const now = this.ctx.currentTime

    const scales: Record<Exclude<SynthPreset, "custom">, number[]> = {
      synthwave: [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66, 329.63, 392],
      cyberpunk: [65.41, 77.78, 87.31, 98, 116.54, 130.81, 155.56, 174.61, 196, 233.08],
      ambient: [130.81, 164.81, 196, 246.94, 261.63, 329.63, 392, 493.88],
      arcade: [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25],
    }

    const scale = scales[this.preset === "custom" ? "synthwave" : this.preset]
    const bassFreq = scale[this.step % 4]
    const leadFreq = scale[(this.step * 3 + 2) % scale.length]

    this.playTone(bassFreq, now, 0.25, "sawtooth", 0.3)
    if (this.step % 2 === 0) {
      this.playTone(leadFreq, now, 0.18, "square", 0.2)
    }

    if (this.step % 4 === 0) {
      this.playKick(now)
    } else if (this.step % 4 === 2 && this.preset !== "ambient") {
      this.playSnare(now)
    }
  }

  private playTone(
    freq: number,
    time: number,
    duration: number,
    type: OscillatorType,
    gainLevel: number
  ): void {
    if (!this.ctx || !this.gainNode) return
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, time)
    env.gain.setValueAtTime(gainLevel, time)
    env.gain.exponentialRampToValueAtTime(0.001, time + duration)
    osc.connect(env)
    env.connect(this.gainNode)
    osc.start(time)
    osc.stop(time + duration)
  }

  private playKick(time: number): void {
    if (!this.ctx || !this.gainNode) return
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    osc.frequency.setValueAtTime(140, time)
    osc.frequency.exponentialRampToValueAtTime(32, time + 0.12)
    env.gain.setValueAtTime(0.5, time)
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.14)
    osc.connect(env)
    env.connect(this.gainNode)
    osc.start(time)
    osc.stop(time + 0.14)
  }

  private playSnare(time: number): void {
    if (!this.ctx || !this.gainNode) return
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    osc.type = "triangle"
    osc.frequency.setValueAtTime(200, time)
    env.gain.setValueAtTime(0.2, time)
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.1)
    osc.connect(env)
    env.connect(this.gainNode)
    osc.start(time)
    osc.stop(time + 0.1)
  }

  public getFrequencyData(): Uint8Array<ArrayBuffer> {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.freqData)
      return this.freqData
    }

    if (this.isRunning) {
      this.syntheticPhase += 0.08
      for (let i = 0; i < this.freqData.length; i++) {
        const falloff = 1 - i / this.freqData.length
        const wave = Math.sin(this.syntheticPhase + i * 0.15) * 40
        const beat = Math.sin(this.syntheticPhase * 2) > 0.5 ? 30 : 0
        this.freqData[i] = Math.max(0, Math.min(255, Math.floor((120 + wave + beat) * falloff)))
      }
    } else {
      this.freqData.fill(0)
    }
    return this.freqData
  }

  public getTimeDomainData(): Uint8Array<ArrayBuffer> {
    if (this.analyser) {
      this.analyser.getByteTimeDomainData(this.timeData)
      return this.timeData
    }

    if (this.isRunning) {
      this.syntheticPhase += 0.08
      for (let i = 0; i < this.timeData.length; i++) {
        const wave = Math.sin(this.syntheticPhase * 3 + i * 0.2) * 50
        this.timeData[i] = Math.floor(128 + wave)
      }
    } else {
      this.timeData.fill(128)
    }
    return this.timeData
  }

  public getEnergy(): EnergyData {
    const data = this.getFrequencyData()
    const len = data.length
    if (len === 0) return { bass: 0, mid: 0, treble: 0, overall: 0 }

    const bassEnd = Math.floor(len * 0.15)
    const midEnd = Math.floor(len * 0.5)

    let bassSum = 0
    let midSum = 0
    let trebleSum = 0

    for (let i = 0; i < bassEnd; i++) bassSum += data[i]
    for (let i = bassEnd; i < midEnd; i++) midSum += data[i]
    for (let i = midEnd; i < len; i++) trebleSum += data[i]

    const bass = bassSum / (bassEnd || 1) / 255
    const mid = midSum / ((midEnd - bassEnd) || 1) / 255
    const treble = trebleSum / ((len - midEnd) || 1) / 255
    const overall = (bass * 0.5 + mid * 0.3 + treble * 0.2)

    return { bass, mid, treble, overall }
  }

  public getTelemetry(): { db: string; miniBands: number[] } {
    if (!this.isRunning) {
      return { db: "OFFLINE", miniBands: [0.12, 0.12, 0.12, 0.12, 0.12, 0.12] }
    }

    const freq = this.getFrequencyData()
    const len = freq.length
    if (len === 0) {
      return { db: "— ∞ dB", miniBands: [0.12, 0.12, 0.12, 0.12, 0.12, 0.12] }
    }

    const bandStep = Math.max(1, Math.floor(len / 6))
    const miniBands: number[] = []
    let totalSum = 0

    for (let i = 0; i < 6; i++) {
      const raw = (freq[Math.min(i * bandStep, len - 1)] || 0) / 255
      miniBands.push(Math.max(0.12, Math.min(1, raw * 1.2)))
      totalSum += raw
    }

    const avg = totalSum / 6
    const dbValue = avg > 0.01 ? (20 * Math.log10(avg)).toFixed(1) : "-48.0"
    return { db: `${dbValue} dBFS`, miniBands }
  }
}
