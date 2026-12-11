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

## 第二輪：筆觸、照片與置中（2026-12-10）

final result: passed

來源為前輪 `docs/design/refinement-2026-12-10/{home,staff,menu}-desktop.jpg` 與本輪使用者指定調整。實作證據在同目錄 `brush-pass/`。桌面1440×1000、手機390×844，完整頁面截圖密度1、寬1440或390px；320×640另外檢查無溢出。前後比較板同為700px等比例寬，未拉伸。已開啟同圖比較 `staff-comparison.jpg`、`home-comparison.jpg`，並以原尺寸 `menu-edge-comparison.jpg` 檢查照片邊緣與底圖枝條。

發現與修正：

- [P2，已修正] 初版照片遮罩生成有中央透明洞，檢查alpha後捨棄，改用中心254～255的實心墨色alpha遮罩。只使用其alpha，未修改原照片。瀏覽器確認店員臉部、茶杯、甜點主體都完整清楚。
- [P2，已修正] 單靠筆觸遮罩，菜單底紙的左下枝條仍會被照片部分遮住。重新編輯只供菜單的底紙，左55%保持素紙，櫻花留在右上；`menu-first-pass.jpg` 為修正前，`menu-desktop.jpg`／`menu-mobile.jpg` 為修正後。
- 首頁店員照片已放大，入口border=0。掛軸內距增加、內容垂直置中，手機照片與文字皆位於紙內。
- 第一名外層底色移除，瀏覽器computed background-color為rgba(0,0,0,0)，原和紙圖仍在。

五項檢查：字型／字級沿用前輪，分類白字位於濃梅筆觸中央且可讀；間距已比對首頁新橫列及掛軸四周留白；夜藍／和紙／梅色不變；照片邊緣為生成乾筆透明遮罩，無矩形硬邊，圖片原檔保留；文案沒有新增，示意說明仍在頁尾。無剩餘P0/P1/P2。

實際驗證：

- lint、client TypeScript通過；完整build通過。首次build有Wrangler日誌寫入EPERM，獲准後沙箱外重跑成功，所有新素材皆能解析。
- in-app browser確認菜單「茶點」連結跳至#sweets、手機展卷並選B後更新個人區及收合。
- 320px首頁／店員／菜單scrollWidth皆為320，390px實際檢視與存圖；console errors為空。
- 這次僅CSS／素材及figcaption樣式變更，未另跑單元、整合或Playwright CLI E2E。先前12項測試的結果屬上一輪，不冒充本輪重跑。

後續P3：筆觸濃淡與不規則程度可依店方評審再調；正式素材換入後重驗主體在遮罩內的裁切。

## 第三輪：照片連續淡出與分類文字（2026-12-11）

final result: passed

視覺基準為前輪brush-pass截圖及店方「邊緣逐漸融入和紙、不明顯分界」回饋。來源 `docs/design/refinement-2026-12-10/brush-pass/`，實作在 `docs/design/refinement-2026-12-11/`。桌面1440×1000、手機390×844，密度1，截圖寬分別1440／390px。staff-comparison.jpg與menu-comparison.jpg使用兩輪桌面同座標裁切、同像素密度並排，已直接開啟比對。

- [P2，已修正] 前輪照片乾筆硬邊過於明顯。新版alpha遮罩有連續半透明帶，實際截圖看得到照片向和紙淡出，中央臉部與茶杯清楚，無中央透明洞或不透明白框。
- [P2，已修正] 分類文字右下接近筆觸外緣。只移動內層span左5px上4px、line-height:1。390px實際局部截圖確認文字在濃色區，1440px及320px也檢視。錨點與焦點仍在完整原連結區。
- 字型、字級、色票與其他間距不變。文案不變。alpha圖保留原照片；圖像輪廓較前版柔和，主體未整張模糊。
- 茶點連結跳至#sweets，320px scrollWidth=320，console errors為空。
- lint、client TypeScript與build通過；未重跑單元／整合／Playwright CLI E2E，範圍只有圖片遮罩及文字定位。
- 無剩餘P0/P1/P2；正式照片換入後再檢查臉部與餐點在透明過渡區的位置。
