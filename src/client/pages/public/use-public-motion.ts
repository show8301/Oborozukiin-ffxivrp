import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

// Prepare reading groups before paint, while the loading cover is still opaque.
// Animate reading groups once. Large passages and lists are observed in smaller
// pieces, so a tall section never has to fit inside the viewport to be revealed.
const readingGroups = [
  '.home-story > div', '.home-story > img', '.home-announcements', '.home-staff',
  '.about-content > section > h2', '.about-story-copy > p', '.story-row > img',
  '.about-prose > p', '.about-guideline', '.about-prose > .text-link',
  '.category-links', '.menu-content > section > .section-heading', '.menu-item', '.minimum-spend',
  '.ranking-intro', '.ranking-featured', '.ranking-list > li', '.album-print',
  '.staff-scroll-stage', '.desktop-roster',
].join(',');
const lightSurfaces = [
  '.home-story', '.home-announcements', '.home-staff',
  '.about-content > section', '.menu-content > section', '.ranking-content > section',
].join(',');

export function usePublicMotion(content: RefObject<HTMLDivElement | null>, enabled: boolean, reduced: boolean) {
  useLayoutEffect(() => {
    const root = content.current;
    if (!root || !enabled || reduced || !window.IntersectionObserver) return;
    const reading = new Set<HTMLElement>(), surfaces = new Set<HTMLElement>();
    const entrance = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        entrance.unobserve(entry.target);
      }
    }, { rootMargin:'0px 0px -12% 0px', threshold:0 });
    const light = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle('is-in-view', entry.isIntersecting);
    }, { rootMargin:'0px 0px -12% 0px', threshold:0 });
    const observe = (element: HTMLElement) => {
      if (element.matches(readingGroups) && !reading.has(element)) {
        reading.add(element); element.classList.add('public-reveal'); entrance.observe(element);
      }
      if (element.matches(lightSurfaces) && !surfaces.has(element)) {
        surfaces.add(element); element.classList.add('public-light-surface'); light.observe(element);
      }
    };
    const discover = (node: HTMLElement) => {
      observe(node);
      node.querySelectorAll<HTMLElement>(`${readingGroups},${lightSurfaces}`).forEach(observe);
    };
    discover(root);
    // Menu, ranking and album groups can arrive later through their existing API.
    const mutations = new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (node instanceof HTMLElement) discover(node);
      }
      for (const element of reading) if (!root.contains(element)) {
        entrance.unobserve(element); reading.delete(element);
      }
      for (const element of surfaces) if (!root.contains(element)) {
        light.unobserve(element); surfaces.delete(element);
      }
    });
    mutations.observe(root, { childList:true, subtree:true });
    const revealFocus = (target: Element) => {
      let group = target.closest<HTMLElement>('.public-reveal');
      while (group && root.contains(group)) {
        group.classList.add('is-revealed', 'is-focus-revealed');
        entrance.unobserve(group);
        group = group.parentElement?.closest<HTMLElement>('.public-reveal') ?? null;
      }
    };
    const focus = (event: FocusEvent) => { if (event.target instanceof Element) revealFocus(event.target); };
    if (document.activeElement instanceof Element) revealFocus(document.activeElement);
    root.addEventListener('focusin', focus);
    return () => {
      entrance.disconnect(); light.disconnect(); mutations.disconnect(); root.removeEventListener('focusin', focus);
      reading.forEach(element => element.classList.remove('public-reveal', 'is-revealed', 'is-focus-revealed'));
      surfaces.forEach(element => element.classList.remove('public-light-surface', 'is-in-view'));
    };
  }, [content, enabled, reduced]);
}
