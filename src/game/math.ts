// Pure slot math: no rendering here, so it can be unit-tested.

export type SymbolId =
  | 'H1' | 'H2' | 'H3' | 'H4'
  | 'L1' | 'L2' | 'L3' | 'L4'
  | 'WILD' | 'SCAT';

export const REELS = 5;
export const ROWS = 3;

/** grid[reel][row] */
export type Grid = SymbolId[][];

export const PAYLINES: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 1, 1, 0],
];

/** Pay per line bet for 3, 4 and 5 of a kind. */
export const PAYTABLE: Record<Exclude<SymbolId, 'WILD' | 'SCAT'>, [number, number, number]> = {
  H1: [5, 20, 50],
  H2: [4, 15, 40],
  H3: [3, 10, 30],
  H4: [2, 8, 25],
  L1: [1, 3, 10],
  L2: [1, 3, 8],
  L3: [0.5, 2, 6],
  L4: [0.5, 2, 5],
};

export const LINE_BET = 1;
export const TOTAL_BET = LINE_BET * PAYLINES.length;

export type WinTier = 'none' | 'small' | 'big' | 'mega';

/** Win size as a multiple of the total bet. */
export const TIER_THRESHOLDS = { big: 5, mega: 20 };

export interface LineWin {
  line: number;
  symbol: SymbolId;
  count: number;
  /** [reel, row] pairs that form the win */
  positions: [number, number][];
  amount: number;
}

export interface SpinResult {
  grid: Grid;
  wins: LineWin[];
  total: number;
  tier: WinTier;
  scatterCount: number;
}

export function tierFor(total: number, totalBet = TOTAL_BET): WinTier {
  if (total <= 0) return 'none';
  const x = total / totalBet;
  if (x >= TIER_THRESHOLDS.mega) return 'mega';
  if (x >= TIER_THRESHOLDS.big) return 'big';
  return 'small';
}

export function evaluateLine(grid: Grid, lineIndex: number): LineWin | null {
  const rows = PAYLINES[lineIndex];
  const symbols = rows.map((row, reel) => grid[reel][row]);
  if (symbols[0] === 'SCAT') return null;

  // The line's symbol is the first non-wild one; all wilds pay as H1.
  const target = (symbols.find((s) => s !== 'WILD') ?? 'H1') as SymbolId;
  if (target === 'SCAT') {
    // Wilds followed by a scatter: wilds alone don't pay in this game.
    return null;
  }

  let count = 0;
  for (const s of symbols) {
    if (s === target || s === 'WILD') count++;
    else break;
  }
  if (count < 3) return null;

  const pays = PAYTABLE[target as keyof typeof PAYTABLE];
  const amount = pays[count - 3] * LINE_BET;
  return {
    line: lineIndex,
    symbol: target,
    count,
    positions: rows.slice(0, count).map((row, reel) => [reel, row] as [number, number]),
    amount,
  };
}

export function evaluate(grid: Grid): SpinResult {
  const wins: LineWin[] = [];
  for (let i = 0; i < PAYLINES.length; i++) {
    const w = evaluateLine(grid, i);
    if (w) wins.push(w);
  }
  const total = wins.reduce((sum, w) => sum + w.amount, 0);
  const scatterCount = grid.flat().filter((s) => s === 'SCAT').length;
  return { grid, wins, total, tier: tierFor(total), scatterCount };
}

// ---------- random spins ----------

/** Small seeded RNG (mulberry32) so tests and demos are repeatable. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Relative weight of each symbol on a reel. Low symbols are common. */
export const SYMBOL_WEIGHTS: Record<SymbolId, number> = {
  H1: 2, H2: 3, H3: 4, H4: 5,
  L1: 7, L2: 7, L3: 8, L4: 8,
  WILD: 1, SCAT: 1,
};

export const ALL_SYMBOLS = Object.keys(SYMBOL_WEIGHTS) as SymbolId[];

export function randomSymbol(rng: () => number): SymbolId {
  const total = ALL_SYMBOLS.reduce((s, id) => s + SYMBOL_WEIGHTS[id], 0);
  let r = rng() * total;
  for (const id of ALL_SYMBOLS) {
    r -= SYMBOL_WEIGHTS[id];
    if (r < 0) return id;
  }
  return 'L4';
}

export function randomGrid(rng: () => number): Grid {
  return Array.from({ length: REELS }, () =>
    Array.from({ length: ROWS }, () => randomSymbol(rng)),
  );
}

// ---------- forced outcomes for the demo buttons ----------

export type DemoOutcome = 'small' | 'big' | 'mega' | 'anticipation' | 'lose';

/** A filler grid with no line wins: alternating low symbols per reel. */
function fillerGrid(): Grid {
  const cols: SymbolId[][] = [
    ['L1', 'L2', 'L3'],
    ['L4', 'L3', 'L1'],
    ['L2', 'L4', 'H4'],
    ['H3', 'L1', 'L2'],
    ['L3', 'H2', 'L4'],
  ];
  return cols.map((c) => [...c]);
}

export function demoGrid(outcome: DemoOutcome): Grid {
  const g = fillerGrid();
  switch (outcome) {
    case 'lose':
      return g;
    case 'small':
      // Three H4 on the middle line: 2x line bet = 0.2x total bet.
      for (let reel = 0; reel < 3; reel++) g[reel][1] = 'H4';
      return g;
    case 'big':
      // Five H1 on the middle line: 50 = 5x total bet.
      for (let reel = 0; reel < 5; reel++) g[reel][1] = 'H1';
      return g;
    case 'mega':
      // Whole screen of H1 with a wild: every line pays 5 of a kind.
      for (let reel = 0; reel < 5; reel++) for (let row = 0; row < 3; row++) g[reel][row] = 'H1';
      g[2][1] = 'WILD';
      return g;
    case 'anticipation':
      // Two scatters early, third lands on the last reel.
      g[0][0] = 'SCAT';
      g[2][2] = 'SCAT';
      g[4][1] = 'SCAT';
      return g;
  }
}

/** True when the last reel should play the anticipation effect. */
export function needsAnticipation(grid: Grid): boolean {
  const before = grid.slice(0, REELS - 1).flat().filter((s) => s === 'SCAT').length;
  return before >= 2;
}
