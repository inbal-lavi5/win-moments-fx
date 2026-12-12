/**
 * Procedural sound and music: every sound is synthesised with the Web Audio API
 * at play time, so there are no audio files to license or download.
 *
 * Signal flow:
 *   voices ──┬──────────────► master ─► limiter ─► speakers
 *            └─► reverb send ─► convolver (generated hall) ─┘
 *   music (fanfare bed) goes through its own bus so it can fade out on skip.
 *
 * Each theme picks a root note, a scale (mode) and a chord progression
 * (Theme.sound), so Egypt sounds exotic, Space sounds dreamy and Candy sounds
 * bouncy with the same code.
 */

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

const hz = (root: number, s: number) => root * Math.pow(2, s / 12);

interface VoiceOpts {
  at?: number;
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** hold level after the attack, as a share of the peak (0 = pure decay) */
  sustain?: number;
  release?: number;
  slideTo?: number;
  detune?: number;
  /** reverb send 0..1 */
  rev?: number;
  /** lowpass filter sweep: start Hz -> peak Hz after the attack -> end Hz */
  filter?: { from: number; peak?: number; to?: number; q?: number };
  bus?: AudioNode;
  /** pitch wobble: rate in Hz, depth in cents (flutes, theremin) */
  vibrato?: { rate: number; depth: number; delay?: number };
}

class SfxEngine {
  private ctx: BaseAudioContext | null = null;
  private offline = false;
  /** Dev only: shifts scheduling forward, to lay out a sequence in an offline render. */
  offset = 0;
  private master: GainNode | null = null;
  private revIn: GainNode | null = null;
  private music: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private riser: { stop: (t: number) => void } | null = null;
  volume = 0.7;
  sound: ThemeSound = DEFAULT_SOUND;

  /** Browsers only allow audio after a user gesture: call this from one. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.build(new Ctx());
    }
    const live = this.ctx as AudioContext;
    if (live.state === 'suspended') live.resume().catch(() => {});
  }

  /** Dev tool: render into an OfflineAudioContext (used to export .wav previews). */
  attachOffline(ctx: OfflineAudioContext) {
    this.offline = true;
    this.build(ctx);
  }

  private build(ctx: BaseAudioContext) {
    {
      this.ctx = ctx;
      this.master = ctx.createGain();
      // limiter so stacked brass, drums and coins never clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 6;
      comp.ratio.value = 8;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;
      this.master.connect(comp).connect(ctx.destination);
      // generated concert-hall reverb: 2.8 s of decaying stereo noise
      const conv = ctx.createConvolver();
      conv.buffer = this.makeImpulse(2.8, 2.6);
      const wet = ctx.createGain();
      wet.gain.value = 0.55;
      this.revIn = ctx.createGain();
      this.revIn.connect(conv).connect(wet).connect(this.master);
      const len = ctx.sampleRate;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
  }

  private makeImpulse(seconds: number, decay: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  private ready(): BaseAudioContext | null {
    if (!this.ctx || !this.master || this.volume <= 0) return null;
    if (!this.offline && this.ctx.state !== 'running') return null;
    this.master.gain.value = this.volume;
    return this.ctx;
  }

  // ---------- music theory helpers ----------

  private get scale() { return this.sound.scale ?? MODES.major; }

  /** Semitones of scale degree `d` (any integer, wraps into octaves). */
  private deg(d: number) {
    const s = this.scale;
    const oct = Math.floor(d / 7);
    return s[((d % 7) + 7) % 7] + 12 * oct;
  }

  /** Triad on a scale degree, in Hz, plus the octave on top. */
  private triad(d: number, root: number) {
    return [d, d + 2, d + 4, d + 7].map((x) => hz(root, this.deg(x)));
  }

  // ---------- instruments ----------

  /** One oscillator voice with attack / sustain / release, optional filter sweep and reverb send. */
  private voice(freq: number, o: VoiceOpts = {}) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = (ctx.currentTime + this.offset) + (o.at ?? 0);
    const dur = o.dur ?? 0.2;
    const attack = o.attack ?? 0.005;
    const release = o.release ?? dur * 0.6;
    const peak = o.gain ?? 0.2;
    const hold = Math.max(0.0001, peak * (o.sustain ?? 0));
    const end = t + dur + release;

    const osc = ctx.createOscillator();
    osc.type = o.type ?? this.sound.wave;
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.vibrato.rate;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(o.vibrato.depth, t + (o.vibrato.delay ?? 0.15));
      lfo.connect(depth).connect(osc.detune);
      lfo.start(t);
      lfo.stop(end + 0.05);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    if (o.sustain) {
      g.gain.exponentialRampToValueAtTime(hold, t + attack + 0.15);
      g.gain.setValueAtTime(hold, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }

    let node: AudioNode = osc;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = o.filter.q ?? 1;
      f.frequency.setValueAtTime(o.filter.from, t);
      if (o.filter.peak) f.frequency.exponentialRampToValueAtTime(o.filter.peak, t + attack + 0.02);
      f.frequency.exponentialRampToValueAtTime(o.filter.to ?? o.filter.from, t + dur);
      node = osc.connect(f);
    }
    node.connect(g);
    g.connect(o.bus ?? this.master!);
    if (o.rev && this.revIn) {
      const s = ctx.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.revIn);
    }
    osc.start(t);
    osc.stop(end + 0.05);
  }

  /** Filtered noise: whooshes, cymbals, drum skins. */
  private noise(o: { at?: number; dur?: number; gain?: number; type?: BiquadFilterType; from?: number; to?: number; q?: number; swell?: boolean; rev?: number; bus?: AudioNode } = {}) {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuf) return;
    const t = (ctx.currentTime + this.offset) + (o.at ?? 0);
    const dur = o.dur ?? 0.3;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.from ?? 800, t);
    f.frequency.exponentialRampToValueAtTime(o.to ?? o.from ?? 800, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    if (o.swell) {
      // reverse-cymbal: grows, then cuts off
      g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
    } else {
      g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + Math.min(0.01, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    src.connect(f).connect(g).connect(o.bus ?? this.master!);
    if (o.rev && this.revIn) {
      const s = ctx.createGain();
      s.gain.value = o.rev;
      g.connect(s).connect(this.revIn);
    }
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.1);
  }

  /** Brass section: three detuned saws through a filter that opens on the attack ("blare"). */
  private brass(freq: number, at: number, dur: number, gain = 0.07, bus?: AudioNode) {
    for (const det of [-9, 0, 9]) {
      this.voice(freq, { at, dur, type: 'sawtooth', gain, attack: 0.04, sustain: 0.6, release: 0.35, detune: det, rev: 0.35, filter: { from: 400, peak: 3800, to: 1400, q: 0.8 }, bus });
    }
  }

  /** Warm string/choir pad: slow attack, long release, lots of reverb. */
  private pad(freqs: number[], at: number, dur: number, gain = 0.035, bus?: AudioNode) {
    for (const f of freqs) {
      for (const det of [-12, 12]) {
        this.voice(f, { at, dur, type: 'sawtooth', gain, attack: 0.5, sustain: 0.9, release: 1.2, detune: det, rev: 0.7, filter: { from: 900, to: 1600, q: 0.5 }, bus });
      }
    }
  }

  /** Orchestral timpani: tuned low thump + skin noise. */
  private timpani(freq: number, at: number, gain = 0.5, bus?: AudioNode) {
    this.voice(freq, { at, dur: 0.9, type: 'sine', gain, slideTo: freq * 0.92, rev: 0.25, bus });
    this.voice(freq * 1.5, { at, dur: 0.4, type: 'sine', gain: gain * 0.25, rev: 0.2, bus });
    this.noise({ at, dur: 0.12, gain: gain * 0.35, type: 'lowpass', from: 900, to: 200, q: 0.7, bus });
  }

  /** Crash cymbal. */
  private crash(at = 0, dur = 1.8, gain = 0.18) {
    this.noise({ at, dur, gain, type: 'highpass', from: 5000, to: 3000, q: 0.4, rev: 0.4 });
    this.noise({ at, dur: dur * 0.5, gain: gain * 0.6, type: 'bandpass', from: 9000, to: 7000, q: 0.6 });
  }

  /** Glockenspiel / bell: inharmonic partials ring like metal. */
  private bell(freq: number, at = 0, gain = 0.08, dur = 1.2, bus?: AudioNode) {
    const s = 0.5 + this.sound.sparkle;
    this.voice(freq, { at, dur, type: 'sine', gain, rev: 0.5, bus });
    this.voice(freq * 2.76, { at, dur: dur * 0.5, type: 'sine', gain: gain * 0.35 * s, rev: 0.5, bus });
    this.voice(freq * 5.4, { at, dur: dur * 0.25, type: 'sine', gain: gain * 0.15 * s, rev: 0.5, bus });
  }

  private get kit(): Kit { return this.sound.kit ?? 'orchestra'; }

  // ---------- theme instruments ----------
  // Every theme answers the same few questions differently:
  // what plucks, what plays the melody, what hits, what jingles as coins.

  /** Oud (Egypt): bright saw whose filter snaps shut, with a tiny pitch bend into the note. */
  private oud(freq: number, at = 0, gain = 0.1, bus?: AudioNode) {
    this.voice(freq * 0.985, { at, dur: 0.6, type: 'sawtooth', gain, slideTo: freq, rev: 0.3, filter: { from: 5000, to: 500, q: 3 }, bus });
    this.voice(freq * 2, { at, dur: 0.25, type: 'triangle', gain: gain * 0.3, bus });
  }

  /** Ney flute (Egypt): soft triangle with breathy noise and a slow vibrato. */
  private ney(freq: number, at = 0, dur = 0.4, gain = 0.07, bus?: AudioNode) {
    this.voice(freq, { at, dur, type: 'triangle', gain, attack: 0.06, sustain: 0.8, release: 0.25, rev: 0.6, vibrato: { rate: 5.5, depth: 18 }, bus });
    this.noise({ at, dur: dur * 0.8, gain: gain * 0.25, type: 'bandpass', from: freq * 2, q: 4, rev: 0.4, bus });
  }

  /** Darbuka (Egypt): "doum" is deep and round, "tek" is a dry high slap. */
  private darbuka(kind: 'doum' | 'tek', at = 0, gain = 0.4, bus?: AudioNode) {
    if (kind === 'doum') {
      this.voice(140, { at, dur: 0.35, type: 'sine', gain, slideTo: 90, rev: 0.2, bus });
      this.noise({ at, dur: 0.05, gain: gain * 0.3, type: 'lowpass', from: 1200, bus });
    } else {
      this.noise({ at, dur: 0.07, gain: gain * 0.8, type: 'bandpass', from: 3200, q: 2.5, rev: 0.15, bus });
      this.voice(620, { at, dur: 0.05, type: 'triangle', gain: gain * 0.35, bus });
    }
  }

  /** Finger cymbals / zills (Egypt): long metallic ring. */
  private zill(at = 0, gain = 0.05) {
    const f = 3100 + Math.random() * 500;
    [1, 1.59, 2.14, 2.9].forEach((m, i) => this.voice(f * m, { at, dur: 0.9 - i * 0.18, type: 'sine', gain: gain / (i + 1), rev: 0.4 }));
  }

  /** Laser (Space): square wave diving in pitch. */
  private laser(at = 0, gain = 0.06, from = 2400, to = 180, dur = 0.22, bus?: AudioNode) {
    this.voice(from, { at, dur, type: 'square', gain, slideTo: to, rev: 0.3, filter: { from: 6000, to: 1200 }, bus });
  }

  /** Synth lead (Space): detuned saws through a resonant filter that sweeps open. */
  private synth(freq: number, at = 0, dur = 0.3, gain = 0.05, bus?: AudioNode) {
    for (const det of [-14, 0, 14]) {
      this.voice(freq, { at, dur, type: 'sawtooth', gain, attack: 0.01, sustain: 0.5, release: 0.3, detune: det, rev: 0.5, filter: { from: 300, peak: 5000, to: 900, q: 6 }, bus });
    }
  }

  /** Sub kick (Space): a sine dropping from 120 to 40 Hz, felt more than heard. */
  private subKick(at = 0, gain = 0.6, bus?: AudioNode) {
    this.voice(120, { at, dur: 0.45, type: 'sine', gain, slideTo: 38, bus });
  }

  /** Digital blip (Space coins): a short square chirping upwards. */
  private blip(at = 0, gain = 0.04) {
    const f = 1200 + Math.random() * 900;
    this.voice(f, { at, dur: 0.09, type: 'square', gain, slideTo: f * 1.9, rev: 0.25, filter: { from: 5000 } });
  }

  /** Marimba (Candy): wooden bar, a fundamental plus a fast 4x overtone. */
  private marimba(freq: number, at = 0, gain = 0.12, bus?: AudioNode) {
    this.voice(freq, { at, dur: 0.5, type: 'sine', gain, rev: 0.25, bus });
    this.voice(freq * 4, { at, dur: 0.06, type: 'sine', gain: gain * 0.4, bus });
  }

  /** Bubble pop (Candy): a sine that jumps down in pitch very fast. */
  private pop(at = 0, gain = 0.12, freq = 700 + Math.random() * 600, bus?: AudioNode) {
    this.voice(freq, { at, dur: 0.07, type: 'sine', gain, slideTo: freq * 0.35, bus });
  }

  /** Slide whistle (Candy): sine gliding, with a wobble. */
  private slideWhistle(from: number, to: number, at = 0, dur = 0.8, gain = 0.06, bus?: AudioNode) {
    this.voice(from, { at, dur, type: 'sine', gain, attack: 0.05, sustain: 0.9, release: 0.1, slideTo: to, vibrato: { rate: 7, depth: 30, delay: 0.05 }, rev: 0.3, bus });
  }

  /** The theme's pluck: oud, synth blip or marimba (orchestra: filtered pluck). */
  private pluck(freq: number, at = 0, gain = 0.1, dur = 0.35, bus?: AudioNode) {
    switch (this.kit) {
      case 'egypt': return this.oud(freq, at, gain, bus);
      case 'space': return this.voice(freq, { at, dur: 0.18, type: 'square', gain: gain * 0.6, rev: 0.5, filter: { from: 4000, to: 400, q: 5 }, bus });
      case 'candy': return this.marimba(freq, at, gain * 1.2, bus);
      default: return this.voice(freq, { at, dur, gain, rev: 0.35, filter: { from: 4000, to: 800 }, bus });
    }
  }

  /** The theme's melody voice: ney flute, synth lead, glockenspiel or bell. */
  private lead(freq: number, at = 0, dur = 0.4, gain = 0.06, bus?: AudioNode) {
    switch (this.kit) {
      case 'egypt': return this.ney(freq, at, dur, gain * 1.1, bus);
      case 'space': return this.synth(freq, at, dur, gain * 0.7, bus);
      case 'candy': return this.bell(freq, at, gain, dur + 0.4, bus);
      default: return this.bell(freq, at, gain, dur + 0.6, bus);
    }
  }

  /** The theme's drum hit (accent = the strong beat). */
  private drum(at: number, accent: boolean, gain = 0.4, bus?: AudioNode) {
    switch (this.kit) {
      case 'egypt': return this.darbuka(accent ? 'doum' : 'tek', at, gain, bus);
      case 'space': return accent ? this.subKick(at, gain * 1.2, bus) : this.noise({ at, dur: 0.04, gain: gain * 0.3, type: 'highpass', from: 7000, bus });
      case 'candy': return accent ? this.timpani(hz(this.sound.root / 2, 0), at, gain * 0.6, bus) : this.pop(at, gain * 0.35, 500, bus);
      default: return this.timpani(hz(this.sound.root / 2, 0), at, gain, bus);
    }
  }

  /** A chord stab for the fanfare: brass for most, a supersaw for Space, plus the theme's colour. */
  private stab(chord: number[], at: number, dur: number, gain: number, bus: AudioNode) {
    if (this.kit === 'space') {
      chord.forEach((f) => this.synth(f, at, dur, gain * 0.6, bus));
      return;
    }
    chord.forEach((f) => this.brass(f, at, dur, this.kit === 'candy' ? gain * 0.6 : gain, bus));
    // Egypt strums the chord on the oud too; Candy doubles it on marimba
    if (this.kit === 'egypt') chord.forEach((f, i) => this.oud(f, at + i * 0.025, 0.06, bus));
    if (this.kit === 'candy') chord.forEach((f) => this.marimba(f * 2, at, 0.06, bus));
  }

  /** A fresh music bus; the previous one fades out (used when skipping or upgrading). */
  private newMusicBus() {
    this.stopMusic(0.15);
    const ctx = this.ctx!;
    this.music = ctx.createGain();
    this.music.connect(this.master!);
    return this.music;
  }

  // ---------- the sounds ----------

  click() {
    if (this.kit === 'candy') return this.pop(0, 0.08, 900);
    this.voice(1800, { dur: 0.04, type: 'square', gain: 0.04 });
    this.voice(900, { dur: 0.06, type: 'sine', gain: 0.07 });
  }

  spinStart() {
    const r = this.sound.root;
    switch (this.kit) {
      case 'space': this.laser(0, 0.05, 200, 1800, 0.35); break; // warp up
      case 'candy': this.slideWhistle(500, 1100, 0, 0.3, 0.05); break;
      default: this.noise({ dur: 0.4, gain: 0.1, from: 400, to: 2600, q: 0.8 });
    }
    this.pluck(hz(r, this.deg(0)), 0, 0.08);
  }

  /** Reel lands: the theme's drum plus the next note of a rising melody, reel by reel. */
  reelStop(index: number) {
    const r = this.sound.root;
    this.drum(0, true, 0.3);
    if (this.kit === 'space') this.laser(0, 0.03, 1600, 300, 0.12);
    this.pluck(hz(r, this.deg([0, 2, 4, 5, 7][index] ?? index)), 0.01, 0.09);
  }

  /** Rising tension while the last reel keeps spinning: trembling strings, quickening drums, cymbal swell. */
  anticipation(on: boolean, seconds = 1.2) {
    if (!on) {
      if (this.riser && this.ctx) this.riser.stop((this.ctx.currentTime + this.offset));
      this.riser = null;
      return;
    }
    const ctx = this.ready();
    if (!ctx || this.riser) return;
    const t = (ctx.currentTime + this.offset);
    const r = this.sound.root;
    const len = seconds + 0.6;
    const bus = ctx.createGain();
    bus.gain.value = 0.6;
    bus.connect(this.master!);
    // tremolo strings on root + fifth, sliding up a fourth (Space: a theremin-like sine)
    const trem = ctx.createOscillator();
    trem.frequency.value = this.kit === 'space' ? 6 : 11;
    const tremAmt = ctx.createGain();
    tremAmt.gain.value = 0.5;
    const strings = ctx.createGain();
    strings.gain.setValueAtTime(0.0001, t);
    strings.gain.exponentialRampToValueAtTime(0.5, t + len);
    trem.connect(tremAmt).connect(strings.gain);
    const oscs: OscillatorNode[] = [];
    const notes = this.kit === 'space' ? [12] : [0, 7, 12];
    for (const s of notes) {
      const o = ctx.createOscillator();
      o.type = this.kit === 'space' ? 'sine' : 'sawtooth';
      o.frequency.setValueAtTime(hz(r / 2, s), t);
      o.frequency.exponentialRampToValueAtTime(hz(r / 2, s + (this.kit === 'space' ? 12 : 5)), t + len);
      const g = ctx.createGain();
      g.gain.value = this.kit === 'space' ? 0.16 : 0.05;
      o.connect(g).connect(strings);
      oscs.push(o);
    }
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(3500, t + len);
    strings.connect(f).connect(bus);
    if (this.revIn) { const s = ctx.createGain(); s.gain.value = 0.4; f.connect(s).connect(this.revIn); }
    oscs.forEach((o) => { o.start(t); o.stop(t + len + 3); });
    trem.start(t);
    trem.stop(t + len + 3);
    // heartbeat drums that speed up
    let at = 0, gap = 0.42;
    while (at < len) {
      this.drum(at, true, 0.3, bus);
      this.drum(at + 0.13, false, 0.2, bus);
      at += gap;
      gap = Math.max(0.2, gap * 0.85);
    }
    // theme colour on top of the tension
    if (this.kit === 'egypt') for (let i = 0; i < len / 0.12; i++) this.ney(hz(r * 2, this.deg(i % 2 ? 1 : 0)), i * 0.12, 0.1, 0.025 + i * 0.002, bus); // trill
    if (this.kit === 'candy') this.slideWhistle(hz(r, 0), hz(r, 12), 0, len, 0.05, bus);
    if (this.kit === 'space') for (let i = 0; i < len / 0.3; i++) this.laser(i * 0.3, 0.02, 2600, 1200, 0.1, bus);
    this.noise({ dur: len, gain: 0.12, type: 'highpass', from: 3000, to: 8000, q: 0.5, swell: true, bus });
    this.riser = {
      stop: (now) => {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.setTargetAtTime(0.0001, now, 0.06);
        oscs.forEach((o) => o.stop(now + 0.5));
        trem.stop(now + 0.5);
      },
    };
  }

  /** A sparkling arpeggio up the home chord in the theme's pluck, ending on its melody voice. */
  smallWin() {
    const r = this.sound.root * 2;
    [0, 2, 4, 7].forEach((d, i) => this.pluck(hz(r, this.deg(d)), i * 0.075, 0.09, 0.5));
    this.lead(hz(r * 2, this.deg(0)), 0.3, 0.4, 0.06);
    this.coin(0.32);
  }

  /**
   * BIG WIN lands: cymbal crash, a drum boom and a fanfare that walks the
   * theme's chord progression, then a pad and arpeggio bed under the counter.
   */
  bigWinSlam(mega = false, seconds = 4) {
    const ctx = this.ready();
    if (!ctx) return;
    const bus = this.newMusicBus();
    const r = this.sound.root;
    this.crash(0, 2.2, 0.2);
    this.voice(55, { dur: 0.9, type: 'sine', gain: 0.55, slideTo: 32 }); // sub boom
    this.drum(0, true, 0.6, bus);
    if (this.kit === 'space') this.laser(0, 0.06, 3000, 100, 0.6, bus);
    if (this.kit === 'candy') for (let i = 0; i < 8; i++) this.pop(i * 0.04, 0.08, 500 + i * 120, bus);
    this.fanfare(0, r, bus, mega);
    this.bed(1.5, Math.max(1, seconds - 1.5), r, bus);
  }

  /** The fanfare: stab, stab-stab, long chords over the progression, melody on the theme's lead. ~1.5 s */
  private fanfare(at: number, root: number, bus: AudioNode, big: boolean) {
    const prog = this.sound.prog ?? [0, 3, 4, 0];
    const beat = 0.3;
    prog.forEach((d, i) => {
      const last = i === prog.length - 1;
      const t = at + i * beat;
      const chord = this.triad(d, root);
      this.stab(chord, t, last ? 1.1 : 0.2, big ? 0.06 : 0.05, bus);
      this.lead(chord[3] * 2, t, last ? 1.2 : 0.25, 0.05, bus);
      this.drum(t, true, last ? 0.55 : 0.35, bus);
      if (!last) this.drum(t + beat * 0.5, false, 0.25, bus);
    });
    // Egypt: an ornamented ney run up the scale into the last chord
    if (this.kit === 'egypt') for (let i = 0; i < 6; i++) this.ney(hz(root * 2, this.deg(i)), at + (prog.length - 1) * beat - 0.3 + i * 0.05, 0.06, 0.04, bus);
  }

  /** Background bed: pad on the home chord with a rolling arpeggio in the theme's pluck. */
  private bed(at: number, seconds: number, root: number, bus: AudioNode) {
    this.pad(this.triad(0, root / 2).slice(0, 3), at, seconds, this.kit === 'candy' ? 0.03 : 0.045, bus);
    const steps = [0, 2, 4, 7, 9, 7, 4, 2];
    const n = Math.floor(seconds / 0.18);
    for (let i = 0; i < n; i++) {
      const f = hz(root * 2, this.deg(steps[i % steps.length]));
      if (this.kit === 'orchestra') this.voice(f, { at: at + i * 0.18, dur: 0.25, type: 'triangle', gain: 0.055, rev: 0.5, bus });
      else this.pluck(f, at + i * 0.18, 0.05, 0.25, bus);
      // Egypt keeps a darbuka groove going: doum . tek tek
      if (this.kit === 'egypt' && i % 4 !== 1) this.darbuka(i % 4 === 0 ? 'doum' : 'tek', at + i * 0.18, 0.18, bus);
    }
  }

  /** BIG WIN turns into MEGA WIN: drum roll, key change up a step, bigger fanfare and a choir. */
  megaUpgrade(seconds = 4) {
    const ctx = this.ready();
    if (!ctx) return;
    const bus = this.newMusicBus();
    const r = hz(this.sound.root, 2); // key change: everything a whole step higher
    for (let i = 0; i < 10; i++) this.drum(i * 0.035, i % 2 === 0, 0.12 + i * 0.03, bus);
    this.crash(0.05, 2.6, 0.22);
    this.voice(55, { dur: 1.1, type: 'sine', gain: 0.6, slideTo: 30 });
    if (this.kit === 'candy') this.slideWhistle(400, 1600, 0, 0.35, 0.07, bus);
    if (this.kit === 'space') this.laser(0, 0.07, 120, 3200, 0.4, bus);
    this.fanfare(0.05, r, bus, true);
    const prog = this.sound.prog ?? [0, 3, 4, 0];
    this.stab(this.triad(prog[prog.length - 1], r * 2), 0.05 + (prog.length - 1) * 0.3, 1.2, 0.035, bus);
    this.choir(this.triad(0, r).slice(0, 3), 1.2, Math.max(1, seconds - 1.2), bus);
    this.bed(1.4, Math.max(1, seconds - 1.4), r, bus);
  }

  /** "Aah" choir: saws through two vowel formant filters (Candy sings "ooh", Space a filtered pad). */
  private choir(freqs: number[], at: number, seconds: number, bus: AudioNode) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = (ctx.currentTime + this.offset) + at;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.6);
    out.gain.setValueAtTime(0.5, t + seconds);
    out.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 1.2);
    const formants = this.kit === 'candy' ? [400, 800] : this.kit === 'space' ? [1200, 2400] : [730, 1090];
    for (const formant of formants) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = formant;
      f.Q.value = 6;
      f.connect(out);
      for (const fr of freqs) {
        for (const det of [-10, 10]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = fr;
          o.detune.value = det;
          const g = ctx.createGain();
          g.gain.value = 0.06;
          o.connect(g).connect(f);
          o.start(t);
          o.stop(t + seconds + 1.4);
        }
      }
    }
    out.connect(bus);
    if (this.revIn) { const s = ctx.createGain(); s.gain.value = 0.8; out.connect(s).connect(this.revIn); }
  }

  /** Fade out any fanfare/bed music (skip, or the win is over). */
  stopMusic(fade = 0.4) {
    if (!this.music || !this.ctx) return;
    const g = this.music;
    const now = (this.ctx.currentTime + this.offset);
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.setTargetAtTime(0.0001, now, fade / 3);
    if (!this.offline) setTimeout(() => g.disconnect(), (fade + 0.5) * 1000);
    this.music = null;
  }

  /** Counter tick: a note climbing the scale with progress (0..1), in the theme's voice. */
  tick(progress: number) {
    const d = Math.min(13, Math.floor(progress * 14));
    const f = hz(this.sound.root * 4, this.deg(d));
    if (this.kit === 'space') return this.voice(f, { dur: 0.06, type: 'square', gain: 0.025, rev: 0.3, filter: { from: 3000 } });
    if (this.kit === 'candy') return this.marimba(f / 2, 0, 0.06);
    if (this.kit === 'egypt') return this.oud(f / 2, 0, 0.04);
    this.voice(f, { dur: 0.12, type: 'sine', gain: 0.04, rev: 0.3 });
  }

  /** Counter lands on the final number: big home chord, cymbal and the theme's melody voice. */
  counterEnd() {
    const r = this.sound.root;
    const bus = this.master!;
    this.crash(0, 1.6, 0.15);
    this.drum(0, true, 0.55);
    this.stab(this.triad(0, r), 0, 0.9, 0.05, bus);
    this.lead(hz(r * 4, 0), 0.02, 1.2, 0.07);
    if (this.kit === 'egypt') this.zill(0.05, 0.06);
    if (this.kit === 'candy') for (let i = 0; i < 6; i++) this.pop(0.05 + i * 0.05, 0.07);
    if (this.kit === 'space') this.laser(0.02, 0.05, 200, 2600, 0.5);
    this.stopMusic(1.2);
  }

  /** Coin: metal clink (Orchestra), finger cymbal (Egypt), digital blip (Space), bubble pop (Candy). */
  coin(at = 0) {
    switch (this.kit) {
      case 'egypt': return this.zill(at, 0.035);
      case 'space': return this.blip(at);
      case 'candy': return this.pop(at, 0.09);
    }
    const f = 2200 + Math.random() * 1400;
    const g = 0.05 * (0.6 + this.sound.sparkle);
    this.voice(f, { at, dur: 0.18, type: 'sine', gain: g, rev: 0.15 });
    this.voice(f * 1.48, { at: at + 0.005, dur: 0.12, type: 'sine', gain: g * 0.6 });
    this.voice(f * 2.31, { at: at + 0.01, dur: 0.08, type: 'sine', gain: g * 0.4 });
  }

  /** A shower of coins over `seconds`. */
  coins(count: number, seconds: number) {
    for (let i = 0; i < count; i++) this.coin(Math.random() * seconds);
  }

  whoosh() {
    this.noise({ dur: 0.4, gain: 0.1, from: 2500, to: 300, q: 0.8 });
  }
}

export const sfx = new SfxEngine();
