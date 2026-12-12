import { MODES, type ThemeSound } from '../audio/Sfx';
import type { SymbolId } from '../game/math';

/** Fallback shapes, also the cut of low gems / jellies. */
export type PlaceholderShape = 'circle' | 'diamond' | 'triangle' | 'star' | 'hexagon' | 'square' | 'drop' | 'ring' | 'heart';

/** Procedural icon painters available in view/symbols.ts. */
export type IconId =
  | 'scarab' | 'eye' | 'jar' | 'ankh' | 'sun' | 'pyramid'
  | 'rocket' | 'alien' | 'planet' | 'astronaut' | 'nova' | 'blackhole'
  | 'cupcake' | 'wrapped' | 'donut' | 'lollipop' | 'rainbowStar' | 'cake'
  | 'gem' | 'crystal' | 'jelly';

export interface SymbolArt {
  /** Name of the symbol, e.g. "SCARAB" (used for debugging and as a fallback label) */
  label: string;
  /** Which procedural painter draws it. Low symbols use gem / crystal / jelly with `shape` as the cut. */
  icon: IconId;
  shape: PlaceholderShape;
  color: number;
  /** Text badge for special symbols, e.g. "WILD". */
  badge?: string;
  /** Optional real art, e.g. 'assets/egypt/egypt_scarab_idle.png'. Replaces the placeholder. */
  image?: string;
}

export interface Theme {
  id: string;
  name: string;
  /** Background scene painter, see view/Background.ts */
  scene: 'desert' | 'space' | 'candy';
  palette: {
    background: number;
    primary: number;
    secondary: number;
    highlight: number;
    accent: number;
  };
  fonts: {
    /** Titles, counters and HUD numbers */
    display: string;
    displayWeight: string;
    /** Small UI labels */
    ui: string;
  };
  /** Gradient stops (top to bottom) for big titles, plus outline colours. */
  title: { fill: number[]; stroke: number; outer: number; glow: number };
  /** Reel frame: metal gradient light/mid/dark, trim and gem colours, inner reel gradient top/mid/bottom. */
  frame: { metal: [number, number, number]; trim: number; gem: number; inner: [number, number, number]; separator: number };
  /** Plate colours behind the WILD and SCATTER icons. */
  specials: { wild: number; scatter: number };
  /** HUD colours: bar, panel, label, value ink. */
  hud: { bar: number; panel: number; edge: number; label: number; value: number };
  symbols: Record<SymbolId, SymbolArt>;
  /** Which particle shapes the win effects throw. */
  particles: ('coin' | 'sparkle' | 'star' | 'confetti' | 'candy')[];
  particleColors: number[];
  /** Draw the win particles with additive blending (glowing stars). */
  particleAdditive?: boolean;
  /** Overrides for effect parameters, see fx/presets.ts */
  fx?: Partial<Record<string, number>>;
  /** Colours the synthesised sound effects: root note (Hz), waveform, metallic sparkle. */
  sound?: ThemeSound;
}

export const THEMES: Theme[] = [
  {
    id: 'egypt',
    sound: { root: 220, wave: 'triangle', sparkle: 0.7, scale: MODES.phrygianDominant, prog: [0, 1, 6, 0], kit: 'egypt' },
    name: 'Egypt',
    scene: 'desert',
    palette: { background: 0x140f2e, primary: 0xd9a930, secondary: 0x2456b8, highlight: 0xffe08a, accent: 0x7a2a12 },
    fonts: { display: 'Cinzel', displayWeight: '900', ui: 'Fredoka' },
    title: { fill: [0xfff6c8, 0xffd75a, 0xd28a1c, 0xffe9a0], stroke: 0x5a2a08, outer: 0x1a0a02, glow: 0xffb030 },
    frame: { metal: [0xfff0b0, 0xd9a930, 0x6e4410], trim: 0x2456b8, gem: 0x2fc0b0, inner: [0x0d1430, 0x1b2550, 0x0a0f26], separator: 0xd9a930 },
    specials: { wild: 0x2456b8, scatter: 0x8a2a14 },
    hud: { bar: 0x0e0a22, panel: 0x1b1438, edge: 0xd9a930, label: 0xc9b27a, value: 0xffffff },
    symbols: {
      H1: { label: 'SCARAB', icon: 'scarab', shape: 'hexagon', color: 0xd9a930 },
      H2: { label: 'EYE', icon: 'eye', shape: 'drop', color: 0x2456b8 },
      H3: { label: 'JAR', icon: 'jar', shape: 'square', color: 0xc2552f },
      H4: { label: 'ANKH', icon: 'ankh', shape: 'ring', color: 0x23b3a3 },
      L1: { label: 'GEM', icon: 'gem', shape: 'diamond', color: 0xff9a1a },
      L2: { label: 'GEM', icon: 'gem', shape: 'circle', color: 0xd0306e },
      L3: { label: 'GEM', icon: 'gem', shape: 'triangle', color: 0x58b830 },
      L4: { label: 'GEM', icon: 'gem', shape: 'square', color: 0x6a5cf0 },
      WILD: { label: 'WILD', icon: 'sun', shape: 'star', color: 0xffc93a, badge: 'WILD' },
      SCAT: { label: 'GATE', icon: 'pyramid', shape: 'triangle', color: 0xff9f43, badge: 'BONUS' },
    },
    particles: ['coin', 'sparkle'],
    particleColors: [0xffd75a, 0xffe08a, 0xfff2c0],
    fx: { shakeIntensity: 10 },
  },
  {
    id: 'space',
    sound: { root: 196, wave: 'sawtooth', sparkle: 0.9, scale: MODES.lydian, prog: [0, 1, 4, 0], kit: 'space' },
    name: 'Space',
    scene: 'space',
    palette: { background: 0x070822, primary: 0x7b2ff7, secondary: 0x00e5ff, highlight: 0xff3cac, accent: 0xffd23f },
    fonts: { display: 'Russo One', displayWeight: '400', ui: 'Fredoka' },
    title: { fill: [0xffffff, 0x9ff6ff, 0x00b8ff, 0xd56bff], stroke: 0x2a0a6a, outer: 0x05021a, glow: 0x00d0ff },
    frame: { metal: [0xe8f4ff, 0x8a98c8, 0x2a2f5a], trim: 0x00e5ff, gem: 0xff3cac, inner: [0x05061c, 0x12103a, 0x04051a], separator: 0x00e5ff },
    specials: { wild: 0x4a2ad0, scatter: 0x4a0f7a },
    hud: { bar: 0x06071c, panel: 0x14123a, edge: 0x00e5ff, label: 0x8fb4ff, value: 0xffffff },
    symbols: {
      H1: { label: 'SHIP', icon: 'rocket', shape: 'triangle', color: 0x00e5ff },
      H2: { label: 'ALIEN', icon: 'alien', shape: 'drop', color: 0x6cf26b },
      H3: { label: 'PLANET', icon: 'planet', shape: 'ring', color: 0xff4fb6 },
      H4: { label: 'ASTRO', icon: 'astronaut', shape: 'circle', color: 0xffd23f },
      L1: { label: 'CRYSTAL', icon: 'crystal', shape: 'hexagon', color: 0x9a5cff },
      L2: { label: 'CRYSTAL', icon: 'crystal', shape: 'diamond', color: 0x14b4ff },
      L3: { label: 'CRYSTAL', icon: 'crystal', shape: 'triangle', color: 0xff6bd6 },
      L4: { label: 'CRYSTAL', icon: 'crystal', shape: 'circle', color: 0x3cf0b4 },
      WILD: { label: 'WILD', icon: 'nova', shape: 'star', color: 0xffffff, badge: 'WILD' },
      SCAT: { label: 'HOLE', icon: 'blackhole', shape: 'hexagon', color: 0xff7a2a, badge: 'BONUS' },
    },
    particles: ['star', 'sparkle'],
    particleColors: [0x00e5ff, 0xff3cac, 0xffd23f, 0xffffff],
    particleAdditive: true,
    fx: { flashAlpha: 0.7 },
  },
  {
    id: 'candy',
    sound: { root: 261.63, wave: 'sine', sparkle: 0.5, scale: MODES.major, prog: [0, 3, 4, 0], kit: 'candy' },
    name: 'Candy',
    scene: 'candy',
    palette: { background: 0xffe3f0, primary: 0xff5fa8, secondary: 0x7fd8be, highlight: 0xffc857, accent: 0x9b5de5 },
    fonts: { display: 'Lilita One', displayWeight: '400', ui: 'Fredoka' },
    title: { fill: [0xffffff, 0xfff07a, 0xffa31a, 0xff5fa8], stroke: 0xc2185b, outer: 0x5a0f3a, glow: 0xff7ab6 },
    frame: { metal: [0xffe6f3, 0xff7ab6, 0xb8306e], trim: 0xffffff, gem: 0x7fd8be, inner: [0xfff7fb, 0xffe9f3, 0xf7cfe2], separator: 0xff9cc9 },
    specials: { wild: 0xd23f8a, scatter: 0x7a3ad0 },
    hud: { bar: 0x5a1f4a, panel: 0x7a2c62, edge: 0xffc857, label: 0xffc9e4, value: 0xffffff },
    symbols: {
      H1: { label: 'CUPCAKE', icon: 'cupcake', shape: 'drop', color: 0xff6fae },
      H2: { label: 'CANDY', icon: 'wrapped', shape: 'diamond', color: 0x9b5de5 },
      H3: { label: 'DONUT', icon: 'donut', shape: 'ring', color: 0x7a3e2a },
      H4: { label: 'LOLLY', icon: 'lollipop', shape: 'square', color: 0xff4757 },
      L1: { label: 'JELLY', icon: 'jelly', shape: 'heart', color: 0x2ec4a0 },
      L2: { label: 'JELLY', icon: 'jelly', shape: 'circle', color: 0xff9a2e },
      L3: { label: 'JELLY', icon: 'jelly', shape: 'drop', color: 0x3a9cf0 },
      L4: { label: 'JELLY', icon: 'jelly', shape: 'square', color: 0xa678f5 },
      WILD: { label: 'WILD', icon: 'rainbowStar', shape: 'star', color: 0xff7ab6, badge: 'WILD' },
      SCAT: { label: 'CAKE', icon: 'cake', shape: 'hexagon', color: 0xffc857, badge: 'BONUS' },
    },
    particles: ['candy', 'confetti'],
    particleColors: [0xff7ab6, 0x7fd8be, 0xffc857, 0x9b5de5, 0x74c0fc],
    fx: { shakeIntensity: 6 },
  },
];

/** Font string for Pixi text styles. */
export const displayFont = (t: Theme) => `"${t.fonts.display}", "Lilita One", Arial Black, sans-serif`;
export const uiFont = (t: Theme) => `"${t.fonts.ui}", Arial, sans-serif`;
