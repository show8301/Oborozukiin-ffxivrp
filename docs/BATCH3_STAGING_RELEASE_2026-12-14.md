# 第三批 Staging 發布（2026-12-14）

狀態：使用者已核准發布，0005／0006 已完成，dev 自動部署及抽查進行中。本文件最後會依實際結果更新；不能將進行中項目當成驗收通過。前置功能與本機證據見 [第三批交付](BATCH3_SCHEDULES_2026-12-14.md)。

## 範圍

營業日期／出勤、櫃檯職位、首頁時間、管理者回覆概覽與四宮格操作、本人回覆及檢視 dialog。沿用單一 Worker／Free／D1／R2，沒有 KDF、圖片、安全政策、架構或付費服務變更。不操作 main／Production，不導入本機合成 E2E 資料，不重設既有帳號密碼。

已核對目標 Worker oborozuki-staging、DB 48d93de6-899a-4cd5-a627-df77852e599e、R2 oborozuki-staging 及 Staging PBKDF2 5000 binding。原 active version c2b8591c-cda5-4c31-a2ae-5a50176ab631。dev／origin/dev 起點 0e5c021，main／origin/main 保持 dbcce0d。提交只包含本批 source／migration／tests 與相關文件片段，原工作樹 AGENTS、舊批次／設計／handoff 及無關 MENU／POS／PAY 文件變更保留。

## 備份與 migration

- 備份 `.wrangler/batch3-release/staging-before-0005.sql`，34361 bytes、權限 0600（父目錄 0700）、Git 忽略；含敏感資料，不輸出內容／下載連結，不納入提交。
- SHA256：6531b8e927e3d8f7fd04654c1d3efe6b805062c2da7a2d9c8242e42cd159f5fa。匯出回復點尾碼 0000002a-00000000-00005141-7d82ff937d0da4da64b8be6704875f26。
- 匯入獨立本機 SQLite，integrity_check=ok、foreign_key_check 無異常；以實際備份預演 0005／0006，原有帳號／Session／角色／店員／媒體／插槽／菜單／audit／ledger 逐列相同。
- 遠端 Wrangler 4.172.1 僅列出這兩批待套用；兩批均成功。0005 回報 11 commands／3.22 ms、0006 9 commands／0.95 ms（資料庫命令執行數據，**不是 Worker CPU**）。未改舊 migration、未重灌資料。
- 原資料基線：users 2、user_roles 3、staff_profiles 2、menu_categories 3、menu_items 10、media_objects 6、staff_image_slots 2、menu_image_slots 4、migrations 4、Sessions 10、audit 35。飲品茶點四項存在且圖片已取 SHA256 供比對。

備份已驗讀，但整個託管資料庫的實際覆蓋還原演練未執行。若需回復，先保留當前新資料／快照，再由維運決定回復點或匯入方案，不可直接拿舊備份蓋掉發布後新增資料。舊 Worker 對原四職位可維持運作；一旦新增 FRONT_DESK 資料，回復版本須保留五職位相容。schema 不作自動反向 migration，優先相容修復，保留帳號／角色／圖片／新業務紀錄。

## 發布檢查與待完成

本輪必要 ci:check 通過 lint、client／worker／tools 型別、20 files／73 tests 及 build；未另外重跑 KDF POC 或完整瀏覽器／雲端矩陣。本機互動證據沿用交付紀錄；雲端建置仍依原 Workers Builds 跑既有必要 CI。

部署 commit／Worker version、migration 後原資料比對、最小 HTTPS 抽查及清理結果：發布流程完成後補記。CPU、平台 outcome 與峰值記憶體仍未驗證，不因 HTTP 成功就視為效能驗收完成。

## 驗收入口

- [Staging 登入](https://dev.oborozuki-in.net/login)
- [管理者營業規劃](https://dev.oborozuki-in.net/admin/schedules)
- [店員本人出勤回覆](https://dev.oborozuki-in.net/staff-portal/schedules)
- [店員職位管理](https://dev.oborozuki-in.net/admin/staff)

沿用既有人工驗收帳號，帳密僅從 Git 忽略本機檔案使用，不在提交、公開報告或日誌顯示。使用者無須重新初始化帳號。
