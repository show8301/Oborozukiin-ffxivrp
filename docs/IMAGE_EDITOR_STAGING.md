# 共用圖片編輯器 Staging 發布

本紀錄原為 dev／Staging 發布。最新：使用者已確認圖片編輯在 Staging 人工驗收通過，包含本輪 Safari 測試，並明確要求 dev 合入 main、推送觸發自動部署。保留既有公開頁與其他對話工作樹；圖片編輯本身沒有後端、API、權限、圖片政策或 migration 變更。

- 功能：react-advanced-cropper 0.20.1（MIT）延遲載入；自由裁切、任意角度旋轉、縮放、重設；完成僅產生本機預覽，原儲存才上傳。沿用原圖輸出及 Safari fallback。
- UIUX：桌面預覽／工具分欄、手機上下排列、底部操作與狀態可見；Escape 只關閉最上層，父層未儲存提醒保留；移除店員 1.5 MiB 提示文案，限制不變。詳見 [本機交接](design/IMAGE_EDITOR_UIUX_LOCAL.md)。
- 整合最小檢查：受影響檔案 ESLint、diff whitespace 通過；3 個聚焦 Chromium 案例通過（7.1 秒），涵蓋自由比例、23°／重設／縮放、預覽與成品色塊、取消與錯誤保留、換圖競爭、手機焦點及儲存邊界。幾何單元與桌面／320／390px UIUX 先前有效證據沿用。沒有本機重跑完整 CI／E2E。
- 功能 commit：`3e3c87d0b73e2d70fb7e561d78473aec3a71c05b`（dev）。Cloudflare Build `3c1b048d-55b9-4472-a25b-930f37460516` 執行 `npm ci && npm run ci:check` 及 `npm run deploy:staging` 成功；Worker `640ea350-d556-4bbc-93dd-df02abfad269` 已 active 100%。實際主程式 `index-C4TAbTUu.js`、圖片編輯器獨立 JS／CSS 已發布；D1／R2 綁定核對為 Staging。後續文件提交沿用相同功能，自動部署可能產生新 UUID。
- Staging 入口：[本人](https://dev.oborozuki-in.net/staff-portal)、[店員管理](https://dev.oborozuki-in.net/admin/staff)、[菜單管理](https://dev.oborozuki-in.net/admin/menu)，使用既有驗收帳號。
- Staging Chromium 定向流程通過：商品選圖／23° 超界禁止完成／重設／縮放／完成、Tab 焦點；Escape 只關閉上層、保留父層文字與待存圖；損壞圖取消不替換。儲存後重讀與媒體 GET 正常；替換後舊 URL 404。模擬上傳 503 時舊圖及待存保留，重試成功。商品每次儲存恰為一次 PATCH＋一次 PUT（失敗與重試各一次），沒有自動重複送出。
- Staging 390px ADMIN 形象照＋相簿實際儲存恰為 PUT＋POST，重整及圖片讀取通過；本人專區完成／再選圖取消保留待存，0 次 mutation，沒有儲存既有人員圖片。三類入口的選圖／完成／取消均不發 API mutation。
- 合成資料以本輪 run／owner UUID、完整物件 key、upload UUID 及可用摘要交叉核對清理：1 商品、1 未綁定店員、4 R2 圖片與對應 D1 引用已移除，既有 9 張核心資料表完整列摘要比對一致，外鍵檢查通過。未建立帳號／交易／薪資，也未修改既有圖片。第一次測試 textarea 的 getByLabel 精準定位逾時，改以 textbox role 定位後通過，沒有加長 timeout 或修改產品；清理曾因部分 Playwright binary body 為 null 暫停，查明是測試擷取限制後，以精確 owner／key／upload ID 保護完成清理。
- 人工驗收：Staging 圖片編輯功能及本輪 Safari 測試均由使用者確認通過；驗收版 dev `128f37c`、Worker `c5179abc-c7ef-4f88-b763-6642d8202d57`，該版雲端 CI／部署成功。未提供 Safari 版本或裝置型號，不自行補寫。
- Safari 既有上傳／編碼器：使用者本輪再次確認，導入 `@jsquash/webp` 時已完成人工驗收，記為「使用者人工驗證通過」，沿用有效證據，不列為未完成或要求重跑。
- 未驗證：未明確提供驗收證據的獨立 iOS／實體觸控、EXIF、透明／大圖專項及記憶體峰值；未跑完整瀏覽器 E2E。一般圖片編輯與 Safari 功能驗收已通過，不要求重做；公開列表／詳情／榜單的完整矩陣未另跑；本輪真實媒體讀取採登入權限下的私有合成資料。
- 負載：編輯與完成無 API mutation；儲存沿用既有每張一次上傳及商品文字儲存，無新增輪詢／Worker 轉碼／D1 路徑。新增成本在瀏覽器，詳見 [MEDIA](MEDIA.md#本機交付與驗證)。雲端 CPU 本輪不重新量測。
