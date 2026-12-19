import { useEffect, useRef, useState } from 'react';
import { Cropper, ImageRestriction, type CropperRef } from 'react-advanced-cropper';
import 'react-advanced-cropper/dist/style.css';
import { MenuDialog } from '../menu/menu-dialog';
import { decodeSourceImage, prepareImage } from '../staff/prepare-image';
import { validEdit, type ImageEdit } from './geometry';
import './image-editor.css';

export default function ImageEditor({ file, signal, finish }: { file: File; signal: AbortSignal; finish: (blob: Blob | null) => void }) {
  const cropper = useRef<CropperRef>(null);
  const [source, setSource] = useState<{ url: string; width: number; height: number; previewWidth: number; previewHeight: number } | null>(null);
  const [angle, setAngle] = useState(0), [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false), [ready, setReady] = useState(false);
  const [error, setError] = useState(''), [valid, setValid] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true, url: string | undefined;
    const controller = new AbortController();
    void (async () => {
      const image = await decodeSourceImage(file, controller.signal);
      const canvas = document.createElement('canvas');
      try {
        if (!active) return;
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d'); if (!context) throw new Error('無法建立圖片預覽。');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!active) return;
        if (!blob) throw new Error('無法建立圖片預覽。');
        url = URL.createObjectURL(blob);
        setSource({ url, width: image.width, height: image.height, previewWidth: canvas.width, previewHeight: canvas.height });
      } finally { image.close(); canvas.width = canvas.height = 0; }
    })().catch(e => { if (active) setError(e instanceof Error ? e.message : '圖片讀取失敗。'); });
    return () => { active = false; controller.abort(); job.current?.abort(); if (url) URL.revokeObjectURL(url); };
  }, [file]);
  function coordinates(): ImageEdit | null {
    const c = cropper.current?.getCoordinates({ round: false });
    if (!source || !c) return null;
    return { left: c.left, top: c.top, width: c.width, height: c.height, basisWidth: source.previewWidth, basisHeight: source.previewHeight, angle: cropper.current!.getTransforms().rotate };
  }
  function check() { const c = coordinates(); setValid(Boolean(source && c && validEdit(source.previewWidth, source.previewHeight, c))); }
  function rotate(value: number) {
    if (!Number.isFinite(value)) return;
    const next = Math.max(-180, Math.min(180, value));
    cropper.current?.rotateImage(next - angle, { transitions: false }); setAngle(next); check();
  }
  return <MenuDialog title="編輯圖片" className="image-editor-dialog" busy={false} close={() => { job.current?.abort(); finish(null); }} initialFocus=".image-editor-cancel" hasUnsavedChanges={false}>
    <div className="image-editor-workspace" aria-busy={busy}>
    <section className="image-editor-preview" aria-label="裁切預覽">
    <div className="image-editor-preview-heading"><strong>裁切預覽</strong><span>自由比例</span></div>
    <div className="image-editor-stage">
    {source && <Cropper ref={cropper} src={source.url} canvas={false} checkOrientation={false} transitions={false}
      className="image-editor-cropper" imageRestriction={ImageRestriction.fitArea} defaultSize={({ imageSize }) => imageSize}
      stencilProps={{ aspectRatio: undefined }} onReady={() => { setReady(true); check(); }} onChange={check}
      onError={() => setError('圖片預覽失敗，請取消後重新選圖。')} />}
    {!source && <div className="image-editor-placeholder">{error ? <p>無法顯示圖片預覽</p> : <p role="status">正在讀取原圖…</p>}</div>}
    </div>
    <p className="image-editor-gesture-hint">拖曳框內移動選取範圍，拉動四邊或四角自由裁切。</p>
    </section>
    <aside className="image-editor-tools" aria-label="圖片調整工具">
    <div className="image-editor-file"><span>目前圖片</span><strong title={file.name}>{file.name}</strong>{source && <small>{source.width.toLocaleString()} × {source.height.toLocaleString()} px</small>}</div>
    <fieldset disabled={!ready || busy} className="image-editor-controls">
      <legend>調整構圖</legend>
      <div className="image-editor-tool-group">
      <label className="image-editor-rotation">旋轉角度<input aria-label="旋轉角度滑桿" type="range" min={-180} max={180} step={1} value={angle} onChange={e => rotate(Number(e.target.value))} /></label>
      <div className="image-editor-scale" aria-hidden="true"><span>−180°</span><span>0°</span><span>180°</span></div>
      <label className="image-editor-angle">角度（度）<input type="number" min={-180} max={180} step={1} value={angle} onChange={e => rotate(e.target.valueAsNumber)} /></label>
      </div>
      <div className="image-editor-tool-group">
      <label className="image-editor-zoom">縮放構圖<output aria-hidden="true">{zoom.toFixed(2)}×</output><input aria-label="縮放構圖" type="range" min={1} max={5} step={0.01} value={zoom} onChange={e => { const next = Number(e.target.value); cropper.current?.zoomImage(next / zoom, { transitions: false }); setZoom(next); check(); }} /></label>
      <div className="image-editor-scale" aria-hidden="true"><span>1×</span><span>5×</span></div>
      </div>
      <button type="button" className="image-editor-reset" onClick={() => { cropper.current?.reset(); setAngle(0); setZoom(1); setError(''); check(); }}>重設完整原圖</button>
    </fieldset>
    </aside>
    </div>
    <footer className="image-editor-footer">
    <div className="image-editor-feedback">
    {ready && !valid && <p role="alert">裁切框超出旋轉後的有效圖像。請縮小或移動裁切框，不能包含圖像外區域。</p>}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">正在本機處理圖片，完成後會返回原編輯畫面。尚未上傳。</p>}
    </div>
    <p>完成後返回預覽<span>按原畫面的「儲存」才會上傳圖片。</span></p>
    <div className="image-editor-actions"><button type="button" className="image-editor-cancel" onClick={() => { job.current?.abort(); finish(null); }}>取消圖片編輯</button>
      <button type="button" className="portal-primary" disabled={!ready || !valid || busy} onClick={() => {
        const edit = coordinates(); if (!edit || busy || job.current) return;
        const controller = new AbortController(); job.current = controller;
        const abort = () => controller.abort(); signal.addEventListener('abort', abort, { once: true });
        setBusy(true); setError('');
        void prepareImage(file, undefined, { signal: controller.signal, edit }).then(blob => {
          if (!controller.signal.aborted && !signal.aborted) finish(blob);
        }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : '圖片處理失敗，請重試或取消。'); })
          .finally(() => { signal.removeEventListener('abort', abort); if (job.current === controller) job.current = null; if (!controller.signal.aborted) setBusy(false); });
      }}>{busy ? '本機處理中…' : '完成圖片編輯'}</button></div>
    </footer>
  </MenuDialog>;
}
