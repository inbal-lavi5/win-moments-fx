import { describe, expect, it } from 'vitest';
import {
  demoGrid, evaluate, evaluateLine, makeRng, needsAnticipation, randomGrid,
  tierFor, TOTAL_BET, type Grid,
} from '../src/game/math';

const grid = (cols: string[][]) => cols as Grid;

describe('evaluateLine', () => {
  it('pays 3 of a kind from the left', () => {
    const g = demoGrid('lose');
    g[0][1] = 'H2'; g[1][1] = 'H2'; g[2][1] = 'H2';
    const w = evaluateLine(g, 0)!;
    expect(w.count).toBe(3);
    expect(w.amount).toBe(4);
    expect(w.positions).toEqual([[0, 1], [1, 1], [2, 1]]);
  });

  it('lets a wild substitute', () => {
    const g = demoGrid('lose');
    g[0][1] = 'H3'; g[1][1] = 'WILD'; g[2][1] = 'H3'; g[3][1] = 'H3';
    expect(evaluateLine(g, 0)!.count).toBe(4);
  });

  it('does not pay when the run is broken before 3', () => {
    const g = demoGrid('lose');
    g[0][1] = 'H1'; g[1][1] = 'H1';
    expect(evaluateLine(g, 0)).toBeNull();
  });

  it('never pays a line that starts with a scatter', () => {
    const g = grid([['SCAT', 'SCAT', 'SCAT'], ['SCAT', 'SCAT', 'SCAT'], ['SCAT', 'SCAT', 'SCAT'], ['L1', 'L1', 'L1'], ['L2', 'L2', 'L2']]);
    expect(evaluate(g).total).toBe(0);
  });
});

describe('tiers', () => {
  it('maps multiples of the bet to tiers', () => {
    expect(tierFor(0)).toBe('none');
    expect(tierFor(TOTAL_BET * 4.9)).toBe('small');
    expect(tierFor(TOTAL_BET * 5)).toBe('big');
    expect(tierFor(TOTAL_BET * 20)).toBe('mega');
  });
});

describe('demo outcomes', () => {
  it('lose grid pays nothing', () => {
    expect(evaluate(demoGrid('lose')).total).toBe(0);
  });
  it.each(['small', 'big', 'mega'] as const)('%s grid lands in its tier', (tier) => {
    expect(evaluate(demoGrid(tier)).tier).toBe(tier);
  });
  it('anticipation grid triggers anticipation and 3 scatters', () => {
    const g = demoGrid('anticipation');
    expect(needsAnticipation(g)).toBe(true);
    expect(evaluate(g).scatterCount).toBe(3);
  });
});

describe('random spins', () => {
  it('is repeatable for the same seed', () => {
    expect(randomGrid(makeRng(42))).toEqual(randomGrid(makeRng(42)));
  });
  it('returns a 5x3 grid', () => {
    const g = randomGrid(makeRng(1));
    expect(g.length).toBe(5);
    g.forEach((reel) => expect(reel.length).toBe(3));
  });
});
