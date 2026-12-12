import { gsap } from 'gsap';
import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Motion for the few moments that deserve it: arriving on a page, the live show
 * and numbers that land. Everything respects reduced motion (a short fade only).
 */

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const EASE = 'power3.out';

/** Cards rise into place, one after another, when a page opens. */
export function usePageEnter(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>(
      ':scope > * > .panel, :scope > * > .card-panel, :scope > * > .hero, :scope > * > section, :scope > .panel, :scope > * > .grid > .panel, :scope > * > * > .panel, .talent-card, .seg-panel',
    )).filter((el) => !el.closest('dialog')).slice(0, 14);
    if (!items.length) return;
    const ctx = gsap.context(() => {
      if (reducedMotion()) gsap.from(items, { opacity: 0, duration: 0.2, clearProps: 'opacity' });
      else gsap.from(items, { opacity: 0, y: 14, duration: 0.45, ease: EASE, stagger: 0.035, clearProps: 'opacity,transform' });
    }, root);
    return () => ctx.revert();
    // Only when the page changes, not on every refresh of the world.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** A number that counts up to its value when it first shows (or when `replay` changes). */
export function useCountUp<T extends HTMLElement>(value: number, replay: unknown = value, decimals = 0) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fmt = (n: number) => n.toFixed(decimals);
    if (reducedMotion()) { el.textContent = fmt(value); return; }
    const obj = { n: 0 };
    const t = gsap.to(obj, { n: value, duration: 0.9, ease: 'power2.out', onUpdate: () => { el.textContent = fmt(obj.n); } });
    return () => { t.kill(); el.textContent = fmt(value); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay]);
  return ref;
}

/** The live show: the two sides walk in from their corners, VS lands between them. */
export function useVersusEntrance(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const sides = Array.from(root.querySelectorAll<HTMLElement>('.live-side'));
    const vs = root.querySelectorAll<HTMLElement>('.ss-vs');
    const label = root.querySelectorAll<HTMLElement>('.live-label');
    const ctx = gsap.context(() => {
      if (reducedMotion()) { gsap.from([...label, ...sides, ...vs], { opacity: 0, duration: 0.2, clearProps: 'opacity' }); return; }
      const tl = gsap.timeline({ defaults: { ease: EASE } });
      tl.from(label, { opacity: 0, y: -8, duration: 0.3, clearProps: 'opacity,transform' });
      sides.forEach((s, i) => {
        const from = sides.length === 1 ? 0 : i < sides.length / 2 ? -70 : 70;
        tl.from(s, { opacity: 0, x: from, duration: 0.55, clearProps: 'opacity,transform' }, 0.1 + i * 0.06);
      });
      if (vs.length) tl.from(vs, { opacity: 0, scale: 0.4, duration: 0.45, ease: 'back.out(2.2)', clearProps: 'opacity,transform' }, 0.35);
    }, root);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** The winner's corner gets a short lift when the result comes in. */
export function celebrate(el: Element | null) {
  if (!el || reducedMotion()) return;
  gsap.fromTo(el, { scale: 1 }, { scale: 1.05, duration: 0.18, ease: 'power2.out', yoyo: true, repeat: 1, clearProps: 'transform' });
}
