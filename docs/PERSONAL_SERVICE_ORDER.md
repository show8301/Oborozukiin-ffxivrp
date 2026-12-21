# 個人服務排序修正

使用者授權：只提交本輪修改、推送 dev／部署 Staging；不操作 main／Production，也不變動使用者正在測試的本機資料或預覽服務。

## 行為與資料

- 本人及 ADMIN 個人服務沿用現有排序元件：拖曳把手、方向鍵與上移／下移；排序與欄位編輯一起保留在草稿，原表單儲存才發出一次 PATCH，取消不儲存。
- PATCH 陣列位置保存至 `personal_services.sort_order`。公開列表／詳情、管理／本人及 POS 依相同排序讀取，ID 作為同位置的穩定後備排序。
- 0013 只增加欄位、索引與既有服務的初始位置，不重建 ID、不改成交／業績／薪資快照；歷史未記錄的人工排列無法還原，初始沿用原公開查詢的 ID 順序。
- 保留既有權限與店員版本衝突保護。排序不額外呼叫 API、不輪詢、不逐服務讀取；一次儲存最多既有 20 筆 upsert，新增索引支援讀取順序。雲端 CPU 未量測。

## 驗證與發布

- 本機：受影響檔案 ESLint 通過；隔離 Workers／D1 整合 1 案例通過，涵蓋 0012 升級、內容／ID 保留、陣列順序、本人／公開列表／詳情／POS 一致、重排、過期版本拒絕及只改介紹保序。
- 未重跑完整本機 CI／E2E、KDF、圖片專項；保留既有本機服務與資料。完整 CI 沿用 dev 自動組建。
- Staging：綁定核對為 `oborozuki-staging`／DB `48d93de6-899a-4cd5-a627-df77852e599e`／私有 R2 `oborozuki-staging`；一次性 D1 匯出存 Git 忽略、目錄 0700／檔案 0600，SQLite 驗讀 integrity／FK 通過後套用 0013。40 張既有表的原有欄位逐列雜湊一致，FK 通過；既有帳號、訂單、服務、圖片及薪資資料保留。
- 功能 commit `41d37542d6b299705e6ddd434393f6b0d2a2896d` 已推送 dev；Cloudflare 組建 `9e3fbc93-e62a-4c92-b911-606c04f5171c`（`npm ci && npm run ci:check` → `npm run deploy:staging`）成功，Worker `04a2e4ae-c826-444a-bd58-b7633f92d885` 100%。Build API 權限為 403，成功狀態改由 Cloudflare Dashboard 唯讀核對，未略過 CI。
- Staging Chromium 實測：ADMIN 上下移只改草稿、取消不寫入；原表單儲存恰為一次 PATCH；重整後排列保留；公開列表／詳情及 POS catalog 一致；過期版本回 409 且順序不變；390px 以把手方向鍵排序，無額外請求、列表無橫向溢出。
- 本輪合成店員／三筆服務及其測試異動紀錄已精確清理，未建立交易／圖片／薪資。清理後 32 張業務表的原有欄位雜湊一致。登入／稽核／快取及 `payroll_state` 並發版本為預期可變狀態（既有店員寫入 trigger 增加版本），沒有倒退版本或修改薪資結果。
- 入口：[Staging 店員管理](https://dev.oborozuki-in.net/admin/staff)、[本人專區](https://dev.oborozuki-in.net/staff-portal)、[公開店員頁](https://dev.oborozuki-in.net/staff)、[POS](https://dev.oborozuki-in.net/pos)，沿用既有帳號。人工驗收：編輯個人服務 → 拖曳／上移／下移 → 儲存 → 重整，再比對公開頁與 POS。
- 本輪未重新實測實體手機觸控拖曳、Safari、圖片上傳或雲端 CPU；既有共用把手操作與既有驗收證據沿用，以上不宣稱已補驗。Production 未變。
- 回復：0013 為加欄位／索引的相容升級，必要時回復舊 Worker 並保留新增欄位；不能以舊匯出覆蓋發布後新資料，Worker 回滾不等於 D1／R2 還原。
