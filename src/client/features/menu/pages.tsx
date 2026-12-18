import { Feedback } from '../../components/ui/feedback';
import { useEffect, useState } from 'react';
import type { PublicMenu, PublicMenuItem } from '../../../shared/menu';
import { api, message } from '../api';
export { MenuManagementPage } from './management';
const mediaUrl = (id: string) => '/api/media/' + id;
export function PublicMenuPage() {
  const [data,setData] = useState<PublicMenu>();
  const [error,setError] = useState('');
  const [retry,setRetry] = useState(0);
  useEffect(() => { const c = new AbortController(); void api<PublicMenu>('/public/menu',{ signal:c.signal }).then(value => { if (!c.signal.aborted) { setData(value); setError(''); } }).catch(e => { if (!c.signal.aborted) setError(message(e)); }); return () => c.abort(); },[retry]);
  return <div className="container menu-content">
    {!data && !error && <Feedback kind="loading" title="菜單載入中…" />}{error && <Feedback kind="error" title="菜單暫時無法讀取">{error} <button onClick={() => setRetry(v => v+1)}>重試</button></Feedback>}
    {data?.categories.length === 0 && <Feedback kind="empty" title="菜單準備中">菜單公開後，會在此顯示餐飲與服務內容。</Feedback>}
    <nav className="category-links" aria-label="菜單分類">{data?.categories.map(c => <a key={c.id} href={'#category-' + c.id}><span>{c.name}</span></a>)}</nav>
    {data?.categories.map(category => <section key={category.id} id={'category-' + category.id}><h2 className="section-heading">{category.name}</h2>
      <div className="menu-grid">{category.items.map(item => <PublicMenuItemCard key={item.id} item={item}/>)}</div>
    </section>)}
    <section className="services-section"><h2 className="section-heading">其他服務說明</h2>
      <div className="minimum-spend"><div><p className="eyebrow">入席低消</p><p className="minimum-price">50,000 <small>Gil</small></p></div><div><h3>將一席月夜，留給相伴的時光</h3><p>低消 5 萬 Gil 可折抵店內其他服務項目；使用折抵時，不另收取低消。</p></div></div>

    </section>
  </div>;
}

// Rendering only; the public menu request and item order remain above.
export function PublicMenuItemCard({item}:{item:PublicMenuItem}){
 return (<article className="menu-item">
        {item.imageId && <img src={mediaUrl(item.imageId)} alt={item.name} loading="lazy" />}
        <div className="menu-item-copy"><h3>{item.name} {item.isLimited && <small className="menu-label">限定</small>} {item.isRecommended && <small className="menu-label">推薦</small>}</h3>
          <p className="price"><span className="menu-price-amount">{item.price.toLocaleString()} <small>Gil</small></span><span className="menu-price-unit">{'／' + item.unitLabel}</span></p>
          {!item.isActive && <p className="menu-label">暫停供應</p>}<p>{item.description}</p>
          {item.serviceCode?.startsWith('RP_') && <p>RP 約 20 分鐘僅為說明，依菜單設定單位計價。</p>}
        </div>
      </article>);
}
