# D1 migrations

- `0001_staff_auth.sql` 建立店員、帳號、角色、Session、限流及稽核，含離職撤銷與最後 ADMIN 保護。
- `0002_staff_media.sql` 建立圖片物件狀態、插槽、權限關聯與清除索引。
- `0003_account_lifecycle.sql` 禁止已綁帳號解除或換綁；停用轉啟用須在同一更新重設雜湊、遞增憑證版本及強制改密碼。

從 Repository 根目錄執行 `npm run db:migrate:local` 只套用本機 D1。用 `npm test` 驗證隔離資料庫的三批 migration 與重放。Staging 和 Production 已於前次授權套用 0001／0002；0003 尚未遠端套用，需依目標核准並備份後執行。本機驗收包含全新重放與既有兩批資料升級，保留 ID、本人綁定及雜湊。

2026-12-12：使用者授權 Staging 雲端驗證後，已備份並在 Staging 套用 0003，測試資料已清空。Production 未套用 0003，完整備份恢復演練仍待安排。詳見 [雲端紀錄](../docs/CLOUD_VALIDATION_2026-12-12.md)。

## 0004 菜單與商品媒體

本機新增 `0004_menu.sql`；既有帳號、店員、Session、雜湊、稽核及媒體 ID／物件 key／插槽保留。新增分類與菜單商品，種入已確認指名價格和既有拍攝／帶出場展示。重建媒體表使 owner 可為店員或商品，尺寸約束對齊目前 4096 px；既有 0001～0003 不修改。升級／全新建庫驗證見 [第二批交付](../docs/BATCH2_MENU_2026-12-14.md)。2026-12-14 已獲授權備份並於 Staging 套用 0004，逐列保留既有資料、外鍵檢查通過，再由 dev 自動部署相容 Worker；Production 未操作。備份可讀性、回復方式與抽查見 [Staging 發布紀錄](../docs/BATCH2_STAGING_RELEASE_2026-12-14.md)。未來仍須先備份、migration，再部署，勿漏 schema。
