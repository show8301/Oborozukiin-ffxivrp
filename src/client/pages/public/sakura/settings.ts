/** Public decoration only. Radius is in CSS pixels; speed uses the native 60Hz unit. */
export const SAKURA = {
  desktopCount: 24,
  mobileCount: 9,
  mobileBreakpoint: 767,
  minRadius: 5,
  maxRadius: 10,
  opacity: .75,
  speed: 1,
  // Additional vertical CSS pixels per 60Hz step, based on scroll velocity.
  scrollInfluence: .22,
  scrollMinStep: 1.25,
  scrollMaxStep: 4,
  mobileScrollMaxStep: 2.75,
  scrollResponseMs: 55,
  scrollSettleMs: 230,
  repulseRadius: 170,
  repulseStep: 2.2,
  framesPerSecond: 30,
  image: '/design/sakura-petals.png',
  spriteColumns: 3,
  script: '/vendor/particles.js/particles-2.0.0.min.js',
} as const;
