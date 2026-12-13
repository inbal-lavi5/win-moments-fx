import gsap from 'gsap';
import type { Container } from 'pixi.js';

/** Kill every tween on a display tree, then destroy it (no tween may touch a destroyed object). */
export function destroyDeep(c: Container) {
  const walk = (n: Container) => {
    gsap.killTweensOf(n);
    gsap.killTweensOf(n.scale);
    n.children.forEach(walk);
  };
  walk(c);
  if (!c.destroyed) c.destroy({ children: true });
}
