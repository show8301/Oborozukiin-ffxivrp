import { Feedback } from '../../components/ui/feedback';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PublicMenu, PublicMenuItem } from '../../../shared/menu';
import { api, message } from '../api';
import { useMenuReading } from './use-menu-reading';
import { PublicMenuLayout, SongMenuLink, type MenuReturnPosition } from './public-menu-layout';
export { MenuManagementPage } from './management';
const mediaUrl = (id: string) => '/api/media/' + id;
export function PublicMenuPage({ returnPosition }: { returnPosition?: MenuReturnPosition }) {
  const [data,setData] = useState<PublicMenu>();
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const { ready, activeCategory } = useMenuReading(root, data);
  const restored = useRef(false);
  useLayoutEffect(() => {
    if (!returnPosition || !data || restored.current) return;
    // The menu loading registration holds the paper doors until the content exists.
    window.scrollTo({ top: returnPosition.scrollY, left: 0, behavior: 'instant' });
    restored.current = true;
  }, [data, returnPosition]);
  useEffect(() => {
    if (!ready || !returnPosition || !data || !restored.current) return;
    const frame = requestAnimationFrame(() => {
      const entry = root.current?.querySelector<HTMLElement>(`[data-menu-song-entry="${returnPosition.entry}"]`);
      entry?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, data, returnPosition]);
  useEffect(() => { const c = new AbortController(); void api<PublicMenu>('/public/menu',{ signal:c.signal }).then(value => { if (!c.signal.aborted) { setData(value); setError(''); } }).catch(e => { if (!c.signal.aborted) setError(message(e)); }); return () => c.abort(); },[retry]);
  return <PublicMenuLayout title="菜單" rootRef={root} action={<SongMenuLink />} categories={
    !!data?.categories.length && <nav className="menu-night-categories" aria-label="菜單分類">
      {data.categories.map(category => <a key={category.id} href={'#category-' + category.id}
        aria-current={activeCategory === category.id ? 'location' : undefined}><span>{category.name}</span></a>)}
    </nav>}
  >
    {!data && !error && <Feedback kind="loading" title="菜單載入中…" />}{error && <Feedback kind="error" title="菜單暫時無法讀取">{error} <button onClick={() => setRetry(v => v+1)}>重試</button></Feedback>}
    {data?.categories.length === 0 && <Feedback kind="empty" title="菜單準備中">菜單公開後，會在此顯示餐飲與服務內容。</Feedback>}
    <section className="menu-night-minimum" aria-labelledby="menu-minimum-title" data-menu-reveal>
      <div><h2 id="menu-minimum-title">入席低消</h2><p className="menu-night-minimum-price">50,000 <small>Gil</small></p></div>
      <div><h3>將一席月夜，留給相伴的時光</h3><p>低消 5 萬 Gil 可折抵店內其他服務項目；使用折抵時，不另收取低消。</p></div>
    </section>
    {data?.categories.map(category => <section className="menu-night-section" key={category.id} id={'category-' + category.id}
      tabIndex={-1} aria-labelledby={'menu-heading-' + category.id}>
      <h2 id={'menu-heading-' + category.id} data-menu-reveal><span>{category.name}</span></h2>
      <div className="menu-night-grid">{category.items.map(item => <PublicMenuItemCard key={item.id} item={item}/>)}</div>
    </section>)}
    {!!data?.categories.length && <div className="menu-song-footer-link"><SongMenuLink entry="footer" /></div>}
  </PublicMenuLayout>;
}

// Rendering only; the public menu request and item order remain above.
export function PublicMenuItemCard({item}:{item:PublicMenuItem}){
 return (<article className="menu-night-item" data-menu-reveal>
        {item.imageId && <img src={mediaUrl(item.imageId)} alt={item.name} loading="lazy" />}
        <div className="menu-night-item-copy"><div className="menu-night-item-line"><h3>{item.name}</h3>
          <p className="menu-night-price"><span>{item.price.toLocaleString()} <small>Gil</small></span><small>{'／' + item.unitLabel}</small></p></div>
          {(item.isLimited || item.isRecommended || !item.isActive) && <div className="menu-night-labels">
            {item.isLimited && <span>限定</span>}{item.isRecommended && <span>推薦</span>}{!item.isActive && <span>暫停供應</span>}
          </div>}
          {item.description && <p className="menu-night-description">{item.description}</p>}
        </div>
      </article>);
}
