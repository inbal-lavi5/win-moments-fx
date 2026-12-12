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
}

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

  /** Short musical pluck in the theme's waveform. */
  private pluck(freq: number, at = 0, gain = 0.1, dur = 0.35) {
    this.voice(freq, { at, dur, gain, rev: 0.35, filter: { from: 4000, to: 800 } });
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
    this.voice(1800, { dur: 0.04, type: 'square', gain: 0.04 });
    this.voice(900, { dur: 0.06, type: 'sine', gain: 0.07 });
  }

  spinStart() {
    this.noise({ dur: 0.4, gain: 0.1, from: 400, to: 2600, q: 0.8 });
    this.pluck(hz(this.sound.root, this.deg(0)), 0, 0.08);
  }

  /** Reel lands: a drum thump plus the next note of a rising melody, reel by reel. */
  reelStop(index: number) {
    const r = this.sound.root;
    this.timpani(hz(r / 2, this.deg(0)), 0, 0.28);
    this.pluck(hz(r, this.deg([0, 2, 4, 5, 7][index] ?? index)), 0.01, 0.09);
    this.noise({ dur: 0.05, gain: 0.06, type: 'highpass', from: 3000, q: 0.7 });
  }

  /** Rising tension while the last reel keeps spinning: trembling strings, heartbeat drums, cymbal swell. */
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
    // tremolo strings on root + fifth, sliding up a fourth
    const trem = ctx.createOscillator();
    trem.frequency.value = 11;
    const tremAmt = ctx.createGain();
    tremAmt.gain.value = 0.5;
    const strings = ctx.createGain();
    strings.gain.setValueAtTime(0.0001, t);
    strings.gain.exponentialRampToValueAtTime(0.5, t + len);
    trem.connect(tremAmt).connect(strings.gain);
    const oscs: OscillatorNode[] = [];
    for (const s of [0, 7, 12]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz(r / 2, s), t);
      o.frequency.exponentialRampToValueAtTime(hz(r / 2, s + 5), t + len);
      const g = ctx.createGain();
      g.gain.value = 0.05;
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
      this.timpani(hz(r / 4, 0), at, 0.3, bus);
      this.timpani(hz(r / 4, 0), at + 0.13, 0.18, bus);
      at += gap;
      gap = Math.max(0.2, gap * 0.85);
    }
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

  /** A sparkling arpeggio up the home chord, ending on a bell. */
  smallWin() {
    const r = this.sound.root * 2;
    [0, 2, 4, 7].forEach((d, i) => this.pluck(hz(r, this.deg(d)), i * 0.075, 0.09, 0.5));
    this.bell(hz(r * 2, this.deg(0)), 0.3, 0.07);
    this.coin(0.32);
  }

  /**
   * BIG WIN lands: cymbal crash, timpani boom and a brass fanfare that walks the
   * theme's chord progression, then a warm pad and bell arpeggio under the counter.
   */
  bigWinSlam(mega = false, seconds = 4) {
    const ctx = this.ready();
    if (!ctx) return;
    const bus = this.newMusicBus();
    const r = this.sound.root;
    this.crash(0, 2.2, 0.2);
    this.voice(55, { dur: 0.9, type: 'sine', gain: 0.55, slideTo: 32 }); // sub boom
    this.timpani(hz(r / 2, 0), 0, 0.6, bus);
    this.fanfare(0, r, bus, mega);
    // pad + arpeggio bed for the rest of the win
    this.bed(1.5, Math.max(1, seconds - 1.5), r, bus);
  }

  /** The fanfare: stab, stab-stab, long chords over the progression. ~1.5 s */
  private fanfare(at: number, root: number, bus: AudioNode, big: boolean) {
    const prog = this.sound.prog ?? [0, 3, 4, 0];
    // rhythm: each chord gets a beat, the last one rings
    const beat = 0.3;
    prog.forEach((d, i) => {
      const last = i === prog.length - 1;
      const t = at + i * beat;
      const chord = this.triad(d, root);
      chord.forEach((f) => this.brass(f, t, last ? 1.1 : 0.2, big ? 0.06 : 0.05, bus));
      // melody on top: the chord's top note an octave up, on a bell
      this.bell(chord[3] * 2, t, 0.05, last ? 1.6 : 0.5, bus);
      this.timpani(hz(root / 2, this.deg(d)), t, last ? 0.55 : 0.35, bus);
      if (!last) this.timpani(hz(root / 2, this.deg(d)), t + beat * 0.5, 0.2, bus);
    });
  }

  /** Background bed: pad on the home chord with a rolling bell arpeggio. */
  private bed(at: number, seconds: number, root: number, bus: AudioNode) {
    this.pad(this.triad(0, root / 2).slice(0, 3), at, seconds, 0.045, bus);
    const steps = [0, 2, 4, 7, 9, 7, 4, 2];
    const n = Math.floor(seconds / 0.18);
    for (let i = 0; i < n; i++) {
      this.voice(hz(root * 2, this.deg(steps[i % steps.length])), { at: at + i * 0.18, dur: 0.25, type: 'triangle', gain: 0.055, rev: 0.5, bus });
    }
  }

  /** BIG WIN turns into MEGA WIN: reverse-cymbal swell, key change up a step, bigger fanfare and a choir. */
  megaUpgrade(seconds = 4) {
    const ctx = this.ready();
    if (!ctx) return;
    const bus = this.newMusicBus();
    const r = hz(this.sound.root, 2); // key change: everything a whole step higher
    // timpani roll into the hit
    for (let i = 0; i < 10; i++) this.timpani(hz(r / 2, 0), i * 0.035, 0.12 + i * 0.03, bus);
    this.crash(0.05, 2.6, 0.22);
    this.voice(55, { dur: 1.1, type: 'sine', gain: 0.6, slideTo: 30 });
    this.fanfare(0.05, r, bus, true);
    // octave-up brass doubling the last chord
    const prog = this.sound.prog ?? [0, 3, 4, 0];
    this.triad(prog[prog.length - 1], r * 2).forEach((f) => this.brass(f, 0.05 + (prog.length - 1) * 0.3, 1.2, 0.035, bus));
    this.choir(this.triad(0, r).slice(0, 3), 1.2, Math.max(1, seconds - 1.2), bus);
    this.bed(1.4, Math.max(1, seconds - 1.4), r, bus);
  }

  /** "Aah" choir: saws through two vowel formant filters. */
  private choir(freqs: number[], at: number, seconds: number, bus: AudioNode) {
    const ctx = this.ready();
    if (!ctx) return;
    const t = (ctx.currentTime + this.offset) + at;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.6);
    out.gain.setValueAtTime(0.5, t + seconds);
    out.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 1.2);
    for (const formant of [730, 1090]) {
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

  /** Counter tick: a glockenspiel note climbing the scale with progress (0..1). */
  tick(progress: number) {
    const d = Math.min(13, Math.floor(progress * 14));
    this.voice(hz(this.sound.root * 4, this.deg(d)), { dur: 0.12, type: 'sine', gain: 0.04, rev: 0.3 });
  }

  /** Counter lands on the final number: big home chord, cymbal and a ringing bell. */
  counterEnd() {
    const r = this.sound.root;
    this.crash(0, 1.6, 0.15);
    this.timpani(hz(r / 2, 0), 0, 0.55);
    this.triad(0, r).forEach((f) => this.brass(f, 0, 0.9, 0.05));
    this.bell(hz(r * 4, 0), 0.02, 0.09, 1.8);
    this.stopMusic(1.2);
  }

  /** Metallic coin clink. Inharmonic partials sound like metal. */
  coin(at = 0) {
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
