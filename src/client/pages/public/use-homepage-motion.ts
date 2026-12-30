import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

const ease = 'cubic-bezier(.4,0,.6,1)';
const full = 'inset(0% 0% 0% 0%)';

/** Reversible visits, not scroll locking: scene geometry always stays natural.
 * Only decorative transforms/masks animate; focus and unavailable APIs bypass. */
export function useHomepageMotion(content: RefObject<HTMLDivElement | null>, enabled: boolean, reduced: boolean) {
  useLayoutEffect(() => {
    const root = content.current?.querySelector<HTMLElement>('.home-renewal');
    if (!root || !enabled || reduced || !window.IntersectionObserver || !window.ResizeObserver || !HTMLElement.prototype.animate) return;
    const scenes = [...root.querySelectorAll<HTMLElement>('[data-home-scene]')];
    const animations = new Map<HTMLElement, Set<Animation>>();
    const visible = new Set<HTMLElement>();
    const compact = window.matchMedia('(max-width:767px)');
    let disposed = false;
    const parts = (scene: HTMLElement) => [...scene.querySelectorAll<HTMLElement>('[data-home-part]')];
    const stop = (scene: HTMLElement) => {
      animations.get(scene)?.forEach(animation => animation.cancel());
      animations.delete(scene);
      scene.querySelectorAll('.home2-brush-layer').forEach(layer => layer.remove());
    };
    const play = (scene: HTMLElement, element: HTMLElement | null, frames: Keyframe[], duration = 500, delay = 0) => {
      if (!element) return;
      const animation = element.animate(frames, { duration, delay, easing: ease, fill: 'both' });
      const group = animations.get(scene) ?? new Set<Animation>();
      group.add(animation); animations.set(scene, group);
      return animation;
    };
    const show = (scene: HTMLElement) => {
      stop(scene);
      scene.classList.add('is-home-focused');
    };
    // Keep each line as native selectable text. A transient, aria-hidden stroke
    // layer uses the actual line rects; no duplicate copy or character wrappers.
    const brush = (scene: HTMLElement, part: HTMLElement | null, delay: number) => {
      const ink = part?.querySelector<HTMLElement>('[data-home-ink]');
      if (!part || !ink) return;
      play(scene, part, [{ opacity: 1 }, { opacity: 1 }], 1);
      const bounds = part.getBoundingClientRect();
      const lines: { left: number; top: number; right: number; bottom: number }[] = [];
      const walker = document.createTreeWalker(ink, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.textContent?.trim()) {
          const range = document.createRange(); range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            if (!rect.width || !rect.height) continue;
            const row = lines.find(line => Math.abs(line.top - rect.top) < 3);
            if (row) { row.left = Math.min(row.left, rect.left); row.right = Math.max(row.right, rect.right); row.bottom = Math.max(row.bottom, rect.bottom); }
            else lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
          }
        }
        node = walker.nextNode();
      }
      const layer = document.createElement('span'); layer.className = 'home2-brush-layer'; layer.setAttribute('aria-hidden', 'true');
      for (const line of lines) {
        const stroke = document.createElement('span'); stroke.className = 'home2-brush-stroke';
        Object.assign(stroke.style, { left: `${line.left - bounds.left - 9}px`, top: `${line.top - bounds.top - 5}px`, width: `${line.right - line.left + 18}px`, height: `${line.bottom - line.top + 10}px` });
        layer.append(stroke);
        play(scene, stroke, [{ clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: full }], 320, delay);
      }
      part.append(layer);
      play(scene, layer, [{ opacity: .95 }, { opacity: 0 }], 180, delay + 320);
      play(scene, ink, [{ opacity: 0 }, { opacity: 1 }], 180, delay + 320);
    };
    // A click leaves focus on the portrait after scrolling away. Only visible
    // keyboard focus needs to bypass the roster reveal on a return visit.
    const keepFocus = (scene: HTMLElement) =>
      scene.contains(document.activeElement) &&
      (scene.dataset.homeScene !== 'staff' || document.activeElement?.matches(':focus-visible'));
    const enter = (scene: HTMLElement) => {
      stop(scene);
      if (keepFocus(scene)) { show(scene); return; }
      scene.classList.remove('is-home-focused');
      scene.dataset.homeVisit = String(Number(scene.dataset.homeVisit ?? 0) + 1);
      const part = (name: string) => scene.querySelector<HTMLElement>(`[data-home-part="${name}"]`);
      const slide = (name: string, x: number, delay = 0) => play(scene, part(name), [{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'translateX(0)' }], 500, delay);
      const titleInPlace = (element: HTMLElement | null, duration: number, hold = false) => {
        // The heading belongs to its reading column, never to the viewport
        // center. Clipping reveals the text without crossing another scene.
        const hidden = { opacity: 0, clipPath: 'inset(0% 100% 0% 0%)' };
        const revealed = { opacity: 1, clipPath: full };
        play(scene, element, hold ? [hidden, { ...revealed, offset: .4 }, revealed] : [hidden, revealed], duration);
      };
      switch (scene.dataset.homeScene) {
        case 'hero':
          slide('hero-copy', -44, 40);
          play(scene, part('hero-image'), [{ opacity: .86, clipPath: 'inset(0% 0% 0% 100%)' }, { opacity: compact.matches ? .77 : .86, clipPath: full }], 650);
          break;
        case 'about':
          titleInPlace(part('about-title'), 520);
          play(scene, part('about-body'), [{ opacity: 1, clipPath: 'inset(0% 0% 100% 0%)' }, { opacity: 1, clipPath: full }], 380, 520);
          play(scene, part('about-image'), [{ opacity: 1, clipPath: 'polygon(0% 0%,0% 0%,0% 0%)' }, { opacity: 1, clipPath: 'polygon(0% 0%,200% 0%,0% 200%)' }], 380, 520);
          break;
        case 'news':
          brush(scene, part('news-title'), 0); brush(scene, part('news-body'), 500);
          break;
        case 'staff': {
          const distance = compact.matches ? 44 : 88;
          const picker = part('staff-list');
          const frameTime = compact.matches ? 200 : 260;
          const rollTime = compact.matches ? 550 : 780;
          const first = picker ? frameTime + rollTime : compact.matches ? 480 : 620;
          const fromSide = (name: string, x: number, delay: number, duration: number) =>
            play(scene, part(name), [
              { opacity: 0, transform: `translateX(${x}px)` },
              { opacity: 1, transform: 'translateX(0)' },
            ], duration, delay);
          fromSide('staff-title', -distance, 0, first);
          // Fade the stationary frame in first, then move only its contents.
          // Include the existing scroll offset so a late selection starts offscreen too.
          play(scene, picker, [{ opacity: 0 }, { opacity: 1 }], frameTime);
          const rail = picker?.querySelector<HTMLElement>('.duty-rail');
          const track = rail?.querySelector<HTMLElement>('.duty-track');
          if (rail && track) {
            play(scene, track, [
              { transform: `translateX(${rail.clientWidth + rail.scrollLeft}px)` },
              { transform: 'none' },
            ], rollTime, frameTime);
          }
          fromSide('staff-image', -distance, first, first + 100);
          fromSide('staff-body', distance, first, first + 100);
          fromSide('staff-link', distance, first, first + 100);
          break;
        }
        case 'footer':
          play(scene, part('footer-body'), [{ opacity: 0, transform: 'translateY(48px)' }, { opacity: 1, transform: 'translateY(0)' }], 420);
      }
    };
    const exit = (scene: HTMLElement) => {
      if (keepFocus(scene)) { show(scene); return; }
      // Sample the displayed frame before cancellation to avoid jumps on a
      // quick reversal. Masks then clear when the scene starts its next visit.
      const current = parts(scene).map(element => ({ element, opacity: getComputedStyle(element).opacity, transform: getComputedStyle(element).transform, clipPath:getComputedStyle(element).clipPath }));
      stop(scene); scene.classList.remove('is-home-focused');
      for (const { element, opacity, transform, clipPath } of current) {
        const name = element.dataset.homePart ?? '';
        if (scene.dataset.homeScene === 'staff') {
          const image = name === 'staff-image';
          const delay = name === 'staff-title' ? 120 : name === 'staff-list' ? 60 : 0;
          play(scene, element, [
            { opacity, transform, clipPath },
            { opacity:0, transform:image?'none':'translateY(-36px)', clipPath:image?'inset(0% 50% 0% 50%)':full },
          ], 400, delay);
        }
        else if (name === 'hero-image') play(scene, element, [{ opacity, clipPath: full }, { opacity: 0, clipPath: 'inset(0% 0% 0% 100%)' }], 300);
        else {
          const left = name.endsWith('image') || name === 'hero-copy' || name === 'news-title';
          const end = name === 'footer-body' ? 'translateY(64px)' : `translateX(${left ? -44 : 44}px)`;
          play(scene, element, [{ opacity, transform }, { opacity: 0, transform: end }], 300);
        }
      }
    };
    root.classList.add('home-motion-ready');
    // Trigger only when enough of a scene is available to read. The adaptive
    // threshold still works for a biography taller than the entire viewport.
    const observers = new Map<HTMLElement, IntersectionObserver>();
    const observeScene = (scene: HTMLElement) => {
      observers.get(scene)?.disconnect();
      const footer = scene.dataset.homeScene === 'footer';
      const threshold = footer ? .1 : Math.min(.35, innerHeight * .28 / Math.max(1, scene.getBoundingClientRect().height));
      // Start the farewell while the last part of the roster is still visible.
      const exitAt = scene.dataset.homeScene === 'staff' ? threshold * .8 : 0;
      const observer = new IntersectionObserver(entries => {
        if (disposed) return;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= threshold - .001 && !visible.has(scene)) { visible.add(scene); enter(scene); }
          else if ((!entry.isIntersecting || entry.intersectionRatio < exitAt) && visible.has(scene)) { visible.delete(scene); exit(scene); }
        }
      }, { rootMargin: footer ? '0px' : '0px 0px -8% 0px', threshold: exitAt ? [0, exitAt, threshold] : [0, threshold] });
      observer.observe(scene); observers.set(scene, observer);
    };
    scenes.forEach(observeScene);
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      const scene = event.target.closest<HTMLElement>('[data-home-scene]');
      if (scene) show(scene);
    };
    const resize = () => { for (const scene of visible) show(scene); scenes.forEach(observeScene); };
    // A lazy portrait can be much taller than its initial empty slot. Rebuild
    // that scene's ratio so long/tall content can never become unrevealable.
    const dimensions = new Map(scenes.map(scene => [scene, { width: scene.offsetWidth, height: scene.offsetHeight }]));
    const sizes = new ResizeObserver(entries => {
      for (const entry of entries) {
        const scene = entry.target as HTMLElement;
        const before = dimensions.get(scene), next = { width: scene.offsetWidth, height: scene.offsetHeight };
        if (before?.width === next.width && before.height === next.height) continue;
        dimensions.set(scene, next);
        if (visible.has(scene)) show(scene);
        observeScene(scene);
      }
    });
    scenes.forEach(scene => sizes.observe(scene));
    // Font metrics can change line wrapping without a viewport resize. Finish
    // the visible scene rather than leaving stale brush lines over new text.
    void document.fonts.ready.then(() => { if (!disposed) resize(); });
    root.addEventListener('focusin', focus);
    window.addEventListener('resize', resize, { passive: true });
    return () => {
      disposed = true; sizes.disconnect(); observers.forEach(observer => observer.disconnect()); root.removeEventListener('focusin', focus); window.removeEventListener('resize', resize);
      scenes.forEach(scene => { stop(scene); scene.classList.remove('is-home-focused'); delete scene.dataset.homeVisit; });
      root.classList.remove('home-motion-ready');
    };
  }, [content, enabled, reduced]);
}
