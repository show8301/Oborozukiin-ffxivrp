import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PublicPendingContext } from '../../components/ui/public-pending';
import './public-experience.css';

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

export function PublicLoadingScreen({ initial, leaving = false, reduced = false, showContinue = false, onContinue }: {
  initial: boolean; leaving?: boolean; reduced?: boolean; showContinue?: boolean; onContinue: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  useEffect(() => { (button.current ?? screen.current)?.focus({preventScroll:true}); }, []);
  return <div ref={screen} tabIndex={-1} className={`public-loading ${initial ? 'is-entrance' : 'is-page'}${leaving ? ' is-leaving' : ''}${reduced ? ' is-reduced' : ''}`}
    role="dialog" aria-modal="true" aria-labelledby="public-loading-title"
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); onContinue(); }
      if (event.key === 'Tab') { event.preventDefault(); (button.current ?? screen.current)?.focus(); }
    }}>
    <div className="public-loading-copy">
      <p className="public-loading-eyebrow">月色深處，留一席給你</p>
      <h2 id="public-loading-title">{initial ? '朧月館' : '片刻，續一席月夜'}</h2>
      <p className="public-loading-message" role="status">{initial ? '正在為您備好一席月夜…' : '正在讀取頁面內容…'}</p>
    </div>
    <div className="public-loading-umbrella" aria-hidden="true"><img src="/design/loading-wagasa.webp" alt="" width="768" height="768" fetchPriority="high" /></div>
    {showContinue && <button ref={button} type="button" className="public-loading-continue" onClick={onContinue}>先查看頁面 →</button>}
  </div>;
}

// Keyed by pathname at the public layout only. Admin/POS never enter this boundary.
export function PublicExperience({ children }: { children: ReactNode }) {
  const [initial] = useState(() => !enteredPublicSite);
  const [pending, setPending] = useState<Set<symbol>>(() => new Set());
  const [started, setStarted] = useState(false), [visible, setVisible] = useState(true);
  const [bypassed, setBypassed] = useState(false), [revealed, setRevealed] = useState(false);
  const [minimumElapsed, setMinimumElapsed] = useState(false);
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
  const shown = !bypassed && (busy || visible);
  useEffect(() => {
    if (!shown) return;
    // Cap the overlay, not the request: available content remains usable while
    // individual sections keep their existing loading/error handling.
    const timer = window.setTimeout(() => { setBypassed(true); setRevealed(true); }, 30_000);
    return () => window.clearTimeout(timer);
  }, [shown]);
  useEffect(() => {
    if (!shown || reduced) { setMinimumElapsed(true); return; }
    setMinimumElapsed(false);
    // Count from presentation, alongside real loading, rather than after it.
    const timer = window.setTimeout(() => setMinimumElapsed(true), initial && !revealed ? 1800 : 800);
    return () => window.clearTimeout(timer);
  }, [shown, reduced, initial, revealed]);
  useEffect(() => {
    if (busy) { setVisible(true); return; }
    if (!minimumElapsed) return;
    const finish = () => { setVisible(false); setRevealed(true); };
    if (reduced) { finish(); return; }
    const timer = window.setTimeout(finish, 180);
    return () => window.clearTimeout(timer);
  }, [busy, reduced, minimumElapsed]);
  useLayoutEffect(() => {
    if (!shown) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, [shown]);
  useEffect(() => {
    if (!shown && started) content.current?.querySelector<HTMLElement>('main')?.focus({preventScroll:true});
  }, [shown, started]);
  useEffect(() => {
    const root = content.current;
    if (!root || reduced) return;
    const elements = root.querySelectorAll<HTMLElement>('.home-story, .home-announcements, .home-staff, .about-content > section, .album-print');
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed'); observer.unobserve(entry.target);
      }
    }, {threshold:0.08});
    elements.forEach(element => { element.classList.add('public-reveal'); observer.observe(element); });
    // Profiles and albums arrive after the existing API request; no polling or extra reads.
    const mutations = new MutationObserver(() => {
      root.querySelectorAll<HTMLElement>('.album-print:not(.public-reveal)').forEach(element => {
        element.classList.add('public-reveal'); observer.observe(element);
      });
    });
    mutations.observe(root, {childList:true, subtree:true});
    return () => {
      observer.disconnect(); mutations.disconnect();
      root.querySelectorAll('.public-reveal').forEach(element => element.classList.remove('public-reveal', 'is-revealed'));
    };
  }, [reduced]);
  return <PublicPendingContext.Provider value={register}>
    <div ref={content} inert={shown} aria-hidden={shown || undefined} className={'public-experience-content'+(shown?' is-loading':'')}>{children}</div>
    {shown && <PublicLoadingScreen initial={initial && !revealed} leaving={!busy && minimumElapsed} reduced={reduced} onContinue={() => { setBypassed(true); setRevealed(true); }} />}
  </PublicPendingContext.Provider>;
}
