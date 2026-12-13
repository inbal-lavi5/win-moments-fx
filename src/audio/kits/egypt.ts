/** Egypt kit: oud, ney flute, darbuka drum and finger cymbals. Each instrument is a few voices from the engine. */
import type { SfxEngine } from '../sfx';

/** Oud (Egypt): bright saw whose filter snaps shut, with a tiny pitch bend into the note. */
export function oud(e: SfxEngine, freq: number, at = 0, gain = 0.1, bus?: AudioNode) {
  e.voice(freq * 0.985, { at, dur: 0.6, type: 'sawtooth', gain, slideTo: freq, rev: 0.3, filter: { from: 5000, to: 500, q: 3 }, bus });
  e.voice(freq * 2, { at, dur: 0.25, type: 'triangle', gain: gain * 0.3, bus });
}

/** Ney flute (Egypt): soft triangle with breathy noise and a slow vibrato. */
export function ney(e: SfxEngine, freq: number, at = 0, dur = 0.4, gain = 0.07, bus?: AudioNode) {
  e.voice(freq, { at, dur, type: 'triangle', gain, attack: 0.06, sustain: 0.8, release: 0.25, rev: 0.6, vibrato: { rate: 5.5, depth: 18 }, bus });
  e.noise({ at, dur: dur * 0.8, gain: gain * 0.25, type: 'bandpass', from: freq * 2, q: 4, rev: 0.4, bus });
}

/** Darbuka (Egypt): "doum" is deep and round, "tek" is a dry high slap. */
export function darbuka(e: SfxEngine, kind: 'doum' | 'tek', at = 0, gain = 0.4, bus?: AudioNode) {
  if (kind === 'doum') {
    e.voice(140, { at, dur: 0.35, type: 'sine', gain, slideTo: 90, rev: 0.2, bus });
    e.noise({ at, dur: 0.05, gain: gain * 0.3, type: 'lowpass', from: 1200, bus });
  } else {
    e.noise({ at, dur: 0.07, gain: gain * 0.8, type: 'bandpass', from: 3200, q: 2.5, rev: 0.15, bus });
    e.voice(620, { at, dur: 0.05, type: 'triangle', gain: gain * 0.35, bus });
  }
}

/** Finger cymbals / zills (Egypt): long metallic ring. */
export function zill(e: SfxEngine, at = 0, gain = 0.05) {
  const f = 3100 + Math.random() * 500;
  [1, 1.59, 2.14, 2.9].forEach((m, i) => e.voice(f * m, { at, dur: 0.9 - i * 0.18, type: 'sine', gain: gain / (i + 1), rev: 0.4 }));
}
