import { useLayoutEffect, useRef, type RefObject } from 'react';

const SCROLL_DEGREES_PER_PIXEL = .62;
const COAST_TIME_MS = 145;

function getArcRoom(element: HTMLElement) {
  return Math.max(0, (Number.parseFloat(getComputedStyle(element).getPropertyValue('--song-arc-room')) || 0) - 2);
}

function setRowArc(row: HTMLElement, center: number, position: number, height: number, room: number) {
  const y = (center - position - height * .43) / (height * .57);
  const offset = `${(Math.sqrt(Math.max(0, 1 - y * y)) * room).toFixed(1)}px`;
  if (row.style.getPropertyValue('--song-arc') !== offset) row.style.setProperty('--song-arc', offset);
}

export function useSongScroll(root: RefObject<HTMLDivElement | null>, list: RefObject<HTMLDivElement | null>, category: string | null, search: string, rolling: boolean) {
  const discAngle = useRef(0);
  useLayoutEffect(() => {
    const element = root.current, scroll = list.current;
    if (!element || !scroll) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 768px)');
    let frame = 0;
    let lastFrame = 0;
    let previousScroll = scroll.scrollTop;
    let targetAngle = discAngle.current;
    let height = 1;
    let arcRoom = 0;
    let fadeDistance = 0;
    let rows: { element: HTMLElement; center: number }[] = [];

    // The list geometry follows scroll immediately. The paper label follows
    // the same input with a short decay, then CSS takes over its idle rotation.
    const updateList = () => {
      const position = scroll.scrollTop;
      const reduced = preference.matches;
      if (!reduced) targetAngle += (position - previousScroll) * SCROLL_DEGREES_PER_PIXEL;
      previousScroll = position;
      const remaining = Math.max(0, scroll.scrollHeight - height - position);
      const viewport = scroll.parentElement;
      viewport?.style.setProperty('--song-fade-top', `${Math.min(fadeDistance, Math.max(0, position))}px`);
      viewport?.style.setProperty('--song-fade-bottom', `${Math.min(fadeDistance, remaining)}px`);

      for (const row of rows) {
        setRowArc(row.element, row.center, position, height, wide.matches && !reduced ? arcRoom : 0);
      }
    };

    const rotate = (now: number) => {
      frame = 0;
      if (preference.matches) return;
      const elapsed = lastFrame ? Math.min(50, now - lastFrame) : 16;
      const remaining = targetAngle - discAngle.current;
      discAngle.current = Math.abs(remaining) < .1
        ? targetAngle
        : discAngle.current + remaining * (1 - Math.exp(-elapsed / COAST_TIME_MS));
      element.style.setProperty('--record-rotation', `${discAngle.current}deg`);
      if (discAngle.current !== targetAngle) {
        lastFrame = now;
        frame = requestAnimationFrame(rotate);
      } else {
        lastFrame = 0;
      }
    };

    const refresh = () => {
      updateList();
      if (!frame && !preference.matches && targetAngle !== discAngle.current) frame = requestAnimationFrame(rotate);
    };
    const onPreferenceChange = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
      targetAngle = discAngle.current;
      refresh();
    };
    const measure = () => {
      height = Math.max(1, scroll.clientHeight);
      arcRoom = getArcRoom(scroll);
      const elements = [...scroll.querySelectorAll<HTMLElement>('.song-row')];
      const rowHeight = elements[0]?.offsetHeight ?? 0;
      fadeDistance = Math.min(Math.round(rowHeight * 1.5), Math.round(height * .29));
      rows = elements.map(row => ({ element: row, center: row.offsetTop + row.offsetHeight / 2 }));
      refresh();
    };
    const observer = window.ResizeObserver ? new ResizeObserver(measure) : undefined;
    observer?.observe(scroll);
    const contents = scroll.querySelector('.song-groups');
    if (contents) observer?.observe(contents);
    let scrollFrame = 0;
    const onScroll = () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; refresh(); });
    };
    scroll.addEventListener('scroll', onScroll, { passive: true });
    preference.addEventListener('change', onPreferenceChange); wide.addEventListener('change', measure);
    measure();
    return () => {
      cancelAnimationFrame(frame); cancelAnimationFrame(scrollFrame); observer?.disconnect();
      scroll.removeEventListener('scroll', onScroll);
      preference.removeEventListener('change', onPreferenceChange); wide.removeEventListener('change', measure);
    };
  }, [root, list, category, search, rolling]);
}
