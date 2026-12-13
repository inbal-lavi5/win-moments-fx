import gsap from 'gsap';
import { Application, Container } from 'pixi.js';
import { THEMES, type Theme } from './config/themes';
import { DESIGN_H, DESIGN_W, Effects } from './fx/effects';
import { Particles } from './fx/particles';
import { DEFAULT_SOUND, sfx } from './audio/sfx';
import { measure, visibleHeight, watchScreen } from './layout/fit';
import { fxForTheme, type FxParams } from './fx/presets';
import {
  demoGrid, evaluate, makeRng, needsAnticipation, randomGrid, TOTAL_BET, type DemoOutcome,
} from './game/math';
import { loadFonts } from './ui/fonts';
import { buildGui, GUI_WIDTH } from './ui/gui';
import { Background } from './view/background';
import { BAR_PORTRAIT, Hud } from './view/hud';
import { Logo } from './view/logo';
import { FRAME, Reels } from './view/reels';
import { buildParticleTextures, buildSymbolTextures } from './view/textures';

/** Portrait layouts use a narrower design width; the height follows the screen. */
const PORTRAIT_W = 840;

async function boot() {
  const app = new Application();
  await app.init({ resizeTo: window, antialias: true, background: 0x000000, autoDensity: true, resolution: Math.min(window.devicePixelRatio, 2) });
  document.getElementById('app')!.appendChild(app.canvas);
  await loadFonts(THEMES);

  // Everything is laid out on a design canvas (1280x720 landscape) and scaled to fit.
  const root = new Container();
  const game = new Container(); // shaken by big wins
  const background = new Background();
  game.addChild(background.view);
  root.addChild(game);
  app.stage.addChild(root);

  let theme: Theme = THEMES[0];
  const fx: FxParams = fxForTheme(theme.fx);
  const ptex = buildParticleTextures(app.renderer);
  let symbols = await buildSymbolTextures(app.renderer, theme);

  const logo = new Logo();
  const reels = new Reels(symbols, theme);
  reels.attach(app.ticker);
  game.addChild(reels.view, logo.view);

  const particles = new Particles();
  particles.attach(app.ticker);

  const effects = new Effects(game, reels, particles, ptex, theme, fx);

  let balance = 1000;
  const hud = new Hud(theme, () => play());
  game.addChild(hud.view);
  root.addChild(effects.overlay, particles.view, effects.flashLayer);
  // Effect layers are pure decoration above the HUD. The stage is interactive (tap to skip),
  // and Pixi passes that mode down to children, so without this the full-screen flash
  // rectangle would swallow every tap meant for the spin button.
  for (const layer of [effects.overlay, particles.view, effects.flashLayer]) {
    layer.eventMode = 'none';
    layer.interactiveChildren = false;
  }
  hud.setBalance(balance);

  app.ticker.add((t) => {
    background.ambient = fx.ambient;
    background.update((t.deltaMS / 1000) * gsap.globalTimeline.timeScale());
  });

  function paintTheme() {
    background.build(theme, design.w, design.h);
    reels.setTheme(theme);
    hud.setTheme(theme);
    logo.setTheme(theme);
    layout();
  }

  // ---------- layout and scaling ----------
  const design = { w: DESIGN_W, h: DESIGN_H, portrait: false };

  function layout() {
    const { w, h, portrait } = design;
    if (!portrait) {
      // extra height on tall landscape screens is shared evenly above and below the machine
      const lift = (h - DESIGN_H) / 2;
      reels.view.scale.set(1);
      reels.view.position.set((w - reels.width) / 2, 84 + lift);
      logo.view.position.set(w / 2, 36 + lift);
      logo.view.scale.set(1);
    } else {
      // reels in the middle of the space between logo and control bar
      const top = 150, bottom = h - BAR_PORTRAIT - 20;
      const s = Math.min(1, (w - 40) / (reels.width + FRAME * 2));
      reels.view.scale.set(s);
      const y = top + (bottom - top - reels.height * s) / 2;
      reels.view.position.set((w - reels.width * s) / 2, Math.max(top + 30, y));
      logo.view.position.set(w / 2, reels.view.y - FRAME - 64);
      logo.view.scale.set(1.25);
    }
    hud.layout(w, h, portrait);
    const s = reels.view.scale.x;
    effects.area = { w, h, cx: w / 2, cy: reels.view.y + (reels.height * s) / 2 - (portrait ? 0 : 10) };
  }

  function fit() {
    // Pixi's own resizeTo waits a frame; resize now so we read the new size.
    app.resize();
    const m = measure(app.screen.width, visibleHeight(app.screen.height), {
      designW: DESIGN_W, designH: DESIGN_H, portraitW: PORTRAIT_W, panelW: GUI_WIDTH,
    });
    const changed = m.design.w !== design.w || m.design.h !== design.h || m.design.portrait !== design.portrait;
    Object.assign(design, m.design);
    if (changed) {
      background.rebuild(design.w, design.h);
      layout();
    }
    root.scale.set(m.scale);
    root.position.set(m.x, m.y);
  }
  paintTheme();
  fit();
  watchScreen(document.getElementById('app')!, fit);

  // ---------- game loop ----------
  const rng = makeRng(Date.now() & 0xffffffff);
  let busy = false;

  async function play(outcome?: DemoOutcome) {
    if (busy) {
      effects.requestSkip();
      return;
    }
    busy = true;
    sfx.unlock();
    sfx.setVolume(fx.volume);
    sfx.click();
    hud.setSpinning(true);
    hud.setWin(0);
    effects.clearWins();
    balance -= TOTAL_BET;
    hud.setBalance(balance, true);

    const grid = outcome ? demoGrid(outcome) : randomGrid(rng);
    const result = evaluate(grid);
    await reels.spin(grid, fx, needsAnticipation(grid), (on) => effects.anticipation(on));

    if (result.tier !== 'none') {
      if (result.tier === 'small') {
        hud.setWin(result.total);
        await effects.smallWin(result);
      } else {
        effects.smallWin(result, false);
        await gsap.delayedCall(0.5, () => {});
        await effects.bigWin(result, result.tier);
        hud.setWin(result.total, 0.3);
      }
      balance += result.total;
      hud.setBalance(balance, true);
    }
    hud.setSpinning(false);
    busy = false;
  }

  sfx.sound = theme.sound ?? DEFAULT_SOUND;
  // Audio may only start after a gesture: unlock on the first tap or key.
  const unlock = () => sfx.unlock();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  app.stage.eventMode = 'static';
  app.stage.hitArea = app.screen;
  app.stage.on('pointertap', (e) => {
    for (let t: Container | null = e.target as Container; t; t = t.parent) if (t === hud.spin) return;
    effects.requestSkip();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      play();
    }
  });

  async function setTheme(id: string) {
    theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
    Object.assign(fx, fxForTheme(theme.fx));
    gsap.globalTimeline.timeScale(fx.timeScale);
    symbols = await buildSymbolTextures(app.renderer, theme);
    reels.setTextures(symbols);
    effects.theme = theme;
    sfx.sound = theme.sound ?? DEFAULT_SOUND;
    sfx.setVolume(fx.volume);
    paintTheme();
    gui.refresh(theme.id);
  }

  const gui = buildGui({
    fx,
    themes: THEMES.map((t) => ({ id: t.id, name: t.name })),
    onTheme: setTheme,
    onPlay: play,
    effects,
  });

  // Small hook for automated checks
  (window as unknown as { slot: unknown }).slot = { play, setTheme, fx, particles };
}

boot();
