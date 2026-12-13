import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ManagedMenu, MenuCategory, MenuItem, PublicMenu } from '../../../shared/menu';
import { IMAGE_TYPES } from '../../../shared/image-policy';
import { ActionForm } from '../../components/ui/action-form';
import { api, jsonRequest, message } from '../api';
import { prepareImage, ImagePreparationError } from '../staff/prepare-image';
const field = (data: FormData,name: string) => String(data.get(name) ?? '');
const number = (data: FormData,name: string) => Number(field(data,name));
const mediaUrl = (id: string) => '/api/media/' + id;
export function MenuManagementPage() {
  const [data,setData] = useState<ManagedMenu>();
  const [error,setError] = useState('');
  const [params,setParams] = useSearchParams();
  const [generation,setGeneration] = useState(0);
  const [notice,setNotice] = useState('');
  const [category,setCategory] = useState<string>('new');
  const load = useCallback(async (signal?: AbortSignal) => {
    const next = await api<ManagedMenu>('/admin/menu',{ signal });
    if (!signal?.aborted) { setData(next); setError(''); }
  },[]);
  useEffect(() => { const c = new AbortController(); void load(c.signal).catch(e => { if (!c.signal.aborted) setError(message(e)); }); return () => c.abort(); },[load]);
  const selected = params.get('item');
  const item = data?.items.find(row => row.id === selected);
  return <><h1>菜單管理</h1><p>公開與上架分開設定；公開但下架顯示「暫停供應」。圖片按儲存後才上傳。</p>
    <Link to="/menu">查看公開菜單</Link>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    <button onClick={() => { if (window.confirm('重新讀取將捨棄尚未儲存的內容與選圖，確定繼續？')) void load().then(() => setGeneration(v => v+1)).catch(e => setError(message(e))); }}>重新讀取資料</button>
    {!data && !error && <p role="status">載入中…</p>}
    {data && <>
      <section className="portal-card"><h2>分類管理</h2><p>可維護名稱與排序；本批不提供分類停用或刪除。</p>
        <label>編輯分類<select value={category} onChange={e => setCategory(e.target.value)}><option value="new">新增分類</option>{data.categories.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <CategoryEditor key={category + ':' + generation} category={data.categories.find(row => row.id === category)} saved={async id => { await load(); setCategory(id); }} />
      </section>
      <section><h2>商品與服務</h2><button onClick={() => setParams({ item: 'new' })}>新增商品／服務</button>
        {data.items.length === 0 && <p>目前沒有商品，請先新增分類與商品。</p>}
        <ul className="portal-list">{data.items.map(row => <li className="portal-card" key={row.id}><h3>{row.name}</h3>
          <p>{data.categories.find(c => c.id === row.categoryId)?.name} · {row.price.toLocaleString()} Gil{row.unitMinutes && '／每節 20 分鐘'}</p>
          <p>{row.isPublic ? '公開' : '不公開'} · {row.isActive ? '上架' : '暫停供應'} · 排序 {row.sortOrder}</p>
          <button aria-pressed={selected === row.id} onClick={() => setParams({ item: row.id })}>編輯 {row.name}</button>
        </li>)}</ul>
      </section>
      {(item || selected === 'new') && <ItemEditor key={(item?.id ?? 'new') + ':' + (item?.version ?? 0) + ':' + generation} item={item} categories={data.categories} saved={async id => { await load(); setParams({ item: id }); setNotice('商品與圖片已儲存，可重新整理確認。'); }} />}
      {selected && selected !== 'new' && !item && <p role="alert">找不到商品，請從列表重新選擇。</p>}
    </>}
  </>;
}
function CategoryEditor({ category,saved }: { category?: MenuCategory; saved: (id: string) => Promise<void> }) {
  const id = useRef(category?.id ?? crypto.randomUUID());
  const version = useRef(category?.version);
  return <ActionForm label={category ? '儲存分類' : '建立分類'} submit={async data => {
    const row = await api<MenuCategory>('/admin/menu/categories' + (version.current ? '/' + id.current : ''),jsonRequest(version.current ? 'PATCH' : 'POST',{
      ...(version.current ? { version: version.current } : { id: id.current }),name: field(data,'name'),sortOrder: number(data,'sortOrder'),
    }));
    version.current = row.version;
    await saved(row.id);
  }}>
    <label>分類名稱<input name="name" required maxLength={100} defaultValue={category?.name} /></label>
    <label>分類排序<input name="sortOrder" type="number" required min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={category?.sortOrder ?? 0} /></label>
  </ActionForm>;
}
type Pending = { blob: Blob; url: string; key: string };
function ItemEditor({ item,categories,saved }: { item?: MenuItem; categories: MenuCategory[]; saved: (id: string) => Promise<void> }) {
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
    {item?.unitMinutes && <p>指名服務：同級別全員同價，每節固定 20 分鐘，最低一節，追加同單位。本頁不執行計時或結帳。</p>}
    <form className="staff-form" onSubmit={async e => {
      e.preventDefault(); if (locked.current || preparing) return;
      const form = new FormData(e.currentTarget);
      locked.current = true; setBusy(true); setError(''); setStatus('');
      let textSaved = false;
      try {
        const current = identity.current;
        const row = await api<MenuItem>('/admin/menu/items' + (current.version ? '/' + current.id : ''),jsonRequest(current.version ? 'PATCH' : 'POST',{
          ...(current.version ? { version: current.version } : { id: current.id }),
          categoryId: field(form,'categoryId'), name: field(form,'name'),description: field(form,'description'),unitLabel: field(form,'unitLabel'),price: number(form,'price'),sortOrder: number(form,'sortOrder'),
          isActive: form.has('isActive'),isPublic: form.has('isPublic'),gameItemName: field(form,'gameItemName'),internalNote: field(form,'internalNote'),isLimited: form.has('isLimited'),isRecommended: form.has('isRecommended'),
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
      finally { locked.current = false; if (mounted.current) setBusy(false); }
    }}>
      <fieldset disabled={busy}><legend>商品資料</legend>
        <label>商品名稱<input name="name" required maxLength={100} defaultValue={item?.name} /></label>
        <label>分類<select name="categoryId" required defaultValue={item?.categoryId}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>簡介<textarea name="description" rows={3} maxLength={4000} defaultValue={item?.description} /></label>
        <label>單價（Gil{item?.unitMinutes ? '／每節 20 分鐘' : ''}）<input name="price" type="number" required min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={item?.price ?? 0} /></label>
        <label>計價單位（僅展示）<input name="unitLabel" required maxLength={40} readOnly={!!item?.unitMinutes} defaultValue={item?.unitLabel ?? '份'} /></label>
        <label>商品排序<input name="sortOrder" type="number" required min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={item?.sortOrder ?? 0} /></label>
        <label className="checkbox-field"><input name="isPublic" type="checkbox" defaultChecked={item?.isPublic ?? false} />前台公開</label>
        <label className="checkbox-field"><input name="isActive" type="checkbox" defaultChecked={item?.isActive ?? true} />上架</label>
        <label className="checkbox-field"><input name="isLimited" type="checkbox" defaultChecked={item?.isLimited} />限定</label>
        <label className="checkbox-field"><input name="isRecommended" type="checkbox" defaultChecked={item?.isRecommended} />推薦</label>
        <label>遊戲內道具名稱（不公開）<input name="gameItemName" maxLength={200} defaultValue={item?.gameItemName} /></label>
        <label>內部備註（不公開）<textarea name="internalNote" maxLength={4000} defaultValue={item?.internalNote} /></label>
        <h3>商品圖片</h3><p>JPEG／PNG／WebP；本機來源最多 20 MB／24 MP，成品 WebP 最多 4096 px／1.5 MiB。儲存才上傳。</p>
        {item?.imageId && <img className="menu-admin-image" src={mediaUrl(item.imageId)} alt="目前商品圖片" />}
        {item?.imageId && <label className="checkbox-field"><input type="checkbox" checked={remove} onChange={e => { setRemove(e.target.checked); if (e.target.checked) discard(); }} />儲存時撤下目前圖片</label>}
        <label>選擇商品圖片<input type="file" accept={IMAGE_TYPES.join(',')} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void select(file); }} /></label>
        {preview && <><img className="menu-admin-image" src={preview.url} alt="待儲存商品圖片" /><p>尚未上傳 · {Math.ceil(preview.blob.size/1024)} KiB</p></>}
        {(preview || preparing) && <button type="button" onClick={() => { processing.current?.abort(); processing.current = null; setPreparing(false); discard(); setStatus('已取消選圖，沒有上傳。'); }}>取消選圖</button>}
        {preparing && <p role="status">正在本機壓縮圖片…</p>}
        <button disabled={preparing || categories.length === 0}>{busy ? '儲存中…' : '儲存商品'}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    </form>
  </section>;
}
export function PublicMenuPage() {
  const [data,setData] = useState<PublicMenu>();
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  useEffect(() => { const c = new AbortController(); void api<PublicMenu>('/public/menu',{ signal:c.signal }).then(value => { if (!c.signal.aborted) { setData(value); setError(''); } }).catch(e => { if (!c.signal.aborted) setError(message(e)); }); return () => c.abort(); },[retry]);
  return <div className="container menu-content">
    {!data && !error && <p role="status">菜單載入中…</p>}{error && <p role="alert">{error} <button onClick={() => setRetry(v => v+1)}>重試</button></p>}
    {data?.categories.length === 0 && <p>菜單準備中，敬請期待。</p>}
    <nav className="category-links" aria-label="菜單分類">{data?.categories.map(c => <a key={c.id} href={'#category-' + c.id}><span>{c.name}</span></a>)}</nav>
    {data?.categories.map(category => <section key={category.id} id={'category-' + category.id}><h2 className="section-heading">{category.name}</h2>
      <div className="menu-grid">{category.items.map(item => <article className="menu-item" key={item.id}>
        {item.imageId && <img src={mediaUrl(item.imageId)} alt={item.name} loading="lazy" />}
        <div><h3>{item.name} {item.isLimited && <small className="menu-label">限定</small>} {item.isRecommended && <small className="menu-label">推薦</small>}</h3>
          <p className="price">{item.price.toLocaleString()} Gil{'／' + item.unitLabel}</p>
          {!item.isActive && <p className="menu-label">暫停供應</p>}<p>{item.description}</p>
          {item.unitMinutes && <p>同級別全員同價，最低一節；追加以一節為單位。</p>}
        </div>
      </article>)}</div>
    </section>)}
    <section className="services-section"><h2 className="section-heading">其他服務說明</h2>
      <div className="minimum-spend"><div><p className="eyebrow">入席低消</p><p className="minimum-price">50,000 <small>Gil</small></p></div><div><h3>將一席月夜，留給相伴的時光</h3><p>低消 5 萬 Gil 可折抵店內其他服務項目；使用折抵時，不另收取低消。</p></div></div>

    </section>
  </div>;
}
