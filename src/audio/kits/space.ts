/** Space kit: lasers, detuned synth lead, sub kick and digital blips. Each instrument is a few voices from the engine. */
import type { SfxEngine } from '../Sfx';

/** Laser (Space): square wave diving in pitch. */
export function laser(e: SfxEngine, at = 0, gain = 0.06, from = 2400, to = 180, dur = 0.22, bus?: AudioNode) {
  e.voice(from, { at, dur, type: 'square', gain, slideTo: to, rev: 0.3, filter: { from: 6000, to: 1200 }, bus });
}

/** Synth lead (Space): detuned saws through a resonant filter that sweeps open. */
export function synth(e: SfxEngine, freq: number, at = 0, dur = 0.3, gain = 0.05, bus?: AudioNode) {
  for (const det of [-14, 0, 14]) {
    e.voice(freq, { at, dur, type: 'sawtooth', gain, attack: 0.01, sustain: 0.5, release: 0.3, detune: det, rev: 0.5, filter: { from: 300, peak: 5000, to: 900, q: 6 }, bus });
  }
}

/** Sub kick (Space): a sine dropping from 120 to 40 Hz, felt more than heard. */
export function subKick(e: SfxEngine, at = 0, gain = 0.6, bus?: AudioNode) {
  e.voice(120, { at, dur: 0.45, type: 'sine', gain, slideTo: 38, bus });
}

/** Digital blip (Space coins): a short square chirping upwards. */
export function blip(e: SfxEngine, at = 0, gain = 0.04) {
  const f = 1200 + Math.random() * 900;
  e.voice(f, { at, dur: 0.09, type: 'square', gain, slideTo: f * 1.9, rev: 0.25, filter: { from: 5000 } });
}
