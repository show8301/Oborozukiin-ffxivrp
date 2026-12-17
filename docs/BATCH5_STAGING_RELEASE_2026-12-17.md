# 第五批薪資 Staging 發布（2026-12-17）

使用者授權第五批及場次選單／重新讀取按鈕 UI 修正合入 dev、備份後套用必要 migration 並發布 Staging。僅操作 `oborozuki-staging`，main／Production 未操作；既有帳密、角色、店員、場次、個人服務、菜單與圖片不重設。其他對話工作樹保留，AGENTS 不納入提交。

## 版本與入口

- 功能／UI commit：`e56b33391d372fd58c552b7dc8c2f8c3abbe2bda`，39 個本批檔案與對應規格段落，由 dev push 自動部署。
- 已觀察功能 Worker version：`6c7f4bc1-1b94-45e6-bb64-eac774a905f6`，100% 流量；公開 JS 與本機建置 SHA256 相符。後續發布紀錄提交亦走 dev 自動部署，最終版本以交付回覆為準。
- [登入](https://dev.oborozuki-in.net/login)、[薪資／出席](https://dev.oborozuki-in.net/payroll)、[POS](https://dev.oborozuki-in.net/pos)、[店員管理](https://dev.oborozuki-in.net/admin/staff)。沿用既有帳密，不在本文件列密碼。
- 薪資管理須為在職、綁定本人、具 STAFF 的店長／副店長／現場經理。純 ADMIN 不自動取得薪資管理權。既有試用帳號目前未具薪資管理資格，未擅自改派；可由原 ADMIN 在店員管理將指定驗收店員設為現場經理，該店員原帳號即可由導覽進入管理功能。純一般店員仍只能查本人。測試用臨時管理職帳號已清理，沒有保留額外登入權限。

## 備份、升級與回復

- 目標 Worker `oborozuki-staging`；D1 `48d93de6-899a-4cd5-a627-df77852e599e`；私有 R2 `oborozuki-staging`。發布前後核對綁定，Free、PBKDF2 5,000 試用與圖片設定不變。
- D1 完整匯出保存在 Git 忽略的 `.wrangler/batch5-release/staging-before-0010.sql`，目錄 0700／檔案 0600，不提交、不公開。57,656 bytes，SHA256 `5f9c06c8b3712867249a1d124104e7383c6cf5319261bd9ce81dc6a5eb17d5ef`。
- SQL 備份已讀入獨立本機 SQLite，integrity_check＝ok、foreign_key_check 無問題；套用同一 0010 演練後，比對所有舊表原欄位完全一致、外鍵正常。
- 遠端僅新增 `0010_attendance_payroll.sql`：40 commands／D1 9.24 ms；這是 D1 時間，不是 Worker CPU。0001～0009 不改，ledger 現為 10 筆。
- 初次匯出因並行建置重產 dist 使 config 消失而未執行成功；建置完成後重新產生並核對 Staging config，再匯出成功、驗讀及演練後才套用 migration，沒有跳過備份。
- 回復優先發布仍相容 0010 的修正版 Worker。若需資料回復，須先另存發布後的新資料，再評估 D1 Time Travel／匯入備份；不得直接覆蓋新訂單、出席、結算或發放。舊 Worker 不理解 minimum_charge 與結算場次封鎖，不可在新薪資資料寫入後直接退回舊程式繼續寫單。實際遠端全庫回復未執行，只有本機可讀／升級演練證據。

## 實際檢查

- 發布前 `ci:check`：28 files／103 tests、lint／typecheck／build 通過。沿用同版有效 2 項本機 E2E 及 UI 修正後桌面／手機預覽，未另跑無關 KDF、CLI 或完整雲端矩陣。
- Staging 原 admin／staff 帳號成功登入，沒有變更密碼；純 ADMIN 與一般 STAFF 薪資管理 API 都 403，一般 STAFF 本人查詢正常。
- 獨立合成管理職僅 STAFF＋POS_OPERATOR、無 ADMIN，可使用薪資管理；原 ADMIN 建立獨立合成場次／店員，不改既有設定。
- 合成訂單使用既有一般商品與 1 Gil 人工補低消，儲存後 GET 金額與差額正確；OPEN 訂單阻擋正式結算；完成結帳後精確預覽符合兩人均分及 70%／60% 取整。
- 正式結算與每人全額發放各重試一次，只產生一次結果；日查詢回原營業日期。ADMIN 作廢後原發放快照保留，兩位原領取者各有對應差額債務。跨場餘額延續等其餘風險沿用本機整合證據。
- 桌面 1280px／手機 390px 選場後，下拉與重新讀取按鈕實測間距 12px，無遮擋或整頁橫向溢出，重新讀取成功。
- `/api/health`、公開店員／菜單、POS、店員管理及薪資瀏覽器入口回 200；功能部署資產與本機建置一致。既有店員圖片可讀，飲品茶點四張圖片 SHA256 前後一致。
- 本輪以 run 前綴與已記 UUID 限定清理臨時帳號、店員、場次、客人、訂單、薪資／發放／債務、操作 receipt 及測試帳號相關 Session／稽核，不碰基準舊資料。原管理者新增的必要稽核及正常登入紀錄保留；登入限流逾期清理與 ranking revision 正常增加，不回填舊值。
- 既有基準：users 2、roles 3、staff 2、場次 1、意願 2、菜單分類 3／品項 10、個人服務 1、media 6、店員圖插槽 2／商品圖插槽 4，原訂單／客人 0。最終資料比對與合成清理結果見交付回覆；不將本機 17 張測試單或合成帳號匯入 Staging。

## 限制

Worker CPU p50／p95／最大值、platform outcome、雲端記憶體及大量歷史資料負載仍未驗證，HTTP 成功不能當 Free CPU 預算通過。真人多裝置／實體手機手感待人工驗收；未調整安全參數、圖片政策或新增服務／付費。main／origin/main 保持 `dbcce0d8ec98af8d77752a3490999d368c005aed`。
