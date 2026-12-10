# D1 migrations

- `0001_staff_auth.sql` 建立店員、帳號、角色、Session、限流及稽核，含離職撤銷與最後 ADMIN 保護。
- `0002_staff_media.sql` 建立圖片物件狀態、插槽、權限關聯與清除索引。

從 Repository 根目錄執行 `npm run db:migrate:local` 只套用本機 D1。用 `npm test` 驗證隔離資料庫的兩批 migration 與重放。Staging 和 Production 尚未套用，部署環境及資料保留仍需店方確認。
