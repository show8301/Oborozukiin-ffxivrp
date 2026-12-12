# D1 migrations

- `0001_staff_auth.sql` 建立店員、帳號、角色、Session、限流及稽核，含離職撤銷與最後 ADMIN 保護。
- `0002_staff_media.sql` 建立圖片物件狀態、插槽、權限關聯與清除索引。
- `0003_account_lifecycle.sql` 禁止已綁帳號解除或換綁；停用轉啟用須在同一更新重設雜湊、遞增憑證版本及強制改密碼。

從 Repository 根目錄執行 `npm run db:migrate:local` 只套用本機 D1。用 `npm test` 驗證隔離資料庫的三批 migration 與重放。Staging 和 Production 已於前次授權套用 0001／0002；0003 尚未遠端套用，需依目標核准並備份後執行。本機驗收包含全新重放與既有兩批資料升級，保留 ID、本人綁定及雜湊。

2026-12-12：使用者授權 Staging 雲端驗證後，已備份並在 Staging 套用 0003，測試資料已清空。Production 未套用 0003，完整備份恢復演練仍待安排。詳見 [雲端紀錄](../docs/CLOUD_VALIDATION_2026-12-12.md)。
