import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { PublicPendingContext, usePublicPending } from '../../components/ui/public-pending';
import { PublicPageReadyContext } from '../../components/ui/public-page-ready';
import './public-experience.css';
import { usePublicMotion } from './use-public-motion';
import { PUBLIC_LOADING_TIMING, usePublicLoading } from './use-public-loading';
import { useBookletMotion } from './use-booklet-motion';
import './paper-door.css';
import { useHomepageMotion } from './use-homepage-motion';
import './entrance-sweep.css';

let enteredPublicSite = false;
export const PUBLIC_PAGE_INDICATOR_DELAY = 600;

// Read the visible header row, excluding the reserved sticky space and mobile
// menu. Keep the paper doors attached to that edge during a route handoff.
export function publicHeaderBottom(root: ParentNode | null = document): number {
  const header = root?.querySelector<HTMLElement>('.site-header');
  const row = header?.querySelector<HTMLElement>('.header-inner');
  if (header?.closest('.home-renewal') && row) return row.getBoundingClientRect().height;
  const brand = header?.querySelector<HTMLElement>('.site-brand');
  if (!header || !brand) return 0;
  const frame = header.getBoundingClientRect(), mark = brand.getBoundingClientRect();
  return Math.max(0, mark.bottom + Math.max(0, mark.top - frame.top));
}


function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

export function PublicLoadingScreen({ initial, leaving = false, released = false, reduced = false, showContinue = false, doorClosed = false, headerHeight = 0, onClosed, onContinue }: {
  onClosed?: () => void; doorClosed?: boolean; headerHeight?: number; initial: boolean; leaving?: boolean; released?: boolean; reduced?: boolean; showContinue?: boolean; onContinue: () => void;
}) {
  const timing=PUBLIC_LOADING_TIMING[initial?'entrance':'page'];
  const timingStyle={
    '--public-header-height':`${headerHeight}px`,
    '--loading-close-duration':`${PUBLIC_LOADING_TIMING.page.close}ms`,
    '--loading-background-duration':`${timing.background}ms`,
    '--loading-tail-duration':`${timing.exit-timing.background}ms`,
    '--loading-fold-duration':`${PUBLIC_LOADING_TIMING.page.fold}ms`,
    '--loading-tip-duration':`${PUBLIC_LOADING_TIMING.page.tip}ms`,
  } as CSSProperties;
  const button = useRef<HTMLButtonElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [assetsReady, setAssetsReady] = useState(false);
  const [brandFailed, setBrandFailed] = useState(false);
  // Visual feedback is delayed independently from data readiness and the door.
  // Cancel before showing on a fast load; never hold the page for this cue.
  const [indicatorShown, setIndicatorShown] = useState(false);
  useEffect(() => {
    if (initial || leaving || released) return;
    const delay = reduced ? 0 : PUBLIC_PAGE_INDICATOR_DELAY + (doorClosed ? 0 : PUBLIC_LOADING_TIMING.page.minimum);
    const timer = window.setTimeout(() => setIndicatorShown(true), delay);
    return () => window.clearTimeout(timer);
  }, [initial, leaving, released, reduced, doorClosed]);

  usePublicPending(initial && !assetsReady);
  useLayoutEffect(() => {
    if (!initial) return;
    const images = [...(screen.current?.querySelectorAll('img') ?? [])];
    const check = () => { if (images.every(image => image.complete)) setAssetsReady(true); };
    images.forEach(image => { image.addEventListener('load', check); image.addEventListener('error', check); });
    check();
    return () => images.forEach(image => { image.removeEventListener('load', check); image.removeEventListener('error', check); });
  }, [initial]);
  useEffect(() => { if(!released)(button.current ?? screen.current)?.focus({preventScroll:true}); }, [released]);
  return <div ref={screen} style={timingStyle} tabIndex={released?undefined:-1} inert={released} className={`public-loading ${initial ? 'is-entrance' : 'is-page'}${leaving ? ' is-leaving' : ''}${doorClosed ? ' is-door-closed' : ''}${!initial && indicatorShown ? ' is-indicator-visible' : ''}${reduced ? ' is-reduced' : ''}${released ? ' is-released' : ''}`}
    role={released?'presentation':'dialog'} aria-modal={released?undefined:true} aria-hidden={released||undefined} aria-labelledby={released?undefined:'public-loading-title'}
    onKeyDown={event => {
      if (released) return;
      if (event.key === 'Escape') { event.preventDefault(); onContinue(); }
      if (event.key === 'Tab') { event.preventDefault(); (button.current ?? screen.current)?.focus(); }
    }}>
    {!initial && <div className="paper-door-panels" aria-hidden="true" onAnimationEnd={event => {
      if (event.animationName === 'paper-door-close-left' && event.target === event.currentTarget.firstElementChild) onClosed?.();
    }}>{[0,1].map(door => <span key={door}><span className="shoji-grid">{Array.from({length:24},(_,cell)=><i key={cell}/>)}</span></span>)}</div>}
    <div className="public-loading-veil"><div className="public-loading-backdrop" aria-hidden="true"/>
    <div className="public-loading-copy">
      {!initial&&<p className="public-loading-eyebrow">月色深處，留一席給你</p>}
      <h2 id="public-loading-title" className={initial?'public-loading-brand entrance-brand-stack':undefined} aria-label={initial?'朧月館':'讀取中'}>{initial ? <>{brandFailed?<span className="entrance-brand-fallback">朧月館</span>:<img className="entrance-brand-vertical" src="/brand/ozi-brand-vertical.png" alt="" width="500" height="1000" fetchPriority="high" onError={()=>setBrandFailed(true)} />}<img className="entrance-brand-symbol" src="/brand/ozi-logo.png" alt="" width="256" height="256" /></> : <><img className="paper-door-symbol" src="/brand/ozi-logo.png" alt="" width="90" height="90"/><span className="paper-door-label">讀取中</span></>}</h2>
      <p className={'public-loading-message'+(initial?' entrance-status':'')} role="status">{initial ? '正在為您備好一席月夜…' : '正在讀取頁面內容…'}</p>
    </div></div>
    {initial && <div className="public-loading-umbrella" aria-hidden="true"><div className="public-wagasa-spin"><img src="/design/loading-wagasa.webp" alt="" width="768" height="768" fetchPriority="high" /></div></div>}
    {showContinue && !released && <button ref={button} type="button" className="public-loading-continue" onClick={onContinue}>先查看頁面 →</button>}
  </div>;
}

// Keyed by pathname at the public layout only. Admin/POS never enter this boundary.
export function PublicExperience({ children, doorClosed = false }: { children: ReactNode; doorClosed?: boolean }) {
  const [initial] = useState(() => !enteredPublicSite);
  const [pending, setPending] = useState<Set<symbol>>(() => new Set());
  const [started, setStarted] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const reduced = useReducedMotion();
  const register = useCallback((token: symbol) => {
    setPending(previous => new Set(previous).add(token));
    return () => setPending(previous => { const next = new Set(previous); next.delete(token); return next; });
  }, []);
  useLayoutEffect(() => { enteredPublicSite = true; }, []);
  useLayoutEffect(() => {
    const images = Array.from(content.current?.querySelectorAll<HTMLImageElement>('img:not([loading="lazy"])') ?? []);
    if (images.every(image => image.complete)) return;
    const release = register(Symbol('eager-public-images'));
    let released = false;
    const finish = () => { if (!released) { released = true; release(); } };
    const check = () => { if (images.every(image => image.complete)) finish(); };
    images.forEach(image => { image.addEventListener('load', check); image.addEventListener('error', check); });
    check();
    return () => {
      images.forEach(image => { image.removeEventListener('load', check); image.removeEventListener('error', check); });
      finish();
    };
  }, [register]);
  useEffect(() => {
    // Allow child loading registrations to settle before the first ready check.
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => setStarted(true)); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, []);
  const busy = !started || pending.size > 0;
  const loading=usePublicLoading(busy,reduced,initial,doorClosed);
  useLayoutEffect(() => {
    const measure = () => setHeaderHeight(publicHeaderBottom(content.current));
    measure();
    const header = content.current?.querySelector('.home-renewal .header-inner') ?? content.current?.querySelector('.site-header');
    const observer = window.ResizeObserver ? new ResizeObserver(measure) : undefined;
    if (header) observer?.observe(header);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [loading.cycle, loading.blocking]);

  useLayoutEffect(() => {
    if (!loading.blocking) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [loading.blocking]);
  useEffect(() => {
    if (!loading.blocking && started) content.current?.querySelector<HTMLElement>('main')?.focus({preventScroll:true});
  }, [loading.blocking, started]);
  // Prepare and start reveals beneath the existing fade, not after its removal.
  const unveiling = loading.leaving;
  usePublicMotion(content, !loading.blocking || unveiling, reduced);
  useHomepageMotion(content, !loading.blocking || unveiling, reduced);
  useBookletMotion(content, !loading.blocking || unveiling, reduced);
  return <PublicPendingContext.Provider value={register}><PublicPageReadyContext.Provider value={!loading.visible}>
    <div ref={content} inert={loading.blocking} aria-hidden={loading.blocking || undefined} className={'public-experience-content'+(initial&&loading.cycle===0?' is-first-entry':'')+(loading.blocking?' is-loading':'')+(unveiling?' is-unveiling':'')}>{children}</div>
    {loading.visible && <PublicLoadingScreen doorClosed={doorClosed && loading.cycle === 0} key={loading.cycle} headerHeight={headerHeight} initial={loading.initial} leaving={loading.leaving} released={!loading.blocking} reduced={reduced} onContinue={loading.skip} />}
  </PublicPageReadyContext.Provider></PublicPendingContext.Provider>;
}
