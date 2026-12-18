# 菜單圖片開關與店員熱門榜：本機交付（2026-12-18）

2026-12-18 發布更新：使用者已核准本輪 dev／Staging 發布；功能 `fb668d8`、D1 備份驗讀／0011 升級、圖片開關與店員榜／排序抽查及合成產物清理完成，既有資料保留。[入口與發布紀錄](BATCH6_STAGING_RELEASE_2026-12-18.md)。尚待 Staging 人工驗收，雲端 CPU 未驗證，Production 不變；下方「僅本機／尚未授權發布」為本輪發布前紀錄。

第五批薪資 Staging 人工驗收依使用者回報通過。本輪依 MENU-07、RANK-01～05 開發，基於工作樹 `b62095a`；保留其他對話文件及 UI 變更，未修改 AGENTS、薪資計算、權限、KDF 或圖片編碼政策。僅本機，未提交／推送／部署／遠端 migration。

## 操作入口

- [本機登入](http://127.0.0.1:4173/login)：沿用原本本機管理者，密碼不變。私密登入資訊仍在 Git 忽略的 `.wrangler/batch4-local/credentials.txt`，不放入交付文件。
- [菜單管理](http://127.0.0.1:4173/admin/menu)：每列編輯 →「公開菜單顯示圖片」→ 儲存商品。取消不變更；關閉仍可預覽、更換、移除原圖，再開啟不須上傳。
- [公開菜單](http://127.0.0.1:4173/menu)：關閉／無圖收起圖片欄；價格、公開、下架標示及 POS 資格保持獨立。
- [雙榜](http://127.0.0.1:4173/rankings)：預設客人榜，切換店員熱門榜載入當月資料；兩榜均無重新讀取或錯誤重試按鈕，無輪詢。
- [POS](http://127.0.0.1:4173/pos)：沿用原流程。日常本機目前沒有符合公開資格的當月店員業績，故店員榜為真實空狀態；不回退示意人物。有資料、成交與失效案例在隔離 E2E／workerd 合成資料驗證，不為展示改寫既有交易。

## 已實作

0011 新增 `menu_items.show_image`（預設 1，CHECK 0/1）及獨立 `staff_ranking_cache`。不改舊 migration，不清庫、不搬動圖片。管理 DTO 新增 `showImage`；新增預設 true、舊 PATCH 省略時保留既有值。公開 menu DTO 契約保持原樣，關閉時回傳 imageId=null；原圖／插槽留存。開關只是展示設定，並非匿名媒體網址的存取撤銷；原本的商品公開授權不變。

`GET /api/public/rankings/staff` 回傳 `{month,entries:[{staffId,nickname,imageId,rank}]}`，只當月，不接受 query。無成交金額、服務價格、薪資、角色或帳號欄位。後端彙總 `appointment_sources.amount` 的 MENU／PERSONAL 成交快照，關聯有效 COMPLETED 訂單及台灣結帳月份，先排除非公開／離職與零值，再以 rank() 排名至第十名（包含全部同額並列）。不依目前菜單名稱、分類、價格或服務狀態，不讀薪資表；普通商品及低消不在來源表內，不計入。

雙榜沿用同環境 D1 五分鐘 revision 快取：客人榜使用 ranking_cache、店員榜使用 staff_ranking_cache，各按 month 主鍵隔離。HTTP no-store，不另建 CDN／記憶體／跨環境快取。成交與作廢沿用原交易中的 ranking_state 遞增；新增 trigger 在店員暱稱、公開／在職資格變更及形象照 slot 0 變更的同交易提升 revision。命中以單一 SELECT 核對當下 revision；冷計算寫回採 CAS，競爭失敗重讀（最多兩次，持續競爭回 409，不回傳未驗證舊名單）。保守共用 revision 可能一併失效另一榜，但沒有每筆來源重算或額外業績流水。

補驗重現既有照片讀取競爭：匿名請求在 R2 get 期間被隱藏時，修正前仍回 Response，定向測試 1 失敗／4 通過；修正後店員照片於 R2 讀取後重查現行插槽、公開及在職資格，拒絕已隱藏、離職或替換的照片。管理者／本人既有私圖權限不變；菜單照片不增加此查詢。

## 實際檢查

- `npm run ci:check`：lint、strict typecheck、30 files／110 tests、build 通過。正常 ci 包含既有單元 KDF 案例；未另跑 KDF／CLI／圖片 POC 或雲端矩陣。最後手機缺照對齊屬純 CSS 補正，另 build 及定向 E2E 檢查。
- workerd：圖片開關預設／儲存重讀／省略欄位相容／stale 409／原媒體資料保留、匿名圖片仍可讀、POS 可點不變；台灣月邊界與晚結帳、跨單及多店員、MENU／PERSONAL、OPEN／VOIDED／零值排除、歷史改價與刪除不回寫、並列及第十名邊界、資格變更及照片更新失效、CAS 隱藏競爭、TTL、公開欄位白名單與 405／查詢驗證通過。
- Chromium 定向 E2E 2 案例：菜單圖片實際 Canvas 上傳後開關、取消零寫入、明確儲存一次 PATCH／零圖片寫入、重整保圖、公開收圖／再顯示；實際個人服務成交上榜、隱藏即失效、客人金額保留、真照片與無照、錯誤及空狀態、頁籤單次請求，另抽查既有 POS 草稿／分類／數量。1280 與 390 px 無水平溢出；11 人並列版面使用公開 DTO 視覺 fixture，實際第十名並列由 workerd 資料測試覆蓋。
- 新庫由 workerd／隔離 E2E 完整套用 0001～0011；舊庫測試由 populated 0010 升級，所有原表原欄位、已發薪資、成交來源及圖片關聯不變、FK 通過，重複 apply 不重複建立。
- 日常本機先複製 D1/R2 state 至 Git 忽略 `.wrangler/batch6-local/before-state/`，再套用 0011；38 個原表原欄位逐列比對通過、FK 通過。原有 11 帳號、18 店員、17 訂單、13 客人、55 品項、21 場次、9 媒體物件及插槽皆保留，55 品項 show_image=1。沒有更換密碼／角色或匯入 E2E 資料。
- 沿用日常 4173 預覽實際登入，桌面／手機開啟菜單、雙榜及管理 dialog，取消開關不產生菜單寫入；原圖片載入成功，店員榜顯示目前真實空狀態。測試登入正常登出；預覽伺服器持續運行。

桌面排序補正：移除原本將第一名放中央的 CSS order 規則；資料本身仍沿用 API 排名。已用一般前三名、1／2／2／4 及多位第二名的合成回應，在兩榜各 1280／390 px 量測視覺順序（12 組）通過，現在從左到右、由上而下排列；不改 API、交易或快取。

## 負載與限制

- 前端每次正常進入／切換榜別一個榜單 GET；不下載交易明細、不逐人請求、不輪詢。形象照最多依實際顯示項目發送既有媒體 GET（瀏覽器自行載入），無照片不請求圖片。
- 店員榜熱請求一個 D1 SELECT，無聚合／寫入；冷／過期請求三個 SQL（讀 revision＋cache、一次聚合、一次 CAS 寫回），一次競爭最多重試一輪。聚合與排序在 D1，Worker 只處理公開結果與安全整數檢查，沒有 KDF、轉碼或 CPU 密集處理。
- EXPLAIN QUERY PLAN 實際使用 orders_completed(status,completed_at,customer_id)、appointment_sources 的 order_id 複合主鍵、staff 主鍵及 staff_image_slots(staff_id,slot) 索引；GROUP BY／rank 排序使用 D1 暫存 B-tree。未新增無證據必要的索引。日常本機小型合成庫單次聚合讀 12／寫 0、結果 0，本機 D1 duration 1ms；這不是雲端 CPU／完整 HTTP 效能證據。
- 成交／作廢沒有新增失效 SQL（沿用原一次 revision 更新）；公開資格／暱稱變更新增一次 singleton revision UPDATE，形象照插槽新增／刪除各一次，替換流程可能兩次。相簿 slot 1～5 不使排行榜失效。菜單開關沿用一次商品寫入，不重新上傳或轉碼，無 R2 寫入。
- 店員照片每次成功讀取多一次 D1 權限重查；Worker 仍串流回應，沒有整張照片讀入記憶體。榜單 Worker 記憶體與公開列數成比例，第十名同額可超過十列；沒有下載全量交易。尚無高資料量／大量並列測試或實測記憶體峰值。
- **尚未驗證**：Staging／Production migration、雲端 CPU p50/p95/max／平台 outcome／記憶體及跨節點請求、真實手機與其他瀏覽器。本機時間不替代 Workers Free 驗收。無付費／新增服務。Staging 發布須另行授權，先備份再套 0011；目前線上第五批未變。
