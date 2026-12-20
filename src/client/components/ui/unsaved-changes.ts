import { useEffect, useLayoutEffect, useRef } from 'react';

type Guard = { dirty: boolean | (() => boolean); busy: boolean; index: number | undefined };
const guards = new Set<Guard>();
const isDirty = (guard: Guard) => typeof guard.dirty === 'function' ? guard.dirty() : guard.dirty;
const prompt = '有尚未儲存的內容、排序或選圖，確定放棄並離開？';

// One decision for the whole page, including nested dialogs and independent saves.
export function confirmUnsavedNavigation() {
  if ([...guards].some(guard => guard.busy)) return false;
  return ![...guards].some(guard => isDirty(guard)) || window.confirm(prompt);
}

const unload = (event: BeforeUnloadEvent) => {
  if (![...guards].some(guard => isDirty(guard) || guard.busy)) return;
  event.preventDefault(); event.returnValue = '';
};
const click = (event: MouseEvent) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download') || anchor.target && anchor.target !== '_self') return;
  const next = new URL(anchor.href);
  // External documents use beforeunload; same-document section links retain drafts.
  if (next.origin !== location.origin || next.pathname === location.pathname && next.search === location.search) return;
  if (!confirmUnsavedNavigation()) { event.preventDefault(); event.stopImmediatePropagation(); }
};
const pop = (event: PopStateEvent) => {
  const next: unknown = event.state?.idx;
  const active = [...guards].find(guard => isDirty(guard) || guard.busy);
  if (!active || typeof next !== 'number' || active.index === undefined || active.index === next) return;
  if (!confirmUnsavedNavigation()) {
    event.stopImmediatePropagation(); window.history.go(active.index - next);
  }
};
// Registered before BrowserRouter subscribes, so rejected POPs cannot unmount drafts.
window.addEventListener('popstate', pop, true);
window.addEventListener('beforeunload', unload);
document.addEventListener('click', click, true);
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('popstate', pop, true);
  window.removeEventListener('beforeunload', unload);
  document.removeEventListener('click', click, true);
});

export function useUnsavedChanges(dirty: boolean | (() => boolean), busy = false) {
  const guard = useRef<Guard>({ dirty, busy, index: undefined });
  useLayoutEffect(() => {
    const index: unknown = window.history.state?.idx;
    Object.assign(guard.current, { dirty, busy, index: typeof index === 'number' ? index : undefined });
  });
  useEffect(() => {
    const entry = guard.current;
    guards.add(entry);
    return () => { guards.delete(entry); };
  }, []);
}
