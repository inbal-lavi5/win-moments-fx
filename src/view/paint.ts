import { FillGradient, Texture } from 'pixi.js';

// Small painting helpers shared by symbols, frame, background and effects.
// Everything here is procedural: no image files.

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const ch = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const pack = (r: number, g: number, b: number) =>
  (Math.round(Math.max(0, Math.min(255, r))) << 16) |
  (Math.round(Math.max(0, Math.min(255, g))) << 8) |
  Math.round(Math.max(0, Math.min(255, b)));

/** Linear mix of two colours, t in 0..1. */
export function mix(a: number, b: number, t: number): number {
  const [ar, ag, ab] = ch(a);
  const [br, bg, bb] = ch(b);
  return pack(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}
export const lighten = (c: number, t: number) => mix(c, 0xffffff, t);
export const darken = (c: number, t: number) => mix(c, 0x000000, t);
/** Darken towards a hue-preserving deep shade (keeps colour, unlike black). */
export const shade = (c: number, t: number) => {
  const [r, g, b] = ch(c);
  return pack(r * (1 - t) * (1 - t * 0.3), g * (1 - t), b * (1 - t * 0.7));
};
export const luminance = (c: number) => {
  const [r, g, b] = ch(c);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

export const css = (c: number, a = 1) => {
  const [r, g, b] = ch(c);
  return `rgba(${r},${g},${b},${a})`;
};

type Stop = [number, number] | [number, number, number]; // offset, colour, alpha?

const stops = (s: Stop[]) => s.map(([offset, color, alpha = 1]) => ({ offset, color: css(color, alpha) }));

/** Linear gradient in local (0..1) space. Default: top-left light to bottom-right dark. */
export function linear(s: Stop[], x0 = 0.25, y0 = 0, x1 = 0.75, y1 = 1): FillGradient {
  // Pixi 8.23 renders a local linear gradient as one flat colour when its start
  // is not (0,0) and it is not axis-aligned. Rewrite it as the same gradient
  // starting at the origin: shift and rescale the stop offsets instead.
  const dx = x1 - x0, dy = y1 - y0;
  const len2 = dx * dx + dy * dy || 1;
  const c = (x0 * dx + y0 * dy) / len2;
  let colorStops = stops(s);
  let start = { x: x0, y: y0 }, end = { x: x1, y: y1 };
  if (c > 0) {
    const k = 1 + c;
    colorStops = colorStops.map((cs) => ({ ...cs, offset: (cs.offset + c) / k }));
    start = { x: 0, y: 0 };
    end = { x: dx * k, y: dy * k };
  }
  return new FillGradient({ type: 'linear', start, end, colorStops, textureSpace: 'local' });
}

/** Vertical gradient. */
export const vertical = (s: Stop[]) => linear(s, 0.5, 0, 0.5, 1);

/** Radial gradient in local space; (cx, cy) is the hot spot. */
export function radial(s: Stop[], cx = 0.5, cy = 0.5, r = 0.5): FillGradient {
  return new FillGradient({
    type: 'radial', center: { x: cx, y: cy }, innerRadius: 0, outerCenter: { x: cx, y: cy }, outerRadius: r,
    colorStops: stops(s), textureSpace: 'local',
  });
}

/** The standard "lit from top-left" body gradient for a base colour. */
export function bodyGradient(c: number, strength = 1): FillGradient {
  return linear([
    [0, lighten(c, 0.38 * strength)],
    [0.45, c],
    [1, shade(c, 0.5 * strength)],
  ], 0.3, 0, 0.7, 1);
}

// ---------- soft canvas textures (blurred glows are cheaper this way) ----------

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  return Texture.from(c);
}

const cache = new Map<string, Texture>();
const cached = (key: string, make: () => Texture) => {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
};

/** White radial falloff, for glows and bokeh. `hard` 0..1 keeps the centre solid longer. */
export const softDot = (hard = 0) =>
  cached(`dot${hard}`, () =>
    canvasTexture(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(clamp01(hard * 0.9), 'rgba(255,255,255,' + (hard > 0 ? 1 : 0.55) + ')');
      g.addColorStop(Math.min(1, 0.35 + hard * 0.6), 'rgba(255,255,255,' + (hard > 0 ? 0.6 : 0.18) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }),
  );

/** Soft ring, for shockwaves. */
export const softRing = () =>
  cached('ring', () =>
    canvasTexture(256, 256, (ctx) => {
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.62, 'rgba(255,255,255,0)');
      g.addColorStop(0.86, 'rgba(255,255,255,1)');
      g.addColorStop(0.9, 'rgba(255,255,255,0.8)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }),
  );

/**
 * A light-ray wedge pointing right from the left-middle edge:
 * bright at the origin, fading along its length and towards its soft edges.
 */
export const rayWedge = () =>
  cached('ray', () =>
    canvasTexture(512, 128, (ctx) => {
      for (let x = 0; x < 512; x++) {
        const t = x / 512;
        const half = 6 + t * 58; // wedge widens
        const along = Math.pow(1 - t, 1.4) * Math.min(1, t * 12);
        const g = ctx.createLinearGradient(0, 64 - half, 0, 64 + half);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${along})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 64 - half, 1, half * 2);
      }
    }),
  );

/** A vertical light shaft: soft on the sides, fading downwards. */
export const shaft = () =>
  cached('shaft', () =>
    canvasTexture(128, 512, (ctx) => {
      for (let y = 0; y < 512; y++) {
        const t = y / 512;
        const a = Math.pow(1 - t, 1.6);
        const g = ctx.createLinearGradient(0, 0, 128, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${a})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, 128, 1);
      }
    }),
  );

/** Vignette: transparent centre to `color` at the edges. */
export const vignette = (color: number, strength: number) =>
  cached(`vig${color}-${strength}`, () =>
    canvasTexture(512, 288, (ctx) => {
      const g = ctx.createRadialGradient(256, 144, 60, 256, 144, 300);
      g.addColorStop(0, css(color, 0));
      g.addColorStop(0.55, css(color, strength * 0.25));
      g.addColorStop(1, css(color, strength));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 288);
    }),
  );

/** Vertical gradient strip, stretched to cover an area. */
export const verticalStrip = (s: Stop[]) =>
  cached(`vs${JSON.stringify(s)}`, () =>
    canvasTexture(4, 512, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      s.forEach(([o, c, a = 1]) => g.addColorStop(o, css(c, a)));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 512);
    }),
  );

/** Horizontal gradient strip (used for the title shine sweep). */
export const horizontalStrip = (s: Stop[]) =>
  cached(`hs${JSON.stringify(s)}`, () =>
    canvasTexture(256, 4, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 256, 0);
      s.forEach(([o, c, a = 1]) => g.addColorStop(o, css(c, a)));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 4);
    }),
  );

/** Soft glowing rounded-rect outline (white), for win frames. Size includes the glow margin. */
export const glowFrame = (w: number, h: number, r: number, line = 10, blur = 10) =>
  cached(`gf${w}x${h}-${r}-${line}-${blur}`, () => {
    const m = blur * 2 + line;
    return canvasTexture(w + m * 2, h + m * 2, (ctx) => {
      ctx.translate(m, m);
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.shadowColor = 'rgba(255,255,255,1)';
      ctx.shadowBlur = blur;
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, r);
      ctx.stroke();
      ctx.stroke();
    });
  });
