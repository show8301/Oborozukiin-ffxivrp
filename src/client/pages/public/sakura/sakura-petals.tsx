import { useEffect, useRef } from 'react';
import { createPetals, loadParticles } from './particles';
import { SAKURA } from './settings';
import './sakura.css';

export function SakuraPetals() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false, generation = 0;
    let effect: ReturnType<typeof createPetals> | undefined;
    const update = () => {
      const current = ++generation;
      if (reduced.matches) {
        effect?.destroy(); effect = undefined;
        element.dataset.state = 'reduced'; return;
      }
      if (effect) { effect.pause(document.hidden); return; }
      if (document.hidden) { element.dataset.state = 'paused'; return; }
      element.dataset.state = 'loading';
      void loadParticles().then(() => {
        if (disposed || current !== generation || reduced.matches || document.hidden) return;
        effect = createPetals(element);
        effect.pause(document.hidden);
      }).catch(() => { if (!disposed) element.dataset.state = 'unavailable'; });
    };
    reduced.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      disposed = true; ++generation;
      reduced.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      effect?.destroy();
    };
  }, []);
  return <div ref={host} id="public-sakura" className="public-sakura" aria-hidden="true" style={{ opacity: SAKURA.opacity }} />;
}
