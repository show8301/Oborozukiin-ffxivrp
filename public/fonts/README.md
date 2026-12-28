# Public typography

Public pages prefer The Peak Font Plus (隨峰體 Plus) 1.002. Iansui (芫荽) and Noto Serif TC provide missing-glyph fallbacks. These fonts are self-hosted.

## The Peak Font Plus

- Official source: https://cjkfonts.io/blog/ThePeakFontPlus
- Download: https://cjkfonts.io/downloadfont?font_id=cjkfonts_004&v=0.02
- Source `ThePeakFontPlus-Regular.ttf` (15,798,916 bytes), SIL Open Font License 1.1. Retain `the-peak-OFL.txt`.
- FontTools WOFF2 subsets `the-peak-plus-1.002-00.woff2` through `-31.woff2` cover all 16,739 mapped characters (including 茜、彾、謐) without overlap. The first file holds common UI text, others group remaining code points in ascending blocks of 512. Keep the matching unicode ranges in `src/client/pages/public/public-fonts.css`. Copy and staff updates require no regeneration. Rebuild and verify coverage when replacing the source font. Staging approved (dev `6925031`).

## Fallback fonts

Google Fonts unicode-range WOFF2 subsets, fetched 2026-12-19. Browsers request only subsets containing displayed glyphs. Retain `iansui-OFL.txt` and `notoseriftc-OFL.txt`.

- https://fonts.google.com/specimen/Iansui
- https://fonts.google.com/noto/specimen/Noto+Serif+TC
- https://github.com/ButTaiwan/iansui
