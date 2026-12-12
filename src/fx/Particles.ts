import gsap from 'gsap';
import { Container, Sprite, type Texture, type Ticker } from 'pixi.js';
import { MAX_PARTICLES } from './presets';

interface P {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  maxLife: number;
  /** coins flip: scale.x oscillates */
  flip: number;
  flips: boolean;
  /** shrink to nothing over the life (sparkles) */
  shrink: boolean;
  base: number;
  drag: number;
}

export interface BurstOptions {
  x: number;
  y: number;
  count: number;
  textures: Texture[];
  colors: number[];
  speed: number;
  gravity: number;
  /** spread angle in radians around straight up */
  spread?: number;
  life?: number;
  scale?: number;
  additive?: boolean;
  /** Textures that keep their own colours (e.g. pre-shaded gold coins). */
  untinted?: Texture[];
  /** Textures that flip around their vertical axis like coins. */
  flipping?: Texture[];
  shrink?: boolean;
  /** Air drag per second (0..1). */
  drag?: number;
}

/** A tiny pooled particle system. Capped at MAX_PARTICLES for phones. */
export class Particles {
  readonly view = new Container();
  private live: (P & { gravity: number })[] = [];
  private pool: Sprite[] = [];

  attach(ticker: Ticker) {
    ticker.add((t) => this.update((t.deltaMS / 1000) * gsap.globalTimeline.timeScale()));
  }

  get count() {
    return this.live.length;
  }

  burst(o: BurstOptions) {
    const spread = o.spread ?? Math.PI * 0.6;
    const room = MAX_PARTICLES - this.live.length;
    const n = Math.max(0, Math.min(o.count, room));
    for (let i = 0; i < n; i++) {
      const sprite = this.pool.pop() ?? new Sprite();
      const tex = o.textures[i % o.textures.length];
      sprite.texture = tex;
      sprite.anchor.set(0.5);
      sprite.tint = o.untinted?.includes(tex) ? 0xffffff : o.colors[Math.floor(Math.random() * o.colors.length)];
      sprite.blendMode = o.additive ? 'add' : 'normal';
      const base = (o.scale ?? 1) * (0.6 + Math.random() * 0.7);
      sprite.scale.set(base);
      sprite.alpha = 1;
      sprite.position.set(o.x, o.y);
      sprite.rotation = Math.random() * Math.PI * 2;
      this.view.addChild(sprite);

      const angle = -Math.PI / 2 + (Math.random() - 0.5) * spread;
      const speed = o.speed * (0.5 + Math.random() * 0.6);
      const life = (o.life ?? 1.8) * (0.7 + Math.random() * 0.5);
      this.live.push({
        sprite,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        spin: (Math.random() - 0.5) * 8,
        life,
        maxLife: life,
        flip: Math.random() * 10,
        flips: o.flipping?.includes(tex) ?? false,
        shrink: o.shrink ?? false,
        base,
        drag: o.drag ?? 0.6,
        gravity: o.gravity,
      });
    }
  }

  private update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.view.removeChild(p.sprite);
        this.pool.push(p.sprite);
        this.live.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - p.drag * dt; // air drag
      p.vy *= 1 - p.drag * 0.3 * dt;
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      const t = p.life / p.maxLife;
      const sc = p.shrink ? p.base * Math.min(1, t * 1.6) : p.base;
      if (p.flips) {
        // coins: spin around the vertical axis, rotation stays mostly upright
        p.flip += dt * 9;
        p.sprite.rotation = p.spin * 0.05;
        const c = Math.cos(p.flip);
        p.sprite.scale.set(sc * c, sc);
        // the far side catches less light
        p.sprite.tint = c < 0 ? 0xc0a888 : 0xffffff;
      } else {
        p.sprite.rotation += p.spin * dt;
        p.sprite.scale.set(sc);
      }
      // fade out in the last 30% of life
      p.sprite.alpha = t < 0.3 ? t / 0.3 : 1;
    }
  }

  clear() {
    for (const p of this.live) {
      this.view.removeChild(p.sprite);
      this.pool.push(p.sprite);
    }
    this.live = [];
  }
}
