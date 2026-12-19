# 月曆／暫時密碼 UIUX 本機預覽

狀態：使用者已確認本機 UI，並授權將本輪調整合入 dev、部署 Staging。依 CALENDAR_AUTH_2026-12-19.md、SRS AUTH-01／SCH-09～10；既有業務規則、權限、API 與資料不變。

## 入口

- http://127.0.0.1:4173/admin/schedules ：管理員登入 → 館務管理 → 營業規劃管理。
- http://127.0.0.1:4173/staff-portal/schedules ：有本人綁定的 STAFF 登入 → 工作與帳號 → 營業日期與出勤回覆。
- http://127.0.0.1:4173/admin/users ：管理員登入 → 帳號與權限管理 → 新增帳號。

沿用既有 4173 開發服務與本機測試帳號；依使用者要求，本機 `e2e-admin` 已保留 ADMIN 並補 STAFF、綁定不公開的合成店員「本機介面預覽店員」，可直接查看本人頁；原密碼不變。僅本機資料調整，遠端不變。

## 改動

月份標題／切換、狀態說明與日期內容分層；桌面七欄，760px 以下逐日排列，手機不縮小七欄。今天／選中／營業／店休／已截止均有文字或圖示。日期維持開啟同一個 dialog，查看名單不觸發狀態寫入。

日期 dialog 分為營業時間、營業切換、本人意願或管理者代填、在職願意出勤名單、全部回覆及歷史備註、異動紀錄。展開完整回覆使用按鈕及 aria-expanded，沿用共用 MenuDialog 的焦點圈限。保留舊多場與 MAYBE。儲存中停用操作，成功／錯誤直接在 dialog 回饋；不做樂觀顯示，不增加送出步驟。

密碼操作集中於獨立容器，建立前後文字區分，複製／重生排齊。生成器、剪貼簿處理、建立成功後鎖定與關閉卸載清除沿用原程式，未改動憑證或安全規則。

## 參考

已瀏覽四個指定網站，只借鑑設計，沒有複製外部程式碼、素材或新增套件／付費服務：

- [MotionSites Dashboards](https://motionsites.ai/dashboards)：工具列及資訊密度分層。
- [React Bits Fade Content](https://reactbits.dev/animations/fade-content)：僅借鑑短淡入，原生 CSS 140ms 用於日期摘要；reduce 時無動畫，不使用捲動揭露。
- [Uiverse Checkboxes](https://uiverse.io/checkboxes)：勾選控制加大與文字狀態，不採強裝飾效果。
- [Aceternity Animated Modal](https://ui.aceternity.com/components/animated-modal)：借鑑 header／內容／操作區分層，仍使用既有原生 MenuDialog。

## 檢查與限制

- 真實本機：管理月曆與日期 dialog、切月、無場次、帳號新增視窗；桌面 1280／1440、手機 320／390。實際複製與重生成功，沒有建立帳號、回覆或切換既有日期。
- 合成 API 回應的 Chromium 定向測試 `tests/e2e/calendar-ui.spec.ts` 三案通過：本人開始後／店休禁止、版本衝突回饋、管理代填儲存鎖定／名單更新、舊多場／備註、Escape／Shift+Tab／返回焦點、手機無整頁溢出、減少動態、密碼複製失敗選取替代、成功後禁止重生／重建及關閉清除。成功建立以攔截 POST 的合成回應驗證，不產生業務帳號。
- 請求斷言：每次意願操作一次 PUT，成功後一次 GET，失敗不額外重讀；切月一次 GET、零寫入。開發 StrictMode 原有的初始取消重取不計為操作額外請求。
- 本輪修改檔案 ESLint、diff 空白檢查通過。未重跑全套 CI、建置、後端整合、KDF、CLI、雲端或效能測試。
- 本人頁已以合成 STAFF Session 驗證 UI；另以實際本機 `e2e-admin` 的 STAFF 綁定確認月曆及未來日期本人回覆可用，未提交出勤回覆；Staging、Production、實體手機及原生 Safari 未於本輪驗證。後端保護規則仍沿用既有 Staging 工程驗證紀錄，不宣稱本輪重新驗證。

## 本輪 Staging 發布

本機基準 `040fa8d`，本輪僅提交四份 UI 程式／樣式、三案 UI 測試及本文件；保留其他對話的工作樹修改。本機帳號 STAFF 綁定是本機資料，不納入發布，不改遠端帳號。依最新 AGENTS，沿用已通過的局部預覽與三案測試，不重跑本機全套 CI；由既有 dev 自動 Cloudflare Builds 執行 ci:check 與 Staging 部署。未授權 main／Production，無 migration。

### Staging 工程抽查結果

- UI 功能提交 `c8e86ce` 已推送 dev。Cloudflare Builds [a6af3faa](https://dash.cloudflare.com/e67ccc61225ef1da4ab08ee258e099ac/workers/services/view/oborozuki-staging/production/builds/a6af3faa-28ff-479f-a1c2-b474dceb1e1d) 的 `npm ci && npm run ci:check` 及 `deploy:staging` 成功；Worker `17f5dd30-1eba-4c1e-915c-53ae98ca29c4`，2026-12-19 15:59（台灣時間）。
- 實際 Staging 入口載入新版 `index-BzLxN9GC.js`／`index-DNbVuBJe.css`。沿用既有驗收帳號及登入，查看管理／本人月曆與日期 dialog，管理端有營業切換，本人端只有本人意願；未來場次本人控制可用。桌面及 390px 手機日期清單／dialog 無整頁橫向溢出，Escape 可關閉。
- 新增帳號 dialog 的密碼分區、重新產生、真實剪貼簿複製成功，關閉視窗；沒有建立帳號，沒有提交出勤、切換營業或其他業務寫入，沒有產生待清理的業務測試資料。既有出勤回覆仍可顯示。
- 成功建立後鎖定、衝突回饋、連點鎖定及歷史資料等本輪使用前述三案本機合成測試，不在 Staging 重複建立帳號／回覆驗證。未新增遠端帳號綁定或 migration，未測雲端 CPU、真機／原生 Safari，未發布 main／Production。等待使用者 Staging 人工驗收。
