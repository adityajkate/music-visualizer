import { useEffect, useRef, useState, useCallback } from "react"
import { AudioEngine, type SynthPreset } from "../visualizer/audio-engine"
import {
  CanvasRenderer,
  type VisualizerMode,
  type ColorTheme,
  type VisualizerOptions,
} from "../visualizer/canvas-renderer"
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs"
import { Toggle } from "@ui-sdk/react/toggle"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Field, FieldLabel, FieldDescription } from "@ui-sdk/react/field"
import { Button } from "@ui-sdk/react/button"
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@ui-sdk/react/file-input"

export function MusicVisualizer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<AudioEngine | null>(null)
  const rendererRef = useRef<CanvasRenderer | null>(null)
  const animFrameRef = useRef<number | null>(null)

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("theme")
        if (saved) return saved === "dark"
        if (typeof window.matchMedia === "function") {
          const lightPref = window.matchMedia("(prefers-color-scheme: light)")
          if (lightPref && lightPref.matches) return false
        }
      } catch {
        /* storage or media query unavailable */
      }
    }
    return true
  })

  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [mode, setMode] = useState<VisualizerMode>("bars")
  const [preset, setPreset] = useState<SynthPreset>("synthwave")
  const [theme, setTheme] = useState<ColorTheme>("monochrome")
  const [volume, setVolume] = useState(70)
  const [sensitivity, setSensitivity] = useState(50)
  const [smoothing, setSmoothing] = useState(80)
  const [barCount, setBarCount] = useState(64)
  const [glow, setGlow] = useState(false)
  const [mirror, setMirror] = useState(false)
  const [peakHold, setPeakHold] = useState(true)
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null)
  const [wavePath, setWavePath] = useState("M 0 13 L 130 13")
  const [telemetry, setTelemetry] = useState<{ db: string; miniBands: number[] }>({
    db: "STANDBY",
    miniBands: [0.12, 0.12, 0.12, 0.12, 0.12, 0.12],
  })

  if (!engineRef.current) {
    engineRef.current = new AudioEngine()
  }

  const optionsRef = useRef<VisualizerOptions>({
    mode,
    theme,
    barCount,
    sensitivity,
    glow,
    mirror,
    peakHold,
    isDark,
  })

  useEffect(() => {
    optionsRef.current = {
      mode,
      theme,
      barCount,
      sensitivity,
      glow,
      mirror,
      peakHold,
      isDark,
    }
  }, [mode, theme, barCount, sensitivity, glow, mirror, peakHold, isDark])

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light")
    localStorage.setItem("theme", isDark ? "dark" : "light")
  }, [isDark])

  useEffect(() => {
    document.documentElement.setAttribute("data-palette", theme)
  }, [theme])

  const handlePlayToggle = useCallback(
    async (pressed: boolean) => {
      setIsPlaying(pressed)
      const engine = engineRef.current
      if (!engine) return
      if (pressed) {
        await engine.start()
      } else {
        engine.stop()
      }
    },
    []
  )

  const handleMuteToggle = useCallback((pressed: boolean) => {
    setIsMuted(pressed)
    const engine = engineRef.current
    if (engine) {
      engine.setVolume(pressed ? 0 : volume)
    }
  }, [volume])

  const handleVolumeChange = useCallback(
    (val: number) => {
      setVolume(val)
      if (!isMuted && engineRef.current) {
        engineRef.current.setVolume(val)
      }
    },
    [isMuted]
  )

  const handleSmoothingChange = useCallback((val: number) => {
    setSmoothing(val)
    if (engineRef.current) {
      engineRef.current.setSmoothing(val / 100)
    }
  }, [])

  const handlePresetChange = useCallback((val: string | null) => {
    if (!val) return
    const newPreset = val as SynthPreset
    setPreset(newPreset)
    if (engineRef.current) {
      engineRef.current.setPreset(newPreset)
    }
  }, [])

  const handleThemeChange = useCallback((val: string | null) => {
    if (!val) return
    setTheme(val as ColorTheme)
  }, [])

  const handleFileChange = useCallback(async (files: File[]) => {
    if (!files || files.length === 0) return
    const file = files[0]
    setLoadedFileName(file.name)
    setPreset("custom")
    setIsPlaying(true)
    if (engineRef.current) {
      await engineRef.current.loadAudioFile(file)
    }
  }, [])

  const handleReset = useCallback(() => {
    setVolume(70)
    setSensitivity(50)
    setSmoothing(80)
    setBarCount(64)
    setGlow(false)
    setMirror(false)
    setPeakHold(true)
    setTheme("monochrome")
    if (engineRef.current) {
      engineRef.current.setVolume(70)
      engineRef.current.setSmoothing(0.8)
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new CanvasRenderer(canvas)
    rendererRef.current = renderer

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = Math.floor(rect.width * window.devicePixelRatio)
        canvas.height = Math.floor(rect.height * window.devicePixelRatio)
      }
    }
    resize()
    window.addEventListener("resize", resize)

    let active = true
    let lastTelemetryTime = 0
    const loop = (timestamp: number) => {
      if (!active) return
      const engine = engineRef.current
      if (engine && rendererRef.current) {
        const freqData = engine.getFrequencyData()
        const timeData = engine.getTimeDomainData()
        const energy = engine.getEnergy()
        rendererRef.current.render(freqData, timeData, energy, optionsRef.current)

          if (timestamp - lastTelemetryTime > 50) {
            lastTelemetryTime = timestamp
            setTelemetry(engine.getTelemetry())

            const points = 14
            const step = 130 / (points - 1)
            let pathStr = ""
            for (let i = 0; i < points; i++) {
              const x = i * step
              let y = 13
              if (optionsRef.current.sensitivity > 0) {
                const dataIdx = Math.floor((i / points) * timeData.length)
                const val = ((timeData[dataIdx] || 128) - 128) / 128
                y = 13 + val * 10
              }
              pathStr +=
                i === 0
                  ? `M ${x.toFixed(1)} ${y.toFixed(1)}`
                  : ` L ${x.toFixed(1)} ${y.toFixed(1)}`
            }
            setWavePath(pathStr)
          }
        }
        animFrameRef.current = requestAnimationFrame(loop)
      }
      loop(0)

      return () => {
        active = false
        if (animFrameRef.current !== null) {
          cancelAnimationFrame(animFrameRef.current)
        }
        window.removeEventListener("resize", resize)
      }
    }, [])

  useEffect(() => {
    return () => {
      if (engineRef.current) {
        engineRef.current.stop()
      }
    }
  }, [])

  return (
    <div className="visualizer-container">
              <header className="visualizer-brand-banner">
                <div className="brand-top-row">
                  <div className="brand-title-group">
                    <h1 className="visualizer-hero-title">
                      {"AUDIO".split("").map((ch, i) => (
                        <span key={`a-${i}`} className="title-char">
                          {ch}
                        </span>
                      ))}
                      {" "}
                      {"VISUALIZER".split("").map((ch, i) => (
                        <span key={`v-${i}`} className="title-char">
                          {ch}
                        </span>
                      ))}
                      <span className="title-tag-badge">V1</span>
                    </h1>

                      <div className="live-wave-ribbon" aria-hidden="true">
                        <svg viewBox="0 0 130 26" className="sound-wave-svg">
                          <path d={wavePath} className="sound-wave-path" />
                        </svg>
                      </div>
                    </div>

                  <div className="toolbar-row">
                    <Toggle
                      pressed={isPlaying}
                      onPressedChange={handlePlayToggle}
                      aria-label="Play or pause audio"
                    >
                      {isPlaying ? "Pause" : "Play"}
                    </Toggle>

                      <Toggle
                        pressed={isMuted}
                        onPressedChange={handleMuteToggle}
                        aria-label="Mute audio"
                      >
                        {isMuted ? "Unmute" : "Mute"}
                      </Toggle>

                      <Toggle
                        pressed={isDark}
                        onPressedChange={setIsDark}
                        aria-label="Toggle color theme"
                      >
                        {isDark ? "Light" : "Dark"}
                      </Toggle>

                      <Button onClick={handleReset} aria-label="Reset Settings">
                        Reset
                      </Button>
                    </div>
                  </div>

                  <div className="brand-meta-row">
                    <span className="brand-chip">
                      <span className={`chip-dot ${isPlaying ? "pulsing" : ""}`} />
                      {isPlaying ? "ACTIVE SIGNAL" : "STANDBY"}
                    </span>
                    <span className="brand-chip">DSP ENGINE</span>
                    <span className="brand-chip">VARIABLE FFT</span>
                    <span className="brand-chip">44.1 kHz / STEREO</span>
                    <span className="brand-chip telemetry-db">{telemetry.db}</span>
                  </div>
              </header>

              <section className="visualizer-stage" aria-label="Visualizer Stage">
                <div className="stage-header">
                  <Tabs value={mode} onValueChange={(val) => setMode(val as VisualizerMode)}>
                    <TabsList aria-label="Visualizer Modes">
                      <TabsTab value="bars">Spectrum Bars</TabsTab>
                      <TabsTab value="waveform">Waveform</TabsTab>
                      <TabsTab value="circular">Circular</TabsTab>
                    </TabsList>
                  </Tabs>
                </div>
                <canvas ref={canvasRef} className="visualizer-canvas" />
              </section>

              <div className="visualizer-controls-grid">
                <div className="panel-card">
                  <h2 className="panel-title">Audio Input</h2>

                  <Field>
                    <FieldLabel>Music Track</FieldLabel>
                    <Select value={preset} onValueChange={handlePresetChange}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="synthwave">Analog Sequence</SelectItem>
                        <SelectItem value="cyberpunk">Sub Bass Pulse</SelectItem>
                        <SelectItem value="ambient">Ambient Pad</SelectItem>
                        <SelectItem value="arcade">Clockwork Arp</SelectItem>
                        {loadedFileName && (
                          <SelectItem value="custom">File: {loadedFileName}</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                    <FieldDescription>
                      {loadedFileName ? `Loaded file: ${loadedFileName}` : "Internal synthesizer generator"}
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel>Custom Audio File</FieldLabel>
                    <FileInput accept="audio/*" onValueChange={handleFileChange}>
                      <FileInputDropzone>
                        <FileInputTrigger>Choose Audio File</FileInputTrigger>
                      </FileInputDropzone>
                    </FileInput>
                    <FieldDescription>Load local audio (.wav, .mp3, .ogg)</FieldDescription>
                  </Field>

                  <Field>
                    <Slider
                      value={volume}
                      onValueChange={handleVolumeChange}
                      min={0}
                      max={100}
                      step={1}
                    >
                      <div className="field-row">
                        <FieldLabel>Volume</FieldLabel>
                        <SliderValue />
                      </div>
                      <SliderControl>
                        <SliderTrack>
                          <SliderIndicator />
                          <SliderThumb aria-label="Volume" />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>
                </div>

                <div className="panel-card">
                  <h2 className="panel-title">DSP & Display</h2>

                  <Field>
                    <FieldLabel>Color Theme</FieldLabel>
                    <Select value={theme} onValueChange={handleThemeChange}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monochrome">Studio White</SelectItem>
                        <SelectItem value="amber">Studio Amber</SelectItem>
                        <SelectItem value="phosphor">Oscilloscope Green</SelectItem>
                        <SelectItem value="ice">Polar Slate</SelectItem>
                        <SelectItem value="slate">Technical Gray</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <Slider
                      value={sensitivity}
                      onValueChange={setSensitivity}
                      min={10}
                      max={100}
                      step={1}
                    >
                      <div className="field-row">
                        <FieldLabel>Sensitivity</FieldLabel>
                        <SliderValue />
                      </div>
                      <SliderControl>
                        <SliderTrack>
                          <SliderIndicator />
                          <SliderThumb aria-label="Sensitivity" />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>

                  <Field>
                    <Slider
                      value={smoothing}
                      onValueChange={handleSmoothingChange}
                      min={0}
                      max={95}
                      step={1}
                    >
                      <div className="field-row">
                        <FieldLabel>Smoothing</FieldLabel>
                        <SliderValue />
                      </div>
                      <SliderControl>
                        <SliderTrack>
                          <SliderIndicator />
                          <SliderThumb aria-label="Smoothing" />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>

                  <Field>
                    <Slider
                      value={barCount}
                      onValueChange={setBarCount}
                      min={16}
                      max={128}
                      step={4}
                    >
                      <div className="field-row">
                        <FieldLabel>Bar Count</FieldLabel>
                        <SliderValue />
                      </div>
                      <SliderControl>
                        <SliderTrack>
                          <SliderIndicator />
                          <SliderThumb aria-label="Bar Count" />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>
                </div>

                <div className="panel-card">
                  <h2 className="panel-title">Rendering Options</h2>
                  <div className="switch-grid">
                    <Field>
                      <div className="field-row">
                        <FieldLabel>Neon Glow</FieldLabel>
                        <Switch checked={glow} onCheckedChange={setGlow}>
                          <SwitchThumb />
                        </Switch>
                      </div>
                      <FieldDescription>Subtle CRT beam persistence</FieldDescription>
                    </Field>

                    <Field>
                      <div className="field-row">
                        <FieldLabel>Mirror Spectrum</FieldLabel>
                        <Switch checked={mirror} onCheckedChange={setMirror}>
                          <SwitchThumb />
                        </Switch>
                      </div>
                      <FieldDescription>Bilateral symmetric spectrum</FieldDescription>
                    </Field>

                    <Field>
                      <div className="field-row">
                        <FieldLabel>Peak Hold</FieldLabel>
                        <Switch checked={peakHold} onCheckedChange={setPeakHold}>
                          <SwitchThumb />
                        </Switch>
                      </div>
                      <FieldDescription>Transient peak decay indicator</FieldDescription>
                    </Field>
                  </div>
                </div>
              </div>

              <footer className="visualizer-footer">
                <a
                  href="https://github.com/adityajkate"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  made by Aditya ;)
                </a>
              </footer>
          </div>
          )
}
