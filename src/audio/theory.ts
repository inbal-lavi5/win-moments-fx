/** Music theory for the sound engine: what a theme's sound is made of, the scales, and note maths. */

export interface ThemeSound {
  /** Root note in Hz for chords and melodies */
  root: number;
  /** Waveform for plucks and arpeggios */
  wave: OscillatorType;
  /** 0..1, how bright/metallic coins and bells are */
  sparkle: number;
  /** The mode: 7 semitone steps from the root */
  scale?: number[];
  /** Chord progression for the big win fanfare, as scale degrees (0 = home chord) */
  prog?: number[];
  /** Which instrument kit the theme plays: Egyptian ensemble, synths and lasers, or toy-box percussion */
  kit?: Kit;
}

export type Kit = 'orchestra' | 'egypt' | 'space' | 'candy';

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  /** "Egyptian" sound: flat 2nd + major 3rd */
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
};

export const DEFAULT_SOUND: ThemeSound = { root: 261.63, wave: 'triangle', sparkle: 0.6, scale: MODES.major, prog: [0, 3, 4, 0] };

/** A note `s` semitones above `root`, in Hz. */
export const hz = (root: number, s: number) => root * Math.pow(2, s / 12);
