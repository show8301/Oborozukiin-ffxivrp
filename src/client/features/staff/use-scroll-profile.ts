import { useContext, useLayoutEffect, useRef, useState } from 'react';
import type { Profile } from './public-pages';
import { PublicPageReadyContext } from '../../components/ui/public-page-ready';

// Only the paper window moves. Its stage reserves the existing layout until
// the new profile has opened, then settles to the new content's natural height.
export function useScrollProfile(person: Profile) {
  const ready = useContext(PublicPageReadyContext);
  const entered = useRef(false);
  const [displayed, setDisplayed] = useState(person);
  const [settled, setSettled] = useState(person);
  const [switching, setSwitching] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const windowRef = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const desired = useRef(person);
  const shown = useRef(person);
  const sequence = useRef(0);
  const animations = useRef<Animation[]>([]);
  const committed = useRef<(() => void) | undefined>(undefined);
  const mounted = useRef(false);

  useLayoutEffect(() => {
    shown.current = displayed;
    committed.current?.();
    committed.current = undefined;
  }, [displayed]);

  useLayoutEffect(() => {
    mounted.current = true;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reset = () => {
      sequence.current++;
      animations.current.forEach(animation => animation.cancel());
      animations.current = [];
      committed.current?.();
      committed.current = undefined;
      stage.current?.removeAttribute('style');
      windowRef.current?.removeAttribute('style');
      stage.current?.removeAttribute('data-switching');
      stage.current?.removeAttribute('data-opening');
    };
    const preference = () => {
      if (!media.matches) return;
      entered.current = true;
      reset();
      setDisplayed(desired.current);
      setSettled(desired.current);
      setSwitching(false);
    };
    media.addEventListener('change', preference);
    // Changing viewport mid-roll must not leave a stale pixel height behind.
    const resize = () => { reset(); setDisplayed(desired.current); setSettled(desired.current); setSwitching(false); };
    window.addEventListener('resize', resize);
    return () => {
      mounted.current = false;
      reset();
      media.removeEventListener('change', preference);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useLayoutEffect(() => {
    desired.current = person;
    const outer = stage.current, viewport = windowRef.current, sheet = paper.current;
    if (!outer || !viewport || !sheet) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const supportsAnimation = typeof viewport.animate === 'function';
    const entrance = !entered.current;
    if (entrance && !reduced && supportsAnimation) {
      // Reserve the complete reading area before paint. Only the paper window
      // opens after the loading cover has left; the roster/album never jump.
      outer.dataset.opening = ready ? 'opening' : 'waiting';
      setSwitching(true);
      if (!ready) {
        // Leave full geometry beneath the opaque cover so the existing lazy
        // portrait can load and contribute its natural aspect ratio.
        setDisplayed(person); setSettled(person);
        return;
      }
      outer.style.height = `${sheet.getBoundingClientRect().height}px`;
      viewport.style.height = '58px';
      outer.dataset.switching = 'true';
    }
    entered.current = true;
    if (!entrance && shown.current.id === person.id && !outer.hasAttribute('data-switching')) {
      setDisplayed(person); setSettled(person);
      return;
    }
    const ticket = ++sequence.current;
    // Capture the current visual size before cancelling an interrupted roll.
    const reservedHeight = outer.getBoundingClientRect().height;
    const currentHeight = viewport.getBoundingClientRect().height;
    animations.current.forEach(animation => animation.cancel());
    animations.current = [];
    committed.current?.();
    committed.current = undefined;
    if (reduced || !supportsAnimation) {
      outer.removeAttribute('style'); viewport.removeAttribute('style');
      outer.removeAttribute('data-switching');
      outer.removeAttribute('data-opening');
      setDisplayed(person); setSettled(person); setSwitching(false);
      return;
    }
    outer.style.height = `${reservedHeight}px`;
    viewport.style.height = `${currentHeight}px`;
    outer.dataset.switching = 'true';
    setSwitching(true);
    const live = () => mounted.current && sequence.current === ticket;
    const animateHeight = async (element: HTMLElement, from: number, to: number, duration: number) => {
      element.style.height = `${to}px`;
      const animation = element.animate([{height:`${from}px`}, {height:`${to}px`}], {
        duration, easing:'cubic-bezier(.4,0,.2,1)', fill:'none',
      });
      animations.current.push(animation);
      try { await animation.finished; } catch { /* Superseded selection or unmount. */ }
    };
    void (async () => {
      if (!entrance) await animateHeight(viewport, currentHeight, 58, 450);
      if (!live()) return;
      if (shown.current !== desired.current) {
        await new Promise<void>(resolve => { committed.current = resolve; setDisplayed(desired.current); });
      }
      if (!live()) return;
      const naturalHeight = sheet.getBoundingClientRect().height;
      const openedHeight = Math.min(reservedHeight, naturalHeight);
      await animateHeight(viewport, 58, openedHeight, 570);
      if (!live()) return;
      // Only now may the album below move; the roster remains top-aligned.
      const finalHeight = sheet.getBoundingClientRect().height;
      await Promise.all([
        animateHeight(outer, reservedHeight, finalHeight, 180),
        animateHeight(viewport, openedHeight, finalHeight, 180),
      ]);
      if (!live()) return;
      outer.removeAttribute('style'); viewport.removeAttribute('style');
      outer.removeAttribute('data-switching');
      outer.removeAttribute('data-opening');
      animations.current = [];
      setSettled(desired.current);
      setSwitching(false);
    })();
  }, [person, ready]);

  return { displayed, settled, switching, stage, windowRef, paper };
}
