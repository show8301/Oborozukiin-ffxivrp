import { useEffect, useState } from 'react';
import type { PublicMenu } from '../../../shared/menu';
import { api, message } from '../api';
export { MenuManagementPage } from './management';
const mediaUrl = (id: string) => '/api/media/' + id;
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
          {item.serviceCode?.startsWith('RP_') && <p>RP 約 20 分鐘僅為說明，依菜單設定單位計價。</p>}
        </div>
      </article>)}</div>
    </section>)}
    <section className="services-section"><h2 className="section-heading">其他服務說明</h2>
      <div className="minimum-spend"><div><p className="eyebrow">入席低消</p><p className="minimum-price">50,000 <small>Gil</small></p></div><div><h3>將一席月夜，留給相伴的時光</h3><p>低消 5 萬 Gil 可折抵店內其他服務項目；使用折抵時，不另收取低消。</p></div></div>

    </section>
  </div>;
}
