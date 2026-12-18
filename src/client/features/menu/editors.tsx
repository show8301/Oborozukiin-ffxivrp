import { serviceNames, SERVICE_CODES } from '../../../shared/services';
import { useEffect, useRef, useState } from 'react';
import type { MenuCategory, MenuItem } from '../../../shared/menu';
import { IMAGE_TYPES } from '../../../shared/image-policy';
import { api, jsonRequest, message } from '../api';
import { prepareImage, ImagePreparationError } from '../staff/prepare-image';
const field = (data: FormData,name: string) => String(data.get(name) ?? '');
const number = (data: FormData,name: string) => Number(field(data,name));
const mediaUrl = (id: string) => '/api/media/' + id;
export function CategoryEditor({ category,saved,onBusy }: { category?: MenuCategory; onBusy: (value: boolean) => void; saved: (id: string) => Promise<void> }) {
  const id = useRef(category?.id ?? crypto.randomUUID());
  const version = useRef(category?.version);
  const locked = useRef(false);
  const [busy,setBusy] = useState(false),[error,setError] = useState('');
  return <form className="staff-form" onSubmit={async event => {
    event.preventDefault(); if (locked.current) return;
    const data = new FormData(event.currentTarget); locked.current = true; setBusy(true); onBusy(true); setError('');
    try {
      const row = await api<MenuCategory>('/admin/menu/categories' + (version.current ? '/' + id.current : ''),jsonRequest(version.current ? 'PATCH' : 'POST',{
        ...(version.current ? { version: version.current } : { id: id.current }),name: field(data,'name'),sortOrder: number(data,'sortOrder'),
      }));
      version.current = row.version; await saved(row.id);
    } catch (e) { setError('尚未確認儲存，請檢查錯誤；版本衝突請取消後重新讀取。' + message(e)); }
    finally { locked.current = false; setBusy(false); onBusy(false); }
  }}><fieldset disabled={busy}>
    <label>分類名稱<input name="name" required maxLength={100} defaultValue={category?.name} /></label>
    <input name="sortOrder" type="hidden" value={category?.sortOrder ?? 0} />
    <button>{busy ? '儲存中…' : category ? '儲存分類' : '建立分類'}</button>
  </fieldset>{error && <p role="alert">{error}</p>}</form>;
}

type Pending = { blob: Blob; url: string; key: string };
export function ItemEditor({ item,categories,saved,onBusy }: { item?: MenuItem; categories: MenuCategory[]; onBusy: (value: boolean) => void; saved: (id: string) => Promise<void> }) {
  const identity = useRef({ id: item?.id ?? crypto.randomUUID(), version: item?.version });
  const pending = useRef<Pending | null>(null);
  const processing = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const locked = useRef(false);
  const [preview,setPreview] = useState<Pending | null>(null);
  const [preparing,setPreparing] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [status,setStatus] = useState('');
  const [remove,setRemove] = useState(false);
  function discard() { if (pending.current) URL.revokeObjectURL(pending.current.url); pending.current = null; setPreview(null); }
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; processing.current?.abort(); if (pending.current) URL.revokeObjectURL(pending.current.url); }; },[]);
  async function select(file: File) {
    processing.current?.abort(); const c = new AbortController(); processing.current = c;
    setPreparing(true); setError(''); setStatus('');
    try {
      const blob = await prepareImage(file,undefined,{ signal: c.signal });
      if (c.signal.aborted || !mounted.current) return;
      discard(); const next = { blob,url: URL.createObjectURL(blob),key: crypto.randomUUID() };
      pending.current = next; setPreview(next); setRemove(false); setStatus('圖片已在本機處理，尚未上傳。');
    } catch (e) { if (!c.signal.aborted && mounted.current) setError(e instanceof ImagePreparationError ? e.message : message(e)); }
    finally { if (processing.current === c && mounted.current) { processing.current = null; setPreparing(false); } }
  }
  return <section className="portal-card"><h2>{item ? '編輯商品：' + item.name : '新增商品／服務'}</h2>
    {item?.serviceCode?.startsWith('RP_') && <p>指名服務：同級別全員同價，依設定單位計價，約 20 分鐘僅為 RP 說明。本頁不執行計時或結帳。</p>}
    <form className="staff-form" onSubmit={async e => {
      e.preventDefault(); if (locked.current || preparing) return;
      const form = new FormData(e.currentTarget);
      locked.current = true; setBusy(true); onBusy(true); setError(''); setStatus('');
      let textSaved = false;
      try {
        const current = identity.current;
        const row = await api<MenuItem>('/admin/menu/items' + (current.version ? '/' + current.id : ''),jsonRequest(current.version ? 'PATCH' : 'POST',{
          ...(current.version ? { version: current.version } : { id: current.id }),
          categoryId: field(form,'categoryId'), name: field(form,'name'),description: field(form,'description'),unitLabel: field(form,'unitLabel'),price: number(form,'price'),sortOrder: number(form,'sortOrder'),
          showImage: form.has('showImage'),serviceCode: field(form,'serviceCode') || null,isAppointment: form.has('isAppointment'),isActive: form.has('isActive'),isPublic: form.has('isPublic'),gameItemName: field(form,'gameItemName'),internalNote: field(form,'internalNote'),isLimited: form.has('isLimited'),isRecommended: form.has('isRecommended'),
        }));
        current.version = row.version; textSaved = true;
        if (pending.current) {
          const image = pending.current;
          await api('/admin/menu/items/' + current.id + '/image',{ method: 'PUT',headers: { 'Content-Type':'image/webp','Idempotency-Key':image.key,'If-Match':String(current.version) },body:image.blob });
          discard();
        } else if (remove && row.imageId) {
          await api('/admin/menu/items/' + current.id + '/image',jsonRequest('DELETE',{ version: current.version }));
          current.version++; setRemove(false);
        }
        await saved(current.id); setStatus('商品與圖片已儲存，可重新整理確認。');
      } catch (e) { setError((textSaved ? '文字已儲存；圖片尚未確認，新圖發布前會保留舊圖，可重試或重新讀取確認。' : '未儲存；若資料版本衝突，請重新讀取後再編輯。') + message(e)); }
      finally { locked.current = false; if (mounted.current) setBusy(false); onBusy(false); }
    }}>
      <fieldset disabled={busy}><legend>商品資料</legend>
        <section className="menu-editor-section"><h3>基本資料</h3><div className="menu-editor-fields">
        <label>商品名稱<input name="name" required maxLength={100} defaultValue={item?.name} /></label>
        <label>分類<select name="categoryId" required defaultValue={item?.categoryId}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>簡介<textarea name="description" rows={3} maxLength={4000} defaultValue={item?.description} /></label>
        </div></section><section className="menu-editor-section"><h3>計價與服務資格</h3><div className="menu-editor-fields">
        <label>單價（Gil）<input name="price" type="number" required min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={item?.price ?? 0} /></label>
        <label>計價單位<input name="unitLabel" required maxLength={40}  defaultValue={item?.unitLabel ?? '份'} /></label>
        <input name="sortOrder" type="hidden" value={item?.sortOrder ?? 0} />
        <label className="checkbox-field"><input name="showImage" type="checkbox" defaultChecked={item?.showImage ?? true} />公開菜單顯示圖片</label>
        <label className="checkbox-field"><input name="isAppointment" type="checkbox" defaultChecked={item?.isAppointment} />指定店員服務（POS 必選可提供店員）</label>
        <label>服務資格對應<select name="serviceCode" defaultValue={item?.serviceCode??''}><option value="">未對應（指名品項不可點）</option>{SERVICE_CODES.map(c=><option key={c} value={c}>{serviceNames[c]}</option>)}</select></label>
        </div></section><section className="menu-editor-section"><h3>供應與公開狀態</h3><div className="menu-editor-fields">
        <label className="checkbox-field"><input name="isPublic" type="checkbox" defaultChecked={item?.isPublic ?? false} />前台公開</label>
        <label className="checkbox-field"><input name="isActive" type="checkbox" defaultChecked={item?.isActive ?? true} />上架</label>
        <label className="checkbox-field"><input name="isLimited" type="checkbox" defaultChecked={item?.isLimited} />限定</label>
        <label className="checkbox-field"><input name="isRecommended" type="checkbox" defaultChecked={item?.isRecommended} />推薦</label>
        </div></section><section className="menu-editor-section"><h3>內部資訊</h3><div className="menu-editor-fields">
        <label>遊戲內道具名稱（不公開）<input name="gameItemName" maxLength={200} defaultValue={item?.gameItemName} /></label>
        <label>內部備註（不公開）<textarea name="internalNote" maxLength={4000} defaultValue={item?.internalNote} /></label>
        </div></section><section className="menu-editor-section"><h3>商品圖片</h3><p>JPEG／PNG／WebP；本機來源最多 20 MB／24 MP，成品 WebP 最多 4096 px／1.5 MiB。儲存才上傳。</p>
        {item?.imageId && <img className="menu-admin-image" src={mediaUrl(item.imageId)} alt="目前商品圖片" />}
        {item?.imageId && <label className="checkbox-field"><input type="checkbox" checked={remove} onChange={e => { setRemove(e.target.checked); if (e.target.checked) discard(); }} />儲存時撤下目前圖片</label>}
        <label>選擇商品圖片<input type="file" accept={IMAGE_TYPES.join(',')} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void select(file); }} /></label>
        {preview && <><img className="menu-admin-image" src={preview.url} alt="待儲存商品圖片" /><p>尚未上傳 · {Math.ceil(preview.blob.size/1024)} KiB</p></>}
        {(preview || preparing) && <button type="button" onClick={() => { processing.current?.abort(); processing.current = null; setPreparing(false); discard(); setStatus('已取消選圖，沒有上傳。'); }}>取消選圖</button>}
        {preparing && <p role="status">正在本機壓縮圖片…</p>}
        </section><button disabled={preparing || categories.length === 0}>{busy ? '儲存中…' : '儲存商品'}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    </form>
  </section>;
}
