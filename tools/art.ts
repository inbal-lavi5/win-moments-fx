// Dev-only page: renders the itch.io page art from the game's own drawing code.
// npm run dev, then /tools/art.html?kind=cover|banner|background|embed&s=2
import { Application, BlurFilter, Container, Graphics, Sprite, Text } from 'pixi.js';
import { THEMES, uiFont } from '../src/config/themes';
import { Title } from '../src/fx/title';
import { loadFonts } from '../src/ui/fonts';
import { radial, rayWedge, softDot, softRing } from '../src/view/paint';
import { paintIcon } from '../src/view/symbols';
import { buildParticleTextures } from '../src/view/textures';

const SIZES = { cover: [630, 500], banner: [960, 300], background: [1920, 1080], embed: [1280, 720] } as const;
type Kind = keyof typeof SIZES;
const q = new URLSearchParams(location.search);
const kind = (q.get('kind') ?? 'cover') as Kind;
const s = Number(q.get('s') ?? 2);
const [W, H] = SIZES[kind];

const app = new Application();
await app.init({ width: W * s, height: H * s, background: 0x120f27, antialias: true, preserveDrawingBuffer: true });
document.body.appendChild(app.canvas);
await loadFonts(THEMES);
const [egypt, space, candy] = ['egypt', 'space', 'candy'].map((id) => THEMES.find((t) => t.id === id)!);
const ptex = buildParticleTextures(app.renderer);
const root = new Container();
root.scale.set(s);
app.stage.addChild(root);

// seeded random, so the art is the same every render
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function backdrop(cx: number, cy: number, glow: number, rays: number) {
  root.addChild(new Graphics().rect(0, 0, W, H).fill(radial([[0, 0x6a2fa8], [0.4, 0x2e1866], [1, 0x0d0a22]], cx / W, cy / H, 0.75)));
  const r = new Container();
  r.position.set(cx, cy);
  const len = Math.hypot(W, H);
  for (let i = 0; i < 20; i++) {
    const w = new Sprite(rayWedge());
    w.anchor.set(0, 0.5);
    w.width = len;
    w.height = ((Math.PI * 2 * len) / 20) * 0.3;
    w.rotation = (Math.PI * 2 * i) / 20 + 0.1;
    w.tint = i % 2 ? 0xffc94a : 0xff8fd0;
    r.addChild(w);
  }
  r.alpha = rays;
  r.blendMode = 'add';
  root.addChild(r);
  const g = new Sprite(softDot());
  g.anchor.set(0.5);
  g.position.set(cx, cy);
  g.width = g.height = Math.min(W, H) * 1.3;
  g.tint = 0xffb84a;
  g.alpha = glow;
  g.blendMode = 'add';
  root.addChild(g);
}

function icon(theme: typeof egypt, key: string, x: number, y: number, size: number, rot = 0, blur = 0) {
  const c = paintIcon(theme.symbols[key as keyof typeof theme.symbols]);
  c.scale.set(size / 130);
  c.position.set(x, y);
  c.rotation = rot;
  if (blur) c.filters = [new BlurFilter({ strength: blur })];
  root.addChild(c);
  return c;
}

function heroGlow(x: number, y: number, size: number, ring = 0.25) {
  const g = new Sprite(softDot());
  g.anchor.set(0.5);
  g.position.set(x, y);
  g.width = g.height = size * 2.2;
  g.tint = 0xffc95a;
  g.alpha = 0.9;
  g.blendMode = 'add';
  const r = new Sprite(softRing());
  r.anchor.set(0.5);
  r.position.set(x, y);
  r.width = size * 2.6;
  r.height = size * 2.3;
  r.tint = 0xffe08a;
  r.alpha = ring;
  r.blendMode = 'add';
  root.addChild(g, r);
}

/** `avoid`: keep this circle (x, y, r) clear, so particles never cover the hero. */
function particles(n: number, box: [number, number, number, number], scale: [number, number], avoid?: [number, number, number]) {
  for (let i = 0; i < n; i++) {
    const t = rnd();
    const tex = t < 0.55 ? ptex.coin : t < 0.8 ? ptex.sparkle : t < 0.88 ? ptex.star : ptex.confetti;
    const p = new Sprite(tex);
    p.anchor.set(0.5);
    p.position.set(box[0] + rnd() * box[2], box[1] + rnd() * box[3]);
    if (avoid && Math.hypot(p.x - avoid[0], p.y - avoid[1]) < avoid[2]) { p.destroy(); continue; }
    p.scale.set(scale[0] + rnd() * (scale[1] - scale[0]));
    p.scale.x *= tex === ptex.coin ? 0.4 + rnd() * 0.6 : 1; // coins caught mid-flip
    p.rotation = rnd() * Math.PI;
    if (tex === ptex.sparkle || tex === ptex.star) { p.blendMode = 'add'; p.tint = 0xfff1c0; }
    if (tex === ptex.confetti) p.tint = [0xff5fa8, 0x5fe0c8, 0xffc94a, 0x9b7bff][Math.floor(rnd() * 4)];
    root.addChild(p);
  }
}

function title(x: number, y: number, size: number) {
  const t = new Title('WIN MOMENTS', size, egypt, false);
  t.view.position.set(x, y);
  root.addChild(t.view);
  const badge = new Container();
  const bw = size * 0.95, bh = size * 0.62;
  badge.addChild(new Graphics().roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2).fill(0xff5fa8).stroke({ width: size * 0.07, color: 0x2a0d33 }));
  const fx = new Text({ text: 'FX', style: { fontFamily: uiFont(egypt), fontWeight: '700', fontSize: size * 0.42, fill: 0xffffff } });
  fx.anchor.set(0.5);
  badge.addChild(fx);
  badge.position.set(x + t.width / 2 - size * 0.1, y - size * 0.55);
  badge.rotation = 0.15;
  root.addChild(badge);
}

function tagline(text: string, x: number, y: number, size: number) {
  const t = new Text({ text, style: { fontFamily: uiFont(egypt), fontWeight: '600', fontSize: size, letterSpacing: size * 0.25, fill: 0xffe6a8, dropShadow: { color: 0x000000, alpha: 0.8, blur: 6, distance: 2, angle: Math.PI / 2 } } });
  t.anchor.set(0.5);
  t.position.set(x, y);
  root.addChild(t);
}

function vignette(a: number) {
  const v = new Graphics().rect(0, 0, W, H).fill(radial([[0, 0x000000, 0], [0.7, 0x000000, 0], [1, 0x000000, a]], 0.5, 0.5, 0.75));
  root.addChild(v);
}

if (kind === 'cover') {
  backdrop(W / 2, H * 0.6, 0.5, 0.45);
  vignette(0.7);
  icon(space, 'H3', W * 0.15, H * 0.52, 150, -0.25, 2.5);
  icon(candy, 'H1', W * 0.86, H * 0.5, 150, 0.22, 2.5);
  icon(egypt, 'L1', W * 0.08, H * 0.9, 70, 0.3, 1.5);
  icon(space, 'L1', W * 0.94, H * 0.9, 70, -0.3, 1.5);
  heroGlow(W * 0.5, H * 0.62, 140);
  icon(space, 'L2', W * 0.28, H * 0.8, 95, -0.4);
  icon(candy, 'L1', W * 0.73, H * 0.81, 95, 0.35);
  particles(22, [0, H * 0.3, W, H * 0.62], [0.8, 1.6]);
  icon(egypt, 'H1', W * 0.5, H * 0.6, 260);
  particles(18, [0, H * 0.3, W, H * 0.62], [0.9, 1.7], [W * 0.5, H * 0.6, 150]);
  title(W / 2, H * 0.16, 64);
  tagline('SLOT WIN EFFECTS  ·  3 THEMES', W / 2, H * 0.94, 15);
} else if (kind === 'banner') {
  backdrop(W / 2, H * 0.5, 0.4, 0.35);
  vignette(0.6);
  icon(space, 'H3', W * 0.1, H * 0.55, 150, -0.25);
  icon(egypt, 'H1', W * 0.24, H * 0.62, 125, 0.15, 1.5);
  icon(candy, 'H1', W * 0.9, H * 0.55, 150, 0.22);
  icon(space, 'L2', W * 0.77, H * 0.66, 90, -0.3, 1.5);
  particles(26, [0, 0, W, H], [0.7, 1.4]);
  title(W / 2, H * 0.43, 62);
  tagline('SLOT WIN EFFECTS  ·  EGYPT  ·  SPACE  ·  CANDY', W / 2, H * 0.8, 14);
} else if (kind === 'embed') {
  backdrop(W / 2, H * 0.58, 0.45, 0.4);
  vignette(0.65);
  icon(space, 'H3', W * 0.13, H * 0.62, 220, -0.25, 2);
  icon(candy, 'H1', W * 0.87, H * 0.6, 220, 0.22, 2);
  heroGlow(W * 0.5, H * 0.66, 120, 0);
  icon(egypt, 'H1', W * 0.3, H * 0.84, 160, -0.15);
  icon(space, 'L2', W * 0.7, H * 0.85, 130, 0.3);
  particles(40, [0, H * 0.4, W, H * 0.6], [0.9, 1.8], [W * 0.5, H * 0.62, 140]);
  title(W / 2, H * 0.2, 96);
  tagline('PRESS PLAY  ·  THEN HIT SPIN', W / 2, H * 0.34, 20);
} else {
  // page background: dark and quiet, so text stays readable; the glow shows at the sides of the page column
  backdrop(W / 2, H * 0.12, 0.35, 0.16);
  vignette(0.55);
  particles(40, [0, 0, W, H], [0.5, 1.1]);
  root.children.slice(-40).forEach((c) => (c.alpha = 0.3));
}
app.render();
(window as unknown as { ready: boolean }).ready = true;
