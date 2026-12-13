/**
 * Fitting the game to the screen. Everything is drawn on a fixed design canvas
 * (1280x720 landscape, or a tall canvas in portrait) and scaled as one piece.
 */

export interface DesignSize {
  w: number;
  h: number;
  portrait: boolean;
}

export interface FitOptions {
  designW: number;
  designH: number;
  portraitW: number;
  /** Width kept free on the right for the settings panel on wide screens */
  panelW: number;
}

/** Works out the design canvas, scale and position for a screen size. Pure maths, no drawing. */
export function measure(screenW: number, screenH: number, o: FitOptions) {
  const portrait = screenH > screenW;
  const panel = !portrait && screenW >= 900 ? o.panelW : 0;
  const w = screenW - panel;
  const design: DesignSize = portrait
    ? { w: o.portraitW, h: Math.round(Math.min(1900, Math.max(1200, (o.portraitW * screenH) / screenW))), portrait }
    : // landscape: a screen taller than 16:9 (e.g. fullscreen next to the panel) gets a taller canvas, so no empty band
      { w: o.designW, h: Math.round(Math.min(o.designH * 1.25, Math.max(o.designH, (o.designW * screenH) / w))), portrait };
  // keep a small margin so the machine never touches (or slips past) the frame's edges
  const margin = portrait ? 1 : 0.97;
  const scale = Math.min(w / design.w, screenH / design.h) * margin;
  return { design, scale, x: (w - design.w * scale) / 2, y: (screenH - design.h * scale) / 2 };
}

/** The visible height: some embeds report a taller window than is actually shown, so trust the smaller one. */
export function visibleHeight(reported: number) {
  return Math.min(reported, window.visualViewport?.height ?? Infinity);
}

/** Calls `onChange` once per frame at most, on resize, rotation, or the page frame changing size (e.g. inside an embed). */
export function watchScreen(el: Element, onChange: () => void) {
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      onChange();
    });
  };
  window.addEventListener('resize', queue);
  window.addEventListener('orientationchange', queue);
  window.visualViewport?.addEventListener('resize', queue);
  new ResizeObserver(queue).observe(el);
}
