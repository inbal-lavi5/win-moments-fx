import { sfx } from '../audio/Sfx';
import gsap from 'gsap';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { displayFont, type Theme } from '../config/themes';
import { REELS, ROWS, type SpinResult, type WinTier } from '../game/math';
import { CELL, type Reels } from '../view/Reels';
import type { ParticleTextures } from '../view/textures';
import { glowFrame, horizontalStrip, lighten, luminance, rayWedge, shade, softRing, vertical } from '../view/paint';
import type { FxParams } from './presets';
import type { BurstOptions, Particles } from './Particles';

export const DESIGN_W = 1280;
export const DESIGN_H = 720;

/** Kill every tween on a display tree, then destroy it (no tween may touch a destroyed object). */
function destroyDeep(c: Container) {
  const walk = (n: Container) => {
    gsap.killTweensOf(n);
    gsap.killTweensOf(n.scale);
    n.children.forEach(walk);
  };
  walk(c);
  if (!c.destroyed) c.destroy({ children: true });
}

/** A big styled title: dark outer outline, gradient face, optional shine sweep. */
class Title {
  readonly view = new Container();
  private face: Text;
  private shine: Sprite;
  private shineMask: Text;

  constructor(text: string, size: number, theme: Theme, shine: boolean) {
    const t = theme.title;
    const base = {
      fontFamily: displayFont(theme), fontWeight: theme.fonts.displayWeight as '400', fontSize: size,
      letterSpacing: size * 0.02, align: 'center' as const, padding: 24,
    };
    const outer = new Text({
      text,
      style: {
        ...base, fill: t.outer, stroke: { color: t.outer, width: size * 0.26, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.7, blur: 16, distance: 10, angle: Math.PI / 2 },
      },
    });
    const grad = vertical(t.fill.map((c, i) => [i / (t.fill.length - 1), c] as [number, number]));
    this.face = new Text({ text, style: { ...base, fill: grad, stroke: { color: t.stroke, width: size * 0.12, join: 'round' } } });
    // thin bright inner edge on the top of the letters
    const rim = new Text({ text, style: { ...base, fill: 0x000000, stroke: { color: 0xffffff, width: 2, join: 'round' } } });
    rim.alpha = 0.35;
    rim.blendMode = 'add';
    rim.y = -1.5;
    [outer, this.face, rim].forEach((x) => x.anchor.set(0.5));
    this.view.addChild(outer, this.face, rim);

    this.shine = new Sprite(horizontalStrip([[0, 0xffffff, 0], [0.42, 0xffffff, 0], [0.5, 0xffffff, 0.85], [0.58, 0xffffff, 0], [1, 0xffffff, 0]]));
    this.shine.anchor.set(0.5);
    this.shine.height = size * 1.6;
    this.shine.width = size * 2.2;
    this.shine.skew.x = -0.35;
    this.shine.blendMode = 'add';
    this.shineMask = new Text({ text, style: { ...base, fill: 0xffffff } });
    this.shineMask.anchor.set(0.5);
    this.shine.mask = this.shineMask;
    this.shine.visible = shine;
    this.view.addChild(this.shineMask, this.shine);
    this.shine.x = -2000;
  }

  /** Sweep the shine across the letters every `every` seconds. */
  sweep(every: number) {
    if (!this.shine.visible) return null;
    const w = this.face.width;
    return gsap.fromTo(this.shine, { x: -w / 2 - this.shine.width }, { x: w / 2 + this.shine.width, duration: 0.7, ease: 'power1.inOut', repeat: -1, repeatDelay: every });
  }

  get width() {
    return this.face.width;
  }
}

/**
 * All win moments live here. Each method reads its numbers from `fx`,
 * so the GUI and the themes change the look without touching code.
 */
export class Effects {
  /** Drawn over the reels, under the big-win overlay */
  readonly lineLayer = new Container();
  /** Full-screen layer for dim, rays, titles and flash */
  readonly overlay = new Container();

  private dimRect = new Graphics();
  private flashRect = new Graphics();
  private skip: (() => void) | null = null;
  private winTweens: gsap.core.Animation[] = [];
  /** Design area and the point big wins centre on. */
  area = { w: DESIGN_W, h: DESIGN_H, cx: DESIGN_W / 2, cy: DESIGN_H / 2 - 50 };

  constructor(
    private shakeTarget: Container,
    private reels: Reels,
    private particles: Particles,
    private ptex: ParticleTextures,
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

  private sparkleBurst(x: number, y: number, count: number, colors: number[], speed = 260, extra: Partial<BurstOptions> = {}) {
    this.particles.burst({
      x, y, count, textures: [this.ptex.sparkle], colors, speed, gravity: 120, spread: Math.PI * 2,
      life: 0.7, scale: 0.75, additive: true, shrink: true, drag: 2.5, ...extra,
    });
  }

  private toParticles(x: number, y: number) {
    const g = this.reels.view.toGlobal({ x, y });
    return this.particles.view.toLocal(g);
  }

  // ---------- small win: lines + frames + spark + pulse + floating amount ----------

  async smallWin(result: SpinResult, showAmount = true): Promise<void> {
    const fx = this.fx;
    if (showAmount) sfx.smallWin();
    // On a light reel window additive light disappears: use solid colour instead.
    const light = this.lightWindow;
    const color = light ? this.theme.palette.primary : this.theme.palette.highlight;
    const core = light ? 0xffffff : lighten(color, 0.4);
    const blend = light ? 'normal' : 'add';
    const tl = gsap.timeline();
    this.reels.setLights('win');

    const cells = new Map<string, [number, number]>();
    result.wins.flatMap((w) => w.positions).forEach(([r, row]) => cells.set(`${r}-${row}`, [r, row]));
    this.reels.dimExcept(new Set(cells.keys()), fx.dimOthers, light);

    // glowing frames around winning symbols
    const frames = new Container();
    frames.blendMode = blend;
    this.lineLayer.addChild(frames);
    const frameAt = new Map<string, Container>();
    cells.forEach(([reel, row], key) => {
      const c = this.reels.cellCenter(reel, row);
      const f = new Container();
      const soft = new Sprite(glowFrame(CELL - 12, CELL - 12, 18, 8, 12));
      soft.anchor.set(0.5);
      soft.tint = color;
      soft.alpha = 0.75;
      const hard = new Graphics().roundRect(-CELL / 2 + 6, -CELL / 2 + 6, CELL - 12, CELL - 12, 18).stroke({ width: 3, color: core });
      f.addChild(soft, hard);
      f.position.set(c.x, c.y);
      f.alpha = 0;
      frames.addChild(f);
      frameAt.set(key, f);
      tl.fromTo(f, { alpha: 0 }, { alpha: fx.winFrame, duration: 0.25 }, 0.15);
      tl.fromTo(f.scale, { x: 1.15, y: 1.15 }, { x: 1, y: 1, duration: 0.35, ease: 'back.out(2)' }, 0.15);
      const pulse = new Graphics().roundRect(-CELL / 2 + 6, -CELL / 2 + 6, CELL - 12, CELL - 12, 18).stroke({ width: 2, color: core });
      f.addChild(pulse);
      this.winTweens.push(gsap.fromTo(pulse.scale, { x: 1, y: 1 }, { x: 1.08, y: 1.08, duration: 0.8, repeat: -1, ease: 'power1.out', delay: 0.6 }));
      this.winTweens.push(gsap.fromTo(pulse, { alpha: 1 }, { alpha: 0, duration: 0.8, repeat: -1, ease: 'power1.out', delay: 0.6 }));
    });

    const lineGroups: Container[] = [];
    result.wins.forEach((win, i) => {
      const group = new Container();
      this.lineLayer.addChild(group);
      lineGroups.push(group);
      const pts = win.positions.map(([reel, row]) => this.reels.cellCenter(reel, row));
      // lines continue a little past the first and last symbol
      const first = pts[0], last = pts[pts.length - 1];
      const path = [{ x: first.x - CELL * 0.45, y: first.y }, ...pts, { x: last.x + CELL * 0.45, y: last.y }];
      const glow = new Graphics();
      glow.blendMode = blend;
      const line = new Graphics();
      line.blendMode = blend;
      group.addChild(glow, line);
      const draw = { p: 0 };
      const at = i * 0.12;

      const trace = (g: Graphics, upto: number) => {
        g.moveTo(path[0].x, path[0].y);
        for (let k = 1; k <= Math.ceil(upto); k++) {
          const f = Math.min(1, upto - (k - 1));
          const a = path[k - 1], b = path[k];
          g.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
        }
      };
      tl.to(draw, {
        p: 1,
        duration: 0.35,
        ease: 'power2.out',
        onUpdate: () => {
          const upto = draw.p * (path.length - 1);
          glow.clear();
          // layered strokes fake a blur without a per-frame filter
          for (const [k, a] of [[6, 0.1], [4, 0.16], [2.6, 0.28]]) {
            trace(glow, upto);
            glow.stroke({ width: fx.lineWidth * k, color, alpha: a * fx.lineGlow, cap: 'round', join: 'round' });
          }
          line.clear();
          trace(line, upto);
          line.stroke({ width: fx.lineWidth * 1.8, color: light ? shade(color, 0.2) : color, alpha: 0.9, cap: 'round', join: 'round' });
          trace(line, upto);
          line.stroke({ width: Math.max(1.5, fx.lineWidth * 0.6), color: 0xffffff, alpha: 0.95, cap: 'round', join: 'round' });
        },
      }, at);
      // after the draw-in, the glow breathes
      this.winTweens.push(gsap.to(glow, { alpha: 0.45, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 0.6 + at }));

      // travelling spark along the line
      const spark = new Container();
      const halo = new Sprite(this.ptex.glow);
      halo.anchor.set(0.5);
      halo.width = halo.height = 90;
      halo.tint = color;
      const star = new Sprite(this.ptex.sparkle);
      star.anchor.set(0.5);
      star.scale.set(0.9);
      spark.addChild(halo, star);
      spark.blendMode = 'add';
      spark.alpha = 0;
      group.addChild(spark);
      const seg: number[] = [0];
      for (let k = 1; k < path.length; k++) seg.push(seg[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
      const total = seg[seg.length - 1];
      const run = { d: 0 };
      this.winTweens.push(gsap.to(run, {
        d: total,
        duration: fx.sparkTime,
        delay: 0.3 + at,
        repeat: -1,
        repeatDelay: 0.5,
        ease: 'power1.inOut',
        onStart: () => (spark.alpha = 1),
        onUpdate: () => {
          let k = 1;
          while (k < seg.length - 1 && seg[k] < run.d) k++;
          const f = (run.d - seg[k - 1]) / (seg[k] - seg[k - 1] || 1);
          spark.x = path[k - 1].x + (path[k].x - path[k - 1].x) * f;
          spark.y = path[k - 1].y + (path[k].y - path[k - 1].y) * f;
          spark.alpha = Math.min(1, Math.sin((run.d / total) * Math.PI) * 2);
          star.rotation += 0.15;
        },
      }));

      // Squash, then pop, then settle: anticipation and follow-through.
      win.positions.forEach(([reel, row], k) => {
        const s = this.reels.spriteAt(reel, row);
        const base = s.scale.x;
        tl.to(s.scale, { x: base * fx.pulseSquash, y: base * fx.pulseSquash, duration: fx.pulseDuration * 0.2, ease: 'power1.in' }, at + 0.2 + k * 0.05)
          .to(s.scale, { x: base * fx.symbolPulse, y: base * fx.symbolPulse, duration: fx.pulseDuration * 0.35, ease: 'back.out(3)' })
          .to(s.scale, { x: base, y: base, duration: fx.pulseDuration * 0.45, ease: 'power2.inOut' });
      });
    });

    // Several lines: after the reveal, present them one at a time so they stay readable
    if (lineGroups.length > 1) {
      const hold = 0.9;
      const allFrames = [...frameAt.values()];
      const cycle = gsap.timeline({ repeat: -1, delay: 1.2 });
      cycle.to(lineGroups, { alpha: 0.1, duration: 0.25 }, 0).to(allFrames, { alpha: fx.winFrame * 0.25, duration: 0.25 }, 0);
      result.wins.forEach((win, k) => {
        const g = lineGroups[k];
        const fs = win.positions.map(([r, row]) => frameAt.get(`${r}-${row}`)!);
        const t0 = 0.25 + k * hold;
        cycle.to(g, { alpha: 1, duration: 0.2 }, t0).to(fs, { alpha: fx.winFrame, duration: 0.2 }, t0)
          .to(g, { alpha: 0.1, duration: 0.2 }, t0 + hold - 0.2).to(fs, { alpha: fx.winFrame * 0.25, duration: 0.2 }, t0 + hold - 0.2);
      });
      const tEnd = 0.25 + lineGroups.length * hold;
      cycle.to(lineGroups, { alpha: 1, duration: 0.3 }, tEnd).to(allFrames, { alpha: fx.winFrame, duration: 0.3 }, tEnd);
      cycle.to({}, { duration: 1.5 }, tEnd + 0.3);
      this.winTweens.push(cycle);
    }

    // Sparkles on each winning cell
    tl.call(() => {
      cells.forEach(([reel, row]) => {
        const c = this.reels.cellCenter(reel, row);
        const p = this.toParticles(c.x, c.y);
        if (light) this.sparkleBurst(p.x, p.y, 7, [color, this.theme.palette.accent], 260, { additive: false });
        else this.sparkleBurst(p.x, p.y, 7, [color, 0xffffff]);
      });
    }, [], 0.3);

    // Floating amount (skipped when a big win shows its own counter)
    if (!showAmount) {
      await tl;
      return;
    }
    const amount = new Container();
    const txt = this.amountText(result.total.toLocaleString('en-US'), 64);
    const pw = Math.max(200, txt.width + 70);
    const pill = new Graphics()
      .roundRect(-pw / 2, -42, pw, 84, 42).fill(vertical([[0, shade(this.theme.hud.bar, 0.4), 0.85], [1, this.theme.hud.bar, 0.7]]))
      .roundRect(-pw / 2, -42, pw, 84, 42).stroke({ width: 3, fill: vertical([[0, lighten(this.theme.palette.highlight, 0.5)], [1, this.theme.title.stroke]]) });
    const halo = new Sprite(this.ptex.glow);
    halo.anchor.set(0.5);
    halo.width = pw * 2;
    halo.height = 220;
    halo.tint = this.theme.title.glow;
    halo.alpha = light ? 0.35 : 0.6;
    halo.blendMode = 'add';
    amount.addChild(halo, pill, txt);
    const cy = this.reels.height / 2;
    amount.position.set(this.reels.width / 2, cy);
    amount.alpha = 0;
    this.lineLayer.addChild(amount);
    tl.fromTo(amount, { alpha: 0 }, { alpha: 1, duration: 0.2 }, 0.35)
      .fromTo(amount.scale, { x: 0.4, y: 0.4 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(3)' }, 0.35)
      .to(amount, { alpha: 0, y: cy - 30, duration: 0.35, ease: 'power1.in' }, '+=0.7');

    await tl;
    this.reels.setLights('idle');
  }

  clearWins() {
    this.winTweens.forEach((t) => t.kill());
    this.winTweens = [];
    this.lineLayer.removeChildren().forEach((c) => destroyDeep(c));
    this.reels.undim();
  }

  // ---------- big and mega win ----------

  private rays(parent: Container, count: number, alpha: number, len: number, reverse: boolean) {
    const { highlight, primary } = this.theme.palette;
    const rays = new Container();
    rays.position.set(this.area.cx, this.area.cy);
    const tex = rayWedge();
    for (let i = 0; i < count; i++) {
      const r = new Sprite(tex);
      r.anchor.set(0, 0.5);
      r.width = len * (i % 2 ? 0.8 : 1);
      r.height = ((Math.PI * 2 * len) / count) * 0.34;
      r.rotation = (Math.PI * 2 * i) / count;
      r.tint = i % 2 ? lighten(primary, 0.3) : lighten(highlight, 0.4);
      rays.addChild(r);
    }
    rays.blendMode = 'add';
    rays.alpha = 0;
    parent.addChild(rays);
    gsap.to(rays, { alpha, duration: 0.6 });
    gsap.fromTo(rays.scale, { x: 0.3, y: 0.3 }, { x: 1, y: 1, duration: 0.8, ease: 'power3.out' });
    gsap.to(rays, { rotation: (reverse ? -1 : 1) * Math.PI * 2, duration: (1 / Math.max(0.01, this.fx.raySpeed)) * 4 * (reverse ? 1.6 : 1), repeat: -1, ease: 'none' });
    return rays;
  }

  private fountain(mega: boolean, count: number) {
    const fx = this.fx;
    const { w, h } = this.area;
    const textures = this.theme.particles.map((p) => this.ptex[p]);
    const common = {
      count, textures, colors: this.theme.particleColors, gravity: fx.particleGravity,
      untinted: [this.ptex.coin], flipping: [this.ptex.coin, this.ptex.confetti], life: 2.4,
      additive: this.theme.particleAdditive ?? false,
    };
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = w / 2 + side * (w * 0.22 + Math.random() * 60);
    const y = Math.min(h + 30, this.area.cy + 470);
    this.particles.burst({ ...common, x, y, speed: fx.particleSpeed * (mega ? 1.15 : 1), spread: Math.PI * 0.35 });
  }

  async bigWin(result: SpinResult, tier: Exclude<WinTier, 'none' | 'small'>): Promise<void> {
    const fx = this.fx;
    const mega = tier === 'mega';
    const duration = mega ? fx.megaWinDuration : fx.bigWinDuration;
    const { highlight } = this.theme.palette;
    const glowCol = this.theme.title.glow;
    const { cx, cy } = this.area;

    const layer = new Container();
    this.overlay.addChild(layer);
    this.dim(true, 0.74);

    const rays = [this.rays(layer, fx.rayCount, fx.rayGlow * (mega ? 1 : 0.7), 900, false)];
    if (mega) rays.push(this.rays(layer, Math.max(4, Math.round(fx.rayCount * 0.75)), fx.rayGlow * 0.6, 700, true));

    // soft glow behind the title
    const glow = new Sprite(this.ptex.glow);
    glow.anchor.set(0.5);
    glow.position.set(cx, cy - 20);
    glow.tint = glowCol;
    glow.blendMode = 'add';
    glow.scale.set(0);
    glow.alpha = this.lightWindow ? 0.3 : 0.6;
    layer.addChild(glow);
    gsap.to(glow.scale, { x: 7, y: 4.2, duration: 0.6, ease: 'back.out(2)' });

    const titleBox = new Container();
    titleBox.position.set(cx, cy - 46);
    layer.addChild(titleBox);
    const counterBox = new Container();
    counterBox.position.set(cx, cy + 72);
    layer.addChild(counterBox);

    const plaque = new Graphics();
    counterBox.addChild(plaque);
    const counter = this.amountText('0', 84);
    counterBox.addChild(counter);
    const paintPlaque = () => {
      const w = Math.max(300, counter.width + 90);
      plaque.clear()
        .roundRect(-w / 2, -50, w, 100, 50).fill(vertical([[0, 0x000000, 0.75], [1, 0x000000, 0.45]]))
        .roundRect(-w / 2, -50, w, 100, 50).stroke({ width: 3, fill: vertical([[0, lighten(highlight, 0.5)], [1, this.theme.title.stroke]]) });
    };
    paintPlaque();
    counterBox.alpha = 0;

    const tweens: gsap.core.Animation[] = [];
    let title: Title | null = null;
    const showTitle = (text: string, size: number) => {
      const old = title;
      if (old) {
        gsap.killTweensOf(old.view);
        gsap.killTweensOf(old.view.scale);
        gsap.to(old.view.scale, { x: 1.6, y: 1.6, duration: 0.25, ease: 'power2.in' });
        gsap.to(old.view, { alpha: 0, duration: 0.25 });
        gsap.delayedCall(0.3, () => destroyDeep(old.view));
      }
      const t = new Title(text, size, this.theme, fx.titleShine > 0);
      titleBox.addChild(t.view);
      title = t;
      // slam in: big and transparent, land with a punch, squash and settle
      const land = gsap.timeline();
      land.fromTo(t.view.scale, { x: 2.6, y: 2.6 }, { x: 1, y: 1, duration: 0.32, ease: 'power3.in' }, 0)
        .fromTo(t.view, { alpha: 0 }, { alpha: 1, duration: 0.2 }, 0)
        .call(() => {
          if (text === 'MEGA WIN') sfx.megaUpgrade(duration * 0.62);
          else sfx.bigWinSlam(mega, mega ? duration * 0.38 : duration);
          this.flash(0xffffff, fx.flashAlpha);
          this.shake(fx.shakeIntensity * (mega ? 1.4 : 1), fx.shakeDuration);
          this.shockwave(layer, cx, cy - 40, glowCol, 1);
          this.shockwave(layer, cx, cy - 40, 0xffffff, 0.7, 0.08);
          this.sparkleBurst(cx, cy - 46, 26, [0xffffff, highlight, glowCol], 700, { life: 0.9, scale: 1 });
        }, [], 0.32)
        .to(t.view.scale, { x: 1.12, y: 0.86, duration: 0.08, ease: 'power1.out' }, 0.32)
        .to(t.view.scale, { x: 1, y: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)' }, 0.4)
        .to(t.view.scale, { x: 1.05, y: 1.05, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 1.0);
      tweens.push(land);
      const sw = t.sweep(1.1 / Math.max(0.1, fx.titleShine));
      if (sw) tweens.push(sw);
    };

    showTitle('BIG WIN', 104);
    tweens.push(gsap.to(counterBox, { alpha: 1, duration: 0.3, delay: 0.35 }));
    tweens.push(gsap.fromTo(counterBox.scale, { x: 0.4, y: 0.4 }, { x: 1, y: 1, duration: 0.5, delay: 0.35, ease: 'back.out(2.5)' }));

    // mega: starts as BIG WIN and upgrades part way through the count
    if (mega) {
      tweens.push(gsap.delayedCall(duration * 0.38, () => {
        showTitle('MEGA WIN', 118);
        gsap.to(glow.scale, { x: 9, y: 5.4, duration: 0.5, ease: 'back.out(2)' });
        this.fountain(true, Math.round(fx.particleCount / 4));
      }));
    }

    // counter with a gentle tick pulse
    const count = { v: 0 };
    let lastStep = 0;
    const countTween = gsap.to(count, {
      v: result.total,
      duration: duration * 0.75,
      delay: 0.35,
      ease: 'power1.out',
      onUpdate: () => {
        counter.text = Math.floor(count.v).toLocaleString('en-US');
        const step = Math.floor(count.v / Math.max(1, result.total / 12));
        if (step !== lastStep) {
          lastStep = step;
          gsap.fromTo(counter.scale, { x: 1.06, y: 1.06 }, { x: 1, y: 1, duration: 0.15 });
          sfx.tick(count.v / Math.max(1, result.total));
          paintPlaque();
        }
      },
      onComplete: () => {
        sfx.counterEnd();
        paintPlaque();
        gsap.fromTo(counter.scale, { x: 1.3, y: 1.3 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
        this.sparkleBurst(cx, cy + 72, 18, [0xffffff, highlight], 420);
      },
    });

    // coin fountains in waves, alternating sides
    const waves = gsap.timeline();
    const waveCount = mega ? 10 : 6;
    for (let i = 0; i < waveCount; i++) {
      waves.call(() => {
        this.fountain(mega, Math.round(fx.particleCount / waveCount));
        sfx.coins(mega ? 5 : 3, 0.6);
      }, [], 0.3 + i * (duration * 0.7 / waveCount));
    }
    // twinkles around the title
    const twinkle = gsap.timeline({ repeat: -1, delay: 0.6 });
    twinkle.call(() => {
      const w = (title?.width ?? 400) * 0.55;
      this.sparkleBurst(cx + (Math.random() * 2 - 1) * w, cy - 46 + (Math.random() * 2 - 1) * 50, 3, [0xffffff, highlight], 80, { life: 0.6, scale: 1.1 });
    }, [], 0.12);

    // Wait for the duration, or a tap
    await new Promise<void>((resolve) => {
      const done = gsap.delayedCall(duration, () => resolve());
      this.skip = () => {
        done.kill();
        countTween.progress(1);
        resolve();
      };
    });
    this.skip = null;
    sfx.stopMusic();

    // Exit: title lifts away, counter drops, everything fades
    waves.kill();
    twinkle.kill();
    tweens.forEach((t) => t.kill());
    const exit = gsap.timeline();
    const tv = (title as Title | null)?.view;
    if (tv) {
      gsap.killTweensOf(tv.scale);
      exit.to(tv.scale, { x: 1.25, y: 1.25, duration: 0.4, ease: 'power2.in' }, 0).to(tv, { alpha: 0, duration: 0.35 }, 0.05);
    }
    exit.to(counterBox, { y: counterBox.y + 40, alpha: 0, duration: 0.35, ease: 'power2.in' }, 0)
      .to(layer, { alpha: 0, duration: 0.45, ease: 'power1.in' }, 0.1);
    this.dim(false);
    await exit;
    destroyDeep(layer);
  }

  private antTimeline: gsap.core.Timeline | null = null;

  /** Anticipation on: push the stopped reels back and stream sparkles up the last one. */
  anticipation(on: boolean) {
    const last = REELS - 1;
    this.antTimeline?.kill();
    this.antTimeline = null;
    if (!on) {
      this.reels.undim();
      return;
    }
    const keep = new Set(Array.from({ length: ROWS }, (_, r) => `${last}-${r}`));
    this.reels.dimExcept(keep, 0.5, this.lightWindow);
    const light = this.lightWindow;
    const { highlight, primary, accent } = this.theme.palette;
    this.antTimeline = gsap.timeline({ repeat: -1 });
    this.antTimeline.call(() => {
      const c = this.reels.cellCenter(last, ROWS - 1);
      const p = this.toParticles(c.x + (Math.random() - 0.5) * CELL * 0.8, c.y + CELL * 0.5);
      this.particles.burst({
        x: p.x, y: p.y, count: 2, textures: [this.ptex.sparkle], colors: light ? [primary, accent] : [highlight, 0xffffff],
        speed: 520, gravity: -150, spread: 0.3, life: 0.9, scale: 0.7, additive: !light, shrink: true, drag: 0.5,
      });
    }, [], 0.06);
  }

  private amountText(text: string, size: number) {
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
