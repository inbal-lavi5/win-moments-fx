import { describe, expect, it } from 'vitest';
import { measure } from '../src/layout/fit';

const o = { designW: 1280, designH: 720, portraitW: 720, panelW: 300 };

describe('measure', () => {
  it('keeps room for the panel on wide screens and stays inside the screen', () => {
    const m = measure(1366, 600, o);
    expect(m.design).toEqual({ w: 1280, h: 720, portrait: false });
    expect(m.x + 1280 * m.scale).toBeLessThanOrEqual(1366 - 300);
    expect(m.y + 720 * m.scale).toBeLessThanOrEqual(600);
    expect(m.y).toBeGreaterThanOrEqual(0);
  });

  it('uses a tall design canvas on a phone held upright', () => {
    const m = measure(390, 844, o);
    expect(m.design.portrait).toBe(true);
    expect(m.design.w).toBe(720);
    expect(m.design.h).toBeGreaterThanOrEqual(1200);
    expect(m.x + 720 * m.scale).toBeLessThanOrEqual(390.001);
  });

  it('gives no panel room on narrow landscape screens', () => {
    const m = measure(800, 400, o);
    expect(m.x + 1280 * m.scale).toBeLessThanOrEqual(800);
    expect(m.x).toBeGreaterThan(0);
  });

  it('fills a tall fullscreen landscape window instead of leaving an empty band', () => {
    const m = measure(1905, 1079, o);
    expect(m.design.portrait).toBe(false);
    expect(m.design.h).toBeGreaterThan(720);
    expect(m.y + m.design.h * m.scale).toBeLessThanOrEqual(1079);
    expect(1079 - m.design.h * m.scale).toBeLessThan(60);
  });
});
