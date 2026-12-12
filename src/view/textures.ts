import { Assets, Container, Graphics, Rectangle, Sprite, Text, Texture, type Renderer } from 'pixi.js';
import { displayFont, type Theme } from '../config/themes';
import type { SymbolId } from '../game/math';
import { lighten, linear, radial, shade, softDot, vertical } from './paint';
import { paintIcon, starPts } from './symbols';

export const SYMBOL_SIZE = 140;

const isHigh = (id: SymbolId) => id.startsWith('H');
const isSpecial = (id: SymbolId) => id === 'WILD' || id === 'SCAT';

/** Framed plate behind WILD and SCATTER so they read as special at a glance. */
function specialPlate(theme: Theme, id: SymbolId): Container {
  const c = new Container();
  const [mLight, mMid, mDark] = theme.frame.metal;
  const wild = id === 'WILD';
  const core = wild ? theme.specials.wild : theme.specials.scatter;
  const g = new Graphics();
  const r = 64;
  g.roundRect(-r, -r, r * 2, r * 2, 22).fill(radial([[0, lighten(core, 0.35)], [0.55, shade(core, 0.35)], [1, shade(core, 0.8)]], 0.5, 0.42, 0.7));
  g.roundRect(-r, -r, r * 2, r * 2, 22).stroke({ width: 7, fill: linear([[0, mLight], [0.35, mMid], [0.6, mDark], [0.8, mMid], [1, mLight]], 0, 0, 1, 1) });
  g.roundRect(-r + 6, -r + 6, r * 2 - 12, r * 2 - 12, 17).stroke({ width: 2, color: lighten(theme.frame.trim, 0.2), alpha: 0.7 });
  c.addChild(g);
  // corner studs
  const s = new Graphics();
  for (const [x, y] of [[-r + 4, -r + 4], [r - 4, -r + 4], [-r + 4, r - 4], [r - 4, r - 4]]) {
    s.circle(x, y, 6).fill(radial([[0, lighten(theme.frame.gem, 0.7)], [0.5, theme.frame.gem], [1, shade(theme.frame.gem, 0.6)]], 0.35, 0.3, 0.7))
      .stroke({ width: 2, color: mDark });
  }
  c.addChild(s);
  return c;
}

function badge(theme: Theme, text: string, wild: boolean): Container {
  const c = new Container();
  const w = text.length > 4 ? 92 : 80;
  const col = wild ? 0xd8243c : theme.palette.secondary;
  const g = new Graphics()
    .roundRect(-w / 2, -14, w, 28, 14).fill(vertical([[0, lighten(col, 0.35)], [0.5, col], [1, shade(col, 0.55)]]))
    .roundRect(-w / 2, -14, w, 28, 14).stroke({ width: 3, color: theme.frame.metal[0] })
    .roundRect(-w / 2 + 4, -11, w - 8, 10, 5).fill({ color: 0xffffff, alpha: 0.25 });
  c.addChild(g);
  const t = new Text({
    text,
    style: {
      fontFamily: displayFont(theme), fontWeight: theme.fonts.displayWeight as '400', fontSize: text.length > 4 ? 18 : 21,
      fill: vertical([[0, 0xffffff], [0.5, 0xfff3b0], [1, 0xffc94a]]),
      stroke: { color: 0x2a0a10, width: 4, join: 'round' },
      letterSpacing: 1,
    },
  });
  t.anchor.set(0.5);
  t.y = 1;
  c.addChild(t);
  return c;
}

/** A finished symbol tile: plate (specials), icon, badge. Always SYMBOL_SIZE square. */
function placeholderTexture(renderer: Renderer, theme: Theme, id: SymbolId): Texture {
  const art = theme.symbols[id];
  const c = new Container();
  const special = isSpecial(id);
  if (special) c.addChild(specialPlate(theme, id));
  const icon = paintIcon(art);
  if (special) {
    icon.scale.set(0.8);
    icon.y = -10;
  } else if (!isHigh(id)) {
    icon.scale.set(0.86);
  } else {
    icon.scale.set(0.98);
  }
  c.addChild(icon);
  if (special && art.badge) {
    const b = badge(theme, art.badge, id === 'WILD');
    b.y = 44;
    c.addChild(b);
  }
  const s = SYMBOL_SIZE;
  const tex = renderer.generateTexture({ target: c, frame: new Rectangle(-s / 2, -s / 2, s, s), resolution: 2, antialias: true });
  c.destroy({ children: true });
  return tex;
}

export type SymbolTextures = Record<SymbolId, Texture>;

export async function buildSymbolTextures(renderer: Renderer, theme: Theme): Promise<SymbolTextures> {
  const out = {} as SymbolTextures;
  for (const id of Object.keys(theme.symbols) as SymbolId[]) {
    const img = theme.symbols[id].image;
    out[id] = img ? await Assets.load<Texture>(img) : placeholderTexture(renderer, theme, id);
  }
  return out;
}

/**
 * Particle textures. Coins are pre-shaded gold (not tinted); the rest are
 * white with soft shading so the theme colours tint them.
 */
export function buildParticleTextures(renderer: Renderer) {
  const make = (draw: (c: Container) => void, pad = 0) => {
    const c = new Container();
    draw(c);
    const b = c.getLocalBounds();
    const t = renderer.generateTexture({
      target: c, resolution: 2, antialias: true,
      frame: new Rectangle(b.x - pad, b.y - pad, b.width + pad * 2, b.height + pad * 2),
    });
    c.destroy({ children: true });
    return t;
  };
  const g = (c: Container) => c.addChild(new Graphics());
  const glowSprite = (c: Container, size: number, alpha: number) => {
    const s = new Sprite(softDot());
    s.anchor.set(0.5);
    s.width = s.height = size;
    s.alpha = alpha;
    c.addChildAt(s, 0);
  };
  const gold = 0xf2c230;
  return {
    coin: make((c) => {
      const x = g(c);
      x.circle(0, 0, 17).fill(shade(gold, 0.55));
      x.circle(0, -1, 16).fill(linear([[0, 0xfff3b0], [0.4, gold], [1, 0xb07810]], 0.2, 0, 0.8, 1));
      x.circle(0, -1, 11.5).fill(linear([[0, 0xc08a18], [1, 0xffe27a]], 0.2, 0, 0.8, 1));
      x.poly(starPts(5, 8, 3.6, 0, -1)).fill(linear([[0, 0xfff6c8], [1, 0xd99a20]], 0.2, 0, 0.8, 1));
      x.circle(0, -1, 16).stroke({ width: 1.5, color: 0xfff3b0, alpha: 0.8, alignment: 1 });
      x.ellipse(-6, -8, 5, 2.5).fill({ color: 0xffffff, alpha: 0.8 });
    }),
    sparkle: make((c) => {
      glowSprite(c, 40, 0.7);
      g(c).poly([0, -20, 3, -3, 20, 0, 3, 3, 0, 20, -3, 3, -20, 0, -3, -3]).fill(0xffffff).circle(0, 0, 3.5).fill(0xffffff);
    }),
    star: make((c) => {
      glowSprite(c, 44, 0.45);
      const x = g(c);
      x.poly(starPts(5, 15, 6.5)).fill(radial([[0, 0xffffff], [1, 0xc8c8d8]], 0.4, 0.4, 0.6));
      x.poly(starPts(5, 15, 6.5)).stroke({ width: 1.5, color: 0xffffff, alignment: 1 });
    }),
    confetti: make((c) => {
      g(c).roundRect(-6, -11, 12, 22, 2).fill(linear([[0, 0xffffff], [0.5, 0xe8e8e8], [1, 0xa8a8a8]], 0, 0, 1, 0.2));
    }),
    candy: make((c) => {
      const x = g(c);
      x.poly([-9, 0, -21, -9, -19, 0, -21, 9]).fill(0xd8d8d8);
      x.poly([9, 0, 21, -9, 19, 0, 21, 9]).fill(0xd8d8d8);
      x.circle(0, 0, 10.5).fill(radial([[0, 0xffffff], [0.7, 0xeeeeee], [1, 0xa0a0a0]], 0.35, 0.3, 0.7));
      x.moveTo(-6, -7).lineTo(2, 9).moveTo(1, -9).lineTo(7, 5).stroke({ width: 2.4, color: 0xffffff, alpha: 0.9 });
    }),
    glow: softDot(),
    spark: softDot(0.35),
  };
}

export type ParticleTextures = ReturnType<typeof buildParticleTextures>;
