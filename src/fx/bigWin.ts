import gsap from 'gsap';
import { Container, Graphics, Sprite } from 'pixi.js';
import { sfx } from '../audio/sfx';
import type { SpinResult, WinTier } from '../game/math';
import { lighten, rayWedge, vertical } from '../view/paint';
import type { Effects } from './effects';
import { Title } from './title';
import { destroyDeep } from './util';

/** Big and mega win: dim, rays, title slam, coin fountain, count-up, and the upgrade from big to mega. */
function addRays(e: Effects, parent: Container, count: number, alpha: number, len: number, reverse: boolean) {
  const { highlight, primary } = e.theme.palette;
  const rays = new Container();
  rays.position.set(e.area.cx, e.area.cy);
  const tex = rayWedge();
  for (let i = 0; i < count; i++) {
    const r = new Sprite(tex);
    r.anchor.set(0, 0.5);
    r.width = len * (i % 2 ? 0.8 : 1);
    r.height = ((Math.PI * 2 * len) / count) * 0.34;
    r.rotation = (Math.PI * 2 * i) / count;
    r.tint = i % 2 ? lighten(primary, 0.3) : lighten(highlight, 0.4);
    rays.addChild(r);
  }
  rays.blendMode = 'add';
  rays.alpha = 0;
  parent.addChild(rays);
  gsap.to(rays, { alpha, duration: 0.6 });
  gsap.fromTo(rays.scale, { x: 0.3, y: 0.3 }, { x: 1, y: 1, duration: 0.8, ease: 'power3.out' });
  gsap.to(rays, { rotation: (reverse ? -1 : 1) * Math.PI * 2, duration: (1 / Math.max(0.01, e.fx.raySpeed)) * 4 * (reverse ? 1.6 : 1), repeat: -1, ease: 'none' });
  return rays;
}


function coinFountain(e: Effects, mega: boolean, count: number) {
  const fx = e.fx;
  const { w, h } = e.area;
  const textures = e.theme.particles.map((p) => e.ptex[p]);
  const common = {
    count, textures, colors: e.theme.particleColors, gravity: fx.particleGravity,
    untinted: [e.ptex.coin], flipping: [e.ptex.coin, e.ptex.confetti], life: 2.4,
    additive: e.theme.particleAdditive ?? false,
  };
  const side = Math.random() < 0.5 ? -1 : 1;
  const x = w / 2 + side * (w * 0.22 + Math.random() * 60);
  const y = Math.min(h + 30, e.area.cy + 470);
  e.particles.burst({ ...common, x, y, speed: fx.particleSpeed * (mega ? 1.15 : 1), spread: Math.PI * 0.35 });
}


export async function bigWin(e: Effects, result: SpinResult, tier: Exclude<WinTier, 'none' | 'small'>): Promise<void> {
  const fx = e.fx;
  const mega = tier === 'mega';
  const duration = mega ? fx.megaWinDuration : fx.bigWinDuration;
  const { highlight } = e.theme.palette;
  const glowCol = e.theme.title.glow;
  const { cx, cy } = e.area;

  const layer = new Container();
  e.overlay.addChild(layer);
  e.dim(true, 0.74);

  const rays = [addRays(e, layer, fx.rayCount, fx.rayGlow * (mega ? 1 : 0.7), 900, false)];
  if (mega) rays.push(addRays(e, layer, Math.max(4, Math.round(fx.rayCount * 0.75)), fx.rayGlow * 0.6, 700, true));

  // soft glow behind the title
  const glow = new Sprite(e.ptex.glow);
  glow.anchor.set(0.5);
  glow.position.set(cx, cy - 20);
  glow.tint = glowCol;
  glow.blendMode = 'add';
  glow.scale.set(0);
  glow.alpha = e.lightWindow ? 0.3 : 0.6;
  layer.addChild(glow);
  gsap.to(glow.scale, { x: 7, y: 4.2, duration: 0.6, ease: 'back.out(2)' });

  const titleBox = new Container();
  titleBox.position.set(cx, cy - 46);
  layer.addChild(titleBox);
  const counterBox = new Container();
  counterBox.position.set(cx, cy + 72);
  layer.addChild(counterBox);

  const plaque = new Graphics();
  counterBox.addChild(plaque);
  const counter = e.amountText('0', 84);
  counterBox.addChild(counter);
  const paintPlaque = () => {
    const w = Math.max(300, counter.width + 90);
    plaque.clear()
      .roundRect(-w / 2, -50, w, 100, 50).fill(vertical([[0, 0x000000, 0.75], [1, 0x000000, 0.45]]))
      .roundRect(-w / 2, -50, w, 100, 50).stroke({ width: 3, fill: vertical([[0, lighten(highlight, 0.5)], [1, e.theme.title.stroke]]) });
  };
  paintPlaque();
  counterBox.alpha = 0;

  const tweens: gsap.core.Animation[] = [];
  let title: Title | null = null;
  const showTitle = (text: string, size: number) => {
    const old = title;
    if (old) {
      gsap.killTweensOf(old.view);
      gsap.killTweensOf(old.view.scale);
      gsap.to(old.view.scale, { x: 1.6, y: 1.6, duration: 0.25, ease: 'power2.in' });
      gsap.to(old.view, { alpha: 0, duration: 0.25 });
      gsap.delayedCall(0.3, () => destroyDeep(old.view));
    }
    const t = new Title(text, size, e.theme, fx.titleShine > 0);
    titleBox.addChild(t.view);
    title = t;
    // slam in: big and transparent, land with a punch, squash and settle
    const land = gsap.timeline();
    land.fromTo(t.view.scale, { x: 2.6, y: 2.6 }, { x: 1, y: 1, duration: 0.32, ease: 'power3.in' }, 0)
      .fromTo(t.view, { alpha: 0 }, { alpha: 1, duration: 0.2 }, 0)
      .call(() => {
        if (text === 'MEGA WIN') sfx.megaUpgrade(duration * 0.62);
        else sfx.bigWinSlam(mega, mega ? duration * 0.38 : duration);
        e.flash(0xffffff, fx.flashAlpha);
        e.shake(fx.shakeIntensity * (mega ? 1.4 : 1), fx.shakeDuration);
        e.shockwave(layer, cx, cy - 40, glowCol, 1);
        e.shockwave(layer, cx, cy - 40, 0xffffff, 0.7, 0.08);
        e.sparkleBurst(cx, cy - 46, 26, [0xffffff, highlight, glowCol], 700, { life: 0.9, scale: 1 });
      }, [], 0.32)
      .to(t.view.scale, { x: 1.12, y: 0.86, duration: 0.08, ease: 'power1.out' }, 0.32)
      .to(t.view.scale, { x: 1, y: 1, duration: 0.5, ease: 'elastic.out(1, 0.45)' }, 0.4)
      .to(t.view.scale, { x: 1.05, y: 1.05, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 1.0);
    tweens.push(land);
    const sw = t.sweep(1.1 / Math.max(0.1, fx.titleShine));
    if (sw) tweens.push(sw);
  };

  showTitle('BIG WIN', 104);
  tweens.push(gsap.to(counterBox, { alpha: 1, duration: 0.3, delay: 0.35 }));
  tweens.push(gsap.fromTo(counterBox.scale, { x: 0.4, y: 0.4 }, { x: 1, y: 1, duration: 0.5, delay: 0.35, ease: 'back.out(2.5)' }));

  // mega: starts as BIG WIN and upgrades part way through the count
  if (mega) {
    tweens.push(gsap.delayedCall(duration * 0.38, () => {
      showTitle('MEGA WIN', 118);
      gsap.to(glow.scale, { x: 9, y: 5.4, duration: 0.5, ease: 'back.out(2)' });
      coinFountain(e, true, Math.round(fx.particleCount / 4));
    }));
  }

  // counter with a gentle tick pulse
  const count = { v: 0 };
  let lastStep = 0;
  const countTween = gsap.to(count, {
    v: result.total,
    duration: duration * 0.75,
    delay: 0.35,
    ease: 'power1.out',
    onUpdate: () => {
      counter.text = Math.floor(count.v).toLocaleString('en-US');
      const step = Math.floor(count.v / Math.max(1, result.total / 12));
      if (step !== lastStep) {
        lastStep = step;
        gsap.fromTo(counter.scale, { x: 1.06, y: 1.06 }, { x: 1, y: 1, duration: 0.15 });
        sfx.tick(count.v / Math.max(1, result.total));
        paintPlaque();
      }
    },
    onComplete: () => {
      sfx.counterEnd();
      paintPlaque();
      gsap.fromTo(counter.scale, { x: 1.3, y: 1.3 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
      e.sparkleBurst(cx, cy + 72, 18, [0xffffff, highlight], 420);
    },
  });

  // coin fountains in waves, alternating sides
  const waves = gsap.timeline();
  const waveCount = mega ? 10 : 6;
  for (let i = 0; i < waveCount; i++) {
    waves.call(() => {
      coinFountain(e, mega, Math.round(fx.particleCount / waveCount));
      sfx.coins(mega ? 5 : 3, 0.6);
    }, [], 0.3 + i * (duration * 0.7 / waveCount));
  }
  // twinkles around the title
  const twinkle = gsap.timeline({ repeat: -1, delay: 0.6 });
  twinkle.call(() => {
    const w = (title?.width ?? 400) * 0.55;
    e.sparkleBurst(cx + (Math.random() * 2 - 1) * w, cy - 46 + (Math.random() * 2 - 1) * 50, 3, [0xffffff, highlight], 80, { life: 0.6, scale: 1.1 });
  }, [], 0.12);

  // Wait for the duration, or a tap
  await new Promise<void>((resolve) => {
    const done = gsap.delayedCall(duration, () => resolve());
    e.skip = () => {
      done.kill();
      countTween.progress(1);
      resolve();
    };
  });
  e.skip = null;
  sfx.stopMusic();

  // Exit: title lifts away, counter drops, everything fades
  waves.kill();
  twinkle.kill();
  tweens.forEach((t) => t.kill());
  const exit = gsap.timeline();
  const tv = (title as Title | null)?.view;
  if (tv) {
    gsap.killTweensOf(tv.scale);
    exit.to(tv.scale, { x: 1.25, y: 1.25, duration: 0.4, ease: 'power2.in' }, 0).to(tv, { alpha: 0, duration: 0.35 }, 0.05);
  }
  exit.to(counterBox, { y: counterBox.y + 40, alpha: 0, duration: 0.35, ease: 'power2.in' }, 0)
    .to(layer, { alpha: 0, duration: 0.45, ease: 'power1.in' }, 0.1);
  e.dim(false);
  await exit;
  destroyDeep(layer);
}
