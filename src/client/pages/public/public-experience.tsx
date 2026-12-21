import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { PublicPendingContext } from '../../components/ui/public-pending';
import './public-experience.css';
import { usePublicMotion } from './use-public-motion';
import { PUBLIC_LOADING_TIMING, usePublicLoading } from './use-public-loading';
import { FoldingWagasa } from './folding-wagasa';
import { BrandMark } from './brand-mark';

let enteredPublicSite = false;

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

export function PublicLoadingScreen({ initial, leaving = false, released = false, reduced = false, showContinue = false, onContinue }: {
  initial: boolean; leaving?: boolean; released?: boolean; reduced?: boolean; showContinue?: boolean; onContinue: () => void;
}) {
  const timing=PUBLIC_LOADING_TIMING[initial?'entrance':'page'];
  const timingStyle={
    '--loading-background-duration':`${timing.background}ms`,
    '--loading-tail-duration':`${timing.exit-timing.background}ms`,
    '--loading-fold-duration':`${PUBLIC_LOADING_TIMING.page.fold}ms`,
    '--loading-tip-duration':`${PUBLIC_LOADING_TIMING.page.tip}ms`,
  } as CSSProperties;
  const button = useRef<HTMLButtonElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  useEffect(() => { if(!released)(button.current ?? screen.current)?.focus({preventScroll:true}); }, [released]);
  return <div ref={screen} style={timingStyle} tabIndex={released?undefined:-1} inert={released} className={`public-loading ${initial ? 'is-entrance' : 'is-page'}${leaving ? ' is-leaving' : ''}${reduced ? ' is-reduced' : ''}${released ? ' is-released' : ''}`}
    role={released?'presentation':'dialog'} aria-modal={released?undefined:true} aria-hidden={released||undefined} aria-labelledby={released?undefined:'public-loading-title'}
    onKeyDown={event => {
      if (released) return;
      if (event.key === 'Escape') { event.preventDefault(); onContinue(); }
      if (event.key === 'Tab') { event.preventDefault(); (button.current ?? screen.current)?.focus(); }
    }}>
    <div className="public-loading-backdrop" aria-hidden="true"/>
    <div className="public-loading-copy">
      <p className="public-loading-eyebrow">月色深處，留一席給你</p>
      <h2 id="public-loading-title" className={initial?'public-loading-brand':undefined} aria-label={initial?'朧月館':undefined}>{initial ? <BrandMark /> : '片刻，續一席月夜'}</h2>
      <p className="public-loading-message" role="status">{initial ? '正在為您備好一席月夜…' : '正在讀取頁面內容…'}</p>
    </div>
    <div className="public-loading-umbrella" aria-hidden="true"><div className="public-wagasa-spin">{initial?<img src="/design/loading-wagasa.webp" alt="" width="768" height="768" fetchPriority="high" />:<FoldingWagasa/>}</div></div>
    {showContinue && !released && <button ref={button} type="button" className="public-loading-continue" onClick={onContinue}>先查看頁面 →</button>}
  </div>;
}

// Keyed by pathname at the public layout only. Admin/POS never enter this boundary.
export function PublicExperience({ children }: { children: ReactNode }) {
  const [initial] = useState(() => !enteredPublicSite);
  const [pending, setPending] = useState<Set<symbol>>(() => new Set());
  const [started, setStarted] = useState(false);
  const content = useRef<HTMLDivElement>(null);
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
  const loading=usePublicLoading(busy,reduced,initial);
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
  return <PublicPendingContext.Provider value={register}>
    <div ref={content} inert={loading.blocking} aria-hidden={loading.blocking || undefined} className={'public-experience-content'+(loading.blocking?' is-loading':'')+(unveiling?' is-unveiling':'')}>{children}</div>
    {loading.visible && <PublicLoadingScreen key={loading.cycle} initial={loading.initial} leaving={loading.leaving} released={!loading.blocking} reduced={reduced} onContinue={loading.skip} />}
  </PublicPendingContext.Provider>;
}
