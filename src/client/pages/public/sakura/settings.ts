/** Public decoration only. Radius is in CSS pixels; speed uses the native 60Hz unit. */
export const SAKURA = {
  desktopCount: 24,
  mobileCount: 9,
  mobileBreakpoint: 767,
  minRadius: 5,
  maxRadius: 10,
  opacity: .75,
  speed: 1,
  repulseRadius: 170,
  repulseStep: 2.2,
  framesPerSecond: 30,
  image: '/design/sakura-petals.png',
  spriteColumns: 3,
  script: '/vendor/particles.js/particles-2.0.0.min.js',
} as const;
