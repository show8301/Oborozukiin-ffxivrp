import { Feedback } from '../../components/ui/feedback';
import { useRef, useState } from 'react';
import type { ReactNode, PointerEvent } from 'react';
import { message } from '../api';
type Row = { id: string; name: string; version: number };
export function SortableList<T extends Row>({ rows,label,disabled,onDirty,onBusy,save,children,onReorder }: {
  rows: T[]; label: string; disabled: boolean; onDirty: (dirty: boolean) => void; onBusy: (busy: boolean) => void;
  onReorder?: (rows: T[]) => void;
  save: (entries: { id: string; version: number }[]) => Promise<void>; children: (row: T) => ReactNode;
}) {
  const [savedOrder,setOrder] = useState(rows),[busy,setBusy] = useState(false),[error,setError] = useState(''),[announcement,setAnnouncement] = useState('');
  const [target,setTarget] = useState<string | null>(null),drag = useRef<{ id: string; pointer: number; y: number; moved: boolean } | null>(null),list = useRef<HTMLOListElement>(null),locked = useRef(false);
  const order = onReorder ? rows : savedOrder;
  const dirty = !onReorder && order.some((row,i) => row.id !== rows[i]?.id);
  function move(id: string,to: number) {
    if (disabled || busy) return;
    const from = order.findIndex(row => row.id === id); if (from < 0 || to < 0 || to >= order.length || from === to) return;
    const next = [...order]; const [row] = next.splice(from,1); next.splice(to,0,row!); if (onReorder) onReorder(next); else setOrder(next);
    onDirty(next.some((row,i) => row.id !== rows[i]?.id)); setError(''); setAnnouncement(row!.name+' 已移至第 '+(to+1)+' 項，尚未儲存。');
  }
  function hit(event: PointerEvent) {
    const row = document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-sort-id]');
    return row?.parentElement === list.current ? row.dataset.sortId ?? null : null;
  }
  return <div className="menu-sort-group"><p>使用「⋮⋮」把手拖曳，或按上移／下移。{onReorder ? '調整後按表單的儲存按鈕才生效。' : '調整後按「儲存排序」。'}</p>
    <ol ref={list} className="menu-sort-list" aria-label={label}>{order.map((row,i) => <li key={row.id} data-sort-id={row.id} className={'menu-sort-row'+(target === row.id ? ' is-drop-target' : '')}>
      <div className="menu-sort-controls"><button type="button" className="menu-drag-handle" aria-label={'拖曳排序 '+row.name} title="拖曳；方向鍵上／下也可排序" disabled={disabled || busy || order.length < 2}
        onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); move(row.id,i+(event.key === 'ArrowUp' ? -1 : 1)); } }}
        onPointerDown={event => { if (event.button !== 0 || disabled || busy) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = { id:row.id,pointer:event.pointerId,y:event.clientY,moved:false }; }}
        onPointerMove={event => { const active = drag.current; if (!active || active.pointer !== event.pointerId) return;
          if (Math.abs(event.clientY-active.y) > 5) active.moved = true; if (!active.moved) return; setTarget(hit(event));
          if (event.clientY > window.innerHeight-56) window.scrollBy(0,12); else if (event.clientY < 56) window.scrollBy(0,-12);
        }}
        onPointerUp={event => { const active = drag.current; if (active?.pointer === event.pointerId && active.moved) { const id = hit(event); if (id) move(active.id,order.findIndex(row => row.id === id)); } drag.current = null; setTarget(null); }}
        onPointerCancel={() => { drag.current = null; setTarget(null); }} onLostPointerCapture={() => { drag.current = null; setTarget(null); }}>⋮⋮</button>
        <button type="button" aria-label={'上移 '+row.name} disabled={disabled || busy || i === 0} onClick={() => move(row.id,i-1)}>↑</button>
        <button type="button" aria-label={'下移 '+row.name} disabled={disabled || busy || i === order.length-1} onClick={() => move(row.id,i+1)}>↓</button>
      </div><div className="menu-row-content">{children(row)}</div>
    </li>)}</ol>
    {dirty && <div className="menu-order-actions"><p>排序尚未儲存。</p><button disabled={disabled || busy} onClick={async () => {
      if (locked.current) return; locked.current = true; setBusy(true); onBusy(true); setError('');
      try { await save(order.map(({ id,version }) => ({ id,version }))); }
      catch (e) { setError('排序尚未確認儲存。版本衝突時請重新讀取；不會覆蓋他人變更。'+message(e)); }
      finally { locked.current = false; setBusy(false); onBusy(false); }
    }}>{busy ? '儲存中…' : '儲存排序'}</button><button disabled={disabled || busy} onClick={() => { setOrder(rows); onDirty(false); setError(''); setAnnouncement('已還原本機排序，沒有送出變更。'); }}>取消排序</button></div>}
    {error && <Feedback kind="error">{error}</Feedback>}<p role="status" aria-live="polite">{announcement}</p>
  </div>;
}
