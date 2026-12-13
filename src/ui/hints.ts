/**
 * Slider hints: a tiny line icon in front of every slider name, and a plain-language
 * explanation (Hebrew) shown in a hint box at the bottom of the panel when you
 * hover or touch a control. Icons are 16x16 SVG strokes, drawn here by hand.
 */
import type { Controller } from 'lil-gui';

const I = {
  clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
  waves: '<path d="M2 6c2-2 4 2 6 0s4 2 6 0M2 10c2-2 4 2 6 0s4 2 6 0"/>',
  speaker: '<path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z"/><path d="M11 5.5c1.2 1.4 1.2 3.6 0 5M13 3.5c2.3 2.5 2.3 6.5 0 9"/>',
  spin: '<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M12 1.8v2.8H9.2"/>',
  stairs: '<path d="M2 14V11h3V8h3V5h3V2h3"/>',
  bounce: '<path d="M2 3v8c0 2 1.5 3 3 3s2-2 3-2 1.5 2 3 2 3-1 3-3"/><circle cx="12.5" cy="3.5" r="1.5"/>',
  stop: '<rect x="3" y="3" width="10" height="10" rx="2"/><path d="M6 8h4"/>',
  blur: '<path d="M3 4h7M1 8h11M3 12h7"/><circle cx="13" cy="8" r="2"/>',
  hourglass: '<path d="M4 2h8M4 14h8M5 2c0 4 6 4 6 6s-6 2-6 6M11 2c0 4-6 4-6 6s6 2 6 6"/>',
  glow: '<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>',
  line: '<path d="M2 12 6 6l3 3 5-6" stroke-width="2.6"/>',
  lineGlow: '<path d="M2 12 6 6l3 3 5-6" stroke-width="1.4"/><path d="M2 12 6 6l3 3 5-6" stroke-width="5" opacity=".3"/>',
  spark: '<path d="M2 12 6 6l3 3 5-6" opacity=".4"/><path d="M12 1.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  frame: '<rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><rect x="5.5" y="5.5" width="5" height="5" rx="1" opacity=".5"/>',
  dim: '<rect x="1.5" y="4" width="4" height="8" rx="1" opacity=".35"/><rect x="6" y="3" width="4" height="10" rx="1"/><rect x="10.5" y="4" width="4" height="8" rx="1" opacity=".35"/>',
  pulse: '<rect x="5" y="5" width="6" height="6" rx="1"/><rect x="2" y="2" width="12" height="12" rx="2" stroke-dasharray="2 2"/>',
  squash: '<ellipse cx="8" cy="10" rx="6" ry="3"/><path d="M8 1.5v3M6.5 3.5 8 5l1.5-1.5"/>',
  heart: '<path d="M1.5 8h3l1.5-4 2.5 8 1.5-4h4.5"/>',
  bolt: '<path d="M9.5 1.5 3.5 9h4l-1 5.5 6-7.5h-4z"/>',
  boltTime: '<path d="M7.5 1.5 2.5 8h3.5l-1 5 5-6.5H6.5z"/><circle cx="12.5" cy="11.5" r="2.5"/>',
  shake: '<path d="M1.5 8l2-3 2 6 2-6 2 6 2-6 2 3"/>',
  shakeTime: '<path d="M1.5 8l1.5-2 1.5 4 1.5-4 1.5 4L9 8"/><circle cx="12.5" cy="11.5" r="2.5"/>',
  rings: '<circle cx="8" cy="8" r="1.5"/><circle cx="8" cy="8" r="4"/><circle cx="8" cy="8" r="6.5" opacity=".5"/>',
  dots: '<circle cx="4" cy="4" r="1"/><circle cx="11" cy="3" r="1"/><circle cx="7" cy="8" r="1"/><circle cx="3" cy="12" r="1"/><circle cx="12" cy="11" r="1"/>',
  speed: '<circle cx="4" cy="8" r="2"/><path d="M7.5 8h7M12 5.5 14.5 8 12 10.5"/>',
  gravity: '<circle cx="8" cy="3.5" r="2"/><path d="M8 7v7M5.5 11.5 8 14l2.5-2.5"/>',
  trophy: '<path d="M5 2h6v4a3 3 0 0 1-6 0zM5 3.5H2.5c0 2 1 3 2.6 3M11 3.5h2.5c0 2-1 3-2.6 3M8 9v3M5.5 14h5"/>',
  crown: '<path d="M2 12 1.5 5l3.5 3 3-5 3 5 3.5-3-.5 7z"/><path d="M2 14h12"/>',
  rays: '<circle cx="8" cy="8" r="1.5"/><path d="M8 1v4M8 11v4M1 8h4M11 8h4M3 3l2.8 2.8M10.2 10.2 13 13M3 13l2.8-2.8M10.2 5.8 13 3"/>',
  rotate: '<path d="M8 1.5v4M8 10.5v4M1.5 8h4M10.5 8h4" opacity=".5"/><path d="M12.5 3.5a6.3 6.3 0 0 0-9 0"/><path d="M12.8 1.5v2.3h-2.3"/>',
  shine: '<rect x="1.5" y="4" width="13" height="8" rx="2"/><path d="M6 4 3.5 12M9.5 4 7 12" opacity=".6"/>',
  theme: '<path d="M8 1.5a6.5 6.5 0 1 0 0 13c1 0 1.3-.8.8-1.5-.6-.8-.2-2 1-2H12a2.5 2.5 0 0 0 2.5-2.5C14.5 4.4 11.6 1.5 8 1.5z"/><circle cx="5" cy="7" r=".9"/><circle cx="8" cy="4.5" r=".9"/><circle cx="11" cy="6.5" r=".9"/>',
};

type IconId = keyof typeof I;

/** Each control: its icon and what it does, in plain words. */
export const HINTS: Record<string, { icon: IconId; he: string }> = {
  theme: { icon: 'theme', he: 'מחליף את כל העולם בבת אחת: סמלים, צבעים, רקע, חלקיקים וסאונד.' },
  timeScale: { icon: 'clock', he: 'מהירות כל האנימציות. מתחת ל־1 זה הילוך איטי, טוב כדי לראות כל פרט.' },
  ambient: { icon: 'waves', he: 'כמה הרקע חי כשלא קורה כלום: אבק נוצץ, נשימה של הלוגו וזוהר.' },
  volume: { icon: 'speaker', he: 'עוצמת הסאונד והמוזיקה. 0 משתיק הכול.' },
  spinDuration: { icon: 'spin', he: 'כמה שניות הגלגלים מסתובבים לפני שהם עוצרים.' },
  reelStagger: { icon: 'stairs', he: 'ההפרש בין עצירת גלגל לגלגל. ככה הם נוחתים אחד אחרי השני ולא ביחד.' },
  stopOvershoot: { icon: 'bounce', he: 'כמה הגלגל "קופץ" מעבר לנקודת העצירה וחוזר, כמו קפיץ.' },
  stopDuration: { icon: 'stop', he: 'כמה זמן לוקחת הנחיתה עצמה. קצר זה חד, ארוך זה רך.' },
  spinBlur: { icon: 'blur', he: 'טשטוש תנועה בזמן הסיבוב, כמו במצלמה. 0 בלי טשטוש.' },
  anticipationExtra: { icon: 'hourglass', he: 'כשחסר סמל אחד לזכייה גדולה, הגלגל האחרון ממשיך להסתובב עוד כמה שניות כדי לבנות מתח.' },
  anticipationGlow: { icon: 'glow', he: 'עוצמת ההילה סביב הגלגל האחרון ברגעי המתח.' },
  lineWidth: { icon: 'line', he: 'עובי הקו שמחבר את הסמלים הזוכים.' },
  lineGlow: { icon: 'lineGlow', he: 'כמה הקו זוהר מסביב.' },
  sparkTime: { icon: 'spark', he: 'כמה זמן לוקח לניצוץ לרוץ לאורך הקו הזוכה.' },
  winFrame: { icon: 'frame', he: 'מסגרת מאירה סביב כל סמל זוכה.' },
  dimOthers: { icon: 'dim', he: 'כמה מחשיכים את הסמלים שלא זכו, כדי שהזוכים יבלטו.' },
  symbolPulse: { icon: 'pulse', he: 'כמה גדל הסמל הזוכה כשהוא "פועם".' },
  pulseSquash: { icon: 'squash', he: 'לפני שהסמל קופץ הוא נמעך קצת, עיקרון אנימציה קלאסי. נמוך יותר זה מעיכה חזקה יותר.' },
  pulseDuration: { icon: 'heart', he: 'כמה זמן לוקחת פעימה אחת.' },
  flashAlpha: { icon: 'bolt', he: 'עוצמת ההבזק הלבן כשהכותרת נוחתת.' },
  flashDuration: { icon: 'boltTime', he: 'כמה זמן ההבזק נמשך עד שהוא דועך.' },
  shakeIntensity: { icon: 'shake', he: 'כמה חזק המסך רועד ברגע הפגיעה.' },
  shakeDuration: { icon: 'shakeTime', he: 'כמה זמן הרעידה נמשכת.' },
  shockwave: { icon: 'rings', he: 'גודל טבעת הלחץ שמתפשטת מהכותרת החוצה.' },
  particleCount: { icon: 'dots', he: 'כמה מטבעות וחלקיקים עפים בזכייה גדולה.' },
  particleSpeed: { icon: 'speed', he: 'באיזו מהירות החלקיקים נורים החוצה.' },
  particleGravity: { icon: 'gravity', he: 'כמה מהר הם נופלים חזרה למטה. 0 זה ריחוף בחלל.' },
  bigWinDuration: { icon: 'trophy', he: 'כמה שניות נמשכת חגיגת זכייה גדולה.' },
  megaWinDuration: { icon: 'crown', he: 'כמה שניות נמשכת חגיגת המגה, כולל השדרוג מזכייה גדולה למגה.' },
  rayCount: { icon: 'rays', he: 'כמה קרני אור מסתובבות מאחורי הכותרת.' },
  raySpeed: { icon: 'rotate', he: 'כמה מהר הקרניים מסתובבות.' },
  rayGlow: { icon: 'glow', he: 'כמה הקרניים בהירות וזוהרות.' },
  titleShine: { icon: 'shine', he: 'ברק שעובר על אותיות הכותרת. 0 מכבה אותו.' },
};

export function iconSvg(id: IconId) {
  return `<svg class="wm-ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[id]}</svg>`;
}

/** Add icons to every known control, and a hint box that explains the one under the finger/mouse. */
export function attachHints(root: HTMLElement, controllers: Controller[]) {
  const box = document.createElement('div');
  box.className = 'wm-hint';
  box.dir = 'rtl';
  const idle = 'רחפי או געי במחוון כדי לראות מה הוא עושה.';
  box.textContent = idle;
  root.querySelector(':scope > .lil-children')?.appendChild(box);

  for (const c of controllers) {
    const h = HINTS[c.property];
    if (!h) continue;
    c.$name.insertAdjacentHTML('afterbegin', iconSvg(h.icon));
    c.domElement.title = h.he;
    const show = () => {
      box.innerHTML = `${iconSvg(h.icon)}<span><b>${c.$name.textContent}</b><br>${h.he}</span>`;
      box.classList.add('on');
    };
    // back to the idle line as soon as nothing is hovered, so an old hint never lingers
    const hide = () => {
      box.textContent = idle;
      box.classList.remove('on');
    };
    c.domElement.addEventListener('pointerenter', show);
    c.domElement.addEventListener('pointerdown', show);
    c.domElement.addEventListener('pointerleave', hide);
  }
}
