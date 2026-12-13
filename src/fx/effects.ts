import gsap from 'gsap';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { displayFont, type Theme } from '../config/themes';
import type { SpinResult, WinTier } from '../game/math';
import type { Reels } from '../view/reels';
import type { ParticleTextures } from '../view/textures';
import { lighten, luminance, shade, softRing, vertical } from '../view/paint';
import type { FxParams } from './presets';
import type { BurstOptions, Particles } from './particles';
import { anticipation } from './anticipation';
import { bigWin } from './bigWin';
import { smallWin } from './smallWin';
import { destroyDeep } from './util';

export const DESIGN_W = 1280;
export const DESIGN_H = 720;

/**
 * All win moments live here. Each method reads its numbers from `fx`,
 * so the GUI and the themes change the look without touching code.
 */
export class Effects {
  /** Drawn over the reels, under the big-win overlay */
  readonly lineLayer = new Container();
  /** Full-screen layer for dim, rays, titles and flash */
  readonly overlay = new Container();

  dimRect = new Graphics();
  flashRect = new Graphics();
  skip: (() => void) | null = null;
  winTweens: gsap.core.Animation[] = [];
  /** Design area and the point big wins centre on. */
  area = { w: DESIGN_W, h: DESIGN_H, cx: DESIGN_W / 2, cy: DESIGN_H / 2 - 50 };

  constructor(
    readonly shakeTarget: Container,
    readonly reels: Reels,
    readonly particles: Particles,
    readonly ptex: ParticleTextures,
    public theme: Theme,
    public fx: FxParams,
  ) {
    this.dimRect.rect(-3000, -3000, 9000, 9000).fill(0xffffff);
    this.dimRect.alpha = 0;
    this.flashRect.rect(-3000, -3000, 9000, 9000).fill(0xffffff);
    this.flashRect.alpha = 0;
    this.overlay.addChild(this.dimRect);
    reels.view.addChild(this.lineLayer);
  }

  /** The flash sits on top of everything, so it is added last by main.ts. */
  get flashLayer() {
    return this.flashRect;
  }

  /** Call from a tap anywhere: shortens a running big win. */
  requestSkip() {
    this.skip?.();
  }

  // ---------- building blocks ----------

  shake(intensity = this.fx.shakeIntensity, duration = this.fx.shakeDuration) {
    const target = this.shakeTarget;
    const state = { k: 1 };
    gsap.killTweensOf(state);
    gsap.to(state, {
      k: 0,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        // decaying random offset plus a little rotation sells the impact
        target.pivot.x = (Math.random() * 2 - 1) * intensity * state.k;
        target.pivot.y = (Math.random() * 2 - 1) * intensity * state.k;
      },
      onComplete: () => target.pivot.set(0, 0),
    });
  }

  flash(color = 0xffffff, alpha = this.fx.flashAlpha, duration = this.fx.flashDuration) {
    this.flashRect.tint = color;
    gsap.killTweensOf(this.flashRect);
    gsap.fromTo(this.flashRect, { alpha }, { alpha: 0, duration, ease: 'power2.out' });
  }

  /** Light themes (candy) get solid effects and a tinted dim instead of black. */
  get lightWindow() {
    return luminance(this.theme.frame.inner[1]) > 0.6;
  }

  dim(on: boolean, alpha = 0.45) {
    this.dimRect.tint = this.lightWindow ? shade(this.theme.hud.bar, 0.35) : 0x000000;
    gsap.to(this.dimRect, { alpha: on ? alpha : 0, duration: 0.3 });
  }

  /** Expanding soft ring. */
  shockwave(parent: Container, x: number, y: number, color: number, size = 1, delay = 0) {
    const s = new Sprite(softRing());
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.tint = color;
    s.blendMode = 'add';
    s.width = s.height = 60;
    parent.addChild(s);
    const end = 1500 * size * this.fx.shockwave;
    gsap.fromTo(s, { width: 60, height: 60, alpha: 1 }, {
      width: end, height: end * 0.85, alpha: 0, duration: 0.85, delay, ease: 'power2.out',
      onComplete: () => s.destroy(),
    });
  }

  sparkleBurst(x: number, y: number, count: number, colors: number[], speed = 260, extra: Partial<BurstOptions> = {}) {
    this.particles.burst({
      x, y, count, textures: [this.ptex.sparkle], colors, speed, gravity: 120, spread: Math.PI * 2,
      life: 0.7, scale: 0.75, additive: true, shrink: true, drag: 2.5, ...extra,
    });
  }

  toParticles(x: number, y: number) {
    const g = this.reels.view.toGlobal({ x, y });
    return this.particles.view.toLocal(g);
  }

  // ---------- win moments: each lives in its own file ----------

  smallWin(result: SpinResult, showAmount = true) {
    return smallWin(this, result, showAmount);
  }

  bigWin(result: SpinResult, tier: Exclude<WinTier, 'none' | 'small'>) {
    return bigWin(this, result, tier);
  }

  anticipation(on: boolean) {
    anticipation(this, on);
  }


  clearWins() {
    this.winTweens.forEach((t) => t.kill());
    this.winTweens = [];
    this.lineLayer.removeChildren().forEach((c) => destroyDeep(c));
    this.reels.undim();
  }

  antTimeline: gsap.core.Timeline | null = null;


  amountText(text: string, size: number) {
    const th = this.theme;
    const t = new Text({
      text,
      style: {
        fontFamily: displayFont(th), fontWeight: th.fonts.displayWeight as '400', fontSize: size,
        fill: vertical([[0, 0xffffff], [0.45, 0xfff3b0], [0.55, lighten(th.title.fill[2], 0.1)], [1, th.title.fill[2]]]),
        stroke: { color: th.title.outer, width: size * 0.16, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 6, distance: 4, angle: Math.PI / 2 },
        padding: 12,
      },
    });
    t.anchor.set(0.5);
    return t;
  }
}
