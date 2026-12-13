# Win Moments FX

**▶ Play it in your browser: [itsinb5.itch.io/win-moments-fx](https://itsinb5.itch.io/win-moments-fx)**

A small slot machine built to show win moments: reel stops, anticipation,
small wins, big and mega wins, in three themes. Every number that shapes an
effect can be changed live from the side panel.

A slot-game effects showcase.

![Mega win, Egypt theme](docs/images/egypt-mega.png)

| Space | Candy |
| --- | --- |
| ![Mega win, Space theme](docs/images/space-mega.png) | ![Big win, Candy theme](docs/images/candy-big.png) |

## Run it

```bash
npm install
npm run dev      # local dev server
npm run build    # static site in dist/, the same build that runs on itch.io
npm test         # slot math and screen-fit tests
```

Space or the SPIN button spins. Tap during a big win to skip it.

`npm run dev` also serves `/tools/sheet.html`: every procedural symbol of every
theme on one page, handy when tuning the icon painters.

## Stack

- TypeScript
- PixiJS v8 for rendering
- GSAP for timing and easing
- lil-gui for the live tuning panel (restyled, docked on desktop, a drawer on phones)
- Fontsource for the display fonts (Cinzel, Russo One, Lilita One, Fredoka), bundled, no CDN
- Vite and Vitest

## Where things live

A visual map of every file, with what it does and why it exists, is in
`docs/FILES.html`. In short:

| Path | What it holds |
| --- | --- |
| `src/main.ts` | Builds the stage and layers, runs the spin loop. |
| `src/layout/fit.ts` | Fits the design canvas to any screen: landscape, portrait, embeds, resize. Pure maths, tested. |
| `src/game/math.ts` | Paylines, paytable, win evaluation, win tiers, demo outcomes. No rendering. |
| `src/config/themes.ts` | Palettes, fonts, frame and HUD materials, symbols, particle styles and sound per theme. Add `image` to a symbol to replace its procedural icon with real art. |
| `src/fx/presets.ts` | Every effect number in one object. Themes override it. |
| `src/fx/effects.ts` | Shared building blocks: shake, flash, dim, shockwave, sparkle burst. |
| `src/fx/smallWin.ts`, `bigWin.ts`, `anticipation.ts` | One file per win moment, each composed from the building blocks. |
| `src/fx/title.ts`, `src/fx/particles.ts` | Styled win titles with shine; pooled particle system, capped at 300 for phones. |
| `src/view/reels.ts` | Reels: spin, motion blur, bounce stop, anticipation glow, themed frame and marquee lights. |
| `src/view/symbols.ts` | Procedural icon painters (scarab, rocket, cupcake, cut gems, jellies...) with a shared material: shadow, outline, gradient body, gloss, rim light. |
| `src/view/textures.ts` | Bakes symbols and particle textures once at load. |
| `src/view/background.ts` | Themed scenes with ambient motion: desert sunset, nebula, candy sky. |
| `src/view/hud.ts`, `src/view/logo.ts` | Control bar (balance, win, bet, SPIN button) and logo. |
| `src/view/paint.ts` | Colour helpers, gradients and soft procedural textures (glows, rays, rings). |
| `src/audio/sfx.ts` | Web Audio engine: voices, reverb, music bus, and every game sound. No audio files. |
| `src/audio/theory.ts`, `src/audio/kits/` | Scales and note maths; one instrument kit per theme (oud and darbuka, lasers and synths, marimba and pops). |
| `src/ui/` | The tuning panel, its skin, slider icons and hints, fonts. |
| `tests/` | Win maths and screen-fit tests. |
| `tools/` | Dev-only pages: symbol sheet, offline sound recorder, itch.io art renderer. Not shipped. |
| `docs/PROCESS.md` | Process log (Hebrew), with before/after images in `docs/process/`. |
| `docs/GUIDE.html` | Visual learning guide with live code lessons and a sound lab. |
| `docs/FILES.html` | Visual map of every file. |
| `docs/RESEARCH.md` | Visual research, inspiration and spec. |
| `docs/theme.css` | Shared look for the two HTML pages. |
| `docs/media/` | Sound previews and pinned libraries used by the guide. |
| `itch/` | itch.io page kit: texts, cover, banner, backgrounds, screenshots. |

## Status

All art is procedural (Pixi Graphics and gradients, no image files) and stands in for the final art. Next: hand-drawn reference
symbols, the AI asset pipeline, explode-and-drop, symbol expand and the
bonus transition.

## Note on headless screenshots

Headless Chrome with SwiftShader sometimes leaves part of a WebGL canvas
undrawn next to a fixed overlay (a blank strip under the side panel). It
reproduces with a bare WebGL page and no app code, and the canvas pixels
read back correctly, so it is a capture artefact, not a layout bug. The
panel is now docked full height on wide screens, so the strip no longer shows.
