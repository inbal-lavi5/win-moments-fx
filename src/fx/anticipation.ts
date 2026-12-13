import gsap from 'gsap';
import { REELS, ROWS } from '../game/math';
import { CELL } from '../view/Reels';
import type { Effects } from './Effects';

/** Anticipation on: push the stopped reels back and stream sparkles up the last one. */
export function anticipation(e: Effects, on: boolean) {
  const last = REELS - 1;
  e.antTimeline?.kill();
  e.antTimeline = null;
  if (!on) {
    e.reels.undim();
    return;
  }
  const keep = new Set(Array.from({ length: ROWS }, (_, r) => `${last}-${r}`));
  e.reels.dimExcept(keep, 0.5, e.lightWindow);
  const light = e.lightWindow;
  const { highlight, primary, accent } = e.theme.palette;
  e.antTimeline = gsap.timeline({ repeat: -1 });
  e.antTimeline.call(() => {
    const c = e.reels.cellCenter(last, ROWS - 1);
    const p = e.toParticles(c.x + (Math.random() - 0.5) * CELL * 0.8, c.y + CELL * 0.5);
    e.particles.burst({
      x: p.x, y: p.y, count: 2, textures: [e.ptex.sparkle], colors: light ? [primary, accent] : [highlight, 0xffffff],
      speed: 520, gravity: -150, spread: 0.3, life: 0.9, scale: 0.7, additive: !light, shrink: true, drag: 0.5,
    });
  }, [], 0.06);
}
