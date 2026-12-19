import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { MenuDialog } from '../menu/menu-dialog';
class EditorBoundary extends Component<{ children: ReactNode; cancel: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <MenuDialog title="圖片編輯器載入失敗" busy={false} close={this.props.cancel} hasUnsavedChanges={false}><p role="alert">請取消後重新選圖；原圖片與表單已保留。</p></MenuDialog> : this.props.children; }
}
const Editor = lazy(() => import('./image-editor'));
type Request = { id: string; file: File; signal: AbortSignal; finish: (blob: Blob | null) => void };
export function useImageEditor() {
  const [request, setRequest] = useState<Request | null>(null);
  const current = useRef<Request | null>(null);
  useEffect(() => () => { current.current?.finish(null); current.current = null; }, []);
  function edit(file: File, signal: AbortSignal): Promise<Blob | null> {
    current.current?.finish(null);
    return new Promise(resolve => {
      const clean = () => { signal.removeEventListener('abort', abort); if (current.current === next) { current.current = null; setRequest(null); } };
      const next: Request = { id: crypto.randomUUID(), file, signal, finish: blob => { clean(); resolve(blob); } };
      const abort = () => next.finish(null);
      current.current = next; setRequest(next); signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
    });
  }
  return { edit, editor: request && <EditorBoundary key={request.id} cancel={() => request.finish(null)}><Suspense fallback={<p role="status">正在載入圖片編輯器…</p>}><Editor key={request.id} {...request} /></Suspense></EditorBoundary> };
}
