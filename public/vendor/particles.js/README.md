# particles.js 2.0.0

Unmodified official minified distribution, vendored from the upstream `2.0.0` tag:
https://github.com/VincentGarreau/particles.js/tree/2.0.0

MIT © 2015 Vincent Garreau; full notice in `LICENSE.md`.
No transitive dependencies, runtime CDN, npm package or lockfile change.
Loaded as a classic script: upstream uses `arguments.callee`, so it must not be
converted directly into a strict ES module. Local TypeScript declarations and
the React lifecycle adapter live in `src/client/pages/public/sakura/`.

The adapter disables native anonymous input/resize listeners and native loops,
owns cleanup, caps drawing at 30fps, and replaces only the per-particle repulse
callback with a bounded gentle push. It also uses the per-particle draw hook to
sample one of three atlas cells with random orientation/mirroring. Native movement,
updates and recycling remain in use. Upstream's global loader/helpers stay cached after unmount; no
instance, canvas, input listener, resize observer or animation loop is retained.

The active artwork `public/design/sakura-petals.png` is a three-cell transparent
sprite sheet generated with ImageGen for this project, rather than sourced from
an asset library. The earlier single-petal SVG/PNG are unused local drafts, excluded from release.
PNG is used to avoid upstream's per-particle SVG recoloring and Blob URL creation.
Image transparency is set on the decoration layer because upstream does not apply
its particle opacity setting to PNG drawing. The vendored file alone is excluded
from ESLint; the integration remains subject to strict TypeScript and ESLint.
