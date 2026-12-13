/** Candy kit: marimba, bubble pops and a slide whistle. Each instrument is a few voices from the engine. */
import type { SfxEngine } from '../sfx';

/** Marimba (Candy): wooden bar, a fundamental plus a fast 4x overtone. */
export function marimba(e: SfxEngine, freq: number, at = 0, gain = 0.12, bus?: AudioNode) {
  e.voice(freq, { at, dur: 0.5, type: 'sine', gain, rev: 0.25, bus });
  e.voice(freq * 4, { at, dur: 0.06, type: 'sine', gain: gain * 0.4, bus });
}

/** Bubble pop (Candy): a sine that jumps down in pitch very fast. */
export function pop(e: SfxEngine, at = 0, gain = 0.12, freq = 700 + Math.random() * 600, bus?: AudioNode) {
  e.voice(freq, { at, dur: 0.07, type: 'sine', gain, slideTo: freq * 0.35, bus });
}

/** Slide whistle (Candy): sine gliding, with a wobble. */
export function slideWhistle(e: SfxEngine, from: number, to: number, at = 0, dur = 0.8, gain = 0.06, bus?: AudioNode) {
  e.voice(from, { at, dur, type: 'sine', gain, attack: 0.05, sustain: 0.9, release: 0.1, slideTo: to, vibrato: { rate: 7, depth: 30, delay: 0.05 }, rev: 0.3, bus });
}
