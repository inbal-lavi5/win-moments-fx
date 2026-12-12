import { Container, Graphics, Text } from 'pixi.js';
import { displayFont, uiFont, type Theme } from '../config/themes';
import { lighten, shade, vertical } from './paint';

/** Game logo plaque above the reels, styled per theme. */
export class Logo {
  readonly view = new Container();

  setTheme(theme: Theme) {
    this.view.removeChildren().forEach((c) => c.destroy());
    const t = theme.title;
    const [mLight, mMid, mDark] = theme.frame.metal;
    const style = {
      fontFamily: displayFont(theme), fontWeight: theme.fonts.displayWeight as '400', fontSize: 44, letterSpacing: 2, padding: 16,
    };
    const outer = new Text({ text: 'WIN MOMENTS', style: { ...style, fill: t.outer, stroke: { color: t.outer, width: 12, join: 'round' }, dropShadow: { color: 0x000000, alpha: 0.6, blur: 8, distance: 4, angle: Math.PI / 2 } } });
    const face = new Text({ text: 'WIN MOMENTS', style: { ...style, fill: vertical(t.fill.map((c, i) => [i / (t.fill.length - 1), c] as [number, number])), stroke: { color: t.stroke, width: 5, join: 'round' } } });
    [outer, face].forEach((x) => x.anchor.set(0.5));
    const w = face.width + 120;
    const plate = new Graphics()
      .roundRect(-w / 2, -30, w, 60, 30).fill({ color: 0x000000, alpha: 0.35 })
      .roundRect(-w / 2 + 30, -26, w - 60, 52, 26).fill(vertical([[0, shade(theme.hud.panel, 0.2)], [1, shade(theme.hud.bar, 0.3)]]))
      .roundRect(-w / 2 + 30, -26, w - 60, 52, 26).stroke({ width: 3, fill: vertical([[0, mLight], [0.5, mMid], [1, mDark]]) });
    // little wings either side
    for (const s of [-1, 1]) {
      const x0 = s * (w / 2 - 30);
      plate.poly([x0, -14, x0 + s * 30, -4, x0 + s * 22, 0, x0 + s * 30, 4, x0, 14]).fill(vertical([[0, mLight], [1, mDark]])).stroke({ width: 1.5, color: shade(mDark, 0.4) });
    }
    const badge = new Container();
    const bg = new Graphics().roundRect(-24, -13, 48, 26, 13).fill(vertical([[0, lighten(theme.palette.highlight, 0.3)], [1, shade(theme.palette.highlight, 0.3)]])).stroke({ width: 2, color: t.stroke });
    const fx = new Text({ text: 'FX', style: { fontFamily: uiFont(theme), fontWeight: '600', fontSize: 17, fill: t.outer } });
    fx.anchor.set(0.5);
    badge.addChild(bg, fx);
    badge.position.set(face.width / 2 + 8, -22);
    badge.rotation = 0.12;
    this.view.addChild(plate, outer, face, badge);
  }
}
