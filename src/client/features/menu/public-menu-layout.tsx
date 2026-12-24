import type { ReactNode, Ref } from 'react';
import { useContext } from 'react';
import { Link } from 'react-router';
import { PublicPageReadyContext } from '../../components/ui/public-page-ready';

export function PublicMenuLayout({ title, children, action, categories, rootRef, className = '' }: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  categories?: ReactNode;
  rootRef?: Ref<HTMLDivElement>;
  className?: string;
}) {
  const ready = useContext(PublicPageReadyContext);
  return <div ref={rootRef} className={'menu-night ' + className} data-ready={ready}>
    <div className="menu-night-opening">
      <h1 data-menu-reveal>{title}</h1>
      <div className="menu-night-opening-controls" data-menu-reveal>{categories}{action}</div>
    </div>
    {children}
  </div>;
}

export type MenuReturnPosition = { scrollY: number; entry: string };

export function SongMenuLink({ returning = false, entry = 'opening' }: { returning?: boolean; entry?: 'opening' | 'footer' }) {
  return <Link to={returning ? '/menu' : '/menu/songs'} className="menu-song-link" data-menu-song-entry={returning ? undefined : entry}>
    {returning && <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M19 12H5m7-7-7 7 7 7"/></svg>}
    {returning ? '返回菜單' : '查看歌單'}
    {!returning && <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3h3m11 1a3 3 0 1 1-3-3h3"/></svg>}
  </Link>;
}
