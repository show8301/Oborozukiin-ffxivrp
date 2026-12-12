# 單一 Worker／Free Plan 優化與 Staging 複測

## 範圍與結論

- 依使用者本輪授權，只在 `oborozuki-staging`、`dev.oborozuki-in.net` 以合成資料測試 T10、T08。維持每環境單一 Worker，沿用先前核准的 Images Free binding；不新增訂閱、服務、資源或付費方案，不操作 Production，未推送 dev/main。
- 同強度 WASM 與瀏覽器壓縮均有實作和實際託管證據；**T10／T08 仍未通過 Free Plan 驗收，不能開放登入或圖片上傳**。
- 本輪 53 個雲端請求，其中 20 次圖片相關請求，包含拒絕案例，並非宣稱 20 次計費轉換。與前輪 24 次合計 44 次，仍低於使用者核准的 100 次測試上限。
- `opt-f36d286b`，2026-12-12 05:04–05:05（Asia/Taipei），回應節點 LAX。POC 版本 `6877371a-e545-453b-81d4-760a1cadb375`。測後已完成清理及還原。

## T10：維持安全參數，改測 WASM

保留 Argon2id v19、m=19456 KiB、t=2、p=1、salt 16 bytes、digest 32 bytes，以及既有版本化儲存格式。沒有減少記憶體／迭代次數、改用快速一般雜湊、拆分低成本 PBKDF2、把 KDF 轉交瀏覽器，或新增外部認證服務。

採 `hash-wasm@4.13.0` 的原始 WASM binary，以 Workers 靜態 module import 載入；初始化 H′ 依上游算法、使用現有 noble BLAKE2b。同步重用單一 instance，初始化一次，呼叫完成清理工作區；未知帳號／損壞格式維持同參數 dummy 運算，digest 以 Workers `timingSafeEqual` 比對。二進位來源、SHA-256 及授權見 [vendor 說明](../src/server/validation/vendor/README.md)。此為 POC adapter，尚未核准成正式密碼實作。

| 測項 | 次數／HTTP 結果 | 實際 CPU ms（依樣本順序） |
|---|---|---|
| 建立 | 4／全 200 | 130、86、81、120 |
| 重設 | 4／全 200 | 83、82、96、113 |
| 正確驗證 | 4／全 200，matched=true | 128、92、78、96 |
| 錯誤密碼 | 4／全 200，matched=false | 74、103、131、143 |
| 未知帳號 | 4／全 200，matched=false | 79、79、77、81 |
| 四個並發驗證 | 4／全 200，matched=true | 97、96、71、158 |

**24／24 成功完成，但 24／24 CPU 超過 Free 的 10 ms**。這只是短期 runtime 容許突發的觀測，不是額度增加或穩定性保證。官方明示 isolate 有少量超限彈性，持續超限可能中止。[Workers 限制與 CPU 定義](https://developers.cloudflare.com/workers/platform/limits/)

WASM linear memory 為 20,119,552 bytes（約 19.19 MiB）。此數字只來自 `WebAssembly.Memory.buffer.byteLength`，不包含 JS heap、其他模組、I/O buffer 與 Images 後端，**不是實際 isolate 峰值記憶體驗收**。端點內 `performance.now()` 多回 0，不能當 CPU 或真實運算耗時；以上來自 Dashboard invocation 的 `$workers.cpuTimeMs`。

本機交叉比對含固定 salt 的一般／空字串／UTF-8／256 字元舊憑證四組輸入、隨機 salt、正確／錯誤驗證、未知帳號、拒絕非白名單參數，均通過。另曾探索 argon2-browser 1.18.0：一個 Node SIMD 樣本約 4.23 秒，後續約 3.9–4.1 秒；整組本機 workerd 測試未在合理時間完成，已中止，不列為通過，也未部署該候選。hash-wasm 上游 Node API 單次約 32.8 ms 僅供篩選，不能與託管 CPU 混為一談。

前輪 JS Argon2id 的 24 次有 20 次 CPU 中止，本輪 WASM 沒有中止，但不是同時／同節點 A/B，也未量測長期流量，不能宣稱固定加速倍數。實際 business login／改密碼／重設流程尚未換成 WASM；其中改密碼可能需要兩次 KDF，完整請求成本也未通過，故不進行全面 service 遷移或正式選型。

前輪原生 Web Crypto PBKDF2-SHA256 600,000 次遭託管 runtime 拒絕的證據維持有效，本輪未以較少迭代數取代。官方目前列 `node:crypto` 的 Argon2 API 為不支援；Node PBKDF2 上游實作也呼叫相同成本限制檢查，不將換 API 名稱視為已解決。[Cloudflare Node crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/) · [workerd PBKDF2 實作](https://github.com/cloudflare/workerd/blob/main/src/workerd/api/node/crypto.c%2B%2B)

## T08：瀏覽器壓縮與後端安全驗證

### 實作

- 瀏覽器維持 Quality 85、1600／2048／1200 px、輸出 WebP ≤2,000,000 bytes。無 Canvas、無 WebP encoder、空輸出或超限時停止上傳並顯示可信的圖片錯誤訊息，**不再默默退回原檔**。保留來源 JPEG／PNG／WebP、20,000,000 bytes、24 MP、8192 px 的原有政策。
- 後端不信任客戶端：依實際 bytes／MIME／檔頭／尺寸驗證，透過 Images 安全解碼及重新編碼，驗證最終 WebP、bytes、尺寸及 metadata，再由授權流程寫入私有 R2。沒有「瀏覽器壓過就跳過後端」的捷徑。
- 將已讀取且限量的 buffer 直接作為 Images stream 輸入，移除額外完整 Blob 複製；`readBounded` 在單一 chunk 時直接回傳，仍保留宣告長度及實際累計 bytes 上限。多 chunk 仍需要合併，尚非完整串流處理。

### 真實 Chromium 合成壓縮結果

| 用途／樣本 | 來源 bytes／尺寸 | 瀏覽器輸出 bytes／尺寸 | 後端儲存格式 bytes |
|---|---|---|---|
| 形象照 JPEG | 62,354／2000×1500 | 9,338／1600×1200 | 8,326 |
| 24 MP JPEG | 368,870／6000×4000 | 8,354／1600×1067 | 7,542 |
| 高熵 PNG | 5,346,332／1600×1200 | 1,428,276／1600×1200 | 1,335,744 |
| 商品 WebP | 19,868／1800×1200 | 5,738／1200×800 | 5,018 |
| 較大高熵 PNG | 12,712,475／2400×1800 | 壓縮後仍超過 2 MB，瀏覽器拒絕 | 未上傳 |

另一次 24 MP 漸層 PNG 由 Chromium 編碼為 20,149,230 bytes，超過來源 20 MB，亦正確在瀏覽器拒絕；其後改用同尺寸、未超來源上限的 JPEG 測試。以上大小用十進位 MB，不是 MiB。漸層樣本極易壓縮，不能代表所有 24 MP 照片；高熵資料為固定種子的合成像素，沒有真實人物資料。

現行瀏覽器尺寸檢查在 `createImageBitmap` 解碼後，尚未取得手機記憶體與不同瀏覽器的實測。後續應補解碼前的維度界限與手機驗收；本輪 Chromium 成功不能代替這些證據。後端仍獨立拒絕越界輸入。

### Workers 與 R2 結果

| 路徑 | 結果 | Dashboard CPU ms |
|---|---|---|
| 四類預壓縮圖，各三次安全轉碼 | 12／12 HTTP 200 | 一般樣本 5–9；高熵圖 53、25、39 |
| 三個並發安全轉碼 | 3／3 HTTP 200 | 9、6、6 |
| 完整授權形象照上傳、D1 意圖／發布及 R2 寫入 | HTTP 201 | 26 |
| 私有本人讀取／匿名讀取 | 200／404 | 4／2 |
| 撤下／撤下後本人讀取 | 204／404 | 4／2 |

截斷 WebP、MIME 不符、SVG、20,000,001 bytes 都遭拒絕。診斷入口統一以 422 包裝測試例外，內含 `UNSUPPORTED_MEDIA_TYPE`／`PAYLOAD_TOO_LARGE`；這不是修改公開 API 的 415／413 合約。撤下後立即禁止讀取，RETIRED `cleanup_at-created_at` 為 604,803,170 ms，符合至少七天的時間欄位；不是等待七天的實際排程驗收。

**改善成立，但高熵圖片及完整上傳仍超過 10 ms，T08 不通過**。不能只拿轉碼端點的小圖或三個並發樣本宣布整個上傳安全可用。未取得峰值記憶體；Images 內部 CPU／記憶體不對 Worker 公開。尚未完成更多節點、持續流量、最壞影像集、完整 metadata 樣本、真正七天／Cron 及孤兒對帳驗收。

## 本機檢查、環境還原與證據

- 最終 `npm run ci:check` 通過：lint、typecheck、9 個檔案共 30 tests、build。`npm run test:e2e` 最終 9／9 通過，涵蓋真的 WebP 請求及 Canvas 故障不發送原圖。
- E2E 初版嘗試以 Playwright 量 binary request bytes，該環境回 0，已改由獨立 Chromium 的真實 Blob 大小取證，未把 0 當有效大小。E2E 另找出共用錯誤格式會隱藏本機圖片提示，已以受信任的 `ImagePreparationError` 修正後重測通過。
- POC 部署中的 client 為 `index-DqCXxiJu.js`；E2E 後修正圖片提示的最終本機 client 為 `index-DoSeFXOm.js`。壓縮參數與後端邏輯相同，最終提示修正已本機驗證，未宣稱它已取得正式部署驗收。
- 本輪未執行遠端 migration；Staging 的既有三個 migrations 保留。只刪除本輪 namespace 下的一個合成 R2 物件及對應資料，不刪真實資料。D1 users／staff／sessions／media／audit／attempts／blocks 全為 0，R2 Dashboard 顯示空且公開存取停用。
- 先部署一般關閉閘門版本，再撤銷密鑰與 rollback，最終精確還原 `1d9530e9-3519-42e3-a020-b81fa73451e6`，只保留原 DB／R2／Assets 三個 bindings；驗證變數、Images、臨時密鑰與 observability 均撤下。health 200、登入／上傳 503、用本輪密鑰呼叫診斷入口 404。
- [去敏結果與還原](validation/2026-12-12-free-optimization-results.json)；[實際 CPU](validation/2026-12-12-free-optimization-cpu.json)。不包含密碼、可用 token、Cookie、雜湊或備份連結。前輪證據另保留於 [第一輪報告](CLOUD_VALIDATION_2026-12-12.md)。

## 後續狀態

| 項目 | 狀態／下一步 |
|---|---|
| 單一 Worker、Free、密碼強度不降低 | [C] 本輪遵守；不新增外部服務／付費 |
| T10 正式 KDF | [待驗證] WASM 仍超 CPU；保留 POC，不替換正式路徑或啟用登入 |
| T08 圖片上傳 | [待驗證] 瀏覽器優化已完成；完整路徑與高熵 CPU、峰值記憶體未通過 |
| 後續免費優化 | [P] 對完整上傳的多 chunk 複製、SHA／R2 傳輸做 profiling，評估可稽核的進一步 WASM 最佳化；須維持後端安全解碼及既有圖片政策，不能保證能降到 10 ms |
| 若評估仍不可行 | [待人工決策] 提出實測、替代架構及當時費用再決策；不得自行切 Paid、降低強度、縮減核准圖片政策或引入外部認證 |
| PAY／個人業績 | [TBD] 不變，不實作 |
