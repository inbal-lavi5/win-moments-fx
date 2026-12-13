import gsap from 'gsap';
import { Container, Sprite, Text } from 'pixi.js';
import { displayFont, type Theme } from '../config/themes';
import { horizontalStrip, vertical } from '../view/paint';

/** A big styled title: dark outer outline, gradient face, optional shine sweep. */
export class Title {
  readonly view = new Container();
  private face: Text;
  private shine: Sprite;
  private shineMask: Text;

  constructor(text: string, size: number, theme: Theme, shine: boolean) {
    const t = theme.title;
    const base = {
      fontFamily: displayFont(theme), fontWeight: theme.fonts.displayWeight as '400', fontSize: size,
      letterSpacing: size * 0.02, align: 'center' as const, padding: 24,
    };
    const outer = new Text({
      text,
      style: {
        ...base, fill: t.outer, stroke: { color: t.outer, width: size * 0.26, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.7, blur: 16, distance: 10, angle: Math.PI / 2 },
      },
    });
    const grad = vertical(t.fill.map((c, i) => [i / (t.fill.length - 1), c] as [number, number]));
    this.face = new Text({ text, style: { ...base, fill: grad, stroke: { color: t.stroke, width: size * 0.12, join: 'round' } } });
    // thin bright inner edge on the top of the letters
    const rim = new Text({ text, style: { ...base, fill: 0x000000, stroke: { color: 0xffffff, width: 2, join: 'round' } } });
    rim.alpha = 0.35;
    rim.blendMode = 'add';
    rim.y = -1.5;
    [outer, this.face, rim].forEach((x) => x.anchor.set(0.5));
    this.view.addChild(outer, this.face, rim);

    this.shine = new Sprite(horizontalStrip([[0, 0xffffff, 0], [0.42, 0xffffff, 0], [0.5, 0xffffff, 0.85], [0.58, 0xffffff, 0], [1, 0xffffff, 0]]));
    this.shine.anchor.set(0.5);
    this.shine.height = size * 1.6;
    this.shine.width = size * 2.2;
    this.shine.skew.x = -0.35;
    this.shine.blendMode = 'add';
    this.shineMask = new Text({ text, style: { ...base, fill: 0xffffff } });
    this.shineMask.anchor.set(0.5);
    this.shine.mask = this.shineMask;
    this.shine.visible = shine;
    this.view.addChild(this.shineMask, this.shine);
    this.shine.x = -2000;
  }

  /** Sweep the shine across the letters every `every` seconds. */
  sweep(every: number) {
    if (!this.shine.visible) return null;
    const w = this.face.width;
    return gsap.fromTo(this.shine, { x: -w / 2 - this.shine.width }, { x: w / 2 + this.shine.width, duration: 0.7, ease: 'power1.inOut', repeat: -1, repeatDelay: every });
  }

  get width() {
    return this.face.width;
  }
}
