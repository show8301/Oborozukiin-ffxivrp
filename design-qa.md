# 公開網站靜態細調 QA · 2026-12-10

final result: passed

## 視覺基準與範圍

以 `docs/design/homepage/moon-garden.png`、`docs/design/interior/about-v2.png`、`staff-v2.png`、`menu.png`、`rankings.png` 及店方本輪五項修改為基準。這次是現有設計的指定細調，非原稿逐像素複製。新增的掛軸、直式繪馬、單品紙底與前三名區域是刻意改動；共用頁首及 Banner 延續已部署版本。

## 證據

`docs/design/refinement-2026-12-10/` 包含瀏覽器渲染截圖：home、about、staff、menu 的 desktop/mobile，rankings-guests-desktop、rankings-staff-desktop/mobile。桌面 CSS viewport 1440×1000、手機390×844，影像1440或390像素寬，密度1；完整頁高隨內容。來源稿含桌面與手機合成畫面，對照板裁去手機部分後等比例縮至700px寬，非相同像素密度，僅比較材質、品牌與構圖。未把比例差異當成缺陷。

已在同一圖像中查看 `menu-comparison.jpg`、`staff-comparison.jpg`、`rankings-comparison.jpg`，並另開原尺寸桌面／手機截圖檢查文字與素材細節。直式繪馬及叶結び已以原尺寸素材與 staff-desktop 畫面確認透明輪廓、直書及選取差異。手機掛軸及排行榜以全頁390px原尺寸查看，沒有以縮圖代替細節驗收。

## 發現與修正歷程

1. [P2，已修正] 直式姓名的末尾 A/B/C 換至第二列。加上 white-space:nowrap，重新取得 staff-desktop.jpg，確認姓名維持同一直行。
2. [P2，已修正] 手機熱門榜第二／三名的欄寬受 :not(.rank-1) 特異性影響，照片位置不一致。將共用布局規則與名次 margin 分開。重新取得 rankings-staff-mobile.jpg，確認三列對齊。
3. [P2，已修正] 手機掛軸照片與上下裝裱邊緣過近。增加內距，重新取得 staff-mobile.jpg，照片及 RP 標籤均在和紙內。

## 五項檢查

- 字體：延續系統繁中正文與明體標題。標題、姓名與金額可讀，繪馬直書無折行。正式字型檔仍待定。
- 間距：首頁兩個橫列分開；About 故事／須知／流程上下排；手機前三名改直列，4～10名保留細線列表。320與390px無水平溢出。
- 色彩：夜藍、和紙白、深梅與灰櫻沿用既有 tokens。資料文字置於淡色紙面；選取具有 aria-pressed，繪馬另有叶結び造型區別。
- 圖像：使用真透明 WebP，無矩形去背底；掛軸花瓣在邊角，單品照片未被裁成裝飾。掛軸手機採拉長背景，是此靜態版的適應策略。
- 文案：About、公告為示意並標示；地址待提供。熱門榜為人氣示意值，未聲稱實際公式。客榜保留並列1、2、2、4。

## 操作與驗證

- 瀏覽器確認桌面繪馬切換個人區、手機展卷後選 B 並收合、客人與店員榜切換。
- 五頁桌面及390px檢視，另檢查320px staff/menu/rankings scrollWidth=320。
- 瀏覽器 console error 記錄為空。
- `npm run ci:check` 通過 lint、前後端型別、12項測試及 build。初次沙箱執行因 Wrangler 日誌／Vitest 監聽埠權限失敗，獲准後重跑通過。
- 本次未另跑 Playwright CLI E2E；互動與RWD以 in-app browser 驗證。減少動態 CSS 規則保留，未做作業系統偏好切換實測。

## 後續

[P3] 待店方真實照片、文案及實際人數後重驗繪馬長姓名與多名排列。手機掛軸可另出直向素材以減少背景伸長。正式熱門榜統計方式是產品待決事項，不影響此靜態評審版。
