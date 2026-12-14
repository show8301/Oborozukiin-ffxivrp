# 第三批：營業日期與出勤管理（2026-12-14）

**最新發布狀態：第三批已整合 dev 並於 Staging 部署供既有帳號驗收，0005／0006、最小抽查及合成資料清理完成。** 見 [Staging 發布紀錄](BATCH3_STAGING_RELEASE_2026-12-14.md)；下列本機階段的「尚未發布」保留為歷史。

最新介面調整及本輪證據見末節「管理者回覆概覽與操作按鈕更正」；前述初次交付紀錄保留為歷史。

## 狀態與授權

第二批菜單管理及 dialog／排序已依使用者回報人工驗收通過，少量文案延後。本批依最新 AGENTS、README、SRS SCH-01～06／STF-02、ROADMAP 與實際模組接續開發，另外依本輪問答確認 SCH-07。

**本機已實作及驗證；尚未提交、推送、部署或執行遠端 migration。** 開工分支 dev、HEAD `0e5c021`，未操作 main。保留開工前 AGENTS、API、DATABASE、SRS、ROADMAP、DECISIONS、第一／二批紀錄、設計文件及 handoff 的其他對話變更；本批只在相關文件補充實作與決策。未存取 Staging／Production，沒有重設人工帳密、灌入本機資料到雲端，既有飲品茶點四項及圖片未操作。未新增服務／套件、未改 binding、KDF 或圖片政策。

## 已交付操作

- 管理後台啟用「營業規劃管理」→ `/admin/schedules`；店員專區新增「營業日期與出勤回覆」→ `/staff-portal/schedules`。桌面側欄、手機選單與既有 Session／角色規則沿用。
- ADMIN 一次新增 1～10 個候選場次，各有完整開始、結束、回覆截止日期時間。全部以台灣時間輸入，存 UTC epoch ms；一批原子成功／失敗，不會只建立部分場次。
- 全員回覆表顯示店員暱稱、意願、備註及離職標記。店員只可寫本人；ADMIN 可選店員代填。截止只提醒，不鎖定候選回覆。
- ADMIN 確認營業後，YES（可以）是正式計畫出勤名單，沒有逐人核准。本人回覆入口鎖定，後端也拒絕繞過；ADMIN 仍可代改，保留操作人及 before／after。取消場次不再接受回覆。
- 「目前與未來」與「歷史與取消」分頁查詢，每頁最多 50 場。管理者按需查看／分頁讀取建立、本人回覆、代填、確認與取消紀錄；沒有輪詢。
- 首頁只讀最近未開始且已確認的一場，公開開始日與完整起訖時間；取消不顯示，查無未來場次才顯示「營業日期籌備中」。讀取失敗另顯示錯誤，不當成空資料；回覆、備註、操作人均不公開。
- 五職位含櫃檯 FRONT_DESK，新增／編輯、API 驗證、公開個人資料顯示已補齊。職位不自動授予 ADMIN／POS_OPERATOR／STAFF；ADMIN 本人功能仍需 STAFF 及本人綁定。既有 `/staff` 是原有靜態設計示意名單，本批沒有改造該公開列表；實際公開 DTO 及 `/staff/:id` 可顯示櫃檯。

## 本輪確認與保持未決

使用者本輪選擇「同日可多場，但禁止時間重疊；本批不提供時間修改／取消後重開」。實作用完整半開區間 `[starts_at,ends_at)` 判斷非取消場次，首尾相接可並存。每位店員**每場**唯一回覆，不再按每日合併。

已測精確案例：2030/10/10 22:00～10/11 02:00 → 開始日 10/10；2030/10/11 21:00～23:59 → 開始日 10/11，兩者同時存在。另測同日非重疊、跨午夜重疊拒絕、首尾相接及並發建立重疊場次。

SCH-04 其餘候選不全部核准：離職者的未來人力自動排除、回覆／稽核保存期限等未自訂。現況保留並標示離職者，不自動改掉歷史或回覆，也不提供自動人力門檻。候選時間修改、取消後重開的後續政策仍待決，本批不提供 API／入口。自動排班、打卡、實際出勤、通知、工時、POS 跨日、月排行、時薪／抽成／薪資公式均未實作；計畫營業時間不能視為薪資工時。

## 資料與競爭保護

- 新 `0005_front_desk.sql`：以 D1 migration 交易重建父表 CHECK，加第五職位。原資料逐列複製；依賴表不重寫，FK、索引、離職與最後 ADMIN trigger 保留／重建。沒有修改舊 migration。
- 新 `0006_schedules.sql`：business_dates、staff_availabilities、schedule_operations、schedule_events 及時間索引／禁止重疊 trigger；沒有出勤打卡或薪資表。
- 沿用 guardedWrite：在同一 D1 batch 重新核對 Session／憑證版本／角色／本人、場次 version 與可寫狀態，任一 guard／audit 失敗全部回滾。
- 每次回覆也增加場次 version；同時確認／回覆只有一方成功，另一方 409 並重讀，避免確認時略過剛更新的意願。沒有逐人核准狀態。
- mutation 使用 operationId、actor 與 canonical payload 去重；同 key 相同操作只產生一次結果／紀錄，不同內容或操作者 409。回覆保留舊／新內容；重試不重複建立日期。失敗 UI 保留草稿、明示尚未確認儲存，版本衝突不自動覆寫。

## 實際驗證

| 檢查 | 結果／範圍 |
|---|---|
| lint | 通過，`npm run lint` |
| 型別 | `npm run typecheck` 通過；最終再確認 client／worker／tools 三個 tsc，無 any 新增 |
| build | 通過，最終 Worker 193.75 kB／gzip 49.78，client JS 335.07 kB／gzip 105.22。第一次 build 曾遇 Wrangler 日誌路徑沙箱阻擋，取得本機執行許可重跑成功，未部署 |
| 新 workerd 整合 | 2 files／7 tests 通過，最終輪總耗時 1.48 s（不是單次請求時間或雲端 CPU） |
| 必要既有回歸 | 本輪較早已跑 menu.test.ts 4 tests＋account-lifecycle.test.ts 5 tests，9 個通過；最後未重複跑這 9 個不受後續調整影響的案例。涵蓋菜單圖片發布／權限與帳號綁定、復職、離職、Session／安全 trigger |
| 最終精簡 Chromium | 全新獨立 D1／R2 狀態，5 cases／9.9 s 通過：新第三批桌面主流程、手機、既有後台導覽、匿名管理入口、菜單 dialog／Canvas 圖片重試與重整 |
| 畫面 | 已查看 1280px 桌面及 390×844 手機截圖，沿用既有色調；日期輸入／捲動、手機選單、回覆、取消、Tab 操作、表格及頁面無水平溢出通過。截圖在 Git 忽略的 test-results |
| Git | diff --check 通過；不提交／推送。原有其他工作樹內容保留 |

新整合測試涵蓋未登入／錯角色／ADMIN 沒有 STAFF 本人綁定、跨站寫入、偽造 staffId、無效意願、405＋Allow、整批重疊失敗不留半份、重試、並發重疊建立、截止後回覆、確認後鎖定、管理者代改、公開 DTO allowlist、取消／歷史、確認／回覆並發、過期 version、audit 故障全回滾。升級案例先建有資料的 0004，再重放至 0006／再套用一次：users、staff、角色、Session、媒體／插槽、菜單與 audit 逐列一致；foreign_key_check 空，離職撤銷、最後 ADMIN 保護、新櫃檯 API／公開 DTO／不自動授權通過。其他整合案例從全新 schema 重放全部六批。

瀏覽器中另注入 503 儲存失敗，草稿保留、無新成功提示；真實管理者競爭更新造成 409，原管理者資料不被覆寫。櫃檯新增／改回服務生／再改櫃檯、首次密碼修改後正常登入亦完成。早期 E2E 失敗來自精確 getByLabel 把 select／textarea 子文字算入、未接受既有店員儲存 confirm、手機案例依賴前例資料；snapshot 已看到正確重讀備註。修正為 role／accessible name 定位、處理原有確認窗、每例自行建立合成資料，沒有拉長 timeout 或跳過測試。最終改用全新測試庫，原日常預覽狀態保留並已恢復。

重現命令：

```sh
npx vitest run --project workers tests/integration/schedules.test.ts tests/integration/schedules-migration.test.ts
npx playwright test schedules.spec.ts admin.spec.ts menu.spec.ts --grep 'schedule main flow|mobile schedule navigation|admin navigation|menu dialogs' --workers=1
```

第二條會啟動 4173 獨立測試預覽，需先停止自己持有的日常預覽，測完再用下節指定狀態恢復；不要為跑測試清空既有本機或遠端資料。未跑無關 KDF／CLI／全套 E2E／雲端矩陣。

## 可操作本機預覽

- 登入：<http://127.0.0.1:4173/login>
- 管理營業／出勤：<http://127.0.0.1:4173/admin/schedules>
- 店員本人回覆：<http://127.0.0.1:4173/staff-portal/schedules>
- 櫃檯職位：<http://127.0.0.1:4173/admin/staff>
- 公開首頁：<http://127.0.0.1:4173/>
- 既有菜單：<http://127.0.0.1:4173/menu>

既有隔離預覽狀態 `.wrangler/e2e-4fcd5ad2-e375-43f0-bcd7-03c72d7673cf` 保留，先備份／逐列比對，再僅升級新 migration。備份含敏感欄位，存於 Git 忽略的 `.wrangler/batch3/local-before.json`、權限 0600，不在報告／日誌輸出。前輪合成菜單／圖片／帳號未清空；本輪本機合成場次及試用店員刻意保留供操作。此狀態不等於雲端人工資料，未讀取或匯入 Staging 帳密。供本機試用的既有管理者為 e2e-admin；新增 batch3-staff（只有 STAFF、櫃檯職位、綁定本機合成人員），首次登入須改暫時密碼。本機合成帳密於本次對話交付，不寫入文件或提交。

若服務需重啟，從 repository 執行：

```sh
OBOROZUKI_TEST_STATE="$PWD/.wrangler/e2e-4fcd5ad2-e375-43f0-bcd7-03c72d7673cf" npm run dev -- --port 4173 --strictPort
```

管理者可先填兩列完整起訖與截止、建立，店員登入回覆，再由管理者重讀並確認。使用未來開始時間才能在首頁看到；確認後再代改、取消並切歷史看紀錄。本人專區須使用店員帳號，ADMIN 不會自動有本人權限。各表單時間以台灣時間解讀，瀏覽器原生日期欄位的外觀／12或24小時制依系統語系。

## Worker／D1／R2 負載與未驗證

以下為程式靜態計數（正常成功路徑），**不是 Cloudflare 計費 rows_read／rows_written 或 CPU 實測**；一個 batch 含多個 SQL，不能當成只查一次。頁面導覽原有 auth/me 成本另外保留。

| 操作 | HTTP／D1 statement 約數 |
|---|---|
| 管理／本人清單 | 一個 GET；Session 查詢 1＋同批場次／回覆／全員 3，共 4；不逐人查詢 |
| 建立 N 場 | 一個 POST，含 Session／去重檢查及 guarded batch 共 3N＋6；N≤10，最多 36 statements。成功後另 GET 清單 4 |
| 回覆／代填 | 一個 PUT 約 13 statements，含當前版本／狀態、本人／角色 guard、receipt、回覆 upsert、場次版本、異動及 audit；成功後 GET 4 |
| 確認／取消 | 一個 POST 約 11 statements；成功後 GET 4 |
| 異動紀錄 | 按下才 GET，Session＋場次存在檢查＋50筆 events 約 3 |
| 首頁最近營業 | 每次載入一個 GET、一個索引查詢；沒有 Session 查詢 |

只有實際儲存／按鈕操作才寫入；無輪詢／逐筆人員請求，不呼叫 R2，沒有新密碼 KDF 或圖片解碼。D1 新增場次／回覆／receipt／異動／audit，正式帳號與既有媒體資料不重設。receipt 及異動紀錄可能包含內部備註且持續增長，保留／清理期未核准，暫不自動刪除。大量歷史 offset 分頁及大量店員備註的容量仍須按實際規模觀察，未宣稱無上限效能。

雲端 CPU p50／p95／最大、平台 outcome、託管完整請求耗時、實際 D1 read/write rows 與峰值記憶體：**未驗證**。本輪只取得本機功能／測試耗時及靜態成本分析，不能據此宣稱 Workers Free 10 ms 已驗收。維持單 Worker、D1、R2／Free 設定，未新增付費服務。

## Staging 發布前與補驗（另待授權）

1. 確認最終本批檔案範圍、dev 部署來源與環境 binding；不要把其他對話變更一併提交。
2. 備份 Staging D1、確認可讀與保留回復點，快照帳號／綁定／角色／店員／媒體／菜單及四項飲品茶點圖片。原有密碼不重設。
3. 先套 0005／0006，查 FK／trigger／原有列一致，再部署相容 Worker；0005 重建父表的託管行為仍未驗證。若失敗先保資料，不能直接拿舊備份覆蓋發布後新資料；已有 FRONT_DESK 列時回復 Worker 需保持五職位相容。
4. 使用可辨識的本輪合成場次，最少抽查本人回覆、截止提醒、確認後限制、代改、首頁及取消／歷史；跨午夜與同日多場沿用本機證據，必要時一組雲端抽查即可。只清理本輪產物，保留人工資料與既有帳號／圖片。
5. 可取得才記錄雲端 CPU／D1 rows，取不到維持未驗證；不重跑 KDF、完整圖片／雲端矩陣，不因此擅自升級付費。Production 不在授權範圍。

## 代填 dialog／本人回覆介面調整（2026-12-14，本機）

依使用者回饋及補充澄清：店員場次卡直接顯示**本人已儲存**的「未回覆／已回覆：可以、不確定、不行」，不是其他人的狀態，也不把尚未送出的 radio 草稿視為已回覆。所有人的回覆表改由「檢視回覆狀況」dialog 開啟；本人改用原生 radio group，備註改單行 textbox，與儲存按鈕同列，手機亦保持同列。

管理者代填改 dialog，成功儲存並重讀後關閉；失敗／版本衝突保留 dialog 及草稿，取消不寫入，未儲存關閉有提醒，提交中不能關閉。卡片代填／異動紀錄按鈕分置左上／右上，確認／取消分置左下／右下；異動紀錄沿用按需讀取並在 dialog 顯示。所有人不再顯示「回覆可以者／正式出勤名單」獨立區塊，YES 的業務判定仍維持原規則。回覆表新增職位欄，包含櫃檯；管理者仍直接查看全員表，手機表格可於自身容器內左右捲動。

重用既有 MenuDialog 的焦點、Tab／Escape、未儲存關閉確認、返回鍵防護及手機捲動。沒有新增端點或 migration，清單 SELECT 只多讀 position 欄位，DTO staff 對應增加 position。開關代填／檢視回覆不發 GET／PUT；按儲存沿用既有一次 PUT＋成功後一次清單 GET。異動紀錄維持按下才 GET，未增加輪詢／D1 查詢／R2 存取。雲端 CPU 仍未驗證。

實測：lint、client／worker／tools 型別與 diff --check 通過；出勤 workerd 6 tests 通過（1.61 s），含新增職位 DTO 斷言及原權限／版本／並發保護。僅更新並重跑 2 個相關 Chromium 案例，最終 2 passed／6.6 s，沿用現有 4173 熱更新與隔離合成資料。涵蓋本人未回覆／已回覆及重整、草稿不影響狀態、其他人回覆 dialog 職位欄、開關無額外清單 GET、焦點返回／Tab、未儲存關閉拒絕及放棄、取消不送出、代填儲存、503／409 提示、四角按鈕位置、確認後本人限制、異動紀錄，以及 390px 手機備註／儲存同列與無頁面水平溢出。

已查看桌面／手機畫面；手機截圖發現共用 input:not(checkbox) 把 radio 撐寬後，僅在出勤 radio 覆寫尺寸並保持文字不斷行，再跑上述 2 個案例通過。原測試沒有增加 timeout／略過案例。截圖位於 Git 忽略的 test-results/schedule-edit-mobile.png、schedule-staff-mobile.png、schedule-desktop.png。未重跑完整 build／KDF／圖片／CLI／雲端矩陣，亦未提交、推送、遠端 migration 或部署；原本帳號、菜單與圖片保留。

預覽網址及登入方式沿用本文件上節。本輪異動：src/client/features/schedules/pages.tsx／schedules.css、src/shared/schedules.ts、src/server/modules/schedules/service.ts、兩個相關測試，以及 SRS SCH-08／API 本節合約補充與本紀錄；其他工作樹變更保留。

## 管理者回覆概覽與操作按鈕更正（2026-12-14，本機）

只調整管理者呈現：原全員表改為「回覆概覽」，以已載入的每場、每位清單店員之已儲存回覆計算「可以 X 名；無法 X 名；不確定 X 名；未回覆 X 名」。不新增離職自動排除或其他業務篩選。標題與「檢視回覆狀況」同列，既有含職位的全員表改在 dialog 顯示。管理按鈕集中在概覽下方 2×2：第一列代填／異動紀錄，第二列確認／取消；原有狀態限制維持。店員視角未修改。SRS SCH-08 的先前位置描述同步更正。

沿用 4173 熱更新；桌面 1280px／手機 390px 各一個精簡瀏覽器案例通過（2 passed／2.9 s），已查看兩張截圖。以瀏覽器合成回應覆蓋五人、四種意願來驗證 2／1／1／1 統計、概覽／檢視按鈕同列、四個管理按鈕在概覽下方的兩列兩欄位置、dialog 開關及焦點返回。檢視回覆／代填開關無新增 GET，紀錄開啟僅原有一次 GET，沒有營業資料寫入。初次抽查修正了測試對開發 StrictMode 雙掛載及空 ol 零高度的錯誤假設，改以操作前後請求增量／實際載入完成狀態斷言，未加 timeout 或略過測試。

client／tools 型別及 diff --check 通過；純前端統計與呈現，沒有 API／SQL／migration／Worker 負載變更，沒有重跑完整 build、資料庫／KDF／圖片／雲端測試。既有完整流程測試的行內表斷言已改為讀回已儲存回覆，以符合表格移入 dialog 的結構；本輪未重跑完整流程。未提交、推送或部署，帳號與既有資料保留。截圖：Git 忽略的 test-results/admin-overview-1280.png、admin-overview-390.png。
