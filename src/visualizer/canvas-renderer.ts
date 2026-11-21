import type { EnergyData } from "./audio-engine"

export type VisualizerMode = "bars" | "waveform" | "circular"
export type ColorTheme = "monochrome" | "amber" | "phosphor" | "ice" | "slate"

export interface VisualizerOptions {
  mode: VisualizerMode
  theme: ColorTheme
  barCount: number
  sensitivity: number
  glow: boolean
  mirror: boolean
  peakHold: boolean
  isDark?: boolean
}

interface PaletteTheme {
  base: string
  mid: string
  highlight: string
  peak: string
}

const DARK_PALETTES: Record<ColorTheme, PaletteTheme> = {
  monochrome: {
    base: "#27272a",
    mid: "#a1a1aa",
    highlight: "#ffffff",
    peak: "#f4f4f5",
  },
  amber: {
    base: "#78350f",
    mid: "#f59e0b",
    highlight: "#fef08a",
    peak: "#fbbf24",
  },
  phosphor: {
    base: "#052e16",
    mid: "#22c55e",
    highlight: "#86efac",
    peak: "#4ade80",
  },
  ice: {
    base: "#082f49",
    mid: "#0284c7",
    highlight: "#bae6fd",
    peak: "#38bdf8",
  },
  slate: {
    base: "#1e293b",
    mid: "#64748b",
    highlight: "#e2e8f0",
    peak: "#94a3b8",
  },
}

const LIGHT_PALETTES: Record<ColorTheme, PaletteTheme> = {
  monochrome: {
    base: "#71717a",
    mid: "#27272a",
    highlight: "#090a0c",
    peak: "#18181b",
  },
  amber: {
    base: "#f59e0b",
    mid: "#d97706",
    highlight: "#78350f",
    peak: "#b45309",
  },
  phosphor: {
    base: "#22c55e",
    mid: "#16a34a",
    highlight: "#052e16",
    peak: "#15803d",
  },
  ice: {
    base: "#38bdf8",
    mid: "#0284c7",
    highlight: "#082f49",
    peak: "#0369a1",
  },
  slate: {
    base: "#94a3b8",
    mid: "#475569",
    highlight: "#0f172a",
    peak: "#334155",
  },
}

export class CanvasRenderer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D | null
  private peaks: number[] = []
  private smoothedBars: number[] = []
  private rotation = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext("2d")
  }

  public render(
    freqData: Uint8Array<ArrayBuffer>,
    timeData: Uint8Array<ArrayBuffer>,
    energy: EnergyData,
    options: VisualizerOptions
  ): void {
    const ctx = this.ctx
    if (!ctx) return

    const width = this.canvas.width
    const height = this.canvas.height
    if (width === 0 || height === 0) return

    const isDark = options.isDark !== false
    ctx.save()
    ctx.fillStyle = isDark ? "rgba(7, 7, 9, 0.45)" : "rgba(244, 245, 248, 0.45)"
    ctx.fillRect(0, 0, width, height)

    const paletteMap = isDark ? DARK_PALETTES : LIGHT_PALETTES
    const theme = paletteMap[options.theme] || paletteMap.monochrome

    if (options.glow) {
      ctx.shadowBlur = 6
      ctx.shadowColor = theme.mid
    } else {
      ctx.shadowBlur = 0
    }

    switch (options.mode) {
      case "bars":
        this.renderBars(ctx, freqData, width, height, theme, options)
        break
      case "waveform":
        this.renderWaveform(ctx, timeData, width, height, theme, options)
        break
      case "circular":
        this.renderCircular(ctx, freqData, energy, width, height, theme, options)
        break
    }

    ctx.restore()
  }

  private renderBars(
    ctx: CanvasRenderingContext2D,
    freqData: Uint8Array<ArrayBuffer>,
    width: number,
    height: number,
    theme: PaletteTheme,
    options: VisualizerOptions
  ): void {
    const count = options.barCount
    const mult = options.sensitivity / 50

    while (this.peaks.length < count) this.peaks.push(0)
    if (this.peaks.length > count) this.peaks.length = count

    while (this.smoothedBars.length < count) this.smoothedBars.push(0)
    if (this.smoothedBars.length > count) this.smoothedBars.length = count

    const step = Math.max(1, Math.floor(freqData.length / count))
    const gap = 2
    const totalGap = gap * (count - 1)
    const barWidth = Math.max(1, (width - totalGap) / count)

    const gradient = ctx.createLinearGradient(0, height, 0, 0)
    gradient.addColorStop(0, theme.base)
    gradient.addColorStop(0.65, theme.mid)
    gradient.addColorStop(1, theme.highlight)

    ctx.fillStyle = gradient

    for (let i = 0; i < count; i++) {
      const idx = options.mirror
        ? (i < count / 2 ? Math.floor((count / 2 - i) * step) : Math.floor((i - count / 2) * step))
        : i * step

      const raw = freqData[Math.min(idx, freqData.length - 1)] || 0
      const targetHeight = Math.min(height * 0.9, (raw / 255) * height * 0.88 * mult)

      this.smoothedBars[i] = this.smoothedBars[i] + (targetHeight - this.smoothedBars[i]) * 0.38
      const barHeight = this.smoothedBars[i]
      const x = i * (barWidth + gap)
      const y = height - barHeight

      ctx.fillRect(x, y, barWidth, barHeight)

      if (options.peakHold) {
        if (barHeight > this.peaks[i]) {
          this.peaks[i] = barHeight
        } else {
          this.peaks[i] = Math.max(0, this.peaks[i] - 1.2)
        }
        ctx.fillStyle = theme.peak
        ctx.fillRect(x, height - this.peaks[i] - 2, barWidth, 1.5)
        ctx.fillStyle = gradient
      }
    }
  }

  private renderWaveform(
    ctx: CanvasRenderingContext2D,
    timeData: Uint8Array<ArrayBuffer>,
    width: number,
    height: number,
    theme: PaletteTheme,
    options: VisualizerOptions
  ): void {
    const mult = options.sensitivity / 50
    ctx.lineWidth = 1.8
    ctx.strokeStyle = theme.mid
    ctx.beginPath()

    const sliceWidth = width / timeData.length
    let x = 0

    for (let i = 0; i < timeData.length; i++) {
      const v = (timeData[i] - 128) / 128
      const y = height / 2 + v * (height * 0.42) * mult

      if (i === 0) {
        ctx.moveTo(x, y)
      } else {
        ctx.lineTo(x, y)
      }
      x += sliceWidth
    }

    ctx.stroke()
  }

  private renderCircular(
    ctx: CanvasRenderingContext2D,
    freqData: Uint8Array<ArrayBuffer>,
    energy: EnergyData,
    width: number,
    height: number,
    theme: PaletteTheme,
    options: VisualizerOptions
  ): void {
    const cx = width / 2
    const cy = height / 2
    const baseRadius = Math.min(width, height) * 0.22 + energy.bass * 15
    const barCount = Math.min(options.barCount, 64)
    const mult = options.sensitivity / 50

    this.rotation += 0.003

    ctx.beginPath()
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2)
    ctx.strokeStyle = theme.base
    ctx.lineWidth = 1.5
    ctx.stroke()

    const step = Math.floor(freqData.length / barCount)
    for (let i = 0; i < barCount; i++) {
      const rad = (i / barCount) * Math.PI * 2 + this.rotation
      const raw = freqData[Math.min(i * step, freqData.length - 1)] || 0
      const len = (raw / 255) * 65 * mult

      const x1 = cx + Math.cos(rad) * baseRadius
      const y1 = cy + Math.sin(rad) * baseRadius
      const x2 = cx + Math.cos(rad) * (baseRadius + len)
      const y2 = cy + Math.sin(rad) * (baseRadius + len)

      ctx.strokeStyle = i % 2 === 0 ? theme.mid : theme.highlight
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    }
  }
}
