# 第五批出席制薪資：本機交付（2026-12-16）

2026-12-17：第五批薪資及場次選單／重新讀取按鈕修正已合入 dev 並發布 Staging，0010 升級與合成抽查通過；既有資料保留、測試產物清理。[發布與驗收入口](BATCH5_STAGING_RELEASE_2026-12-17.md)。下方本機／未部署為歷史；雲端 CPU 未驗證，Production 不變。


本輪僅本機開發，未提交、推送、部署、遠端 migration 或操作 Production。使用者核准 SRS PAY-01～13；本輪額外確認如下：舊職位代碼沿用，MANAGER／FRONT_DESK／SERVER 分別顯示現場經理／櫃檯接待／服務人員，不自動指派店長／副店長或變更任何角色；所有無店員歸屬的一般商品收入列公共盈利，指名及個人服務列個人盈利。AGENTS 未由本輪修改，接手時既有的文件變更保留。

## 可操作預覽

- [本機登入](http://127.0.0.1:4173/login)、[薪資與實際出席](http://127.0.0.1:4173/payroll)、[POS](http://127.0.0.1:4173/pos)。
- 使用既有本機帳號；純 ADMIN、沒有 STAFF／本人綁定者不因 ADMIN 自動取得薪資權限。本輪另外保留 `batch5-manager`（STAFF＋POS_OPERATOR、現場經理，無 ADMIN）與 `batch5-staff`（一般店員）兩個**本機合成**試用帳號；密碼僅放 Git 忽略的 `.wrangler/batch5-local/credentials.json`，不寫進文件或提交。
- 管理職從導覽進入「薪資與出席管理」，一般店員為「本人薪資查詢」。原 ADMIN 可從店員管理設定職位與帳號綁定；不改既有驗收帳號權限。
- 先用 ADMIN 在營業規劃建立／確認場次 → 管理職進薪資頁選場次，勾選並儲存實際出席 → POS 點餐及輸入實收補低消差額，明確儲存／結帳 → 薪資頁重新讀取、核對預覽並正式結算 → 依營業日期查日／月、逐人登記全額發放。
- 不會從意願回覆自動勾出席。歷史離職人員仍可由管理者核對當場實際出席；離職者不會因此取得登入權。
- 已結算場次停止新增訂單／修改 OPEN 訂單，避免結算後出現未納入的成交；結算前必須清完 OPEN。已成交錯單仍僅 ADMIN 可填原因作廢。
- 作廢會立即建立原領取者差額債務；後續起始時間晚於原場次的場次結算時抵扣，不足扣／未出席繼續保留。原場應得與歷史實際發放不改寫。日月查詢列應得、沖銷、應發、已發、未發與完成狀態，零淨額仍須登記全額（0 Gil）確認。

## 實際資料模型與相容性

新增 `0010_attendance_payroll.sql`，未改舊 migration。

- 相容重建 staff_profiles，保留原欄位、ID、五種代碼、圖片／帳號關聯、離職停用及最後 ADMIN 保護；僅增加 OWNER／DEPUTY 可選值。不插入角色、不改派任何既有店員。職位基數依 shared/payroll.ts：150000／150000／100000／90000／80000／70000／0，兼職 60%、其餘 70%。
- orders.minimum_charge 為獨立非負安全整數欄位，舊訂單預設 0；不是任意改商品單價。包含於總額、結帳複核、遊戲明細、成交／作廢來源與公共收入。舊 API 省略此欄位時建立預設 0，編輯保留舊值。空品項單仍不能結帳，含品項的 0 Gil 可結帳。
- payroll_attendance 獨立於 staff_availabilities，記確認人、時間與店員 ID。payroll_operations、payroll_events 保留去重與出席前後值、結算、發放事件。
- payroll_settlements 每場唯一，snapshot_json 保留原場日期、時間、實際出席、職位、基數、比例、來源訂單版本／明細／人工低消及計算；payroll_entries 每人每場唯一，保存 gross／deduction／net 與個人計算快照。單一結算快照上限 1,000,000 bytes，超限明確 413，不截掉來源或部分結算。
- calculatePay 以 BigInt 分子／分母計算 `((基數＋個人盈利)×出席人數＋公共盈利)×比例 / (100×出席人數)`，中間不取整；最終 `(分子＋分母－1) / 分母`，整數不多加一。保存進位差額分子與原分母，金額超過 JS 安全整數時拒絕。日月加總 BigInt，DTO 摘要使用十進位字串。
- payroll_payments 每人每結算唯一，固定發放完整 net，不接受自由金額或部分發薪。
- payroll_debts 每作廢訂單／原店員唯一，保留原結算、原取整規則、累積已記差額與重算結果；多次作廢以新的完整重算與歷次差額比較，不各自取整扣回而造成誤差。
- payroll_offsets 關聯原債務與後場同一店員的結算，限該人本場 gross，保留未抵餘額，不轉嫁他人。原結算與發放不覆寫。
- payroll_state 單列 revision 由訂單、相關店員／場次／出席及薪資帳本變更增加；同一原子 batch 再核 Session／STAFF／管理職及 revision。來源變動回 409，先重新讀取再確認，不以過期預覽結算。全域 revision 可能因別場變更造成保守的 409；第一版優先一致性，沒有自動覆蓋。

## 實際 API

皆使用既有 Session、同源寫入與共用錯誤，`/api/payroll` 不置於 ADMIN 專用路由。

| 路由 | 權限／內容 |
|---|---|
| GET /api/auth/me | 增加 payrollManager 布林，由既有 Session join 取得職位，不新增推導或查詢；非角色授權 |
| GET /api/payroll?period=YYYY-MM 或 YYYY-MM-DD | STAFF＋本人；管理職全部、其他僅本人。以原場 business_date 半開範圍查詢；回 entries／應得、沖銷、應發、已發、未發字串／完成狀態及待沖銷資料 |
| GET /api/payroll/schedules?offset=0 | 薪資管理職；每頁 200 場，前端可載入更早場次，無逐列詳情查詢 |
| GET /api/payroll/schedules/:id | 薪資管理職；即時預覽／原結算快照，含 token、出席、來源、阻擋原因與精確計算 |
| GET /api/payroll/schedules/:id/events | 薪資管理職；最近 100 筆相關操作紀錄，完整紀錄仍保存在 D1 |
| PUT /api/payroll/schedules/:id/attendance | operationId、token、staffIds；1–200 個不重複 ID，非空、存在檢查；正式結算後不可改 |
| POST /api/payroll/schedules/:id/settle | operationId、token；OPEN／無非空出席／成交歸屬未出席／未確認或取消場次均不可結算 |
| POST /api/payroll/settlements/:id/payments/:staffId | operationId；登記完整 net，唯一約束與 receipt 防重 |
| POST /api/pos/drafts；PUT /api/pos/orders/:id/cart | 相容新增 optional minimumCharge，沿用 POS／ADMIN 與訂單版本檢查 |

管理職必須在職、有本人綁定及 STAFF，且職位 OWNER／DEPUTY／MANAGER；純 ADMIN 或純 POS_OPERATOR 不取得薪資資料。寫入提交時重驗，職位變更下一個 API Request 生效。本人 DTO 僅有自己的 entries／debts，不包含其他人的金額。

## 驗證紀錄

- 最終 `npm run ci:check`：lint、typecheck、28 files／103 tests、build 通過（Vitest 7.11 秒，為本機整套經過時間）。Worker 252.41 kB（gzip 63.36 kB）、client JS 386.90 kB（gzip 117.91 kB）。初輪 101 tests 為補測前歷史，不冒充最終結果。
- 補充公式／整合／migration：3 files／9 tests 通過，包括取整整數邊界、安全整數、管理職無 ADMIN、本人隔離、職位異動立即生效、OPEN／未出席歸屬阻擋、結算／發放重試、同時提交、出席／開單與結算競爭、跨午夜與同日兩場、晚結帳仍原場日期、多次作廢精確重算、不足扣／未出席餘額延續、歷史發放保留。
- 隔離 4180 最終 E2E：2 項通過（完整薪資流程 3.8 秒、受影響 POS 數量／草稿回歸 1.0 秒；含開服共 8.5 秒）。無 ADMIN 管理職登入 → 出席 dialog 與鍵盤 → POS 草稿補差額、無逐次寫入 → 結帳 → 結算 → 全額發放 → 重整 → 本人隔離查詢；390px 手機（含已結算場次表格）與計算依據 dialog 通過；原 ADMIN 店員編輯七職位選項與菜單入口抽查正常。雲端 CPU 仍未驗證。
- 日常 4173 預覽以私有合成帳號實際登入，確認管理職入口、既有場次預覽、桌面與手機畫面。長場次選單曾撐寬手機頁面，將薪資 grid 明確設 minmax(0,1fr) 並限制子區塊，重驗 390px 無溢出；無業務寫入。
- 測試過程修正新 SQL INSERT 欄位數；大額沖銷補測的預期值亦更正為扣除前場已使用的 1 Gil 餘額，沒有降低斷言或跳過測試。初輪 E2E 場次選擇的 exact label 定位失敗，補明確 aria-label；未延長 timeout，後續完整通過。
- 真實日常本機狀態升級：`.wrangler/batch5-local/before-state/` 保留 D1／R2 本機備份，before.json 私有；0010 套用後原欄位比對一致、FK clean。保留既有 users 9、roles 9、staff 16、orders 17、customers 13、menu categories 3／items 55、monetary sources 1、media objects 8／menu image slots 8。另新增上述兩個合成本機帳號供驗收，未將 E2E 資料灌進日常預覽。
- 0009 populated upgrade 與新庫 migrations 由 workerd 測試驗證；包含原職位及帳號角色不變、七職位可儲存、離職停用 trigger 與 FK。既有 0009 升級測試先鎖定本身目標 0009 比對，再升至最新 schema，避免新增欄位造成假回歸。

## 負載與尚未驗證

- 不新增 KDF、R2 操作、服務、輪詢或逐店員 HTTP 請求。薪資初頁：既有 auth/me＋1 次日月查詢；管理職另 1 次場次清單。切場僅 1 次預覽；出席／結算／發放僅明確按鈕寫入，成功後重新讀取受影響資料。
- 預覽在 Session／管理權限外，1 次 epoch、4 statements 批次讀場次／出席／店員／該場訂單、1 次結算、1 次債務查詢；無每人逐筆 DB 查詢。已結算只回原快照。
- 結算使用 1 個 guarded batch：權限、revision、receipt、結算、JSON 批次 entries、JSON 批次 offsets、事件／稽核及 guard 清理；不隨人數增加 SQL statement 數。D1 實際新增列隨出席者／抵扣來源數增加。
- 每次明確新增／修改訂單或店員／場次，revision trigger 額外寫同一列；已結算後作廢追加原結算、作廢來源及既有差額批次讀取，單一 JSON INSERT 寫所有受影響原領取者。一般結帳仍沿用來源與版本檢查。
- 計算為來源明細與出席人數的整數運算，無影像或密碼密集計算。快照與來源 JSON 為主要記憶體／傳輸成本；1 MB 結算快照為技術安全界限，並非業務場次收入上限。未做大量歷史資料負載壓測。
- **Staging／Production 功能、遠端 migration、Worker CPU p50／p95／最大值、平台 outcome 與實際記憶體皆未驗證。** 本機測試耗時不是雲端 CPU 證據。發布需另行授權、備份 D1、確認目標綁定後套用 0010，再發布相容 Worker；舊 Worker 不認識薪資／低消欄位，不能在新業務寫入後直接退回舊版繼續寫單。
- 本輪沒有薪資匯出、部分發薪、工時、熱門榜、通用規則引擎、付費或架構變更。
