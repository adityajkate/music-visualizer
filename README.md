# Audio Visualizer

A minimalist, hardware-inspired real-time music visualizer built with React 19, TypeScript, and the Web Audio API.

## Features

- **Live Audio Visualization**: Real-time Web Audio API analysis with three distinct rendering modes:
  - **Spectrum Bars**: Frequency spectrum equalizer with gradient fills and peak hold indicators.
  - **Waveform**: Precision oscilloscope beam trace.
  - **Circular**: Radial frequency rings with pulsing core.
- **Synthesizer & Audio File Playback**:
  - Built-in multi-voice synthesizer presets (*Analog Sequence*, *Sub Bass Pulse*, *Ambient Pad*, *Clockwork Arp*).
  - Custom audio file loader (`.mp3`, `.wav`, `.ogg`).
- **Tactile Studio Controls**:
  - Volume, Sensitivity, FFT Smoothing, and Bar Count sliders.
  - Neon glow persistence, mirror spectrum, and peak hold toggles.
  - Color palettes (*Studio White*, *Studio Amber*, *Oscilloscope Green*, *Polar Slate*, *Technical Gray*).
- **Dark & Light Mode**: Seamless theme switcher with persistent local storage.
- **Kinetic Engineering Title**: Interactive character spring animations and live SVG wave ribbon.
- **Aesthetic Custom Scrollbar**: Slim, theme-adaptive minimalist scrollbar.

## Tech Stack

- **Framework**: React 19
- **Audio & Rendering**: Web Audio API & HTML5 Canvas
- **Build Tool**: Vite
- **Language**: TypeScript
- **Testing**: Vitest & Testing Library

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Run tests
npm test
```

## License

MIT
