import { BlurFilter, Container, Graphics, Sprite, type FillInput } from 'pixi.js';
import type { IconId, PlaceholderShape, SymbolArt } from '../config/themes';
import { bodyGradient, lighten, linear, radial, shade, softDot } from './paint';

/*
 * Procedural slot icons. Every icon is built from "solids": closed paths that
 * get the same material treatment, lit from the top-left:
 *   drop shadow -> dark outline (drawn first, so overlapping parts merge)
 *   -> gradient body -> gloss on the upper half -> rim light.
 * Details (stripes, pupils, sprinkles) are plain Graphics on top.
 */

type PathFn = (g: Graphics) => void;
export interface Part { d: PathFn; hole?: PathFn }
type PartIn = PathFn | Part;

export interface SolidOptions {
  fill?: FillInput;
  /** Outline colour, null for none. Default: deep shade of the body colour. */
  outline?: number | null;
  outlineWidth?: number;
  /** Gloss strength 0..1 */
  gloss?: number;
  /** Rim light strength 0..1 */
  rim?: number;
  shadow?: boolean;
}

const asPart = (p: PartIn): Part => (typeof p === 'function' ? { d: p } : p);

export class Painter {
  readonly view = new Container();
  private shadowLayer = new Container();
  private shadow = new Graphics();
  readonly art = new Container();

  constructor() {
    this.shadowLayer.addChild(this.shadow);
    this.shadowLayer.position.set(3, 7);
    this.shadowLayer.alpha = 0.5;
    this.shadowLayer.filters = [new BlurFilter({ strength: 5, quality: 3 })];
    this.view.addChild(this.shadowLayer, this.art);
  }

  /** Rotate / offset the whole icon (shadow keeps falling down-right). */
  transform(rotation: number, x = 0, y = 0, scale = 1) {
    for (const c of [this.art, this.shadow]) {
      c.rotation = rotation;
      c.scale.set(scale);
    }
    this.art.position.set(x, y);
    this.shadow.position.set(x, y);
  }

  solid(input: PartIn | PartIn[], color: number, o: SolidOptions = {}): Graphics {
    const parts = (Array.isArray(input) ? input : [input]).map(asPart);
    const g = new Graphics();
    const each = (fn: (p: Part) => void) => parts.forEach(fn);

    if (o.shadow !== false) {
      each((p) => {
        p.d(this.shadow);
        this.shadow.fill(0x000000);
        if (p.hole) { p.hole(this.shadow); this.shadow.cut(); }
      });
    }
    const outline = o.outline === undefined ? shade(color, 0.72) : o.outline;
    if (outline !== null) {
      const w = o.outlineWidth ?? 6;
      each((p) => {
        p.d(g);
        g.stroke({ width: w, color: outline, join: 'round' });
        if (p.hole) { p.hole(g); g.stroke({ width: w, color: outline, join: 'round' }); }
      });
    }
    each((p) => {
      p.d(g);
      g.fill(o.fill ?? bodyGradient(color));
      if (p.hole) { p.hole(g); g.cut(); }
    });
    const gloss = o.gloss ?? 0.5;
    if (gloss > 0) {
      each((p) => {
        p.d(g);
        g.fill(linear([[0, 0xffffff, 0.55 * gloss], [0.38, 0xffffff, 0.12 * gloss], [0.5, 0xffffff, 0]], 0.4, 0, 0.6, 1));
        if (p.hole) { p.hole(g); g.cut(); }
      });
    }
    const rim = o.rim ?? 0.6;
    if (rim > 0) {
      each((p) => {
        p.d(g);
        g.stroke({
          width: 2.5, alignment: 1, join: 'round',
          fill: linear([[0, 0xffffff, 0.75 * rim], [0.4, 0xffffff, 0], [0.75, lighten(color, 0.6), 0], [1, lighten(color, 0.6), 0.55 * rim]], 0.1, 0, 0.9, 1),
        });
      });
    }
    this.art.addChild(g);
    return g;
  }

  /** Flat graphics on top of the solids. */
  detail(): Graphics {
    const g = new Graphics();
    this.art.addChild(g);
    return g;
  }

  /** Additive soft glow sprite. */
  glow(x: number, y: number, size: number, color: number, alpha: number, layer: 'back' | 'front' = 'front') {
    const s = new Sprite(softDot());
    s.anchor.set(0.5);
    s.position.set(x, y);
    s.width = s.height = size;
    s.tint = color;
    s.alpha = alpha;
    s.blendMode = 'add';
    if (layer === 'back') this.view.addChildAt(s, 0);
    else this.art.addChild(s);
    return s;
  }

  /** Small four-point specular star. */
  sparkle(x: number, y: number, r: number, alpha = 0.95) {
    const g = this.detail();
    const k = r * 0.22;
    g.poly([x, y - r, x + k, y - k, x + r, y, x + k, y + k, x, y + r, x - k, y + k, x - r, y, x - k, y - k]).fill({ color: 0xffffff, alpha });
    g.circle(x, y, r * 0.28).fill({ color: 0xffffff, alpha });
    this.glow(x, y, r * 3, 0xffffff, alpha * 0.6);
  }
}

// ---------- geometry helpers ----------

export function ellipsePts(cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = Math.PI * 2, n = 32, rot = 0): number[] {
  const out: number[] = [];
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push(cx + x * c - y * s, cy + x * s + y * c);
  }
  return out;
}

export function starPts(n: number, r1: number, r2: number, cx = 0, cy = 0, rot = -Math.PI / 2): number[] {
  const out: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (Math.PI / n) * i;
    const r = i % 2 === 0 ? r1 : r2;
    out.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return out;
}

/** Turn a polyline into a closed band polygon of the given thickness (tapered ends optional). */
export function band(pts: number[], width: number, taper = 0): number[] {
  const n = pts.length / 2;
  const left: number[] = [], right: number[] = [];
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    let dx = pts[i1 * 2] - pts[i0 * 2], dy = pts[i1 * 2 + 1] - pts[i0 * 2 + 1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const t = i / (n - 1);
    const taperK = taper > 0 ? Math.min(1, Math.min(t, 1 - t) / taper) * 0.85 + 0.15 : 1;
    const w = (width / 2) * taperK;
    left.push(pts[i * 2] - dy * w, pts[i * 2 + 1] + dx * w);
    right.push(pts[i * 2] + dy * w, pts[i * 2 + 1] - dx * w);
  }
  const back: number[] = [];
  for (let i = n - 1; i >= 0; i--) back.push(right[i * 2], right[i * 2 + 1]);
  return [...left, ...back];
}

const mirrorX = (pts: number[]) => pts.map((v, i) => (i % 2 === 0 ? -v : v));
const poly = (pts: number[]): PathFn => (g) => g.poly(pts);

/** Tiny seeded random for repeatable sprinkles. */
function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// ---------- low symbols: cut gems, crystals and jellies ----------

function gemOutline(shape: PlaceholderShape): { outer: number[]; table: number } {
  switch (shape) {
    case 'diamond':
      return { outer: [0, -48, 18, -24, 36, 0, 18, 24, 0, 48, -18, 24, -36, 0, -18, -24], table: 0.42 };
    case 'triangle':
      return { outer: [0, -46, 22, -9, 44, 30, 0, 32, -44, 30, -22, -9], table: 0.42 };
    case 'square':
      return { outer: [-22, -40, 22, -40, 36, -26, 36, 26, 22, 40, -22, 40, -36, 26, -36, -26], table: 0.55 };
    case 'hexagon':
      return { outer: [0, -52, 24, -32, 24, 32, 0, 50, -24, 32, -24, -32], table: 0.4 };
    case 'circle':
    default: {
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI * 2 * i) / 10 - Math.PI / 2;
        pts.push(Math.cos(a) * 42, Math.sin(a) * 42);
      }
      return { outer: pts, table: 0.5 };
    }
  }
}

/** A faceted gem: every facet is shaded by how much it faces the top-left light. */
function drawGem(p: Painter, shape: PlaceholderShape, color: number, crystal: boolean) {
  const { outer, table } = gemOutline(shape);
  const n = outer.length / 2;
  const cy = shape === 'triangle' ? 8 : 0;
  const inner = outer.map((v, i) => (i % 2 === 0 ? v * table : cy + (v - cy) * table * (crystal ? 1.25 : 1)));
  if (crystal) p.glow(0, 0, 132, color, 0.35, 'back');
  p.solid(poly(outer), color, { outline: shade(color, 0.75), outlineWidth: 5, gloss: 0, rim: 0 });
  const g = p.detail();
  const L = { x: -0.55, y: -0.83 };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const mx = (outer[i * 2] + outer[j * 2]) / 2, my = (outer[i * 2 + 1] + outer[j * 2 + 1]) / 2 - cy;
    const len = Math.hypot(mx, my) || 1;
    const d = (mx / len) * L.x + (my / len) * L.y;
    const c = d > 0 ? lighten(color, d * (crystal ? 0.55 : 0.45)) : shade(color, -d * 0.55);
    g.poly([outer[i * 2], outer[i * 2 + 1], outer[j * 2], outer[j * 2 + 1], inner[j * 2], inner[j * 2 + 1], inner[i * 2], inner[i * 2 + 1]])
      .fill(c)
      .stroke({ width: 1.2, color: lighten(color, 0.7), alpha: 0.35 });
  }
  g.poly(inner).fill(linear([[0, lighten(color, 0.55)], [0.6, lighten(color, 0.1)], [1, color]], 0.2, 0, 0.8, 1))
    .stroke({ width: 1.5, color: lighten(color, 0.8), alpha: 0.5 });
  // outer rim highlight
  g.poly(outer).stroke({ width: 2, alignment: 1, fill: linear([[0, 0xffffff, 0.8], [0.5, 0xffffff, 0], [1, 0xffffff, 0.15]], 0, 0, 1, 1) });
  if (crystal) {
    // inner energy glow for space crystals
    p.glow(0, cy, 70, lighten(color, 0.4), 0.45);
  }
  const sx = inner[0] * 0.2 - 10, sy = (inner[1] + cy) / 2 - 6;
  p.sparkle(sx, sy, 11);
}

function jellyPath(shape: PlaceholderShape): PathFn {
  switch (shape) {
    case 'heart':
      return (g) => g.moveTo(0, 40).bezierCurveTo(-58, 2, -42, -50, 0, -22).bezierCurveTo(42, -50, 58, 2, 0, 40).closePath();
    case 'drop':
      return (g) => g.moveTo(-40, 32).bezierCurveTo(-44, -46, 44, -46, 40, 32).quadraticCurveTo(0, 42, -40, 32).closePath();
    case 'square':
      return (g) => g.roundRect(-36, -36, 72, 72, 18);
    case 'circle':
    default:
      return (g) => g.circle(0, 0, 40);
  }
}

function drawJelly(p: Painter, shape: PlaceholderShape, color: number) {
  const path = jellyPath(shape);
  p.solid(path, color, { outline: shade(color, 0.55), outlineWidth: 5, gloss: 0.9, rim: 0.9 });
  const g = p.detail();
  // translucent glow from inside, lower right (sub-surface look)
  path(g);
  g.fill(radial([[0, lighten(color, 0.55), 0.7], [0.6, color, 0.15], [1, color, 0]], 0.62, 0.68, 0.55));
  // sugar crystals
  const r = rand(shape.length * 97 + color);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 28;
    g.rect(Math.cos(a) * d - 1.4, Math.sin(a) * d + 4 - 1.4, 2.8, 2.8).fill({ color: 0xffffff, alpha: 0.45 + r() * 0.3 });
  }
  g.ellipse(-13, -17, 13, 7).fill({ color: 0xffffff, alpha: 0.85 });
  g.circle(6, -22, 3).fill({ color: 0xffffff, alpha: 0.8 });
}

// ---------- Egypt ----------

function scarab(p: Painter, c: number) {
  const gold = c, lapis = 0x2456b8, turq = 0x2fc0b0, red = 0xd8452a;
  const wingL = [-12, -14, -38, -26, -62, -30, -66, -18, -60, -10, -64, 0, -56, 6, -58, 14, -46, 15, -40, 22, -26, 17, -12, 10];
  p.glow(0, 0, 132, gold, 0.3, 'back');
  p.solid([poly(wingL), poly(mirrorX(wingL))], gold, { gloss: 0.6 });
  const f = p.detail();
  for (const side of [-1, 1]) {
    const bands: [number[], number][] = [
      [[-16, -12, -36, -20, -58, -22], turq],
      [[-16, -1, -38, -6, -58, -6], lapis],
      [[-16, 9, -32, 10, -48, 10], turq],
    ];
    for (const [pts, col] of bands) {
      const m = side < 0 ? pts : mirrorX(pts);
      f.poly(band(m, 5.5, 0.25)).fill(bodyGradient(col, 0.7));
    }
  }
  p.solid((g) => g.ellipse(0, 18, 24, 30), lapis, { outline: shade(gold, 0.45), outlineWidth: 6, gloss: 0.7 });
  const d = p.detail();
  d.moveTo(0, -8).lineTo(0, 46).stroke({ width: 3, color: lighten(gold, 0.2) });
  d.ellipse(0, 18, 24, 30).stroke({ width: 2, color: lighten(gold, 0.35), alignment: 1, alpha: 0.6 });
  p.solid((g) => g.ellipse(0, -10, 19, 10), gold, { outlineWidth: 5 });
  p.solid((g) => g.ellipse(0, -22, 12, 8), shade(gold, 0.15), { outlineWidth: 5 });
  p.glow(0, -40, 60, 0xff8a40, 0.55);
  p.solid((g) => g.circle(0, -40, 14), red, { outline: shade(gold, 0.4), outlineWidth: 5, gloss: 0.8 });
  p.sparkle(-6, -45, 8);
}

function eye(p: Painter, c: number) {
  const gold = 0xe2b23a, ivory = 0xf6ecd4;
  p.glow(0, 4, 132, c, 0.35, 'back');
  const upper = ellipsePts(0, 8, 46, 30, Math.PI, Math.PI * 2, 24);
  const lower = ellipsePts(0, 8, 46, 16, 0, Math.PI, 24);
  p.solid(poly([...upper, ...lower]), ivory, { outline: shade(gold, 0.5), outlineWidth: 5, gloss: 0.3 });
  p.solid((g) => g.circle(0, 6, 17), c, { fill: radial([[0, lighten(c, 0.5)], [0.6, c], [1, shade(c, 0.6)]], 0.4, 0.35, 0.55), outline: shade(c, 0.7), outlineWidth: 3, gloss: 0.4, shadow: false });
  const d = p.detail();
  d.circle(0, 6, 7.5).fill(0x05060f);
  d.circle(-5, 0, 4).fill({ color: 0xffffff, alpha: 0.95 });
  d.circle(5, 11, 2).fill({ color: 0xffffff, alpha: 0.6 });
  // lids, brow and the classic tear-line and spiral, all as gold bands
  const liner = [...upper, 54, 2, 64, 4];
  const brow = ellipsePts(0, 6, 56, 44, Math.PI + 0.25, Math.PI * 2 - 0.15, 20);
  const lowLid = ellipsePts(0, 8, 46, 16, 0.15, Math.PI - 0.05, 16);
  const tear = [-12, 24, -13, 36, -16, 52];
  const spiral = [8, 24, 18, 38, 30, 46, 40, 42, 41, 33, 33, 30, 29, 36];
  p.solid([poly(band(liner, 7, 0.08)), poly(band(brow, 8, 0.15)), poly(band(lowLid, 4)), poly(band(tear, 7, 0.2)), poly(band(spiral, 6, 0.05))], gold, { outlineWidth: 4, gloss: 0.6 });
  p.sparkle(-30, -26, 8);
}

function jar(p: Painter, c: number) {
  const gold = 0xe2b23a, lapis = 0x2456b8;
  p.glow(0, 4, 132, c, 0.3, 'back');
  p.solid((g) => g.roundRect(-22, 40, 44, 11, 4), gold);
  p.solid((g) => g.moveTo(-20, -12).bezierCurveTo(-50, -6, -46, 30, -22, 46).lineTo(22, 46).bezierCurveTo(46, 30, 50, -6, 20, -12).closePath(), c, { gloss: 0.55 });
  const d = p.detail();
  d.rect(-38, 4, 76, 12).fill(bodyGradient(gold));
  for (let i = -3; i <= 3; i++) d.roundRect(i * 10 - 3, 6.5, 6, 7, 1.5).fill(i % 2 ? lapis : 0x2fc0b0);
  d.rect(-38, 4, 76, 12).stroke({ width: 1.5, color: shade(gold, 0.5) });
  d.moveTo(-30, 26).lineTo(30, 26).stroke({ width: 2, color: shade(c, 0.5), alpha: 0.6 });
  // pharaoh-head lid with striped headdress
  p.solid((g) => g.roundRect(-20, -18, 40, 9, 3), gold);
  p.solid(poly([-30, -12, -22, -44, 0, -54, 22, -44, 30, -12]), lapis, { outline: shade(gold, 0.4), outlineWidth: 5 });
  const s = p.detail();
  for (let y = -40; y <= -16; y += 8) s.moveTo(-28 + (y + 40) * -0.05, y).lineTo(28, y).stroke({ width: 3, color: gold, alpha: 0.9 });
  p.solid((g) => g.ellipse(0, -30, 11, 15), gold, { outlineWidth: 4, gloss: 0.7 });
  const f = p.detail();
  f.ellipse(-4, -32, 2, 1.4).fill(0x1a0f05);
  f.ellipse(4, -32, 2, 1.4).fill(0x1a0f05);
  p.sparkle(-28, -6, 7);
}

function ankh(p: Painter, c: number) {
  const gold = 0xe2b23a;
  p.glow(0, 0, 132, c, 0.32, 'back');
  p.solid([
    { d: (g) => g.ellipse(0, -28, 20, 24), hole: (g) => g.ellipse(0, -26, 8.5, 13) },
    (g) => g.roundRect(-46, -6, 92, 15, 6),
    poly([-9, 6, 9, 6, 17, 52, -17, 52]),
  ], c, { outline: shade(gold, 0.35), outlineWidth: 7, gloss: 0.6 });
  const d = p.detail();
  d.circle(0, 1, 6).fill(bodyGradient(gold)).stroke({ width: 1.5, color: shade(gold, 0.5) });
  d.moveTo(0, 12).lineTo(0, 46).stroke({ width: 2, color: lighten(c, 0.5), alpha: 0.5 });
  p.sparkle(-14, -44, 8);
}

function sun(p: Painter, c: number) {
  p.glow(0, 0, 132, 0xffb020, 0.7, 'back');
  const rays: number[] = [];
  for (let i = 0; i < 32; i++) {
    const a = (Math.PI * 2 * i) / 32 - Math.PI / 2;
    const r = i % 2 === 0 ? (i % 4 === 0 ? 56 : 46) : 32;
    rays.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  p.solid(poly(rays), c, { outline: shade(c, 0.6), outlineWidth: 4, gloss: 0.5 });
  p.solid((g) => g.circle(0, 0, 32), c, { gloss: 0.6 });
  p.solid((g) => g.circle(0, 0, 21), 0xd8452a, { fill: radial([[0, 0xffb070], [0.5, 0xe04a28], [1, 0x7a1408]], 0.38, 0.35, 0.6), outline: 0x7a4a08, outlineWidth: 4, gloss: 0.8, shadow: false });
  p.sparkle(-8, -8, 10);
}

function pyramid(p: Painter, c: number) {
  p.glow(0, -38, 130, 0xffd27a, 0.7, 'back');
  const sand = 0xe6b866;
  p.solid(poly([0, -44, 56, 38, -56, 38]), sand, { gloss: 0.3 });
  const d = p.detail();
  d.poly([0, -44, 56, 38, 8, 38]).fill({ color: 0x5a2a08, alpha: 0.35 });
  for (let i = 1; i < 6; i++) {
    const y = -44 + i * 14;
    const hw = ((y + 44) / 82) * 56;
    d.moveTo(-hw, y).lineTo(hw, y).stroke({ width: 1.5, color: 0x7a4a18, alpha: 0.5 });
  }
  // glowing doorway
  p.glow(0, 26, 70, c, 0.9);
  d.moveTo(-9, 38).lineTo(-9, 22).arc(0, 22, 9, Math.PI, 0).lineTo(9, 38).closePath().fill(radial([[0, 0xffffff], [0.4, 0xffd27a], [1, c]], 0.5, 0.7, 0.7));
  p.solid(poly([0, -50, 14, -32, -14, -32]), 0xffd75a, { outline: 0x7a4a08, outlineWidth: 4, gloss: 0.8, shadow: false });
  p.sparkle(0, -48, 14);
}

// ---------- Space ----------

function rocket(p: Painter, c: number) {
  const mag = 0xff3cac, silver = 0xdfe6f2;
  p.glow(0, 0, 132, c, 0.35, 'back');
  p.transform(0.42, 4, 0);
  p.glow(0, 52, 70, 0xff9a2e, 0.9);
  p.solid((g) => g.moveTo(-12, 30).quadraticCurveTo(-12, 52, 0, 70).quadraticCurveTo(12, 52, 12, 30).closePath(), 0xffa23a,
    { fill: linear([[0, 0xffffff], [0.3, 0xfff07a], [0.7, 0xff8a1a], [1, 0xff3a1a, 0]], 0.5, 0, 0.5, 1), outline: null, gloss: 0, rim: 0, shadow: false });
  const fin = [-15, 6, -34, 26, -35, 42, -14, 30];
  p.solid([poly(fin), poly(mirrorX(fin))], mag);
  p.solid((g) => g.roundRect(-12, 28, 24, 8, 2), 0x4a5070);
  p.solid((g) => g.moveTo(0, -58).bezierCurveTo(24, -42, 25, 0, 16, 32).lineTo(-16, 32).bezierCurveTo(-25, 0, -24, -42, 0, -58).closePath(), silver, { outline: 0x2a3060, gloss: 0.6 });
  p.solid((g) => g.moveTo(0, -58).bezierCurveTo(12, -50, 17, -40, 19, -32).lineTo(-19, -32).bezierCurveTo(-17, -40, -12, -50, 0, -58).closePath(), mag, { outline: 0x2a3060, outlineWidth: 4, shadow: false });
  p.solid((g) => g.circle(0, -8, 12), 0x8a98c8, { outline: 0x2a3060, outlineWidth: 4, shadow: false });
  p.solid((g) => g.circle(0, -8, 8), c, { fill: radial([[0, 0xffffff], [0.35, lighten(c, 0.3)], [1, shade(c, 0.6)]], 0.35, 0.3, 0.7), outline: null, gloss: 0.8, shadow: false });
  p.solid(poly([-3.5, 14, 3.5, 14, 4.5, 40, -4.5, 40]), mag, { outlineWidth: 3, shadow: false });
  p.sparkle(-10, -38, 8);
}

function alien(p: Painter, c: number) {
  p.glow(0, 0, 132, c, 0.35, 'back');
  const a = p.detail();
  a.moveTo(-14, -44).quadraticCurveTo(-22, -54, -28, -60).stroke({ width: 4, color: shade(c, 0.5), cap: 'round' });
  a.moveTo(14, -44).quadraticCurveTo(22, -54, 28, -60).stroke({ width: 4, color: shade(c, 0.5), cap: 'round' });
  p.solid([(g) => g.circle(-28, -60, 6), (g) => g.circle(28, -60, 6)], 0xff3cac, { outlineWidth: 3, gloss: 0.8 });
  p.solid((g) => g.moveTo(0, -50).bezierCurveTo(46, -50, 54, -10, 30, 20).quadraticCurveTo(14, 46, 0, 47).quadraticCurveTo(-14, 46, -30, 20).bezierCurveTo(-54, -10, -46, -50, 0, -50).closePath(), c, { gloss: 0.55, rim: 0.8 });
  const eyeL = ellipsePts(-18, -4, 16, 9, 0, Math.PI * 2, 24, 0.55);
  const eyeR = ellipsePts(18, -4, 16, 9, 0, Math.PI * 2, 24, -0.55);
  p.solid([poly(eyeL), poly(eyeR)], 0x0a0f1e, { fill: linear([[0, 0x2a3a5a], [0.6, 0x05070f], [1, 0x101a10]], 0.5, 0, 0.5, 1), outline: shade(c, 0.6), outlineWidth: 3, gloss: 0, rim: 0, shadow: false });
  const d = p.detail();
  d.ellipse(-22, -8, 5, 2.6).fill({ color: 0xffffff, alpha: 0.9 });
  d.ellipse(14, -8, 5, 2.6).fill({ color: 0xffffff, alpha: 0.9 });
  d.circle(-13, -1, 1.8).fill({ color: 0xffffff, alpha: 0.6 });
  d.circle(23, -1, 1.8).fill({ color: 0xffffff, alpha: 0.6 });
  d.moveTo(-8, 27).quadraticCurveTo(0, 32, 8, 27).stroke({ width: 3, color: shade(c, 0.65), cap: 'round' });
  d.circle(-4, 14, 1.6).fill(shade(c, 0.5));
  d.circle(4, 14, 1.6).fill(shade(c, 0.5));
  p.sparkle(-22, -38, 8);
}

function ringHalf(back: boolean, rot = -0.32): number[] {
  const a0 = back ? Math.PI : 0, a1 = back ? Math.PI * 2 : Math.PI;
  return [...ellipsePts(0, 4, 62, 17, a0, a1, 28, rot), ...ellipsePts(0, 4, 43, 10, a1, a0, 28, rot)];
}

function planet(p: Painter, c: number) {
  const ring = 0xffd27a;
  p.glow(0, 0, 132, c, 0.4, 'back');
  const ringFill = linear([[0, lighten(ring, 0.5)], [0.5, ring], [1, shade(ring, 0.5)]], 0, 0.3, 1, 0.7);
  p.solid(poly(ringHalf(true)), ring, { fill: ringFill, outlineWidth: 3, gloss: 0, rim: 0 });
  p.solid((g) => g.circle(0, 4, 34), c, { fill: radial([[0, lighten(c, 0.6)], [0.45, c], [1, shade(c, 0.75)]], 0.34, 0.28, 0.78), outlineWidth: 4, gloss: 0.35, rim: 0.9 });
  const d = p.detail();
  d.ellipse(10, 14, 10, 5).fill({ color: shade(c, 0.5), alpha: 0.45 });
  d.ellipse(-12, -4, 6, 3).fill({ color: lighten(c, 0.5), alpha: 0.35 });
  p.solid(poly(ringHalf(false)), ring, { fill: ringFill, outlineWidth: 3, gloss: 0, rim: 0.5, shadow: false });
  p.sparkle(-14, -16, 8);
}

function astronaut(p: Painter, c: number) {
  const white = 0xeef2fa;
  p.glow(0, 0, 132, c, 0.35, 'back');
  p.solid((g) => g.roundRect(-32, 30, 64, 16, 8), 0x9aa4c0, { outlineWidth: 4 });
  p.solid([(g) => g.roundRect(-48, -14, 12, 26, 5), (g) => g.roundRect(36, -14, 12, 26, 5)], c, { outlineWidth: 4 });
  const d0 = p.detail();
  d0.moveTo(42, -14).lineTo(46, -36).stroke({ width: 3, color: 0x6a7090, cap: 'round' });
  d0.circle(46, -38, 3.5).fill(0xff3cac);
  p.solid((g) => g.circle(0, -4, 42), white, { outline: 0x2a3060, gloss: 0.5, rim: 0.4 });
  p.solid((g) => g.roundRect(-30, -26, 60, 46, 22), 0x1a1f4a, {
    fill: linear([[0, 0x2a2a6a], [0.5, 0x120f38], [0.82, shade(c, 0.3)], [1, c]], 0.4, 0, 0.6, 1),
    outline: 0x5a6080, outlineWidth: 4, gloss: 0, rim: 0, shadow: false,
  });
  const d = p.detail();
  d.poly(band(ellipsePts(-2, 0, 22, 17, Math.PI * 1.05, Math.PI * 1.55, 12), 5, 0.3)).fill({ color: 0xffffff, alpha: 0.75 });
  d.circle(16, 6, 2.2).fill({ color: 0xffffff, alpha: 0.8 });
  d.circle(10, 12, 1.2).fill({ color: 0xffffff, alpha: 0.6 });
  p.sparkle(-18, -14, 7);
}

function nova(p: Painter, _c: number) {
  p.glow(0, 0, 132, 0x00e5ff, 0.75, 'back');
  p.glow(0, 0, 132, 0xff3cac, 0.5, 'back');
  p.solid(poly(starPts(8, 56, 20, 0, 0, -Math.PI / 2 + Math.PI / 8)), 0xb0f4ff, { fill: radial([[0, 0xffffff], [0.5, 0x9ff6ff], [1, 0x00a0ff]], 0.5, 0.5, 0.5), outline: 0x0a2a6a, outlineWidth: 4, gloss: 0.3 });
  p.solid(poly(starPts(4, 54, 13)), 0xffffff, { fill: radial([[0, 0xffffff], [0.6, 0xffffff], [1, 0xc8f8ff]], 0.5, 0.5, 0.5), outline: 0x2a4aaa, outlineWidth: 3, gloss: 0, shadow: false });
  p.glow(0, 0, 70, 0xffffff, 0.9);
}

function blackhole(p: Painter, c: number) {
  p.glow(0, 0, 132, 0x9a3cff, 0.7, 'back');
  p.glow(0, 0, 120, c, 0.5, 'back');
  const disk = (back: boolean) => [...ellipsePts(0, 2, 62, 18, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI, 30, -0.18), ...ellipsePts(0, 2, 26, 7, back ? Math.PI * 2 : Math.PI, back ? Math.PI : 0, 30, -0.18)];
  const diskFill = linear([[0, 0xfff0a0], [0.3, 0xff9a2e], [0.7, 0xff3c8a], [1, 0x7a1aff]], 0, 0.5, 1, 0.5);
  p.solid(poly(disk(true)), c, { fill: diskFill, outline: 0x2a0a3a, outlineWidth: 3, gloss: 0, rim: 0 });
  // lensed light arching over the top of the hole
  const d = p.detail();
  d.poly(band(ellipsePts(0, 2, 27, 28, Math.PI * 1.05, Math.PI * 1.95, 20), 5, 0.3)).fill({ color: 0xffb060, alpha: 0.95 });
  p.solid((g) => g.circle(0, 2, 22), 0x000000, { fill: radial([[0, 0x000000], [0.8, 0x05010a], [1, 0x3a1060]], 0.5, 0.5, 0.5), outline: 0xffd27a, outlineWidth: 3, gloss: 0, rim: 0, shadow: false });
  p.solid(poly(disk(false)), c, { fill: diskFill, outline: 0x2a0a3a, outlineWidth: 3, gloss: 0.4, rim: 0.4, shadow: false });
  p.glow(-30, 4, 40, 0xfff0a0, 0.7);
}

// ---------- Candy ----------

function sprinkles(g: Graphics, seed: number, cx: number, cy: number, rx: number, ry: number, n: number, ring = 0) {
  const r = rand(seed);
  const cols = [0xffffff, 0xffe066, 0x74c0fc, 0x7fd8be, 0xff6b6b, 0xb197fc];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = ring > 0 ? ring + r() * (1 - ring) : Math.sqrt(r());
    const x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry;
    const t = r() * Math.PI;
    g.moveTo(x - Math.cos(t) * 3.5, y - Math.sin(t) * 3.5).lineTo(x + Math.cos(t) * 3.5, y + Math.sin(t) * 3.5)
      .stroke({ width: 3.2, color: cols[i % cols.length], cap: 'round' });
  }
}

function cupcake(p: Painter, c: number) {
  const mint = 0x7fd8be;
  p.glow(0, 0, 132, c, 0.35, 'back');
  p.solid(poly([-34, 8, 34, 8, 24, 52, -24, 52]), mint, { gloss: 0.3 });
  const w = p.detail();
  for (let i = -3; i <= 3; i++) w.moveTo(i * 9.5, 10).lineTo(i * 6.8, 50).stroke({ width: 2.5, color: shade(mint, 0.35), alpha: 0.7 });
  p.solid([
    (g) => g.ellipse(0, 4, 42, 15),
    (g) => g.ellipse(0, -12, 33, 14),
    (g) => g.ellipse(0, -27, 22, 11),
    poly([-9, -34, 0, -48, 9, -34]),
  ], c, { gloss: 0.7, rim: 0.8 });
  const d = p.detail();
  sprinkles(d, 7, 0, -10, 30, 16, 14);
  const stem = p.detail();
  stem.moveTo(6, -54).quadraticCurveTo(8, -64, 16, -68).stroke({ width: 3, color: 0x3a7a2a, cap: 'round' });
  p.solid((g) => g.circle(5, -48, 10), 0xe8243c, { outlineWidth: 4, gloss: 0.9 });
}

function wrapped(p: Painter, c: number) {
  p.glow(0, 0, 132, c, 0.35, 'back');
  const fan = [-24, 0, -58, -26, -52, -10, -62, 0, -52, 10, -58, 26];
  p.solid([poly(fan), poly(mirrorX(fan))], lighten(c, 0.3), { gloss: 0.5 });
  const f = p.detail();
  for (const s of [-1, 1]) {
    f.moveTo(s * 28, 0).lineTo(s * 52, -18).stroke({ width: 2, color: shade(c, 0.3), alpha: 0.6 });
    f.moveTo(s * 28, 0).lineTo(s * 54, 0).stroke({ width: 2, color: shade(c, 0.3), alpha: 0.6 });
    f.moveTo(s * 28, 0).lineTo(s * 52, 18).stroke({ width: 2, color: shade(c, 0.3), alpha: 0.6 });
  }
  p.solid((g) => g.ellipse(0, 0, 32, 26), c, { gloss: 0.7, rim: 0.8 });
  const d = p.detail();
  // diagonal stripes clipped to the ellipse
  for (const k of [-20, -4, 12]) {
    // x = k + 0.5t, y = t ; solve ((k+0.5t)/29)^2 + (t/23)^2 = 1
    const A = 0.25 / 841 + 1 / 529, B = k / 841, C = (k * k) / 841 - 1;
    const disc = B * B - A * C;
    if (disc <= 0) continue;
    const t0 = (-B - Math.sqrt(disc)) / A, t1 = (-B + Math.sqrt(disc)) / A;
    d.moveTo(k + 0.5 * t0, t0).lineTo(k + 0.5 * t1, t1).stroke({ width: 7, color: 0xffffff, alpha: 0.85, cap: 'round' });
  }
  p.solid([(g) => g.ellipse(-30, 0, 5, 10), (g) => g.ellipse(30, 0, 5, 10)], shade(c, 0.15), { outlineWidth: 3, shadow: false });
  p.sparkle(-14, -14, 8);
}

function donut(p: Painter, c: number) {
  const dough = 0xe7a75a;
  p.glow(0, 0, 132, 0xff9ecf, 0.35, 'back');
  p.solid({ d: (g) => g.circle(0, 0, 48), hole: (g) => g.circle(0, 0, 14) }, dough, { gloss: 0.3 });
  const wavy: number[] = [];
  for (let i = 0; i < 60; i++) {
    const a = (Math.PI * 2 * i) / 60;
    const r = 40 + Math.sin(a * 7) * 3.5 + Math.sin(a * 3 + 1) * 2;
    wavy.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  p.solid({ d: poly(wavy), hole: (g) => g.circle(0, 0, 19) }, c, { outlineWidth: 4, gloss: 0.8, rim: 0.7, shadow: false });
  const d = p.detail();
  sprinkles(d, 11, 0, 0, 34, 34, 22, 0.62);
  p.sparkle(-22, -24, 8);
}

function lollipop(p: Painter, c: number) {
  p.glow(0, -8, 132, c, 0.35, 'back');
  p.solid((g) => g.roundRect(-4.5, 24, 9, 44, 4), 0xf4eef4, { outlineWidth: 4 });
  p.solid((g) => g.circle(0, -10, 42), c, { gloss: 0.4, rim: 0.8 });
  const d = p.detail();
  const sp: number[] = [];
  for (let t = 0; t <= Math.PI * 6; t += 0.12) {
    const r = 2 + t * 2;
    sp.push(Math.cos(t) * r, -10 + Math.sin(t) * r);
  }
  d.poly(band(sp, 8, 0.1)).fill({ color: 0xffffff, alpha: 0.92 });
  d.circle(0, -10, 42).fill(linear([[0, 0xffffff, 0.35], [0.45, 0xffffff, 0]], 0.4, 0, 0.6, 1));
  d.circle(0, -10, 42).stroke({ width: 5, color: shade(c, 0.55) });
  p.sparkle(-18, -30, 9);
}

function rainbowStar(p: Painter, _c: number) {
  p.glow(0, 0, 132, 0xffffff, 0.6, 'back');
  const rainbow = linear([[0, 0xff5c8a], [0.25, 0xffa94d], [0.5, 0xffe066], [0.75, 0x63e6be], [1, 0x74c0fc]], 0.1, 0, 0.9, 1);
  p.solid(poly(starPts(5, 56, 27, 0, 4)), 0xff7ab6, { fill: rainbow, outline: 0xc2185b, outlineWidth: 6, gloss: 0.75, rim: 0.9 });
  const d = p.detail();
  d.circle(-10, 4, 4).fill(0x5a0f3a);
  d.circle(10, 4, 4).fill(0x5a0f3a);
  d.circle(-9, 2.6, 1.4).fill(0xffffff);
  d.circle(11, 2.6, 1.4).fill(0xffffff);
  d.moveTo(-6, 13).quadraticCurveTo(0, 19, 6, 13).stroke({ width: 3, color: 0x5a0f3a, cap: 'round' });
  d.ellipse(-18, 12, 5, 3).fill({ color: 0xff5c8a, alpha: 0.5 });
  d.ellipse(18, 12, 5, 3).fill({ color: 0xff5c8a, alpha: 0.5 });
}

function cake(p: Painter, c: number) {
  const sponge = 0xffd9a8, icing = 0xff8fc4;
  p.glow(0, -40, 90, 0xffd27a, 0.8, 'back');
  p.glow(0, 4, 132, c, 0.4, 'back');
  p.solid((g) => g.ellipse(0, 46, 54, 9), 0xf4f0ff, { outlineWidth: 4, gloss: 0 });
  p.solid((g) => g.roundRect(-46, 6, 92, 38, 10), sponge, { gloss: 0.3 });
  p.solid((g) => g.roundRect(-32, -22, 64, 32, 9), sponge, { gloss: 0.3 });
  const drip = (x0: number, x1: number, y: number, seed: number): PathFn => (g) => {
    const r = rand(seed);
    g.moveTo(x0, y - 6).lineTo(x1, y - 6).lineTo(x1, y + 4);
    const n = 6, w = (x1 - x0) / n;
    for (let i = n; i > 0; i--) {
      const xm = x0 + (i - 0.5) * w;
      const depth = 6 + r() * 9;
      g.quadraticCurveTo(xm + w * 0.5, y + depth + 4, xm, y + depth + 2).quadraticCurveTo(xm - w * 0.5, y + depth + 4, x0 + (i - 1) * w, y + 4);
    }
    g.closePath();
  };
  p.solid([drip(-46, 46, 10, 3), drip(-32, 32, -18, 5)], icing, { outlineWidth: 4, gloss: 0.7, shadow: false });
  const d = p.detail();
  sprinkles(d, 21, 0, 30, 38, 6, 8);
  for (const x of [-28, 0, 28]) d.circle(x, 4, 5).fill(0xe8243c).circle(x - 1.5, 2.5, 1.5).fill({ color: 0xffffff, alpha: 0.8 });
  p.solid((g) => g.roundRect(-4, -46, 8, 26, 2), 0x74c0fc, { outlineWidth: 3, gloss: 0.4, shadow: false });
  d.moveTo(-4, -40).lineTo(4, -44).moveTo(-4, -32).lineTo(4, -36).moveTo(-4, -24).lineTo(4, -28).stroke({ width: 2, color: 0xffffff });
  p.glow(0, -54, 34, 0xffb030, 1);
  p.solid((g) => g.moveTo(0, -64).quadraticCurveTo(7, -54, 0, -48).quadraticCurveTo(-7, -54, 0, -64).closePath(), 0xffc857,
    { fill: radial([[0, 0xffffff], [0.5, 0xfff07a], [1, 0xff8a1a]], 0.5, 0.7, 0.7), outline: null, gloss: 0, rim: 0, shadow: false });
}

const ICONS: Record<IconId, (p: Painter, c: number, art: SymbolArt) => void> = {
  scarab, eye, jar, ankh, sun, pyramid,
  rocket, alien, planet, astronaut, nova, blackhole,
  cupcake, wrapped, donut, lollipop, rainbowStar, cake,
  gem: (p, c, a) => drawGem(p, a.shape, c, false),
  crystal: (p, c, a) => drawGem(p, a.shape, c, true),
  jelly: (p, c, a) => drawJelly(p, a.shape, c),
};

/** Paint one icon (centred at 0,0, roughly 130px across). */
export function paintIcon(art: SymbolArt): Container {
  const p = new Painter();
  ICONS[art.icon](p, art.color, art);
  return p.view;
}

