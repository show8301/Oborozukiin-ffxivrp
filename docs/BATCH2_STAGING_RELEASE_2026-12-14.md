# 第二批菜單 Staging 發布（2026-12-14）

使用者授權備份、遠端 0004、提交 dev 並推送觸發 Staging 自動部署。Production／main 不在本輪範圍；不改密碼、KDF、圖片政策或服務。既有本機 24 個整合測試、3 個瀏覽器案例及 lint／typecheck／build 證據沿用 [本機交付](BATCH2_MENU_2026-12-14.md)。

## 備份、升級及回復

目標 Worker `oborozuki-staging`；DB `48d93de6-899a-4cd5-a627-df77852e599e`，R2 `oborozuki-staging`。DB／ASSETS_BUCKET／STATIC_CONTENT 綁定及三項 Staging trial 變數已核對，維持 5,000 次候選及既有 Free 架構。

升級前 SQL 備份存於本機 Git 忽略且權限 600 的 `.wrangler/batch2-release/staging-before-0004.sql`；不得提交或公開（含帳號憑證資料）。已完整匯入隔離本機 SQLite，integrity_check=ok、foreign_key_check 無異常，確認 SQL 可讀與基本回復能力。這不是遠端完整災難復原演練。備份包含 users=2、user_roles=3、staff_profiles=2、sessions=4、media_objects=2、staff_image_slots=2、audit_events=9，migration ledger=3。

備份時間點 Time Travel bookmark `0000001d-00000000-00005140-8e55c42994618056217b8dac7b2737a8`。必要時先停止寫入、匯出發布後資料，再評估 Time Travel；不可直接整庫還原而抹去之後人工操作。舊 Worker `0034a1dc-1893-4af3-bb6f-98d6d714ea5f` 可讀升級後既有店員媒體，若程式失敗優先回復 Worker 並保留 0004，暫停商品寫入／清理；不直接以舊 SQL 覆蓋線上庫。需要 schema 復原時另做前進修復或在隔離庫還原並合併增量；本輪不建立新雲端資源。

0004 已於 Staging 套用成功，ledger 0001～0004。升級前後 users（含 hash／狀態）、user_roles、staff_profiles、media_objects 原欄位與 staff_image_slots 逐列比對相同；新增 menu_item_id 均為 NULL，外鍵檢查通過。僅加入已確認的六項服務展示資料及兩分類，未灌入本機 E2E fixtures。遠端 Session／audit 未由 migration 修改。

## 發布與抽查

- 功能提交 `1e4154c72d1d4bf4a61c3348c5eeb6464648a8ee` 已推送 dev；Cloudflare 自動建置 `85cd9558-1946-4bdb-90a8-7fbd3babe50f` 成功（Dashboard 顯示 1m 34s），Worker `7ad92163-4ae4-4039-8acd-673c675cdb88` 100% 流量。發布後 bindings 逐項比對相同。後續部署紀錄文件提交不改 Worker 程式；dev 自動部署仍有效。
- 既有 ADMIN 以一般 Chromium 登入成功，既有 STAFF 登入本人頁成功，`GET /api/staff-portal/profile` 200、`GET /api/admin/menu` 403；未改密碼、角色或帳號狀態。第一次店員抽查誤用不存在的 `/api/staff-portal/me` 得 404，修正腳本路徑後通過，應用程式未為此修改。
- 合成分類新增及改名、商品新增／0 Gil／介紹儲存後重整、公開上架正常、公開下架「暫停供應」、隱藏後公開頁消失均通過。公開 API 200、實際前台讀取 D1。
- 合成 PNG 經既有瀏覽器 Canvas 處理，選圖階段零 PUT，按儲存後真正上傳至 Staging R2。圖片可解碼；替換後新圖片 SHA-256 與前張不同、舊 URL 404，重新整理仍顯示新圖。隱藏商品的圖片匿名 404。真實 R2 故障注入未重做，沿用本機失敗保留舊圖／重試與版本競爭證據。
- 既有兩張店員 WebP 發布後皆 200，商品操作前後 bytes 雜湊相同。migration 前後及測後 users、user_roles、staff_profiles、媒體原欄位及 staff_image_slots 逐列相同；原四個 Session 與原九筆 audit_events 均保留，沒有重設或清空。
- 本輪識別碼 `batch2-1797186652314`：已精確清除 1 分類、1 商品、2 個 R2 物件及對應 D1 圖片列／插槽。本輪三個 Session（含腳本誤用後留下者）以 token hash／使用者／建立時間精確清理，原四個 Session 逐列相同。保留本輪操作稽核及登入安全紀錄，不執行全域 cleanup。菜單剩 migration 的兩分類六服務，未留下合成商品。
- 帳密只由 `.wrangler/staging-trial/credentials.txt` 載入，未寫入提交／報告或測試輸出。SQL、原始比對快照、摘要與抽查狀態留於忽略的 `.wrangler/batch2-release/`。其他對話原有 AGENTS、SRS、DECISIONS、第一批驗收、設計文件及交接檔完整保留；API／DATABASE／ROADMAP 僅選擇性提交本批段落。

登入：<https://dev.oborozuki-in.net/login>，既有帳密不變。菜單管理：<https://dev.oborozuki-in.net/admin/menu>；公開頁：<https://dev.oborozuki-in.net/menu>。以 ADMIN 登入後選「菜單管理」，可直接新增人工驗收資料。

雲端 CPU／platform outcome「未驗證」：現有 observability disabled，讀取 telemetry query 回 403 Forbidden；未為取數據新增服務、擴權或改設定。HTTP／瀏覽器抽查沒有觀察到平台錯誤，不將本機耗時或 HTTP 成功視為 CPU 通過。既有七日媒體 cleanup 沒有 hosted Cron 的限制保留。
