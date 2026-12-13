import { sfx } from '../audio/sfx';
import gsap from 'gsap';
import { BlurFilter, Container, Graphics, Sprite, type Ticker } from 'pixi.js';
import type { Theme } from '../config/themes';
import { REELS, ROWS, randomSymbol, type Grid, type SymbolId } from '../game/math';
import type { FxParams } from '../fx/presets';
import { lighten, linear, luminance, mix, radial, shade, softDot, vertical } from './paint';
import type { SymbolTextures } from './textures';

export const CELL = 150;
const SPIN_SPEED = 2600; // px per second while spinning
/** Frame border thickness around the reel window. */
export const FRAME = 26;

/** Filler symbols for the spinning strip, weighted like the real reels. */
const randomId = (): SymbolId => randomSymbol(Math.random);

class Reel {
  readonly view = new Container();
  private strip = new Container();
  /** sprites[0] sits above the window, sprites[1..3] are the visible rows. */
  private sprites: Sprite[] = [];
  private ids: SymbolId[] = [];
  private spinning = false;
  private offset = 0;
  private blur = new BlurFilter({ strengthX: 0, strengthY: 0 });

  constructor(private textures: SymbolTextures) {
    this.view.addChild(this.strip);
    for (let i = 0; i < ROWS + 1; i++) {
      const id = randomId();
      const s = new Sprite(textures[id]);
      s.anchor.set(0.5);
      s.width = s.height = CELL - 10;
      this.sprites.push(s);
      this.ids.push(id);
      this.strip.addChild(s);
    }
    this.layout();
  }

  private layout() {
    this.sprites.forEach((s, i) => {
      s.x = CELL / 2;
      s.y = (i - 1) * CELL + CELL / 2 + this.offset;
    });
  }

  private setId(i: number, id: SymbolId) {
    this.ids[i] = id;
    this.sprites[i].texture = this.textures[id];
    this.sprites[i].width = this.sprites[i].height = CELL - 10;
  }

  setTextures(textures: SymbolTextures) {
    this.textures = textures;
    this.ids.forEach((id, i) => this.setId(i, id));
  }

  /** Visible sprite at a row (0..2). */
  spriteAt(row: number): Sprite {
    return this.sprites[row + 1];
  }

  get allSprites() {
    return this.sprites;
  }

  start(fx: FxParams) {
    this.spinning = true;
    gsap.killTweensOf(this.strip);
    this.strip.y = 0;
    // Small lift before the spin: anticipation.
    gsap.fromTo(this.strip, { y: 0 }, { y: -18, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.out' });
    this.strip.filters = fx.spinBlur > 0 ? [this.blur] : null;
    gsap.to(this.blur, { strengthY: fx.spinBlur, duration: 0.2 });
  }

  update(dtSeconds: number) {
    if (!this.spinning) return;
    this.offset += SPIN_SPEED * dtSeconds;
    while (this.offset >= CELL) {
      this.offset -= CELL;
      // Shift every symbol one row down; a new random one enters on top.
      for (let i = this.sprites.length - 1; i > 0; i--) this.setId(i, this.ids[i - 1]);
      this.setId(0, randomId());
    }
    this.layout();
  }

  stop(final: SymbolId[], fx: FxParams): Promise<void> {
    this.spinning = false;
    this.offset = 0;
    final.forEach((id, row) => this.setId(row + 1, id));
    this.setId(0, randomId());
    this.layout();
    // the blur filter only runs while spinning
    gsap.to(this.blur, { strengthY: 0, duration: 0.1, onComplete: () => (this.strip.filters = null) });
    return new Promise((resolve) => {
      gsap.fromTo(
        this.strip,
        { y: -CELL * 0.75 },
        { y: 0, duration: fx.stopDuration, ease: `back.out(${fx.stopOvershoot})`, onComplete: resolve },
      );
    });
  }
}

type LightMode = 'idle' | 'spin' | 'win';

export class Reels {
  readonly view = new Container();
  private reels: Reel[] = [];
  private shadow = new Graphics();
  private frameBack = new Graphics();
  private windowBg = new Graphics();
  private shading = new Container();
  private frameFront = new Graphics();
  private studs = new Graphics();
  private lights = new Container();
  private glow = new Container();
  private glowCore = new Graphics();
  private glowSoft = new Graphics();
  private glowColumn = new Sprite(softDot());
  private lightMode: LightMode = 'idle';
  private dimTweens: gsap.core.Tween[] = [];
  private time = 0;
  readonly width = CELL * REELS;
  readonly height = CELL * ROWS;

  constructor(textures: SymbolTextures, theme: Theme) {
    const mask = new Graphics().roundRect(0, 0, this.width, this.height, 10).fill(0xffffff);
    const win = new Container();
    win.addChild(mask);
    win.mask = mask;
    for (let i = 0; i < REELS; i++) {
      const r = new Reel(textures);
      r.view.x = i * CELL;
      win.addChild(r.view);
      this.reels.push(r);
    }
    this.glowSoft.filters = [new BlurFilter({ strength: 10, quality: 3 })];
    this.glowColumn.anchor.set(0.5);
    this.glow.addChild(this.glowColumn, this.glowSoft, this.glowCore);
    this.glow.blendMode = 'add';
    this.glow.alpha = 0;
    this.view.addChild(this.shadow, this.frameBack, this.windowBg, win, this.shading, this.frameFront, this.studs, this.lights, this.glow);
    this.setTheme(theme);
  }

  /** Paint frame, reel window and lights in the theme's materials. */
  setTheme(theme: Theme) {
    const { width: W, height: H } = this;
    const F = FRAME;
    const [mLight, mMid, mDark] = theme.frame.metal;
    const [iTop, iMid, iBot] = theme.frame.inner;
    const lightWindow = luminance(iMid) > 0.6;

    // drop shadow under the whole cabinet
    // soft edge made of stacked rings, no blur filter: cached blurred layers came out cut in half on some phones
    const sa = (lightWindow ? 0.35 : 0.7) / 8;
    this.shadow.clear();
    for (let i = 0; i < 8; i++) {
      this.shadow.roundRect(-F + 6 - i * 3, -F + 18 - i * 2, W + F * 2 - 12 + i * 6, H + F * 2 + i * 4, 34 + i * 3).fill({ color: 0x000000, alpha: sa });
    }

    // metal body with banded "machined" gradient and a bevel highlight
    const f = this.frameBack.clear();
    f.roundRect(-F, -F, W + F * 2, H + F * 2, 30)
      .fill(vertical([[0, mLight], [0.07, mMid], [0.2, mix(mMid, mDark, 0.35)], [0.5, mMid], [0.8, mix(mMid, mDark, 0.5)], [0.94, mMid], [1, mDark]]));
    f.roundRect(-F, -F, W + F * 2, H + F * 2, 30).stroke({ width: 3, color: shade(mDark, 0.5) });
    f.roundRect(-F + 3, -F + 3, W + F * 2 - 6, H + F * 2 - 6, 27)
      .stroke({ width: 2.5, fill: vertical([[0, 0xffffff, 0.9], [0.3, 0xffffff, 0.15], [0.7, 0xffffff, 0], [1, 0xffffff, 0.35]]) });
    // diagonal sheen across the metal
    f.roundRect(-F, -F, W + F * 2, H + F * 2, 30)
      .fill(linear([[0, 0xffffff, 0], [0.42, 0xffffff, 0], [0.47, 0xffffff, 0.22], [0.52, 0xffffff, 0], [1, 0xffffff, 0]], 0, 0, 1, 1));
    // coloured trim band just outside the window
    f.roundRect(-12, -12, W + 24, H + 24, 18)
      .fill(vertical([[0, lighten(theme.frame.trim, 0.3)], [0.5, theme.frame.trim], [1, shade(theme.frame.trim, 0.5)]]));
    f.roundRect(-12, -12, W + 24, H + 24, 18).stroke({ width: 2, color: shade(mDark, 0.4) });

    // reel window: per-reel vertical gradient panels with separators
    const b = this.windowBg.clear();
    b.roundRect(-4, -4, W + 8, H + 8, 12).fill(shade(iBot, 0.4));
    for (let i = 0; i < REELS; i++) {
      b.rect(i * CELL, 0, CELL, H).fill(vertical([[0, iTop], [0.5, iMid], [1, iBot]]));
      // faint centre highlight on each reel, like a curved drum
      b.rect(i * CELL, 0, CELL, H).fill(linear([[0, 0x000000, lightWindow ? 0.05 : 0.25], [0.5, 0xffffff, lightWindow ? 0.25 : 0.05], [1, 0x000000, lightWindow ? 0.05 : 0.25]], 0, 0.5, 1, 0.5));
    }
    for (let i = 1; i < REELS; i++) {
      const x = i * CELL;
      b.rect(x - 2, 0, 4, H).fill(vertical([[0, shade(iBot, 0.6), 0], [0.5, shade(iBot, 0.6), lightWindow ? 0.25 : 0.8], [1, shade(iBot, 0.6), 0]]));
      b.rect(x - 0.75, 0, 1.5, H).fill(vertical([[0, theme.frame.separator, 0], [0.5, theme.frame.separator, 0.85], [1, theme.frame.separator, 0]]));
    }

    // top/bottom shading and inner shadow over the symbols
    this.shading.removeChildren().forEach((c) => c.destroy());
    const ink = lightWindow ? shade(theme.frame.metal[2], 0.3) : 0x000000;
    const sh = new Graphics()
      .rect(0, 0, W, 54).fill(vertical([[0, ink, lightWindow ? 0.35 : 0.7], [1, ink, 0]]))
      .rect(0, H - 54, W, 54).fill(vertical([[0, ink, 0], [1, ink, lightWindow ? 0.35 : 0.7]]));
    // inner shadow: widening strokes with low alpha fade towards the centre (no filter, see the drop shadow)
    const inner = new Graphics();
    const ia = (lightWindow ? 0.3 : 0.65) / 5;
    for (let i = 1; i <= 5; i++) inner.roundRect(0, 0, W, H, 10).stroke({ width: i * 4, color: ink, alpha: ia, alignment: 1 });
    const glass = new Graphics().roundRect(0, 0, W, H * 0.45, 10).fill(vertical([[0, 0xffffff, lightWindow ? 0.18 : 0.07], [1, 0xffffff, 0]]));
    this.shading.addChild(sh, inner, glass);

    // front lip over the window edge, hides the inner shadow spill
    const fr = this.frameFront.clear();
    fr.roundRect(-6, -6, W + 12, H + 12, 14).stroke({ width: 7, fill: vertical([[0, mDark], [0.5, mMid], [1, mLight]]) });
    fr.roundRect(-2.5, -2.5, W + 5, H + 5, 11).stroke({ width: 1.5, color: lighten(mLight, 0.4), alpha: 0.8 });

    // corner gems
    const s = this.studs.clear();
    const gem = theme.frame.gem;
    for (const [x, y] of [[-F + 13, -F + 13], [W + F - 13, -F + 13], [-F + 13, H + F - 13], [W + F - 13, H + F - 13]]) {
      s.circle(x, y + 2, 15).fill({ color: 0x000000, alpha: 0.35 });
      s.circle(x, y, 15).fill(vertical([[0, mLight], [0.5, mMid], [1, mDark]])).stroke({ width: 1.5, color: shade(mDark, 0.5) });
      s.circle(x, y, 10).fill(radial([[0, lighten(gem, 0.75)], [0.35, lighten(gem, 0.2)], [0.8, gem], [1, shade(gem, 0.6)]], 0.38, 0.32, 0.62))
        .stroke({ width: 1.5, color: shade(gem, 0.6) });
      s.circle(x - 3.5, y - 3.5, 2.5).fill({ color: 0xffffff, alpha: 0.9 });
    }
    // mid-side ornaments: small diamond studs
    for (const [x, y] of [[-F / 2 - 1, H / 2], [W + F / 2 + 1, H / 2]]) {
      s.poly([x, y - 20, x + 7, y, x, y + 20, x - 7, y]).fill(vertical([[0, lighten(gem, 0.5)], [1, shade(gem, 0.5)]])).stroke({ width: 1.5, color: shade(mDark, 0.4) });
    }

    // chasing marquee lights along top and bottom
    this.lights.removeChildren().forEach((c) => c.destroy());
    const n = 22;
    for (const y of [-F / 2 - 1, H + F / 2 + 1]) {
      for (let i = 0; i < n; i++) {
        const x = 30 + ((W - 60) * i) / (n - 1);
        const bulb = new Sprite(softDot(0.35));
        bulb.anchor.set(0.5);
        bulb.position.set(x, y);
        bulb.width = bulb.height = 16;
        bulb.tint = lighten(theme.palette.highlight, 0.4);
        bulb.blendMode = 'add';
        this.lights.addChild(bulb);
      }
    }

    // anticipation glow colours
    const hl = lightWindow ? theme.palette.primary : theme.palette.highlight;
    this.glowColumn.tint = hl;
    this.glow.blendMode = lightWindow ? 'normal' : 'add';
    this.glowCore.clear().roundRect(2, -10, CELL - 4, H + 20, 16).stroke({ width: 4, color: lighten(hl, 0.35) });
    this.glowSoft.clear().roundRect(2, -10, CELL - 4, H + 20, 16).stroke({ width: 22, color: hl });
  }

  setTextures(textures: SymbolTextures) {
    this.reels.forEach((r) => r.setTextures(textures));
  }

  spriteAt(reel: number, row: number): Sprite {
    return this.reels[reel].spriteAt(row);
  }

  /** Centre of a cell in this container's coordinates. */
  cellCenter(reel: number, row: number) {
    return { x: reel * CELL + CELL / 2, y: row * CELL + CELL / 2 };
  }

  /**
   * Push every visible symbol that is not in `keep` ("reel-row" keys) into the
   * background: darker on dark windows, faded on light ones.
   */
  dimExcept(keep: Set<string>, amount: number, fade = false) {
    for (let r = 0; r < REELS; r++) {
      for (let row = 0; row < ROWS; row++) {
        const s = this.spriteAt(r, row);
        const on = keep.has(`${r}-${row}`);
        const state = { v: 1 };
        this.dimTweens.push(gsap.to(state, {
          v: on ? 1 : 1 - amount,
          duration: 0.3,
          onUpdate: () => {
            if (fade) s.alpha = 0.25 + 0.75 * state.v;
            else s.tint = mix(0x000000, 0xffffff, state.v);
          },
        }));
      }
    }
  }

  undim() {
    this.dimTweens.forEach((t) => t.kill());
    this.dimTweens = [];
    this.reels.forEach((r) => r.allSprites.forEach((s) => {
      s.tint = 0xffffff;
      s.alpha = 1;
    }));
  }

  setLights(mode: LightMode) {
    this.lightMode = mode;
  }

  attach(ticker: Ticker) {
    ticker.add((t) => {
      const dt = (t.deltaMS / 1000) * gsap.globalTimeline.timeScale();
      this.reels.forEach((r) => r.update(dt));
      // marquee chase
      const speed = this.lightMode === 'idle' ? 1.6 : this.lightMode === 'spin' ? 7 : 12;
      this.time += dt * speed;
      const half = this.lights.children.length / 2;
      this.lights.children.forEach((b, i) => {
        const k = i < half ? i : half * 2 - 1 - i + half; // runs around the frame
        const wave = 0.5 + 0.5 * Math.sin(this.time - k * 0.7);
        b.alpha = this.lightMode === 'win' ? (Math.sin(this.time * 0.5 + (i % 2) * Math.PI) > 0 ? 1 : 0.25) : 0.25 + 0.75 * wave * wave;
      });
    });
  }

  /**
   * Spin and stop reel by reel. When `anticipation` is set, the last reel
   * keeps spinning longer with a glowing frame around it.
   */
  async spin(grid: Grid, fx: FxParams, anticipation: boolean, onAnticipation?: (on: boolean) => void) {
    const wait = (s: number) => new Promise((r) => gsap.delayedCall(s, r));
    this.undim();
    this.setLights('spin');
    this.reels.forEach((r) => r.start(fx));
    sfx.spinStart();
    await wait(fx.spinDuration);
    for (let i = 0; i < REELS; i++) {
      const last = i === REELS - 1;
      if (last && anticipation) {
        onAnticipation?.(true);
        sfx.anticipation(true, fx.anticipationExtra);
        this.showGlow(i, fx);
        await wait(fx.anticipationExtra);
      }
      const stopped = this.reels[i].stop(grid[i], fx);
      if (last && anticipation) sfx.anticipation(false);
      sfx.reelStop(i);
      if (last) {
        await stopped;
        this.hideGlow();
        onAnticipation?.(false);
      } else {
        await wait(fx.reelStagger);
      }
    }
    this.setLights('idle');
  }

  private showGlow(reel: number, fx: FxParams) {
    this.glow.x = reel * CELL;
    this.glowColumn.position.set(CELL / 2, this.height / 2);
    this.glowColumn.width = CELL * 1.6;
    this.glowColumn.height = this.height * 1.3;
    this.glowColumn.alpha = 0.35;
    gsap.killTweensOf(this.glow);
    gsap.killTweensOf(this.glowColumn);
    this.glow.alpha = 0;
    gsap.to(this.glow, { alpha: fx.anticipationGlow, duration: 0.2 });
    gsap.to(this.glowColumn, { alpha: 0.7, duration: 0.25, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.fromTo(this.glowSoft, { alpha: 0.5 }, { alpha: 1, duration: 0.25, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  private hideGlow() {
    gsap.killTweensOf(this.glow);
    gsap.killTweensOf(this.glowColumn);
    gsap.killTweensOf(this.glowSoft);
    gsap.to(this.glow, { alpha: 0, duration: 0.25 });
  }
}
