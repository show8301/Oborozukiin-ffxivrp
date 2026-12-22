import { useContext, useLayoutEffect, useState, type RefObject } from 'react';
import { PublicPageReadyContext } from '../../components/ui/public-page-ready';
import type { PublicMenu } from '../../../shared/menu';

export function useMenuReading(root: RefObject<HTMLDivElement | null>, data: PublicMenu | undefined) {
  const ready = useContext(PublicPageReadyContext);
  const [activeCategory, setActiveCategory] = useState<string>();

  // Native anchors own navigation and history. Derive the brush selection from
  // the actual reading position, including after image loads and resizing.
  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !data?.categories.length) return;
    const sections = Array.from(element.querySelectorAll<HTMLElement>('.menu-night-section'));
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = Math.min(240, window.innerHeight * .3);
      let index = 0;
      for (let i = 0; i < sections.length; i++) {
        if (sections[i]!.getBoundingClientRect().top <= line) index = i;
        else break;
      }
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll > 0 && window.scrollY >= maxScroll - 2) index = sections.length - 1;
      setActiveCategory(data.categories[index]?.id);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = window.ResizeObserver ? new ResizeObserver(schedule) : undefined;
    observer?.observe(element);
    window.addEventListener('scroll', schedule, { passive:true });
    window.addEventListener('resize', schedule);
    measure();
    return () => {
      cancelAnimationFrame(frame); observer?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [root, data]);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !ready || !window.IntersectionObserver) return;
    const groups = Array.from(element.querySelectorAll<HTMLElement>('.menu-night-section [data-menu-reveal]'));
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const group = entry.target as HTMLElement;
        if (entry.isIntersecting) {
          group.classList.remove('is-menu-exiting');
          group.classList.add('is-menu-visible');
        } else if (group.classList.contains('is-menu-visible') && !group.contains(document.activeElement)) {
          group.classList.remove('is-menu-visible');
          group.classList.add('is-menu-exiting');
        }
      }
    }, { rootMargin:'-5% 0px -5% 0px', threshold:0 });
    const stop = () => {
      observer.disconnect();
      groups.forEach(group => group.classList.remove('menu-reveal','is-menu-visible','is-menu-exiting'));
    };
    const update = () => {
      stop();
      if (preference.matches) return;
      groups.forEach(group => { group.classList.add('menu-reveal'); observer.observe(group); });
    };
    update();
    preference.addEventListener('change', update);
    return () => { preference.removeEventListener('change', update); stop(); };
  }, [root, ready, data]);

  return { ready, activeCategory: activeCategory ?? data?.categories[0]?.id };
}
