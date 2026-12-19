# Public typography

Public pages prefer The Peak Font (隨峰體), Beta 0.102. Iansui (芫荽) and Noto Serif TC provide missing-glyph fallbacks. These fonts are self-hosted; no runtime package or third-party font request is required.

## The Peak Font

- Official source: https://cjkfonts.io/blog/ThePeakFont
- Download: https://cjkfonts.io/downloadfont?font_id=cjkfonts_003&v=0.02
- Downloaded 2026-12-19; TTF metadata identifies SIL Open Font License 1.1.
- Retain the adjacent `the-peak-OFL.txt` when distributing.
- Maps 6,234 Unicode characters. Homepage character 謐 falls back to Iansui.
- The approved Staging preview retains the original 7,313,996-byte TTF. WOFF2 conversion/subsetting and cold mobile loading performance remain pending before Production release; this change does not add tooling dependencies.

## Fallback fonts

Google Fonts unicode-range WOFF2 subsets, fetched 2026-12-19. Browsers request only subsets containing displayed glyphs. Retain `iansui-OFL.txt` and `notoseriftc-OFL.txt`.

- https://fonts.google.com/specimen/Iansui
- https://fonts.google.com/noto/specimen/Noto+Serif+TC
- https://github.com/ButTaiwan/iansui
