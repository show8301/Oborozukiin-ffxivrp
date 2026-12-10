# 照片筆觸與留白細調 · 2026-12-10

延續前輪靜態評審版。影響 PUB-01、STF-01、MENU-01／02、RANK-01，不修改業務規則或 API。

- 首頁店員照片由120×140增至220×260；手機由88×112增至132×176，320px以下112×156。橫列保留較多上下空間，入口移除外框。
- 店員掛軸增加左右與上下內距、內容垂直置中，手機相片／介紹保留更大間隔。
- 首頁店員、店員大照及菜單照片共用真透明乾筆遮罩，原始照片保留。邊緣有不規則缺口，露出底紙。隱藏照片角落的黑底示意標籤，頁尾仍保留示意說明。
- 菜單分類使用深梅毛筆一撇背景與月白文字，保留分類錨點連結和鍵盤焦點。
- 移除第一名和紙外的額外半透明矩形底色。

## 素材

均用內建 ImageGen 製作，保留 alpha。遮罩中心alpha254～255、外側0，使用CSS alpha mask，不依賴RGB顏色。筆觸只裁切透明空白並縮為WebP。

- `public/design/photo-brush-mask.webp`：768×768。最終提示：solid filled black ink rectangle, opaque central80%, overlapping Japanese broad brush strokes, irregular dry-bristle perimeter, no holes, true transparent exterior。初次白色遮罩生成出現中央透明洞，已捨棄；最終黑色遮罩已檢查中心非透明。
- `public/design/category-brush.webp`：768×285。提示：single muted dark plum #713e4b Japanese calligraphy swipe, broad left entry tapering right, solid center for white text, true transparent background, no text or paper。

## 驗證

桌面1440×1000、手機390×844及320×640，以in-app browser檢查。截圖保留在本目錄；完整驗證與比對記錄見 repository 根目錄 `design-qa.md` 最新一節。

- `public/design/menu-paper-clear-left.webp`：1000×667。以原單品和紙為編輯來源，保留暖白紙肌、外形、右上櫻花與右側月霧，移除左下整支櫻花及花瓣，讓左側55%保持素紙。只供菜單使用，榜單繼續使用原和紙。
