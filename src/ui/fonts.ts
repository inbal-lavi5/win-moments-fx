import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/russo-one/latin-400.css';
import '@fontsource/cinzel/latin-900.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import type { Theme } from '../config/themes';

/** Wait for the display fonts, so Pixi never bakes a fallback font into a text texture. */
export async function loadFonts(themes: Theme[]) {
  const wanted = new Set<string>(['400 32px "Lilita One"', '600 32px "Fredoka"', '500 32px "Fredoka"']);
  for (const t of themes) wanted.add(`${t.fonts.displayWeight} 32px "${t.fonts.display}"`);
  try {
    await Promise.race([
      Promise.all([...wanted].map((f) => document.fonts.load(f, 'WIN 0123456789'))),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch {
    // fall back to system fonts
  }
}
