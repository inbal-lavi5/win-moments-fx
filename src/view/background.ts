import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Theme } from '../config/themes';
import { lighten, linear, mix, radial, rayWedge, shade, shaft, softDot, vertical, verticalStrip, vignette } from './paint';
import { starPts } from './symbols';

/** Something that moves on its own: twinkles, drifts, sways. */
interface Mover {
  s: Sprite | Container;
  update: (t: number, dt: number, k: number) => void;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Themed background scene, painted procedurally for a w x h design area.
 * Everything outside that area is filled with the edge colours so
 * letterboxing never shows a seam.
 */
export class Background {
  readonly view = new Container();
  private movers: Mover[] = [];
  private time = 0;
  private theme!: Theme;
  private w = 1280;
  private h = 720;
  /** Ambient motion multiplier (fx.ambient). */
  ambient = 1;

  build(theme: Theme, w: number, h: number) {
    this.theme = theme;
    this.w = w;
    this.h = h;
    this.view.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.movers = [];
    if (theme.scene === 'desert') this.desert();
    else if (theme.scene === 'space') this.space();
    else this.candy();
  }

  rebuild(w: number, h: number) {
    if (this.theme && (w !== this.w || h !== this.h)) this.build(this.theme, w, h);
  }

  update(dt: number) {
    const k = this.ambient;
    this.time += dt * k;
    for (const m of this.movers) m.update(this.time, dt * k, k);
  }

  // ---------- helpers ----------

  private sky(stops: [number, number][]) {
    const { w, h } = this;
    const top = new Graphics().rect(-3000, -3000, w + 6000, 3000).fill(stops[0][1]);
    const bot = new Graphics().rect(-3000, h, w + 6000, 3000).fill(stops[stops.length - 1][1]);
    const grad = new Sprite(verticalStrip(stops));
    grad.position.set(-3000, 0);
    grad.width = w + 6000;
    grad.height = h;
    this.view.addChild(top, bot, grad);
  }

  private sprite(tex: Texture, x: number, y: number, w: number, h: number, tint: number, alpha: number, add = true) {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.width = w;
    s.height = h;
    s.tint = tint;
    s.alpha = alpha;
    if (add) s.blendMode = 'add';
    this.view.addChild(s);
    return s;
  }

  private vignette(color: number, strength: number) {
    const { w, h } = this;
    const v = new Sprite(vignette(color, strength));
    v.position.set(-w * 0.15, -h * 0.15);
    v.width = w * 1.3;
    v.height = h * 1.3;
    this.view.addChild(v);
    // solid beyond the vignette so the letterbox is the edge colour
    const edge = new Graphics()
      .rect(-3000, -3000, w + 6000, 3000 - h * 0.15 + 1)
      .rect(-3000, h * 1.15 - 1, w + 6000, 3000)
      .rect(-3000, -h * 0.15, 3000 - w * 0.15 + 1, h * 1.3)
      .rect(w * 1.15 - 1, -h * 0.15, 3000, h * 1.3)
      .fill({ color, alpha: strength });
    this.view.addChild(edge);
  }

  private twinkles(n: number, area: { x: number; y: number; w: number; h: number }, tint: number[], size: [number, number], alpha: [number, number]) {
    const tex = softDot(0.45);
    for (let i = 0; i < n; i++) {
      const sz = rnd(size[0], size[1]) * (Math.random() < 0.08 ? 2.2 : 1);
      const s = this.sprite(tex, area.x + Math.random() * area.w, area.y + Math.random() * area.h, sz, sz, tint[i % tint.length], 0);
      const base = rnd(alpha[0], alpha[1]), speed = rnd(0.6, 2.2), phase = Math.random() * 10;
      this.movers.push({ s, update: (t) => (s.alpha = base * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * speed + phase)))) });
    }
  }

  /** Slowly rising motes (dust, sugar, sparkles) that wrap around. */
  private motes(n: number, tex: Texture, tint: number[], size: [number, number], alpha: number, rise: number) {
    const { w, h } = this;
    for (let i = 0; i < n; i++) {
      const sz = rnd(size[0], size[1]);
      const s = this.sprite(tex, Math.random() * w, Math.random() * h, sz, sz, tint[i % tint.length], alpha);
      const vy = rnd(0.4, 1) * rise, sway = rnd(10, 30), phase = Math.random() * 10, x0 = s.x, a0 = alpha * rnd(0.4, 1);
      this.movers.push({
        s,
        update: (t, dt) => {
          s.y -= vy * dt;
          if (s.y < -20) s.y = h + 20;
          s.x = x0 + Math.sin(t * 0.5 + phase) * sway;
          s.alpha = a0 * (0.5 + 0.5 * Math.sin(t * 1.3 + phase));
        },
      });
    }
  }

  private shafts(n: number, x: number, color: number, alpha: number) {
    const { h } = this;
    for (let i = 0; i < n; i++) {
      const s = new Sprite(shaft());
      s.anchor.set(0.5, 0);
      s.position.set(x + (i - (n - 1) / 2) * 120, -60);
      s.width = rnd(140, 260);
      s.height = h * 1.15;
      s.tint = color;
      s.alpha = alpha * rnd(0.6, 1);
      s.blendMode = 'add';
      const base = (i - (n - 1) / 2) * 0.16, phase = Math.random() * 6, a0 = s.alpha;
      this.view.addChild(s);
      this.movers.push({
        s,
        update: (t) => {
          s.rotation = base + Math.sin(t * 0.25 + phase) * 0.05;
          s.alpha = a0 * (0.7 + 0.3 * Math.sin(t * 0.6 + phase));
        },
      });
    }
  }

  // ---------- scenes ----------

  private desert() {
    const { w, h } = this;
    this.sky([[0, 0x07061c], [0.35, 0x1c1446], [0.6, 0x4a2350], [0.76, 0xa84a3c], [0.84, 0xf0a050], [0.86, 0x6a3a2a], [1, 0x1a0e14]]);
    this.twinkles(90, { x: 0, y: 0, w, h: h * 0.5 }, [0xffffff, 0xffe8c0], [2, 5], [0.4, 0.9]);
    // setting sun glow behind the reels
    this.sprite(softDot(), w / 2, h * 0.84, w * 1.3, h * 0.7, 0xff8a3a, 0.55);
    this.sprite(softDot(0.2), w / 2, h * 0.86, 360, 200, 0xffd27a, 0.6);
    // far and near pyramids
    const far = new Graphics();
    const pyr = (g: Graphics, cx: number, base: number, hw: number, ht: number, c: number, lit: number) => {
      g.poly([cx, base - ht, cx + hw, base, cx - hw, base]).fill(c);
      g.poly([cx, base - ht, cx - hw, base, cx - hw * 0.15, base]).fill({ color: lit, alpha: 0.5 });
      g.moveTo(cx, base - ht).lineTo(cx - hw, base).stroke({ width: 2, color: 0xffb070, alpha: 0.35 });
    };
    const horizon = h * 0.86;
    pyr(far, w * 0.2, horizon, 240, 190, 0x4a2448, 0x8a3a48);
    pyr(far, w * 0.06, horizon, 150, 120, 0x40203f, 0x7a3444);
    pyr(far, w * 0.84, horizon, 280, 220, 0x4a2448, 0x8a3a48);
    pyr(far, w * 0.98, horizon, 140, 110, 0x40203f, 0x7a3444);
    this.view.addChild(far);
    // haze over the far layer
    this.sprite(verticalStrip([[0, 0xff9a5a, 0], [0.7, 0xff9a5a, 0.25], [1, 0xff9a5a, 0]]), w / 2, horizon - 40, w * 3, 160, 0xffffff, 1);
    const dunes = new Graphics();
    dunes.moveTo(-3000, horizon + 10).lineTo(0, horizon + 4).bezierCurveTo(w * 0.25, horizon - 30, w * 0.4, horizon + 30, w * 0.6, horizon + 10)
      .bezierCurveTo(w * 0.8, horizon - 10, w * 0.9, horizon - 30, w, horizon).lineTo(w + 3000, horizon).lineTo(w + 3000, h + 3000).lineTo(-3000, h + 3000).closePath()
      .fill(vertical([[0, 0x5a2e2a], [0.05, 0x2a1418], [1, 0x0e070c]]));
    dunes.moveTo(-3000, horizon + 10).lineTo(0, horizon + 4).bezierCurveTo(w * 0.25, horizon - 30, w * 0.4, horizon + 30, w * 0.6, horizon + 10)
      .bezierCurveTo(w * 0.8, horizon - 10, w * 0.9, horizon - 30, w, horizon).lineTo(w + 3000, horizon)
      .stroke({ width: 2, color: 0xffb070, alpha: 0.5 });
    this.view.addChild(dunes);
    this.shafts(5, w / 2, 0xffc890, 0.12);
    // temple pillars framing the scene
    // (only on wide screens: on a phone the narrow strip of column and its gold bands looked out of place)
    if (w > h) for (const x of [-10, w + 10]) this.pillar(x, h, x < 0 ? 1 : -1);
    this.motes(40, softDot(0.3), [0xffd27a, 0xffe8b0], [3, 7], 0.7, 18);
    this.vignette(0x000000, 0.8);
  }

  private pillar(x: number, h: number, dir: number) {
    const g = new Graphics();
    const w = 96;
    const x0 = dir > 0 ? x : x - w;
    // solid wall beyond the column so wide letterboxes stay dark
    g.rect(dir > 0 ? x0 - 3000 : x0 + w, -3000, 3000, h + 6000).fill(0x0a0612);
    // rounded column: lit on the side facing the sunset
    g.rect(x0, -3000, w, h + 6000).fill(linear([[0, 0x1a0f24], [dir > 0 ? 0.7 : 0.3, 0x4a2a3a], [1, 0x140a1c]], 0, 0.5, 1, 0.5));
    for (let i = 1; i < 6; i++) g.rect(x0 + (w * i) / 6 - 1, -3000, 2, h + 6000).fill({ color: 0x000000, alpha: 0.25 });
    // capital and gold bands
    g.rect(x0 - 10, h * 0.06, w + 20, 26).fill(vertical([[0, 0xfff0b0], [0.5, 0xb8862a], [1, 0x4a2a10]]));
    g.rect(x0 - 4, h * 0.06 + 26, w + 8, 8).fill(0x2a1418);
    for (const y of [h * 0.5, h * 0.78]) g.rect(x0, y, w, 10).fill(vertical([[0, 0xffe38a], [1, 0x7a4a14]]));
    g.rect(x0, -3000, w, h + 6000).fill(vertical([[0, 0x000000, 0.55], [0.4, 0x000000, 0], [1, 0x000000, 0.6]]));
    this.view.addChild(g);
  }

  private space() {
    const { w, h } = this;
    this.sky([[0, 0x02021a], [0.45, 0x0b0930], [0.8, 0x1a0b40], [1, 0x0a0420]]);
    // nebula clouds drifting
    const neb: [number, number, number, number, number, number][] = [
      [0.18, 0.3, 900, 520, 0x7b2ff7, 0.32], [0.8, 0.22, 800, 480, 0xff3cac, 0.22], [0.6, 0.8, 1000, 520, 0x00a0ff, 0.2],
      [0.1, 0.85, 700, 420, 0xff3cac, 0.18], [0.45, 0.45, 600, 360, 0x4a2ad0, 0.25], [0.95, 0.7, 600, 600, 0x7b2ff7, 0.25],
    ];
    neb.forEach(([x, y, sw, sh, c, a], i) => {
      const s = this.sprite(softDot(), x * w, y * h, sw, sh, c, a);
      const x0 = s.x, y0 = s.y, ph = i * 1.7;
      this.movers.push({ s, update: (t) => { s.x = x0 + Math.sin(t * 0.08 + ph) * 40; s.y = y0 + Math.cos(t * 0.06 + ph) * 25; s.rotation = Math.sin(t * 0.05 + ph) * 0.2; } });
    });
    this.twinkles(230, { x: -200, y: -100, w: w + 400, h: h + 200 }, [0xffffff, 0xbfe8ff, 0xffd6f0], [1.5, 4.5], [0.4, 1]);
    // a few big cross-shaped stars
    for (let i = 0; i < 8; i++) {
      const g = new Graphics().poly(starPts(4, 14, 1.6)).fill(0xffffff);
      g.position.set(rnd(0, w), rnd(0, h * 0.7));
      g.blendMode = 'add';
      const sc = rnd(0.5, 1.2), ph = Math.random() * 6;
      this.view.addChild(g);
      this.movers.push({ s: g, update: (t) => { const k = 0.5 + 0.5 * Math.sin(t * 1.2 + ph); g.alpha = 0.3 + 0.7 * k; g.scale.set(sc * (0.7 + 0.3 * k)); } });
    }
    // big planet in the lower left, small moon upper right
    const pl = new Graphics();
    pl.circle(w * 0.06, h * 1.02, 230).fill(radial([[0, 0xff8ad8], [0.35, 0xa03ad0], [0.75, 0x2a0a6a], [1, 0x0a0420]], 0.7, 0.2, 0.75));
    this.view.addChild(pl);
    this.sprite(softDot(), w * 0.06, h * 1.02, 620, 620, 0xb04aff, 0.35);
    const moon = new Graphics().circle(w * 0.9, h * 0.16, 34).fill(radial([[0, 0xe8f4ff], [0.5, 0x8a98c8], [1, 0x1a1a3a]], 0.3, 0.3, 0.75));
    moon.circle(w * 0.9 + 8, h * 0.16 + 6, 6).fill({ color: 0x5a6090, alpha: 0.5 }).circle(w * 0.9 - 10, h * 0.16 - 8, 4).fill({ color: 0x5a6090, alpha: 0.5 });
    this.view.addChild(moon);
    this.sprite(softDot(), w * 0.9, h * 0.16, 160, 160, 0x9ab4ff, 0.3);
    // shooting star every few seconds
    const streak = this.sprite(rayWedge(), 0, 0, 240, 10, 0xbfe8ff, 0);
    streak.anchor.set(0, 0.5);
    let next = 2;
    this.movers.push({
      s: streak,
      update: (t) => {
        const p = t - next;
        if (p > 1.2) { next = t + rnd(3, 6); streak.alpha = 0; return; }
        if (p < 0) return;
        if (p < 0.02) { streak.position.set(rnd(w * 0.3, w), rnd(-20, h * 0.3)); streak.rotation = Math.PI * 0.82; }
        streak.x -= 14;
        streak.y += 7;
        streak.alpha = Math.sin((p / 1.2) * Math.PI) * 0.9;
      },
    });
    this.vignette(0x000000, 0.75);
  }

  private candy() {
    const { w, h } = this;
    this.sky([[0, 0xff8cc6], [0.45, 0xffbfdc], [0.75, 0xffe0ee], [1, 0xffc3df]]);
    // soft diagonal candy stripes
    const st = new Graphics();
    for (let x = -h; x < w + h; x += 90) st.poly([x, 0, x + 40, 0, x + 40 - h * 0.6, h, x - h * 0.6, h]).fill({ color: 0xffffff, alpha: 0.08 });
    this.view.addChild(st);
    this.sprite(softDot(), w / 2, h * 0.45, w * 1.2, h * 0.9, 0xffffff, 0.45, false);
    // bokeh
    const cols = [0xffffff, 0xfff0a0, 0xb8f0ff, 0xd8c8ff, 0xffd0e8];
    for (let i = 0; i < 26; i++) {
      const sz = rnd(30, 110);
      const s = this.sprite(softDot(0.7), rnd(0, w), rnd(0, h), sz, sz, cols[i % cols.length], rnd(0.15, 0.4), false);
      const y0 = s.y, ph = Math.random() * 6, a0 = s.alpha;
      this.movers.push({ s, update: (t) => { s.y = y0 + Math.sin(t * 0.3 + ph) * 18; s.alpha = a0 * (0.6 + 0.4 * Math.sin(t * 0.7 + ph)); } });
    }
    // cotton-candy clouds
    const cloud = (cx: number, cy: number, sc: number, c: number) => {
      const g = new Graphics();
      [[0, 0, 60], [55, 10, 48], [-55, 12, 44], [25, -28, 42], [-25, -22, 38], [90, 24, 32], [-90, 26, 30]].forEach(([x, y, r]) =>
        g.circle(x * sc, y * sc, r * sc).fill(c));
      g.position.set(cx, cy);
      g.alpha = 0.85;
      this.view.addChild(g);
      const x0 = cx, ph = Math.random() * 6;
      this.movers.push({ s: g, update: (t) => (g.x = x0 + Math.sin(t * 0.1 + ph) * 30) });
    };
    cloud(w * 0.08, h * 0.18, 1.1, 0xffffff);
    cloud(w * 0.93, h * 0.12, 0.9, 0xfff4fa);
    cloud(w * 0.92, h * 0.5, 0.7, 0xffeaf5);
    cloud(w * 0.05, h * 0.62, 0.8, 0xfff4fa);
    // gumdrop hills along the bottom
    const hills: [number, number, number, number][] = [
      [0.02, 0.98, 210, 0x9be8d0], [0.2, 1.02, 160, 0xffd27a], [0.85, 1.0, 230, 0xc9b0ff], [0.99, 0.95, 150, 0x8fd4ff], [0.5, 1.12, 260, 0xffa8cf],
    ];
    for (const [x, y, r, c] of hills) {
      const g = new Graphics();
      g.ellipse(x * w, y * h, r, r * 0.8).fill(linear([[0, lighten(c, 0.5)], [0.5, c], [1, shade(c, 0.25)]], 0.3, 0, 0.7, 1));
      g.ellipse(x * w - r * 0.3, y * h - r * 0.5, r * 0.3, r * 0.12).fill({ color: 0xffffff, alpha: 0.6 });
      for (let i = 0; i < 14; i++) {
        const a = rnd(Math.PI * 1.1, Math.PI * 1.9), d = rnd(0.2, 0.9);
        g.circle(x * w + Math.cos(a) * r * d, y * h + Math.sin(a) * r * 0.8 * d, 2.5).fill({ color: 0xffffff, alpha: 0.7 });
      }
      this.view.addChild(g);
    }
    // lollipops on the hills
    for (const [x, y, s, c] of [[0.06, 0.62, 1, 0xff5c8a], [0.95, 0.66, 0.8, 0x9b5de5]] as const) {
      const g = new Graphics();
      g.roundRect(-5, 0, 10, 160, 5).fill(0xffffff);
      g.circle(0, -10, 50).fill(radial([[0, lighten(c, 0.5)], [0.7, c], [1, shade(c, 0.3)]], 0.35, 0.3, 0.7));
      for (let t = 0, pts: number[] = []; t <= Math.PI * 5; t += 0.15) {
        const r = 3 + t * 3;
        pts.push(Math.cos(t) * r, -10 + Math.sin(t) * r);
        if (t + 0.15 > Math.PI * 5) g.poly(pts, false).stroke({ width: 7, color: 0xffffff, alpha: 0.85 });
      }
      g.position.set(x * w, y * h);
      g.scale.set(s);
      g.rotation = x < 0.5 ? -0.12 : 0.12;
      this.view.addChildAt(g, this.view.children.length - 5);
    }
    this.motes(36, softDot(0.5), [0xffffff, 0xfff6c0], [3, 8], 0.9, 14);
    this.vignette(mix(0xc2185b, 0xff5fa8, 0.3), 0.35);
  }
}
