# Production 啟用修正：Staging 發布

2026-12-19。使用者核准僅提交／推送 dev 觸發 Staging 自動部署，供 Safari 圖片與相關流程驗收。main／Production 不操作，不建立 show8301、不呼叫正式初始化、不新增備份功能。無新 migration，Staging 已核對 0001～0011。

## 範圍與發布前狀態

- 起點 dev／origin/dev `10de61c`；原 Staging Worker `79909928-3c6c-4965-9414-283648a46c59`。
- 保留 D1 `48d93de6-899a-4cd5-a627-df77852e599e`、私有 R2 `oborozuki-staging`、原有帳密／角色及資料；不匯入本機資料。發布前 users=2、staff=2、migration=11，到期清理候選=0。
- Staging 繼續使用原 AUTH／MEDIA trial 及 PBKDF2 5,000；新增 DEPLOYMENT_ENV=staging、MEDIA_CLEANUP_ENABLED=enabled 及每小時第 17 分鐘 Cron。Production 配置程式僅納入版本，不套用正式環境。
- 同版有效本機證據：ci:check 32 檔／116 項、初始化 CLI 五項、Chromium／WebKit 八項 E2E；後續開發最佳化修正已補 lint／型別／build 與 4173 桌面手機選圖取消抽查。不重跑無關矩陣。
- 提交只納入本輪程式、套件、測試及對應文件段落；AGENTS、歷史規格／UI 文件及 handoff 等其他對話變更留在工作樹。

## 驗收入口

- [登入](https://dev.oborozuki-in.net/login)：沿用既有帳密。
- [菜單圖片](https://dev.oborozuki-in.net/admin/menu)：商品尾端編輯 → 選圖預覽 → 儲存。
- [店員圖片](https://dev.oborozuki-in.net/admin/staff) 或 [本人圖片](https://dev.oborozuki-in.net/staff-portal)：沿用原入口與權限。
- Safari 若 Canvas 無法輸出 WebP，自動使用同源 WASM encoder；不需手動切換。取消不送圖，上傳失敗保留舊圖／待存內容。

## 發布結果

部署版本、實際抽查及資料保留比對於發布後補記。原生 Safari／iOS 人工驗收尚待使用者進行，不以 WebKit 自動化當成全部實體裝置驗收。現有 CPU 餘裕採使用者人工確認完成，本輪不補造新版本 CPU 數字。

本輪不作資料庫復原、全域清理或重設帳號。若需程式回復，優先回復相容 Worker；Worker rollback 不會還原 D1／R2。新 Cron 的自然七日到期尚待觀察。
