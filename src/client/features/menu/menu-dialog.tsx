import { useUnsavedChanges } from '../../components/ui/unsaved-changes';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

export function MenuDialog({ title,busy,close,children,hasUnsavedChanges,className,initialFocus }: { title: string; busy: boolean; close: () => void; children: ReactNode; hasUnsavedChanges?: boolean; className?:string; initialFocus?:string }) {
  const dialog = useRef<HTMLDialogElement>(null),dirty = useRef(false),titleId = useId();
  const busyRef = useRef(busy); busyRef.current = busy;
  if(hasUnsavedChanges!==undefined)dirty.current=hasUnsavedChanges;
  useUnsavedChanges(() => dirty.current, busy);
  function requestClose() {
    if (busyRef.current) return;
    if (!dirty.current || window.confirm('有尚未儲存的內容或選圖，確定放棄並關閉？')) close();
  }
  useEffect(() => {
    const node = dialog.current!,opener = document.activeElement,overflow = document.body.style.overflow;
    node.showModal(); node.querySelector<HTMLElement>(initialFocus ?? 'input:not([type=checkbox])')?.focus();
    document.body.style.overflow = 'hidden';
    return () => { node.close(); document.body.style.overflow = overflow; if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); else document.querySelector<HTMLButtonElement>('.menu-section-heading button, .pos-heading button')?.focus(); };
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
