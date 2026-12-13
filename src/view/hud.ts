import gsap from 'gsap';
import { BlurFilter, Container, Graphics, Sprite, Text } from 'pixi.js';
import { displayFont, uiFont, type Theme } from '../config/themes';
import { PAYLINES, TOTAL_BET } from '../game/math';
import { lighten, linear, radial, shade, softDot, vertical } from './paint';

/** Height of the control bar in the portrait layout (design px). */
export const BAR_PORTRAIT = 420;

const fmt = (n: number) => Math.floor(n).toLocaleString('en-US');

class Panel {
  readonly view = new Container();
  private bg = new Graphics();
  readonly label: Text;
  readonly value: Text;
  w = 170;

  constructor(label: string) {
    this.label = new Text({ text: label, style: { fontSize: 13, letterSpacing: 2.5, fontWeight: '600' } });
    this.value = new Text({ text: '', style: { fontSize: 27 } });
    this.label.anchor.set(0.5, 0);
    this.value.anchor.set(0.5, 0.5);
    this.view.addChild(this.bg, this.label, this.value);
  }

  paint(theme: Theme, w: number) {
    this.w = w;
    const h = 62;
    const { panel, edge, label, value } = theme.hud;
    this.bg.clear()
      .roundRect(-w / 2, -h / 2 + 2, w, h, 16).fill({ color: 0x000000, alpha: 0.4 })
      .roundRect(-w / 2, -h / 2, w, h, 16).fill(vertical([[0, shade(panel, 0.5)], [1, lighten(panel, 0.08)]]))
      .roundRect(-w / 2, -h / 2, w, h, 16).stroke({ width: 2, fill: vertical([[0, lighten(edge, 0.3), 0.9], [1, shade(edge, 0.4), 0.6]]) })
      .roundRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 13).stroke({ width: 1, color: 0x000000, alpha: 0.5 });
    this.label.style.fontFamily = uiFont(theme);
    this.label.style.fill = label;
    this.label.y = -h / 2 + 7;
    this.value.style.fontFamily = displayFont(theme);
    this.value.style.fontWeight = theme.fonts.displayWeight as '400';
    this.value.style.fill = vertical([[0, 0xffffff], [1, value === 0xffffff ? lighten(edge, 0.55) : value]]);
    this.value.style.dropShadow = { color: 0x000000, alpha: 0.6, blur: 2, distance: 2, angle: Math.PI / 2 };
    this.value.y = 9;
  }
}

/** Bottom control bar: balance, win, bet, lines and the SPIN button. */
export class Hud {
  readonly view = new Container();
  private bar = new Graphics();
  private balance = new Panel('BALANCE');
  private win = new Panel('WIN');
  private bet = new Panel('TOTAL BET');
  private lines = new Panel('LINES');
  readonly spin = new Container();
  private spinGlow = new Sprite(softDot());
  private spinRing = new Graphics();
  private spinFace = new Graphics();
  private spinIcon = new Container();
  private spinIconShadow = new Graphics();
  private spinIconG = new Graphics();
  private spinDim = new Graphics();
  private shown = { balance: 0, win: 0 };
  private spinning = false;
  private hover = false;
  private theme!: Theme;
  /** Spin button scale for the current layout. */
  private base = 1;

  constructor(theme: Theme, onSpin: () => void) {
    this.spinGlow.anchor.set(0.5);
    this.spinGlow.blendMode = 'add';
    this.spinIconShadow.filters = [new BlurFilter({ strength: 3 })];
    this.spinIconShadow.position.set(0, 3);
    this.spinIconShadow.alpha = 0.5;
    this.spinIcon.addChild(this.spinIconShadow, this.spinIconG);
    this.spin.addChild(this.spinGlow, this.spinRing, this.spinFace, this.spinIcon, this.spinDim);
    this.spin.eventMode = 'static';
    this.spin.cursor = 'pointer';
    this.spin.hitArea = { contains: (x: number, y: number) => x * x + y * y < 64 * 64 };
    this.spin.on('pointerover', () => { this.hover = true; this.refreshButton(); });
    this.spin.on('pointerout', () => { this.hover = false; this.refreshButton(); });
    this.spin.on('pointerdown', () => gsap.to(this.spin.scale, { x: 0.9 * this.base, y: 0.9 * this.base, duration: 0.08 }));
    this.spin.on('pointerup', () => this.refreshButton());
    this.spin.on('pointerupoutside', () => this.refreshButton());
    this.spin.on('pointertap', onSpin);
    this.bet.value.text = fmt(TOTAL_BET);
    this.lines.value.text = String(PAYLINES.length);
    this.win.value.text = '0';
    this.view.addChild(this.bar, this.balance.view, this.win.view, this.bet.view, this.lines.view, this.spin);
    gsap.to(this.spinGlow, { alpha: 0.55, duration: 1.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    this.setTheme(theme);
  }

  setTheme(theme: Theme) {
    this.theme = theme;
    [this.balance, this.win, this.bet, this.lines].forEach((p) => p.paint(theme, p.w));
    const [mLight, mMid, mDark] = theme.frame.metal;
    const p = theme.palette.primary;
    this.spinGlow.tint = theme.palette.highlight;
    this.spinGlow.width = this.spinGlow.height = 230;
    this.spinGlow.alpha = 0.3;
    this.spinRing.clear()
      .circle(0, 5, 64).fill({ color: 0x000000, alpha: 0.45 })
      .circle(0, 0, 64).fill(linear([[0, mLight], [0.3, mMid], [0.65, mDark], [1, mMid]], 0.2, 0, 0.8, 1))
      .circle(0, 0, 64).stroke({ width: 2, color: shade(mDark, 0.5) })
      .circle(0, 0, 61).stroke({ width: 1.5, fill: vertical([[0, 0xffffff, 0.9], [0.5, 0xffffff, 0], [1, 0xffffff, 0.3]]) })
      .circle(0, 0, 53).fill(shade(mDark, 0.5));
    this.spinFace.clear()
      .circle(0, 0, 51).fill(radial([[0, lighten(p, 0.45)], [0.55, p], [1, shade(p, 0.6)]], 0.45, 0.3, 0.75))
      .ellipse(0, -24, 34, 20).fill(vertical([[0, 0xffffff, 0.55], [1, 0xffffff, 0]]))
      .circle(0, 0, 51).stroke({ width: 2, color: lighten(p, 0.5), alpha: 0.6, alignment: 1 });
    // two chasing arrows
    const arrows = (g: Graphics, color: number) => {
      g.clear();
      for (const rot of [0, Math.PI]) {
        const r = 23, a0 = rot - Math.PI * 0.95, a1 = rot - Math.PI * 0.22;
        g.arc(0, 0, r, a0, a1).stroke({ width: 9, color, cap: 'round' });
        const ex = Math.cos(a1) * r, ey = Math.sin(a1) * r;
        const tx = -Math.sin(a1), ty = Math.cos(a1); // tangent
        const nx = Math.cos(a1), ny = Math.sin(a1);
        g.poly([ex + tx * 13, ey + ty * 13, ex + nx * 11 - tx * 2, ey + ny * 11 - ty * 2, ex - nx * 11 - tx * 2, ey - ny * 11 - ty * 2]).fill(color);
      }
    };
    arrows(this.spinIconShadow, 0x000000);
    arrows(this.spinIconG, 0xffffff);
    this.spinDim.clear().circle(0, 0, 52).fill({ color: 0x101018, alpha: 0.5 });
    this.spinDim.alpha = this.spinning ? 1 : 0;
    const { bar, edge } = theme.hud;
    this.barColors = { bar, edge };
    this.paintBar();
  }

  private barColors = { bar: 0, edge: 0 };
  private layoutState = { w: 1280, h: 720, portrait: false };

  private paintBar() {
    const { w, h, portrait } = this.layoutState;
    const bh = portrait ? BAR_PORTRAIT : 108;
    const { bar, edge } = this.barColors;
    this.bar.clear()
      .rect(-3000, h - bh, w + 6000, bh + 3000).fill(vertical([[0, lighten(bar, 0.08), 0.94], [0.12, bar, 0.96], [1, shade(bar, 0.5), 1]]))
      .rect(-3000, h - bh - 3, w + 6000, 3).fill(vertical([[0, edge, 0], [1, edge, 0.9]]))
      .rect(-3000, h - bh, w + 6000, 1.5).fill({ color: lighten(edge, 0.5), alpha: 0.9 });
    // soft cradle behind the spin button
    const sx = this.spin.x, sy = this.spin.y;
    const r = 78 * this.base;
    this.bar.circle(sx, sy, r).fill(vertical([[0, lighten(bar, 0.08)], [1, bar]]));
    this.bar.moveTo(sx + Math.cos(Math.PI * 1.08) * r, sy + Math.sin(Math.PI * 1.08) * r).arc(sx, sy, r, Math.PI * 1.08, Math.PI * 1.92).stroke({ width: 3, color: edge, alpha: 0.9 });
  }

  layout(w: number, h: number, portrait: boolean) {
    this.layoutState = { w, h, portrait };
    const panels = [this.balance, this.win, this.bet, this.lines];
    if (!portrait) {
      this.base = 1;
      // the whole button (ring + shadow) must sit inside the design height,
      // or it is cut off when the window is limited by its height
      const cy = h - 54;
      this.spin.position.set(w / 2, h - 80);
      [-370, -180, 180, 370].forEach((dx, i) => {
        panels[i].view.position.set(w / 2 + dx, cy);
        panels[i].view.scale.set(1);
        panels[i].paint(this.theme, 172);
      });
    } else {
      // phones: a bigger button and a 2x2 grid of larger panels
      this.base = 1.45;
      this.spin.position.set(w / 2, h - BAR_PORTRAIT + 112);
      const k = 1.5, pw = (w - 60) / 2;
      panels.forEach((p, i) => {
        p.view.scale.set(k);
        p.view.position.set(30 + pw / 2 + (i % 2) * pw, h - 158 + Math.floor(i / 2) * 104);
        p.paint(this.theme, (pw - 16) / k);
      });
    }
    this.spin.scale.set(this.base);
    this.paintBar();
  }

  setBalance(v: number, animate = false) {
    const t = this.balance.value;
    gsap.killTweensOf(this.shown, 'balance');
    if (!animate) {
      this.shown.balance = v;
      t.text = fmt(v);
      return;
    }
    gsap.to(this.shown, { balance: v, duration: 0.8, ease: 'power1.out', onUpdate: () => (t.text = fmt(this.shown.balance)) });
  }

  setWin(v: number, duration = 0.6) {
    const t = this.win.value;
    gsap.killTweensOf(this.shown, 'win');
    if (v === 0) {
      this.shown.win = 0;
      t.text = '0';
      return;
    }
    gsap.to(this.shown, { win: v, duration, ease: 'power1.out', onUpdate: () => (t.text = fmt(this.shown.win)) });
    gsap.fromTo(t.scale, { x: 1.35, y: 1.35 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(3)' });
  }

  setSpinning(on: boolean) {
    this.spinning = on;
    gsap.killTweensOf(this.spinIcon);
    if (on) {
      gsap.to(this.spinIcon, { rotation: `+=${Math.PI * 2}`, duration: 0.6, repeat: -1, ease: 'none' });
    } else {
      gsap.to(this.spinIcon, { rotation: Math.round(this.spinIcon.rotation / Math.PI) * Math.PI + Math.PI, duration: 0.5, ease: 'back.out(2)' });
    }
    this.refreshButton();
  }

  private refreshButton() {
    const s = (this.spinning ? 0.94 : this.hover ? 1.06 : 1) * this.base;
    gsap.to(this.spin.scale, { x: s, y: s, duration: 0.25, ease: 'back.out(3)' });
    gsap.to(this.spinDim, { alpha: this.spinning ? 1 : 0, duration: 0.2 });
    this.spinGlow.visible = !this.spinning;
    this.spinGlow.width = this.spinGlow.height = this.hover ? 270 : 230;
  }
}
