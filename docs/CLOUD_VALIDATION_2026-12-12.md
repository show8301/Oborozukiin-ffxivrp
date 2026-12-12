# T10／T08 Staging 雲端驗證

2026-12-12（Asia/Taipei）。**已執行實際 Workers／D1／R2／Images 驗證；T10 與 T08 均未通過完整啟用閘門。** 本機相容性與雲端可用性必須分開判定。

本文件保留第一輪歷史結果。後續使用者已選擇先維持單一 Worker／Free，並完成同強度 WASM 及瀏覽器壓縮複測；最新結果與狀態見 [Free 優化報告](FREE_OPTIMIZATION_2026-12-12.md)，T10／T08 依然未通過。

## 授權與範圍

使用者授權只在 Staging 使用合成資料驗證，不修改 Production；付費或新增服務須先確認。其後使用者明確核准 Staging Images Free binding，最多 100 次圖片請求，不購買付費方案或 Images 儲存服務。本輪未升級方案、未新增 Worker／D1／R2／Tail Worker／OAuth／排程。

- 目標僅 `oborozuki-staging`、`dev.oborozuki-in.net`、D1 `48d93de6-899a-4cd5-a627-df77852e599e` 與同名私有 R2。Workers 方案頁顯示「免費／目前方案」。
- 初始帳號、店員、圖片均 0 筆。已匯出 Staging D1 備份後，只在 Staging 套用 `0003_account_lifecycle.sql`；Production 未套用。備份留於忽略且限制權限的本機目錄，不提交 SQL／下載憑證。
- POC 入口僅允許精確 Staging hostname、短期隨機密鑰及到期條件；未授權請求 404，一般 AUTH／上傳仍 503。受保護請求沿用真正 HTTPS、Secure Cookie、同源檢查與 D1 授權，沒有把雲端偽裝成本機。
- 測試版本 `481272fd-5136-4249-957b-e768ebefb479`，續測版本 `b707d590-df2f-4084-a8f9-921105707097`。初次入口到期後的 404 不納入 KDF 可行性統計；下方主樣本來自續測版本。
- 配置、短期密鑰、Cookie、合成雜湊與備份均留於 `.wrangler/staging-validation/`，秘密不進 Git／報告。報告僅含去除憑證的狀態與合成 DTO。

## T10 結果：現行 KDF 不符合 Free Plan 可用性

Argon2id 維持現有安全參數：19 MiB、t=2、p=1、16-byte 隨機 salt、32-byte digest，未降低強度。

| 實際操作 | 樣本 | 200 完成 | 503／Cloudflare 1102 CPU 超限 |
|---|---:|---:|---:|
| 建立雜湊 | 4 | 1 | 3 |
| 重產雜湊 | 4 | 0 | 4 |
| 驗證正確密碼（含四個並發樣本） | 8 | 3 | 5 |
| 錯誤密碼 | 4 | 0 | 4 |
| 未知帳號的等成本 dummy 驗證 | 4 | 0 | 4 |
| 合計 | 24 | 4 | 20 |

另測原生 Web Crypto PBKDF2-SHA256 **600,000 次**，4／4 都回 `NotSupportedError`，訊息指出託管 runtime 拒絕超過 100,000 次。這與本機 workerd 能執行 600,000 次不同；不可降低至 100,000 或自行串接變種當正式 KDF。此結論適用本輪實際 runtime／相容日期 `2026-12-09`，不是保證平台未來永遠不變。

已在 Cloudflare Dashboard 顯示 `$workers.cpuTimeMs` 核對平台 CPU，並非拿 client latency 或 `performance.now()` 當 CPU：完成的建立樣本 **1185 ms**；完成的三個驗證樣本 **150／167／576 ms**。中止樣本顯示 10 ms 或較高值，且伴隨 `Worker exceeded CPU time limit`。官方 Free 額度為每次 10 ms CPU，少數超過額度仍成功的請求不能視為可依賴的額度或安全餘裕。[Workers 價格](https://developers.cloudflare.com/workers/platform/pricing/)

樣本小、節點不固定、包含新版本首次及後續請求，不能聲稱已控制真正 cold start。多數被中止，沒有計算具有代表性的完整執行 p50／p95。Worker 內同步計算期間 `performance.now()` 可未前進，不能用 0 ms 宣稱免 CPU。

### 已實際驗證的帳號流程

另以合成帳號及真正 HTTPS API 驗證：多裝置登入、登出第一裝置後第二裝置仍有效；重設撤銷原 Session；新暫時密碼登入顯示待改密碼；本人 API 在修改前 403；改密碼成功 204；停用及最後 ADMIN 離職即撤銷登入；一般移除最後 ADMIN 回 409；角色移除在下一請求回 403。Cookie 包含 Secure、HttpOnly、SameSite=Lax、Path=/、Max-Age=86400。

帳號／IP 限流 repository 在真實 D1 驗證 5 次失敗後拒絕第六次、同來源 30 次後拒絕第 31 次，並以受控時間邊界驗證 15 分鐘後恢復。這部分使用合成 limiter key／注入的未來時間，**不是等待真實 15 分鐘或完成多來源 IP 防偽測試**。Session 24 小時邊界亦以真實 D1 查詢到期前 1 ms／到期當下，未等待 24 小時。真實來源 IP 分支採 CF-Connecting-IP，完整多來源／長時間限流及負載仍待驗證。

上述功能成功只證明在完成的請求中邏輯可用，不能抵銷獨立 KDF 的高超限率。初始合成 Session 用已在本機安全 KDF 產生的合成雜湊建立，以便在 KDF 失敗時仍可驗證授權；後續另外跑真正登入／重設／改密碼。

## T08 結果：功能部分通過，CPU 與記憶體閘門未通過

本輪圖片相關請求 24 次（包含前置拒絕，非宣稱計費轉換次數），低於核准 100 次。使用已核准 Images Free 與既有私有 R2，未啟用 Images 儲存或付費訂閱。

| 實測 | 結果 |
|---|---|
| JPEG／PNG／WebP | 三種來源均成功輸出 320×240 WebP，212 bytes，通過伺服器的輸出結構／metadata 允許清單。 |
| 頭像縮放 | 2000×1500 → 1600×1200、3486 bytes。 |
| 24 MP 邊界 | 6000×4000 → 1600×1066、3124 bytes；平台 CPU 顯示 6 ms。 |
| 單邊邊界 | 8192×1 接受並縮放；8193×1 拒絕。 |
| 超過像素／原檔大小 | 6000×4001 與超過 20 MiB 均回 PAYLOAD_TOO_LARGE。 |
| 惡意／異常來源 | MIME 不符、截斷、SVG、動畫 WebP 拒絕。 |
| 三個並發轉碼 | 2 成功、**1 回 503／1102**；該 invocation 的 CPU 顯示 9 ms 並帶 CPU 超限錯誤。 |
| R2 授權 | 私有圖片匿名 404／本人 200，公開後匿名 200，替換後舊圖立即 404，離職後公開圖片 404。 |
| 六張並發相簿 | 五個 201、一個 409 PHOTO_LIMIT_REACHED，D1 插槽不超過五張。 |
| 七日保留 | 已撤下圖片的 cleanup_at 距原建立時間 604805223 ms，證明未提前到期；未等待七天或宣稱自然排程已驗收。 |

POC 診斷 wrapper 將已捕捉拒絕統一回 422 並保留 error code；此為診斷傳輸格式，沒有把正式 API 的 413／415 合約改成 422。平台中止為原始 503／1102。

Cloudflare Logs 將 CPU 向下取整至整數 ms，顯示 9 ms 不代表尚有可用餘裕；需同時看超限 outcome。[平台計時欄位](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)

**仍待驗證：** 精確峰值記憶體未取得，Images 受管轉碼服務內部的 CPU／峰值也沒有公開於這次 Worker invocation 欄位。24 MP 樣本為可壓縮合成圖，未完成高熵／完整畸形圖片語料及最壞併發。輸出 2 MiB 上限的最壞樣本、跨資源故障注入／遲到寫入對帳、真實七天清除與正式 Cron 仍未完成。本輪末尾移除合成測試物件是測試清理，不是驗證正常圖片七天後永久清除。

## 清理與還原

- 已移除八個本輪 R2 物件，包含相簿競爭失敗留下的物件；R2 物件頁重新整理後為空，公開存取仍停用。
- 本輪合成 user、staff、session、media、audit、attempt、block 均清除並在 Staging D1 複查 **0**；migration ledger 為 3 筆。0003 為向後相容 trigger，保留於 Staging，沒有回滾 schema 或觸碰 Production。
- Staging 最終切回原版本 `1d9530e9-3519-42e3-a020-b81fa73451e6`。臨時密鑰已從現行設定刪除，Images／驗證變數／臨時日誌設定移除。因 Cloudflare 不允許在舊回滾版本直接改密鑰，過程先部署無診斷入口的普通 Staging 版本撤銷密鑰，再切回原版本。
- 還原後 health 200、登入與上傳 503、舊密鑰呼叫診斷路徑 404；D1／R2 綁定仍為 Staging。Production 未部署、未 migration、未寫入合成資料，也未變更帳號方案。
- 本輪程式／報告保留在 `codex/staging-security-validation`，未合併或推送 dev/main。既有公開設計與交接檔的未提交內容保留。

## 替代方案與待人工決策

| 方案 [P] | 預估平台費用（USD） | 影響／限制 |
|---|---|---|
| 保持 Free，繼續評估相同強度 Argon2id WASM 與減少圖片呼叫端 CPU | 不新增訂閱；仍受現有免費額度及 R2 用量規則 | 需另外實作／實測，沒有證據保證 10 ms 能容納。維持登入與上傳關閉，不降低 KDF 參數。 |
| 核准 Workers Paid 後重測 | 帳號基本 **US$5／月**，含每月 1,000 萬請求／3,000 萬 CPU ms；超額每百萬請求 US$0.30、每百萬 CPU ms US$0.02 | **帳號層級**，會涵蓋同帳號其他 Workers；不能因本輪只測 Staging 就自行變更。預算、CPU 上限與完整安全驗收仍需核准。 |

上表只估平台定價，不含稅與開發工時。以示意的每月 1,000 次登入、每次 600 ms CPU 計為 600,000 CPU ms，低於該付費方案 CPU 包含量；這是規模估算，不能當成已量得的月用量或每次平均值。同帳號其他服務用量另計。[Workers 官方價格](https://developers.cloudflare.com/workers/platform/pricing/)

Images Free 每月最多 5,000 次獨特轉換，超額拒絕且不收超額費；若未來另核准 Paid，超過包含量的轉換單價為每千次 US$0.50。本輪只核准 Free，沒有購買 Paid、Images 儲存或 Stream。[Images 官方價格](https://developers.cloudflare.com/images/pricing/)

本次沒有自動新增雲端服務或購買方案；Images Free binding 為使用者明確核准的唯一新增能力，已隨暫時測試版本撤下。外部 KDF／託管登入服務將擴大目前單 Worker／帳密基線，本輪不新增，若要採用需另提設計與費用。

## 證據與本機回歸

- [去除憑證的 HTTP／D1／還原結果](validation/2026-12-12-staging-results.json)。功能主批 92 個紀錄、一個非預期 CPU 中止；另 16 個真實 AUTH 流程紀錄。並非所有紀錄都是獨立斷言，不能報成「108 項完整測試全過」。
- [從 Cloudflare Dashboard 讀取的 CPU 樣本](validation/2026-12-12-staging-cpu.json)。目前 Wrangler OAuth 的 telemetry API 查詢 403，因此透過既有登入的 dashboard 讀取，未擴大 Token 權限。未下載或提交含原始 request headers 的日誌。
- `npm run ci:check` 通過 lint、typecheck、8 檔 29 項測試及 build，新增 Staging 密鑰／期限／host 邊界與 Production 永不放行的測試。本輪未重跑 E2E／CLI；第一批業務畫面未變，雲端證據來自真實 HTTPS 腳本。
