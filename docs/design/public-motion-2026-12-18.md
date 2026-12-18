# 公開頁柔和動態與滿版載入 · 本機候選

2026-12-18。使用者確認前兩批本機 UI，授權接續前台柔和動態，新增初次進站與一般公開頁切換的滿版載入；初次油紙傘約佔畫面下半部。本輪不推送、不部署。

## 呈現與範圍

- 初次進站：和紙滿版、深梅店名、簡短文字，酒紅油紙傘從約 53% 畫面高度開始，延伸出下緣。傘直徑取 `max(72vw,82vh)`，每圈 24 秒。
- 同一份頁面文件後續公開頁切換／資料載入：相同滿版紙面、較短文案與較小的傘，每圈 16 秒。重新整理文件後重新視為首次；由公開頁進後台再返回同一文件則使用一般版。
- 不顯示假進度條或百分比。依 Staging 回饋，首次載入最短展示 1,800ms、切頁 800ms，資料就緒且達到最短時間後再淡出 180ms；計時與實際載入重疊，慢載入不在完成後重算最低時間。減少動態效果設定略過刻意停留與淡出；Escape 保留原有略過能力。首次畫面從 React 掛載開始，未新增 JavaScript 執行前的 HTML bootstrap 畫面。
- 使用既有 Feedback 的 loading 狀態登記等待項目，以及已在 DOM 中的非 lazy 圖片 load/error；不等待所有下方相簿、CSS 背景或整站資源，也不建立額外的 API 請求。
- 錯誤狀態解除遮罩，回到原本錯誤內容與重試按鈕；保留頁面自身的載入／空資料／錯誤提示。
- 可用「先查看頁面」或 Escape 跳過當頁遮罩；只解除遮罩，不取消讀取或宣告成功。換頁重新依實際狀態顯示一般版。
- 遮罩期間公開內容 inert／aria-hidden、鎖定背景捲動，Tab 留在退出按鈕；結束後還原捲動並將焦點送至 main。
- 首頁簡介／公告／店員入口、關於頁段落及相簿一次性淡入 220ms、位移 5px；內容一直存在並可操作，沒有長序列、粒子或視差。
- prefers-reduced-motion 啟用時取消傘旋轉、淡入位移及遮罩淡出，並監聽偏好變更。後台、POS 與權限／首次強制改密碼流程不進入此載入邊界。

## 實作位置

- `src/client/pages/public/public-experience.tsx`：滿版畫面、公開頁生命週期、焦點與動態偏好。
- `src/client/pages/public/public-experience.css`：品牌呈現與 RWD／減少動態。
- `src/client/components/ui/public-pending.ts`：純前端 loading 登記；沒有 context 的後台 Feedback 不執行登記。
- `src/client/components/ui/feedback.tsx`：接入既有 loading 呈現；資料與請求仍由原 feature 管理。
- `src/client/pages/public/design-site.tsx`：只在公開版型接入，以 pathname 作為換頁邊界。未改 API、驗證、權限或後端。

## 素材

正式引用：[loading-wagasa.webp](../../public/design/loading-wagasa.webp)，768 × 768，透明背景，109,952 bytes。使用內建 imagegen 產生，再用現有 sips／cwebp 縮放及編碼；沒有新增套件。原 PNG 留在忽略目錄 `.wrangler/ui-motion-preview/wagasa-source.png`。

生成提示詞：

> Use case: stylized-concept. Create ONE isolated Japanese wagasa oil-paper umbrella asset for Oborozuki-in traditional Japanese moonlit tea house website loading screen. Perfectly overhead orthographic TOP VIEW, symmetrical circular canopy with central hub precisely centered so CSS rotation spins evenly. Entire opened circular canopy visible, no handle visible, no tilt, no perspective. Deep muted burgundy/wine red oiled washi paper (#713e4b, oxblood shades), delicate natural bamboo radial ribs, subtle hand-crafted paper grain, elegant aged but immaculate quiet traditional Japanese material. Slight painterly realism matching refined washi textures, no ornate pattern, no text, no cherry blossom decorations on canopy, no branding, no extra objects, no cast shadow outside canopy. Object centered with even transparent margins around full circle, 1:1 square composition, genuinely transparent background with clean alpha edges. Must read as oil-paper umbrella, not flat icon or pinwheel.

## 本機預覽與補測

- [可停留檢視的滿版展示與互動測試頁](http://127.0.0.1:4173/.wrangler/ui-motion-preview/)
- [真實 API 首頁](http://127.0.0.1:4173/)
- 展示頁位於忽略目錄，手動展示可停留，與正式載入時間分開。可選本機真實 API 或隔離慢載入／錯誤／空資料；模擬攔截只存在展示頁。請求紀錄僅保留公開路徑與狀態，沒有帳密／回應資料。
- lint、前端 TypeScript、git diff --check 通過。
- 1440 × 1000 桌面及 390 × 844 手機查看初次與一般畫面。手機傘面 top=447.3px，約 53%；傘動畫名稱 wagasa-turn。
- 844 × 390 橫向尺寸：文字底部約 139.7px，傘面開始約 206.7px，沒有互相遮擋。
- 初次／換頁：遮罩期間背景不可操作，資料結束後 overlay=0、body overflow 還原、焦點 MAIN。
- 隔離 1.8 秒慢載入：首頁兩種 API 各一次完成；StrictMode 同時保留原先開發環境的一次已取消請求。菜單換頁一種 API 一次完成、一次 StrictMode 已取消。
- 503 錯誤：首頁兩個原有錯誤提示正常顯示；重試只增加一次 staff 請求，遮罩均正常解除。
- Escape 跳過時 overlay=0、仍有兩個 loading 提示，沒有中止原讀取。
- 同一段快速操作中，首頁尚未完成時切店員，再切關於頁：舊 API 全部依原 abort 清理，關於頁沒有額外公開 API 請求，遮罩與捲動鎖定沒有殘留。
- 真實首頁與菜單換頁讀取成功，瀏覽器 error/warn 紀錄為空。POS 公開邊界=0、遮罩=0。
- Tab 焦點留在遮罩退出按鈕，Escape 可退出。減少動態展示傳入相同 reduced 分支，computed animation=none、transition=0s；此輪未切換作業系統偏好本身。

未執行全套 E2E、KDF、CLI、完整建置、遠端 CPU 量測或 Staging 人工驗收。公開 API 邏輯未改；本輪新增的行為是前端遮罩、動畫與焦點管理。

## 同日回饋：正式環境不顯示右下角按鈕

使用者指定 Staging、Production 不出現「先查看頁面」。PublicLoadingScreen 預設不渲染按鈕；只有忽略目錄中的手動展示明確傳入 showContinue，正式 PublicExperience 不傳入。這不是 CSS 隱藏，也不依賴環境變數。無按鈕時焦點留在載入 dialog 本身，Tab 不進入背後內容，Escape 的既有退出能力與自動結束保留。此修訂仍僅本機，未部署。

## Staging 驗收回饋：讀取畫面停留時間

使用者確認本機 1,800ms／800ms 最短顯示方案，授權合入 dev 並部署 Staging。起點為 `e99f28f`，fetch 後 dev 與 origin/dev 一致；僅提交本次元件、對應 E2E 與本文件，其他工作樹編輯保留。沿用 dev → Staging 自動部署，不操作 Production 或資料庫。

- 桌面 1440 × 900、手機 390 × 844 實看初次與切頁畫面，原有文字／油紙傘排版與無按鈕狀態正常。
- 4 項隔離 Chromium E2E 通過：快速頁最短時間後淡出；慢請求跨過最短時間仍繼續等待且就緒後只淡出；減少動態略過刻意停留；Escape 退出仍保持原請求。請求次數仍為店員、菜單各一次，錯誤可正常退出、捲動與焦點還原。
- 發布前 `npm run ci:check` 通過 lint、全部 TypeScript、30 檔／110 項測試與正式建置。沒有新增套件或改動 Worker 邏輯；未重新量測雲端 CPU。實際提交與線上資產確認見交付訊息。
