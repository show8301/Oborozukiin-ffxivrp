import { useLayoutEffect, type RefObject } from 'react';

// Readable by default. Only the local about layout uses replayable groups.
export function useBookletMotion(content: RefObject<HTMLDivElement | null>, enabled: boolean, reduced: boolean) {
  useLayoutEffect(() => {
    const root = content.current?.querySelector<HTMLElement>('.about-booklet');
    if (!root || !enabled || reduced || !window.IntersectionObserver) return;
    const groups = root.querySelectorAll<HTMLElement>('.booklet-section > h2,.about-story-copy,.story-row > img,.about-prose > p,.about-guideline,.about-prose > .text-link');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        if (element.contains(document.activeElement)) continue;
        element.classList.toggle('is-booklet-exiting', !entry.isIntersecting);
        element.classList.toggle('is-booklet-hidden', !entry.isIntersecting);
      }
    }, { rootMargin:'-10% 0px -10% 0px', threshold:0 });
    groups.forEach(element => { element.classList.add('booklet-reveal'); observer.observe(element); });
    const focus = (event: FocusEvent) => {
      if (event.target instanceof Element) event.target.closest('.booklet-reveal')?.classList.remove('is-booklet-hidden','is-booklet-exiting');
    };
    root.addEventListener('focusin', focus);
    return () => {
      observer.disconnect(); root.removeEventListener('focusin', focus);
      groups.forEach(element => element.classList.remove('booklet-reveal','is-booklet-hidden','is-booklet-exiting'));
    };
  }, [content, enabled, reduced]);
}
