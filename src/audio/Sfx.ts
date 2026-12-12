/**
 * Procedural sound effects: every sound is synthesised with the Web Audio API
 * at play time, so there are no audio files to license or download.
 *
 * Each theme can colour the sounds with a root note and a waveform
 * (Theme.sound), so Egypt, Space and Candy sound different with the same code.
 */

export interface ThemeSound {
  /** Root note in Hz for chords and arpeggios */
  root: number;
  /** Waveform for melodic sounds */
  wave: OscillatorType;
  /** 0..1, how bright/metallic coins and bells are */
  sparkle: number;
}

export const DEFAULT_SOUND: ThemeSound = { root: 261.63, wave: 'triangle', sparkle: 0.6 };

const MAJOR = [0, 4, 7, 12, 16, 19, 24];
const semis = (root: number, s: number) => root * Math.pow(2, s / 12);

class SfxEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private riser: { osc: OscillatorNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  volume = 0.7;
  sound: ThemeSound = DEFAULT_SOUND;

  /** Browsers only allow audio after a user gesture: call this from one. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      // gentle limiter so stacked sounds never clip
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 6;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  private ready(): AudioContext | null {
    if (!this.ctx || !this.master || this.volume <= 0 || this.ctx.state !== 'running') return null;
    this.master.gain.value = this.volume;
    return this.ctx;
  }

  /** One oscillator note with an attack/decay envelope. */
  private tone(freq: number, opts: { at?: number; dur?: number; type?: OscillatorType; gain?: number; attack?: number; slideTo?: number; detune?: number } = {}) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + (opts.at ?? 0);
    const dur = opts.dur ?? 0.2;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? this.sound.wave;
    osc.frequency.setValueAtTime(freq, t);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
    if (opts.detune) osc.detune.value = opts.detune;
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** Filtered noise burst: whooshes, impacts, sparkle hiss. */
  private noise(opts: { at?: number; dur?: number; gain?: number; type?: BiquadFilterType; from?: number; to?: number; q?: number } = {}) {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuf) return;
    const t = ctx.currentTime + (opts.at ?? 0);
    const dur = opts.dur ?? 0.3;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.Q.value = opts.q ?? 1;
    f.frequency.setValueAtTime(opts.from ?? 800, t);
    f.frequency.exponentialRampToValueAtTime(opts.to ?? opts.from ?? 800, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.2, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  // ---------- the sounds ----------

  click() {
    this.tone(1800, { dur: 0.04, type: 'square', gain: 0.05 });
    this.tone(900, { dur: 0.06, type: 'sine', gain: 0.08 });
  }

  spinStart() {
    this.noise({ dur: 0.35, gain: 0.12, from: 400, to: 2400, q: 0.8 });
    this.tone(semis(this.sound.root, -12), { dur: 0.25, gain: 0.08, slideTo: semis(this.sound.root, 0) });
  }

  /** Reel lands: a soft thump, a little higher for each reel. */
  reelStop(index: number) {
    const base = 110 * Math.pow(2, index / 24);
    this.tone(base * 1.6, { dur: 0.14, type: 'sine', gain: 0.35, slideTo: base * 0.7 });
    this.noise({ dur: 0.06, gain: 0.08, type: 'highpass', from: 3000, q: 0.7 });
  }

  /** Rising tension while the last reel keeps spinning. */
  anticipation(on: boolean, seconds = 1.2) {
    const ctx = this.ready();
    if (!on) {
      if (this.riser && this.ctx) {
        const t = this.ctx.currentTime;
        this.riser.gain.gain.cancelScheduledValues(t);
        this.riser.gain.gain.setTargetAtTime(0.0001, t, 0.05);
        this.riser.osc.stop(t + 0.3);
      }
      this.riser = null;
      return;
    }
    if (!ctx || this.riser) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(semis(this.sound.root, -12), t);
    osc.frequency.exponentialRampToValueAtTime(semis(this.sound.root, 7), t + seconds + 0.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(3000, t + seconds + 0.5);
    // tremolo for a nervous flutter
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 9;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.04;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.1, t + 0.3);
    lfo.connect(lfoGain).connect(gain.gain);
    osc.connect(filter).connect(gain).connect(this.master!);
    osc.start(t);
    lfo.start(t);
    lfo.stop(t + seconds + 2);
    osc.stop(t + seconds + 2);
    this.riser = { osc, gain, filter };
  }

  /** A quick rising arpeggio on the theme's chord. */
  smallWin() {
    const r = this.sound.root * 2;
    [0, 4, 7, 12].forEach((s, i) => this.tone(semis(r, s), { at: i * 0.07, dur: 0.35, gain: 0.12 }));
    this.coin(0.28);
  }

  /** The title lands: boom, crash and a bright chord. */
  bigWinSlam(mega = false) {
    const r = this.sound.root;
    this.tone(70, { dur: 0.6, type: 'sine', gain: 0.6, slideTo: 35 });
    this.noise({ dur: 0.7, gain: 0.25, type: 'lowpass', from: 6000, to: 300, q: 0.5 });
    const chord = mega ? [0, 4, 7, 12, 16] : [0, 4, 7, 12];
    chord.forEach((s) => {
      this.tone(semis(r, s), { dur: 1.4, gain: 0.08, attack: 0.02 });
      this.tone(semis(r, s), { dur: 1.4, gain: 0.05, attack: 0.02, detune: 8, type: 'sawtooth' });
    });
    this.shimmer(mega ? 1.4 : 0.9);
  }

  /** Short fanfare when BIG WIN turns into MEGA WIN. */
  megaUpgrade() {
    const r = this.sound.root * 2;
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) =>
      this.tone(semis(r, s), { at: i * 0.06, dur: 0.5, gain: 0.1, type: 'square' }));
    this.shimmer(1.2, 0.3);
  }

  /** Counter tick, pitch rises with progress (0..1). */
  tick(progress: number) {
    const s = MAJOR[Math.min(MAJOR.length - 1, Math.floor(progress * MAJOR.length))];
    this.tone(semis(this.sound.root * 4, s), { dur: 0.06, type: 'square', gain: 0.035 });
  }

  /** Counter lands on the final number. */
  counterEnd() {
    const r = this.sound.root * 4;
    this.tone(r, { dur: 1.2, type: 'sine', gain: 0.18 });
    this.tone(r * 2.76, { dur: 0.8, type: 'sine', gain: 0.06 * (0.5 + this.sound.sparkle) });
    this.tone(r * 5.4, { dur: 0.5, type: 'sine', gain: 0.03 * (0.5 + this.sound.sparkle) });
  }

  /** Metallic coin clink. Inharmonic partials sound like metal. */
  coin(at = 0) {
    const f = 2200 + Math.random() * 1400;
    const g = 0.06 * (0.6 + this.sound.sparkle);
    this.tone(f, { at, dur: 0.18, type: 'sine', gain: g });
    this.tone(f * 1.48, { at: at + 0.005, dur: 0.12, type: 'sine', gain: g * 0.6 });
    this.tone(f * 2.31, { at: at + 0.01, dur: 0.08, type: 'sine', gain: g * 0.4 });
  }

  /** A shower of coins over `seconds`. */
  coins(count: number, seconds: number) {
    for (let i = 0; i < count; i++) this.coin(Math.random() * seconds);
  }

  /** Airy high sparkle. */
  shimmer(seconds = 1, at = 0) {
    this.noise({ at, dur: seconds, gain: 0.05 * (0.5 + this.sound.sparkle), type: 'highpass', from: 6000, to: 9000, q: 0.5 });
    for (let i = 0; i < 6; i++) this.tone(semis(this.sound.root * 8, MAJOR[i % MAJOR.length]), { at: at + i * (seconds / 8), dur: 0.25, type: 'sine', gain: 0.025 });
  }

  whoosh() {
    this.noise({ dur: 0.4, gain: 0.1, from: 2500, to: 300, q: 0.8 });
  }
}

export const sfx = new SfxEngine();
