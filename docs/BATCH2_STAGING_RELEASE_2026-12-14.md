# 第二批菜單 Staging 發布（2026-12-14）

使用者授權備份、遠端 0004、提交 dev 並推送觸發 Staging 自動部署。Production／main 不在本輪範圍；不改密碼、KDF、圖片政策或服務。既有本機 24 個整合測試、3 個瀏覽器案例及 lint／typecheck／build 證據沿用 [本機交付](BATCH2_MENU_2026-12-14.md)。

## 備份、升級及回復

目標 Worker `oborozuki-staging`；DB `48d93de6-899a-4cd5-a627-df77852e599e`，R2 `oborozuki-staging`。DB／ASSETS_BUCKET／STATIC_CONTENT 綁定及三項 Staging trial 變數已核對，維持 5,000 次候選及既有 Free 架構。

升級前 SQL 備份存於本機 Git 忽略且權限 600 的 `.wrangler/batch2-release/staging-before-0004.sql`；不得提交或公開（含帳號憑證資料）。已完整匯入隔離本機 SQLite，integrity_check=ok、foreign_key_check 無異常，確認 SQL 可讀與基本回復能力。這不是遠端完整災難復原演練。備份包含 users=2、user_roles=3、staff_profiles=2、sessions=4、media_objects=2、staff_image_slots=2、audit_events=9，migration ledger=3。

備份時間點 Time Travel bookmark `0000001d-00000000-00005140-8e55c42994618056217b8dac7b2737a8`。必要時先停止寫入、匯出發布後資料，再評估 Time Travel；不可直接整庫還原而抹去之後人工操作。舊 Worker `0034a1dc-1893-4af3-bb6f-98d6d714ea5f` 可讀升級後既有店員媒體，若程式失敗優先回復 Worker 並保留 0004，暫停商品寫入／清理；不直接以舊 SQL 覆蓋線上庫。需要 schema 復原時另做前進修復或在隔離庫還原並合併增量；本輪不建立新雲端資源。

0004 已於 Staging 套用成功，ledger 0001～0004。升級前後 users（含 hash／狀態）、user_roles、staff_profiles、media_objects 原欄位與 staff_image_slots 逐列比對相同；新增 menu_item_id 均為 NULL，外鍵檢查通過。僅加入已確認的六項服務展示資料及兩分類，未灌入本機 E2E fixtures。遠端 Session／audit 未由 migration 修改。

## 發布與抽查

待本輪部署後補記 commit、Worker version、必要瀏覽器／API 抽查及合成產物清理結果。其他對話原有文件差異以選擇性 staging 保留，不混入本批提交。

雲端 CPU／platform outcome 尚未驗證，不將本機耗時或 HTTP 成功視為 CPU 通過。既有七日媒體 cleanup 沒有 hosted Cron 的限制保留。
