// Dev-only page (npm run dev, then /tools/sheet.html): every procedural symbol of every theme.
import { Application, Graphics, Sprite } from 'pixi.js';
import { THEMES } from '../src/config/themes';
import { loadFonts } from '../src/ui/fonts';
import { buildSymbolTextures } from '../src/view/textures';

const app = new Application();
await app.init({ width: 1500, height: 560, background: 0x222233, antialias: true });
document.body.appendChild(app.canvas);
await loadFonts(THEMES);
let y = 0;
for (const t of THEMES) {
  const bg = new Graphics().rect(0, y, 1500, 180).fill(t.frame.inner[1]);
  app.stage.addChild(bg);
  const tex = await buildSymbolTextures(app.renderer, t);
  Object.values(tex).forEach((tx, i) => {
    const s = new Sprite(tx);
    s.position.set(10 + i * 148, y + 20);
    app.stage.addChild(s);
  });
  y += 185;
}
(window as unknown as { ready: boolean }).ready = true;
