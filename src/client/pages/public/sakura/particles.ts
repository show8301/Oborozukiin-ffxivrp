import { SAKURA } from './settings';

// Only the upstream surface used by this adapter; no untyped global dependency.
export interface Petal { x: number; y: number; radius: number; variant?: number; angle?: number; draw?: () => void }
export interface ParticleInstance {
  pJS: {
    canvas: { el: HTMLCanvasElement; w: number; h: number; ctx: CanvasRenderingContext2D };
    tmp: { img_obj?: HTMLImageElement };
    particles: { array: Petal[]; number: { value: number }; move: { speed: number; enable: boolean } };
    interactivity: { events: { onhover: { enable: boolean; mode: string } }; status: string };
    fn: {
      particlesCreate: () => void; particlesEmpty: () => void;
      particlesDraw: () => void; canvasSize: () => void;
      modes: { repulseParticle: (petal: Petal) => void };
      vendors: { init: () => void; draw: () => void };
    };
  };
}
declare global {
  interface Window {
    particlesJS?: (id: string, config: object) => void;
    pJSDom?: ParticleInstance[];
  }
}

let library: Promise<void> | undefined;
export function loadParticles() {
  if (window.particlesJS) return Promise.resolve();
  library ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SAKURA.script;
    script.async = true;
    script.onload = () => {
      script.onload = script.onerror = null;
      if (window.particlesJS) resolve();
      else { script.remove(); reject(new Error('particles.js unavailable')); }
    };
    script.onerror = () => {
      script.onload = script.onerror = null;
      script.remove(); reject(new Error('particles.js failed to load'));
    };
    document.head.append(script);
  }).catch((error: unknown) => { library = undefined; throw error; });
  return library;
}

export function createPetals(host: HTMLDivElement) {
  let disposed = false, paused = false, initialized = false, frame = 0, previous = 0;
  let pointer: { x: number; y: number } | undefined;
  let step = 1;
  let scrollPosition = window.scrollY, scrollWind = 0;
  const resetScrollWind = () => { scrollPosition = window.scrollY; scrollWind = 0; };
  const mobile = () => window.innerWidth <= SAKURA.mobileBreakpoint;
  const count = () => mobile() ? SAKURA.mobileCount : SAKURA.desktopCount;
  // Native listeners are anonymous and cannot be removed safely. Disable them;
  // the adapter owns passive pointer input, resize, visibility and the sole loop.
  window.particlesJS?.(host.id, {
    particles: {
      number: { value: count(), density: { enable: false } },
      shape: { type: 'image', image: { src: SAKURA.image, width: 384, height: 128 } },
      size: { value: SAKURA.maxRadius, random: false, anim: { enable: false } },
      opacity: { value: 1, random: false, anim: { enable: false } },
      line_linked: { enable: false },
      move: { enable: false, speed: SAKURA.speed, direction: 'bottom', random: false, straight: false, out_mode: 'out', bounce: false, attract: { enable: false } },
    },
    interactivity: { events: { onhover: { enable: false }, onclick: { enable: false }, resize: false } },
    retina_detect: false,
  });
  const instance = window.pJSDom?.find(entry => entry.pJS.canvas.el.parentElement === host);
  if (!instance) throw new Error('particles.js did not initialize');
  const p = instance.pJS;
  const canvas = p.canvas.el;
  canvas.setAttribute('aria-hidden', 'true');
  const seed = () => {
    const variants: number[] = [];
    for (const petal of p.particles.array) {
      // Draw without replacement in each small batch, so even mobile has variety.
      if (!variants.length) variants.push(...Array.from({ length: SAKURA.spriteColumns }, (_, i) => i));
      const variant = variants.splice(Math.floor(Math.random() * variants.length), 1)[0] ?? 0;
      const angle = Math.random() * Math.PI * 2;
      const mirror = Math.random() < .5 ? -1 : 1;
      petal.radius = SAKURA.minRadius + Math.random() * (SAKURA.maxRadius - SAKURA.minRadius);
      petal.variant = variant; petal.angle = angle;
      // Upstream supports one shared image, not random images/rotation. Override
      // only its per-particle draw hook; native motion/recycling remain intact.
      petal.draw = () => {
        const image = p.tmp.img_obj;
        if (!image) return;
        const sourceWidth = image.naturalWidth / SAKURA.spriteColumns;
        const width = petal.radius * 2;
        const height = width * image.naturalHeight / sourceWidth;
        const ctx = p.canvas.ctx;
        ctx.save(); ctx.translate(petal.x, petal.y); ctx.rotate(angle); ctx.scale(mirror, 1);
        ctx.drawImage(image, variant * sourceWidth, 0, sourceWidth, image.naturalHeight, -width / 2, -height / 2, width, height);
        ctx.restore();
      };
    }
  };
  const init = p.fn.vendors.init;
  p.fn.vendors.init = () => {
    if (disposed) return; // An outstanding native image load may finish after unmount.
    init(); seed(); initialized = true;
    host.dataset.state = paused ? 'paused' : 'running';
  };
  // Native repulse displaces up to 50px/frame with no strength setting. Use its
  // per-particle hook for a bounded, distance-eased push; no package source edit.
  p.fn.modes.repulseParticle = petal => {
    if (!pointer || mobile()) return;
    const dx = petal.x - pointer.x, dy = petal.y - pointer.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= SAKURA.repulseRadius) return;
    const force = SAKURA.repulseStep * (1 - distance / SAKURA.repulseRadius) ** 2 * step;
    petal.x += (distance ? dx / distance : 1) * force;
    petal.y += (distance ? dy / distance : 0) * force;
  };
  // The native update calls the repulse hook only when hover is enabled.
  // Enabling it after construction avoids registering native event listeners.
  const interaction = p.interactivity;
  interaction.events.onhover.enable = true;
  interaction.events.onhover.mode = 'repulse';
  interaction.status = 'mousemove';
  p.particles.move.enable = true;
  const draw = (time: number) => {
    frame = 0;
    if (disposed || paused || !initialized) return;
    const elapsed = time - previous;
    if (!previous || elapsed >= 1000 / SAKURA.framesPerSecond) {
      const duration = Math.min(previous ? elapsed : 1000 / SAKURA.framesPerSecond, 70);
      step = duration / (1000 / 60);
      const currentScroll = window.scrollY;
      const scrollDelta = currentScroll - scrollPosition;
      scrollPosition = currentScroll;
      // Sample the existing animation loop instead of installing a scroll or
      // wheel handler. The wind adds vertical motion before native recycling.
      if (document.body.style.overflow === 'hidden') {
        resetScrollWind();
      } else {
        const maxWind = mobile() ? SAKURA.mobileScrollMaxStep : SAKURA.scrollMaxStep;
        const target = scrollDelta === 0 ? 0 : -Math.sign(scrollDelta) * Math.min(maxWind,
          Math.max(SAKURA.scrollMinStep, Math.abs(scrollDelta) / step * SAKURA.scrollInfluence));
        const smoothing = 1 - Math.exp(-duration / (target === 0 ? SAKURA.scrollSettleMs : SAKURA.scrollResponseMs));
        scrollWind += (target - scrollWind) * smoothing;
      }
      p.particles.move.speed = SAKURA.speed * step;
      for (const petal of p.particles.array) petal.y += scrollWind * step;
      p.fn.particlesDraw(); previous = time;
    }
    frame = requestAnimationFrame(draw);
  };
  p.fn.vendors.draw = () => {
    if (!disposed && !paused && initialized && !frame) frame = requestAnimationFrame(draw);
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && !mobile()) pointer = { x: event.clientX, y: event.clientY };
  };
  const leave = () => { pointer = undefined; };
  window.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave, { passive: true });
  window.addEventListener('blur', leave);
  const resize = new ResizeObserver(() => {
    if (!initialized || disposed) return;
    resetScrollWind();
    p.canvas.w = host.clientWidth; p.canvas.h = host.clientHeight;
    p.fn.canvasSize();
    // Preserve positions on resize; rebuild only when crossing the mobile tier.
    if (p.particles.number.value !== count()) {
      p.particles.number.value = count(); p.fn.particlesEmpty(); p.fn.particlesCreate(); seed();
    } else for (const petal of p.particles.array) {
      petal.x = Math.min(petal.x, p.canvas.w); petal.y = Math.min(petal.y, p.canvas.h);
    }
  });
  resize.observe(host);
  return {
    pause(value: boolean) {
      paused = value; previous = 0; resetScrollWind(); leave();
      host.dataset.state = value ? 'paused' : initialized ? 'running' : 'loading';
      if (value) { cancelAnimationFrame(frame); frame = 0; }
      else p.fn.vendors.draw();
    },
    destroy() {
      disposed = true; cancelAnimationFrame(frame); frame = 0;
      resize.disconnect();
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
      p.fn.particlesEmpty(); canvas.remove();
      if (window.pJSDom) window.pJSDom = window.pJSDom.filter(entry => entry !== instance);
    },
  };
}
