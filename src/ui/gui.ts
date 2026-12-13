import gsap from 'gsap';
import { sfx } from '../audio/sfx';
import GUI from 'lil-gui';
import type { Effects } from '../fx/effects';
import type { FxParams } from '../fx/presets';
import type { DemoOutcome } from '../game/math';
import './gui.css';
import { attachHints } from './hints';

/** Width of the docked panel on wide screens; main.ts keeps the game clear of it. */
export const GUI_WIDTH = 280;

interface GuiOptions {
  fx: FxParams;
  themes: { id: string; name: string }[];
  onTheme: (id: string) => void;
  onPlay: (outcome?: DemoOutcome) => void;
  effects: Effects;
}

/** The side panel: theme, demo buttons and every effect number. */
export function buildGui(o: GuiOptions) {
  const gui = new GUI({ title: 'Win Moments FX', width: GUI_WIDTH });
  gui.domElement.classList.add('wm');
  const state = { theme: o.themes[0].id };

  gui.add(state, 'theme', Object.fromEntries(o.themes.map((t) => [t.name, t.id]))).name('Theme').onChange(o.onTheme);

  const demo = gui.addFolder('Play');
  demo.domElement.classList.add('wm-actions');
  const actions = {
    spin: () => o.onPlay(),
    small: () => o.onPlay('small'),
    big: () => o.onPlay('big'),
    mega: () => o.onPlay('mega'),
    anticipation: () => o.onPlay('anticipation'),
    lose: () => o.onPlay('lose'),
    shake: () => o.effects.shake(),
    flash: () => o.effects.flash(),
  };
  demo.add(actions, 'spin').name('SPIN  (Space)');
  demo.add(actions, 'small').name('Small win');
  demo.add(actions, 'anticipation').name('Anticipation');
  demo.add(actions, 'big').name('Big win').domElement.classList.add('wm-big');
  demo.add(actions, 'mega').name('Mega win').domElement.classList.add('wm-mega');
  demo.add(actions, 'shake').name('Shake only');
  demo.add(actions, 'flash').name('Flash only');

  const fx = o.fx;
  const g = gui.addFolder('Global');
  g.add(fx, 'timeScale', 0.1, 2, 0.05).name('Speed (slow-mo)').onChange((v: number) => gsap.globalTimeline.timeScale(v));
  g.add(fx, 'ambient', 0, 3, 0.1).name('Ambient motion');
  g.add(fx, 'volume', 0, 1, 0.05).name('Sound volume').onChange((v: number) => {
    sfx.unlock();
    sfx.setVolume(v);
    sfx.coin();
  });

  const reels = gui.addFolder('reels');
  reels.add(fx, 'spinDuration', 0.2, 3, 0.05).name('Spin time (s)');
  reels.add(fx, 'reelStagger', 0, 0.6, 0.01).name('Reel delay (s)');
  reels.add(fx, 'stopOvershoot', 0, 4, 0.1).name('Stop bounce');
  reels.add(fx, 'stopDuration', 0.1, 1, 0.01).name('Stop time (s)');
  reels.add(fx, 'spinBlur', 0, 20, 1).name('Motion blur');

  const ant = gui.addFolder('Anticipation');
  ant.add(fx, 'anticipationExtra', 0, 3, 0.1).name('Extra spin (s)');
  ant.add(fx, 'anticipationGlow', 0, 1, 0.05).name('Glow');

  const small = gui.addFolder('Small win');
  small.add(fx, 'lineWidth', 1, 16, 1).name('Line width');
  small.add(fx, 'lineGlow', 0, 2, 0.05).name('Line glow');
  small.add(fx, 'sparkTime', 0.2, 2, 0.05).name('Spark run (s)');
  small.add(fx, 'winFrame', 0, 1, 0.05).name('Symbol frame');
  small.add(fx, 'dimOthers', 0, 0.9, 0.05).name('Dim others');
  small.add(fx, 'symbolPulse', 1, 1.5, 0.01).name('Pulse size');
  small.add(fx, 'pulseSquash', 0.7, 1, 0.01).name('Squash first');
  small.add(fx, 'pulseDuration', 0.2, 2, 0.05).name('Pulse time (s)');

  const big = gui.addFolder('Big / Mega win');
  big.add(fx, 'flashAlpha', 0, 1, 0.05).name('Flash strength');
  big.add(fx, 'flashDuration', 0.05, 1.5, 0.05).name('Flash time (s)');
  big.add(fx, 'shakeIntensity', 0, 30, 1).name('Shake strength');
  big.add(fx, 'shakeDuration', 0.1, 2, 0.05).name('Shake time (s)');
  big.add(fx, 'shockwave', 0, 2, 0.05).name('Shockwave size');
  big.add(fx, 'particleCount', 0, 300, 10).name('particles');
  big.add(fx, 'particleSpeed', 200, 1600, 20).name('Particle speed');
  big.add(fx, 'particleGravity', 0, 3000, 50).name('Gravity');
  big.add(fx, 'bigWinDuration', 1, 8, 0.5).name('Big win time (s)');
  big.add(fx, 'megaWinDuration', 1, 10, 0.5).name('Mega win time (s)');
  big.add(fx, 'rayCount', 4, 32, 1).name('Light rays');
  big.add(fx, 'raySpeed', 0.05, 1, 0.05).name('Ray speed');
  big.add(fx, 'rayGlow', 0, 1, 0.05).name('Ray glow');
  big.add(fx, 'titleShine', 0, 2, 0.1).name('title shine');

  attachHints(gui.domElement, gui.controllersRecursive());

  [reels, ant, small, big, g].forEach((f) => f.close());
  // On phones the panel starts closed so the game is fully visible.
  if (window.innerWidth < 900 || window.innerHeight > window.innerWidth) {
    gui.close();
    // tell the player the closed button opens the effects panel, until they open it once
    gui.domElement.classList.add('wm-nudge');
    gui.onOpenClose((g) => { if (g === gui && !gui._closed) gui.domElement.classList.remove('wm-nudge'); });
  }

  return {
    refresh: (themeId?: string) => {
      if (themeId) state.theme = themeId;
      gui.controllersRecursive().forEach((c) => c.updateDisplay());
    },
  };
}
