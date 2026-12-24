# Star Vanguard

A crisp 1981-style CRT vertical arcade space shooter built with vanilla HTML5 Canvas, ES modules, and procedural Web Audio — zero external game assets, zero build step.

## Features

- **Authentic CRT Arcade Feel**: Warm dark charcoal cabinet shell, faint horizontal scanlines, subtle glass vignette, and pixel-crisp `480×640` canvas rendering.
- **Wave Progression & Bosses**: Swooping alien formations, telegraphing dive-bombers, and a multi-phase Boss Mothership every 3rd wave (Waves 3, 6, 9, …).
- **Power-Ups & Combo System**: Chain hits to build a combo multiplier up to `8x`, collect `RAPID`, `SPREAD`, `SHIELD`, and `LIFE` drops, and earn extra lives at 15,000 and 40,000 points.
- **Procedural Chiptune Audio**: Synthesized laser sweeps, explosions, swoops, wave fanfares, boss klaxons, and a classic pulsing bass ostinato via the Web Audio API.
- **Persistent High Scores**: Top-5 arcade leaderboard stored locally in `localStorage` with 3-character initials entry.
- **Responsive Controls**: Full keyboard support on desktop plus dedicated touch controls on mobile and coarse-pointer devices.

## Controls

| Action | Keyboard | Touch / Mobile |
| --- | --- | --- |
| Move Left | `ArrowLeft` or `A` | `◀` button |
| Move Right | `ArrowRight` or `D` | `▶` button |
| Fire (hold for autofire) | `Space`, `ArrowUp`, `W`, `Z`, or `Enter` | `FIRE` button |
| Pause / Resume | `P` or `Escape` | `PAUSE` button |
| Start Game (Title) | `Enter` or `Space` | `START GAME` button |
| Toggle Audio | Click `SOUND ON` / `SOUND OFF` button | `SOUND ON` / `SOUND OFF` button |

## Run Locally

Requires Node.js (or any static HTTP server):

```bash
npm run dev
```

Then open the local URL printed by `serve` (default `http://localhost:3000`).

Alternatively, with Python 3:

```bash
python3 -m http.server 3000
```

Run syntax checks across all modules:

```bash
npm run check
```

## Deploy to Vercel

Star Vanguard is a pure static site with zero build step and includes a clean `vercel.json` (`cleanUrls: true` and standard security headers).

### Via Vercel CLI

```bash
npx vercel
```

For production deployment:

```bash
npx vercel --prod
```

### Via GitHub Import

1. Push this directory to a GitHub repository.
2. Open [vercel.com/new](https://vercel.com/new) and import the repository.
3. Leave the **Framework Preset** as **Other**, with no build command and output directory set to `.`.
4. Click **Deploy**.

## Project Structure

```text
star-vanguard/
├── index.html        # Arcade cabinet shell, HUD, overlays, module wiring
├── styles.css        # CRT bezel aesthetics, scanlines, responsive layout
├── vercel.json       # Static Vercel config & security headers
├── package.json      # ES module manifest & dev/check scripts
└── src/
    ├── constants.js  # Palette, dimensions, states, wave definitions
    ├── sprites.js    # Procedural offscreen pixel-art sprite generator
    ├── game.js       # Fixed-timestep loop, waves, AI, boss, collisions
    ├── audio.js      # Zero-asset Web Audio retro synthesizer
    └── storage.js    # Safe localStorage high score & mute persistence
```
