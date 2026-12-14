# 第三批 Staging 發布（2026-12-14）

狀態：第三批已整合 dev，Staging 自動部署與最小抽查完成，合成業務資料已清理，保留既有帳號／店員／菜單／圖片供使用者人工驗收；不推定使用者第三批驗收或完整效能驗收已通過。前置功能與本機證據見 [第三批交付](BATCH3_SCHEDULES_2026-12-14.md)。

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

## 發布檢查與實際結果

本輪必要 ci:check 通過 lint、client／worker／tools 型別、20 files／73 tests 及 build；未另外重跑 KDF POC 或完整瀏覽器／雲端矩陣。本機互動證據沿用交付紀錄；雲端建置仍依原 Workers Builds 跑既有必要 CI。

功能 commit **bba3150**（feat(schedules): add business planning attendance and front desk position），已推送 origin/dev；功能 Worker version **2f65681d-ef82-4e9d-9045-d6abe90b5e7c**、流量 100%。實際網站 JS `/assets/index-BWtxgSyb.js` 與本機此 commit 建置檔案逐位元組 SHA256 相同，配合新 API／畫面確認已更新；未以公開文件宣稱具有 Workers Builds 日誌讀取權限。後續本次文件同步仍會依原 dev 流程觸發相同功能的 Worker 部署，最終 active version 於交付回覆提供。

Migration 後、抽查清理後皆核對原資料逐列相同：users 2、roles 3、staff 2、categories 3、items 10、media 6、staff slots 2、menu slots 4。原四筆 migration ledger 保留、新增兩筆共 6；FK 無異常，departure／最後 ADMIN／不可換綁／Session 撤銷及新重疊 trigger 均存在。所有原 Session／audit 列保留；正常登入／登出及本輪操作所新增的安全／一般稽核紀錄不重置。四張餐飲圖片 SHA256 與備份前相同；兩筆店員頭像／相簿插槽引用都可用原帳號 HTTP 200 讀取。沒有寫入或刪除 R2 物件。

最小實際 HTTPS／Chromium 抽查（只一組兩場，未擴大矩陣）：

- 原 trial-admin／trial-staff 使用 Git 忽略檔案中的既有密碼正常登入，未重設或修改；兩輪抽查登入 Session 最後均正常登出。
- 管理頁「櫃檯」選項存在，不修改既有店員職位或系統角色。
- 合成兩場：2037/10/10 22:00～10/11 02:00 與 10/11 21:00～23:59 同時建立 204，開始日正確，未因前場結束日誤擋後場。
- 截止提醒時間已過仍可本人回覆 204，儲存後重整文字與意願正確；管理者概覽、含職位全員 dialog、代填 dialog 正常。
- 確認營業後本人表單關閉，繞過 UI 直接 PUT 回 409；ADMIN 可代改，概覽重讀正確。
- 首頁顯示未來已確認場次，public DTO 僅 id／開始日／起訖，沒有調查備註。取消後回歷史、異動紀錄正確，public 回復原本空資料狀態。
- 390px 全員回覆 dialog 可開關、頁面無水平溢出。

初次抽查腳本將兩筆 staff slots 誤認為兩張頭像，在業務寫入前停止；原帳號已正常登出，未建立場次。修正依實際頭像／相簿插槽逐筆核對後完整抽查通過，沒有改動圖片或放寬檢查。私有去秘密測試結果保留 .wrangler/batch3-release/smoke-initial.json／smoke.json。

清理識別碼 batch3-stage-1797208088938：先核對本輪 UUID、建立人及完整起訖，再只刪除兩場及其回覆／schedule_events／7 筆去重資料。原有業務資料不清空，generic audit 與正常登入 Session 紀錄保留以供追溯；沒有新增帳號或媒體。清理後測試 UUID／關聯回覆／事件／去重資料皆 0，FK 正常，現有資料／圖片再次比對一致。清理證據存 Git 忽略目錄，沒有合成試用場次混入人工資料。

CPU、平台 outcome、HTTP 完整耗時分布與峰值記憶體仍未驗證，不因 HTTP 成功就視為 Free 10 ms 效能驗收完成。沒有新增觀測服務、付費方案或安全參數變動。

## 驗收入口

- [Staging 登入](https://dev.oborozuki-in.net/login)
- [管理者營業規劃](https://dev.oborozuki-in.net/admin/schedules)
- [店員本人出勤回覆](https://dev.oborozuki-in.net/staff-portal/schedules)
- [店員職位管理](https://dev.oborozuki-in.net/admin/staff)

沿用既有人工驗收帳號，帳密僅從 Git 忽略本機檔案使用，不在提交、公開報告或日誌顯示。使用者無須重新初始化帳號。
