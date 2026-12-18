import { Feedback } from '../../components/ui/feedback';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { ManagedMenu } from '../../../shared/menu';
import { api, jsonRequest, message } from '../api';
import { CategoryEditor, ItemEditor } from './editors';
import { MenuDialog } from './menu-dialog';
import { SortableList } from './sortable-list';

export function MenuManagementPage() {
  const [data,setData] = useState<ManagedMenu>(),[error,setError] = useState(''),[notice,setNotice] = useState('');
  const [params,setParams] = useSearchParams();
  const [generation,setGeneration] = useState(0),[orderGroup,setOrderGroup] = useState<string | null>(null),[busy,setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const next = await api<ManagedMenu>('/admin/menu',{ signal });
    if (!signal?.aborted) { setData(next); setGeneration(v => v+1); setOrderGroup(null); setError(''); }
  },[]);
  useEffect(() => { const c = new AbortController(); void load(c.signal).catch(e => { if (!c.signal.aborted) setError(message(e)); }); return () => c.abort(); },[load]);
  useEffect(() => { const unload = (event: BeforeUnloadEvent) => { if (orderGroup) { event.preventDefault(); event.returnValue = ''; } }; window.addEventListener('beforeunload',unload); return () => window.removeEventListener('beforeunload',unload); },[orderGroup]);
  const selectedItem = params.get('item'),selectedCategory = params.get('category');
  const item = data?.items.find(row => row.id === selectedItem),category = data?.categories.find(row => row.id === selectedCategory);
  const editingItem = !!data && (selectedItem === 'new' || !!item),editingCategory = !!data && !selectedItem && (selectedCategory === 'new' || !!category);
  const blocked = busy || orderGroup !== null;
  const open = (kind: string,id: string) => { setNotice(''); setParams({ [kind]:id }); };
  const dirty = (group: string) => (value: boolean) => { setOrderGroup(value ? group : null); setNotice(''); };
  const saveOrder = (group: string,categoryId?: string) => async (entries: { id: string; version: number }[]) => {
    await api('/admin/menu/'+group+'/order',jsonRequest('PATCH',{ entries,...(categoryId ? { categoryId } : {}) }));
    await load(); setNotice('排序已儲存，重新整理與公開菜單會使用相同順序。');
  };
  async function saved() { await load(); setParams({}); setNotice('資料與圖片已儲存，可重新整理確認。'); }
  return <div className="admin-menu"><header className="admin-page-heading"><div><p className="admin-eyebrow">館務管理 / 菜單</p><h1>菜單管理</h1><p>餐飲與各項服務依分類管理。公開但下架顯示「暫停供應」。</p></div></header><div className="admin-toolbar">
    <Link to="/menu" onClick={event => { if (orderGroup && !window.confirm('排序尚未儲存，確定離開？')) event.preventDefault(); }}>查看公開菜單 →</Link></div>
    {error && <Feedback kind="error">{error}</Feedback>}{notice && <Feedback kind="success">{notice}</Feedback>}
    {orderGroup && <p>請先儲存或取消目前這組排序，再編輯資料或調整另一組。</p>}
    <button disabled={busy} onClick={() => { if (window.confirm('重新讀取將捨棄尚未儲存的排序，確定繼續？')) void load().then(() => setNotice('已重新讀取資料。')).catch(e => setError(message(e))); }}>重新讀取資料</button>
    {!data && !error && <Feedback kind="loading" title="載入中…" />}
    {data && <>
      <section className="portal-card" aria-labelledby="menu-categories-title"><div className="menu-section-heading"><h2 id="menu-categories-title">分類管理</h2><button disabled={blocked} onClick={() => open('category','new')}>新增分類</button></div>
        {data.categories.length === 0 && <Feedback kind="empty" title="尚無分類">請先新增分類，再加入商品與服務。</Feedback>}
        <SortableList key={'categories:'+generation} rows={data.categories} label="分類排序" disabled={busy || orderGroup !== null && orderGroup !== 'categories'} onDirty={dirty('categories')} onBusy={setBusy} save={saveOrder('categories')}>
          {row => <><div><h3>{row.name}</h3><p>排序 {row.sortOrder}</p></div><button disabled={blocked} onClick={() => open('category',row.id)} aria-label={'編輯分類 '+row.name}>編輯</button></>}
        </SortableList>
      </section>
      <section aria-labelledby="menu-items-title"><div className="menu-section-heading"><h2 id="menu-items-title">商品與服務（含飲品／茶點）</h2><button disabled={blocked || data.categories.length === 0} onClick={() => open('item','new')}>新增商品／服務</button></div>
        {data.items.length === 0 && <Feedback kind="empty" title="尚無商品／服務">可先建立分類，再使用「新增商品／服務」。</Feedback>}
        {data.categories.map(c => <section className="portal-card" key={c.id} aria-label={c.name+'商品管理'}><h3>{c.name}</h3>
          <SortableList key={c.id+':'+generation} rows={data.items.filter(row => row.categoryId === c.id)} label={c.name+'商品排序'} disabled={busy || orderGroup !== null && orderGroup !== c.id} onDirty={dirty(c.id)} onBusy={setBusy} save={saveOrder('items',c.id)}>
            {row => <><div><h4>{row.name}</h4><p>{row.price.toLocaleString()} Gil／{row.unitLabel}</p><p>{row.isPublic ? '公開' : '不公開'} · {row.isActive ? '上架' : '暫停供應'}</p></div><button disabled={blocked} onClick={() => open('item',row.id)} aria-label={'編輯商品 '+row.name}>編輯</button></>}
          </SortableList>
        </section>)}
      </section>
      {editingCategory && <MenuDialog title={category ? '編輯分類：'+category.name : '新增分類'} busy={busy} close={() => setParams({})}><CategoryEditor category={category} saved={saved} onBusy={setBusy} /></MenuDialog>}
      {editingItem && <MenuDialog title={item ? '編輯商品：'+item.name : '新增商品／服務'} busy={busy} close={() => setParams({})}><ItemEditor item={item} categories={data.categories} saved={saved} onBusy={setBusy} /></MenuDialog>}
      {(selectedItem && !editingItem || selectedCategory && !editingCategory) && <Feedback kind="error">找不到項目，請從清單重新選擇。</Feedback>}
    </>}
  </div>;
}
