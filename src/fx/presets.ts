/**
 * Every tunable number in one place. The GUI edits this object live,
 * and a theme can override any of it (Theme.fx).
 * Times are in seconds.
 */
export const DEFAULT_FX = {
  // Reels
  spinDuration: 0.9,
  reelStagger: 0.15,
  stopOvershoot: 1.6, // strength of the "back.out" bounce
  stopDuration: 0.35,
  spinBlur: 8,

  // Anticipation
  anticipationExtra: 1.2,
  anticipationGlow: 1,

  // Small win
  lineWidth: 6,
  lineGlow: 1, // glow strength around win lines
  sparkTime: 0.7, // seconds for the spark to run along a win line
  winFrame: 1, // brightness of the frame around winning symbols
  dimOthers: 0.55, // how much non-winning symbols darken
  symbolPulse: 1.15,
  pulseSquash: 0.92, // squash before the pulse (anticipation)
  pulseDuration: 0.6,

  // Big / mega win
  flashAlpha: 0.55,
  flashDuration: 0.35,
  shakeIntensity: 8,
  shakeDuration: 0.5,
  particleCount: 140,
  particleSpeed: 900,
  particleGravity: 1400,
  bigWinDuration: 3,
  megaWinDuration: 5,
  rayCount: 16,
  raySpeed: 0.25,
  rayGlow: 0.55, // brightness of the light rays
  shockwave: 1, // size of the shockwave ring
  titleShine: 1, // shine sweep across the BIG / MEGA title (0 = off)

  // Global
  timeScale: 1,
  ambient: 1, // background motion (twinkles, dust, drift)
  volume: 0.7, // sound effects volume (0 = muted)
};

export type FxParams = typeof DEFAULT_FX;

export function fxForTheme(overrides?: Partial<Record<string, number>>): FxParams {
  return { ...DEFAULT_FX, ...(overrides as Partial<FxParams>) };
}

/** Hard cap so effects stay smooth on phones. */
export const MAX_PARTICLES = 300;
