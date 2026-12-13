import gsap from 'gsap';
import { Container, Graphics, Sprite } from 'pixi.js';
import { sfx } from '../audio/sfx';
import type { SpinResult } from '../game/math';
import { CELL } from '../view/reels';
import { glowFrame, lighten, shade, vertical } from '../view/paint';
import type { Effects } from './effects';

/** Small win: winning lines, glowing frames, sparks, pulse and a floating amount. */
export async function smallWin(e: Effects, result: SpinResult, showAmount = true): Promise<void> {
  const fx = e.fx;
  if (showAmount) sfx.smallWin();
  // On a light reel window additive light disappears: use solid colour instead.
  const light = e.lightWindow;
  const color = light ? e.theme.palette.primary : e.theme.palette.highlight;
  const core = light ? 0xffffff : lighten(color, 0.4);
  const blend = light ? 'normal' : 'add';
  const tl = gsap.timeline();
  e.reels.setLights('win');

  const cells = new Map<string, [number, number]>();
  result.wins.flatMap((w) => w.positions).forEach(([r, row]) => cells.set(`${r}-${row}`, [r, row]));
  e.reels.dimExcept(new Set(cells.keys()), fx.dimOthers, light);

  // glowing frames around winning symbols
  const frames = new Container();
  frames.blendMode = blend;
  e.lineLayer.addChild(frames);
  const frameAt = new Map<string, Container>();
  cells.forEach(([reel, row], key) => {
    const c = e.reels.cellCenter(reel, row);
    const f = new Container();
    const soft = new Sprite(glowFrame(CELL - 12, CELL - 12, 18, 8, 12));
    soft.anchor.set(0.5);
    soft.tint = color;
    soft.alpha = 0.75;
    const hard = new Graphics().roundRect(-CELL / 2 + 6, -CELL / 2 + 6, CELL - 12, CELL - 12, 18).stroke({ width: 3, color: core });
    f.addChild(soft, hard);
    f.position.set(c.x, c.y);
    f.alpha = 0;
    frames.addChild(f);
    frameAt.set(key, f);
    tl.fromTo(f, { alpha: 0 }, { alpha: fx.winFrame, duration: 0.25 }, 0.15);
    tl.fromTo(f.scale, { x: 1.15, y: 1.15 }, { x: 1, y: 1, duration: 0.35, ease: 'back.out(2)' }, 0.15);
    const pulse = new Graphics().roundRect(-CELL / 2 + 6, -CELL / 2 + 6, CELL - 12, CELL - 12, 18).stroke({ width: 2, color: core });
    f.addChild(pulse);
    e.winTweens.push(gsap.fromTo(pulse.scale, { x: 1, y: 1 }, { x: 1.08, y: 1.08, duration: 0.8, repeat: -1, ease: 'power1.out', delay: 0.6 }));
    e.winTweens.push(gsap.fromTo(pulse, { alpha: 1 }, { alpha: 0, duration: 0.8, repeat: -1, ease: 'power1.out', delay: 0.6 }));
  });

  const lineGroups: Container[] = [];
  result.wins.forEach((win, i) => {
    const group = new Container();
    e.lineLayer.addChild(group);
    lineGroups.push(group);
    const pts = win.positions.map(([reel, row]) => e.reels.cellCenter(reel, row));
    // lines continue a little past the first and last symbol
    const first = pts[0], last = pts[pts.length - 1];
    const path = [{ x: first.x - CELL * 0.45, y: first.y }, ...pts, { x: last.x + CELL * 0.45, y: last.y }];
    const glow = new Graphics();
    glow.blendMode = blend;
    const line = new Graphics();
    line.blendMode = blend;
    group.addChild(glow, line);
    const draw = { p: 0 };
    const at = i * 0.12;

    const trace = (g: Graphics, upto: number) => {
      g.moveTo(path[0].x, path[0].y);
      for (let k = 1; k <= Math.ceil(upto); k++) {
        const f = Math.min(1, upto - (k - 1));
        const a = path[k - 1], b = path[k];
        g.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
      }
    };
    tl.to(draw, {
      p: 1,
      duration: 0.35,
      ease: 'power2.out',
      onUpdate: () => {
        const upto = draw.p * (path.length - 1);
        glow.clear();
        // layered strokes fake a blur without a per-frame filter
        for (const [k, a] of [[6, 0.1], [4, 0.16], [2.6, 0.28]]) {
          trace(glow, upto);
          glow.stroke({ width: fx.lineWidth * k, color, alpha: a * fx.lineGlow, cap: 'round', join: 'round' });
        }
        line.clear();
        trace(line, upto);
        line.stroke({ width: fx.lineWidth * 1.8, color: light ? shade(color, 0.2) : color, alpha: 0.9, cap: 'round', join: 'round' });
        trace(line, upto);
        line.stroke({ width: Math.max(1.5, fx.lineWidth * 0.6), color: 0xffffff, alpha: 0.95, cap: 'round', join: 'round' });
      },
    }, at);
    // after the draw-in, the glow breathes
    e.winTweens.push(gsap.to(glow, { alpha: 0.45, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 0.6 + at }));

    // travelling spark along the line
    const spark = new Container();
    const halo = new Sprite(e.ptex.glow);
    halo.anchor.set(0.5);
    halo.width = halo.height = 90;
    halo.tint = color;
    const star = new Sprite(e.ptex.sparkle);
    star.anchor.set(0.5);
    star.scale.set(0.9);
    spark.addChild(halo, star);
    spark.blendMode = 'add';
    spark.alpha = 0;
    group.addChild(spark);
    const seg: number[] = [0];
    for (let k = 1; k < path.length; k++) seg.push(seg[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y));
    const total = seg[seg.length - 1];
    const run = { d: 0 };
    e.winTweens.push(gsap.to(run, {
      d: total,
      duration: fx.sparkTime,
      delay: 0.3 + at,
      repeat: -1,
      repeatDelay: 0.5,
      ease: 'power1.inOut',
      onStart: () => (spark.alpha = 1),
      onUpdate: () => {
        let k = 1;
        while (k < seg.length - 1 && seg[k] < run.d) k++;
        const f = (run.d - seg[k - 1]) / (seg[k] - seg[k - 1] || 1);
        spark.x = path[k - 1].x + (path[k].x - path[k - 1].x) * f;
        spark.y = path[k - 1].y + (path[k].y - path[k - 1].y) * f;
        spark.alpha = Math.min(1, Math.sin((run.d / total) * Math.PI) * 2);
        star.rotation += 0.15;
      },
    }));

    // Squash, then pop, then settle: anticipation and follow-through.
    win.positions.forEach(([reel, row], k) => {
      const s = e.reels.spriteAt(reel, row);
      const base = s.scale.x;
      tl.to(s.scale, { x: base * fx.pulseSquash, y: base * fx.pulseSquash, duration: fx.pulseDuration * 0.2, ease: 'power1.in' }, at + 0.2 + k * 0.05)
        .to(s.scale, { x: base * fx.symbolPulse, y: base * fx.symbolPulse, duration: fx.pulseDuration * 0.35, ease: 'back.out(3)' })
        .to(s.scale, { x: base, y: base, duration: fx.pulseDuration * 0.45, ease: 'power2.inOut' });
    });
  });

  // Several lines: after the reveal, present them one at a time so they stay readable
  if (lineGroups.length > 1) {
    const hold = 0.9;
    const allFrames = [...frameAt.values()];
    const cycle = gsap.timeline({ repeat: -1, delay: 1.2 });
    cycle.to(lineGroups, { alpha: 0.1, duration: 0.25 }, 0).to(allFrames, { alpha: fx.winFrame * 0.25, duration: 0.25 }, 0);
    result.wins.forEach((win, k) => {
      const g = lineGroups[k];
      const fs = win.positions.map(([r, row]) => frameAt.get(`${r}-${row}`)!);
      const t0 = 0.25 + k * hold;
      cycle.to(g, { alpha: 1, duration: 0.2 }, t0).to(fs, { alpha: fx.winFrame, duration: 0.2 }, t0)
        .to(g, { alpha: 0.1, duration: 0.2 }, t0 + hold - 0.2).to(fs, { alpha: fx.winFrame * 0.25, duration: 0.2 }, t0 + hold - 0.2);
    });
    const tEnd = 0.25 + lineGroups.length * hold;
    cycle.to(lineGroups, { alpha: 1, duration: 0.3 }, tEnd).to(allFrames, { alpha: fx.winFrame, duration: 0.3 }, tEnd);
    cycle.to({}, { duration: 1.5 }, tEnd + 0.3);
    e.winTweens.push(cycle);
  }

  // Sparkles on each winning cell
  tl.call(() => {
    cells.forEach(([reel, row]) => {
      const c = e.reels.cellCenter(reel, row);
      const p = e.toParticles(c.x, c.y);
      if (light) e.sparkleBurst(p.x, p.y, 7, [color, e.theme.palette.accent], 260, { additive: false });
      else e.sparkleBurst(p.x, p.y, 7, [color, 0xffffff]);
    });
  }, [], 0.3);

  // Floating amount (skipped when a big win shows its own counter)
  if (!showAmount) {
    await tl;
    return;
  }
  const amount = new Container();
  const txt = e.amountText(result.total.toLocaleString('en-US'), 64);
  const pw = Math.max(200, txt.width + 70);
  const pill = new Graphics()
    .roundRect(-pw / 2, -42, pw, 84, 42).fill(vertical([[0, shade(e.theme.hud.bar, 0.4), 0.85], [1, e.theme.hud.bar, 0.7]]))
    .roundRect(-pw / 2, -42, pw, 84, 42).stroke({ width: 3, fill: vertical([[0, lighten(e.theme.palette.highlight, 0.5)], [1, e.theme.title.stroke]]) });
  const halo = new Sprite(e.ptex.glow);
  halo.anchor.set(0.5);
  halo.width = pw * 2;
  halo.height = 220;
  halo.tint = e.theme.title.glow;
  halo.alpha = light ? 0.35 : 0.6;
  halo.blendMode = 'add';
  amount.addChild(halo, pill, txt);
  const cy = e.reels.height / 2;
  amount.position.set(e.reels.width / 2, cy);
  amount.alpha = 0;
  e.lineLayer.addChild(amount);
  tl.fromTo(amount, { alpha: 0 }, { alpha: 1, duration: 0.2 }, 0.35)
    .fromTo(amount.scale, { x: 0.4, y: 0.4 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(3)' }, 0.35)
    .to(amount, { alpha: 0, y: cy - 30, duration: 0.35, ease: 'power1.in' }, '+=0.7');

  await tl;
  e.reels.setLights('idle');
}
