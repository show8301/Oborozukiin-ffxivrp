import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

// Register before BrowserRouter mounts: it synchronously unmounts route dialogs on POP.
// Keep the listener local to menu dialogs; inactive pages have no guards.
const navigationGuards = new Set<(event: PopStateEvent) => void>();
const guardNavigation = (event: PopStateEvent) => { for (const guard of navigationGuards) guard(event); };
window.addEventListener('popstate',guardNavigation,true);
if (import.meta.hot) import.meta.hot.dispose(() => window.removeEventListener('popstate',guardNavigation,true));

export function MenuDialog({ title,busy,close,children,hasUnsavedChanges,className,initialFocus }: { title: string; busy: boolean; close: () => void; children: ReactNode; hasUnsavedChanges?: boolean; className?:string; initialFocus?:string }) {
  const dialog = useRef<HTMLDialogElement>(null),dirty = useRef(false),titleId = useId();
  const busyRef = useRef(busy); busyRef.current = busy;
  if(hasUnsavedChanges!==undefined)dirty.current=hasUnsavedChanges;
  function requestClose() {
    if (busyRef.current) return;
    if (!dirty.current || window.confirm('有尚未儲存的內容或選圖，確定放棄並關閉？')) close();
  }
  useEffect(() => {
    const node = dialog.current!,opener = document.activeElement,overflow = document.body.style.overflow;
    node.showModal(); node.querySelector<HTMLElement>(initialFocus ?? 'input:not([type=checkbox])')?.focus();
    document.body.style.overflow = 'hidden';
    const unload = (event: BeforeUnloadEvent) => { if (dirty.current || busyRef.current) { event.preventDefault(); event.returnValue = ''; } };
    const initialIndex: unknown = window.history.state?.idx;
    const pop = (event: PopStateEvent) => {
      const nextIndex: unknown = event.state?.idx;
      if (typeof initialIndex !== 'number' || typeof nextIndex !== 'number' || initialIndex === nextIndex) return;
      if (busyRef.current || dirty.current && !window.confirm('有尚未儲存的內容或選圖，確定放棄並離開？')) {
        event.stopImmediatePropagation(); window.history.go(initialIndex-nextIndex);
      }
    };
    navigationGuards.add(pop);
    window.addEventListener('beforeunload',unload);
    return () => { window.removeEventListener('beforeunload',unload); navigationGuards.delete(pop); node.close(); document.body.style.overflow = overflow; if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); else document.querySelector<HTMLButtonElement>('.menu-section-heading button, .pos-heading button')?.focus(); };
  },[]);
  return <dialog ref={dialog} className={"menu-dialog "+(className??'')} aria-labelledby={titleId} tabIndex={-1} onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const node = dialog.current!;
      const controls = [...node.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(element => !element.matches(':disabled') && element.tabIndex >= 0 && element.getClientRects().length > 0);
      const first = controls[0],last = controls[controls.length-1];
      if (!first) { event.preventDefault(); node.focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) { event.preventDefault(); last!.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }} onCancel={e => {
      // React also bubbles cancel to a parent dialog; Escape closes only this layer.
      e.stopPropagation(); e.preventDefault(); requestClose();
    }}
    onChangeCapture={() => { if(hasUnsavedChanges===undefined)dirty.current = true; }} onInputCapture={() => { if(hasUnsavedChanges===undefined)dirty.current = true; }}>
    <header className="menu-dialog-header"><h2 id={titleId}>{title}</h2><button type="button" disabled={busy} onClick={requestClose}>取消／關閉</button></header>
    <div className="menu-dialog-body">{children}</div>
  </dialog>;
}
