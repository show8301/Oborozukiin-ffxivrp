# Staging 一般瀏覽器人工試用

依本輪核准的 ROADMAP、SRS §11、AUTH-01～06、STF-01～04、T08／T10 執行；Staging 明確採 PBKDF2-HMAC-SHA256 **5,000 次**。這是測試站已接受的較低工作因子，Production 參數與啟用不變，不宣稱同等安全強度或 T08／T10 完整通過。

## 已部署與保留資料

- 登入：<https://dev.oborozuki-in.net/login>，版本 **`30dd9212-20f0-41d5-bd63-1806cc66b661`**。使用現有單一 Worker、Staging D1 `48d93de6-899a-4cd5-a627-df77852e599e`、私有 R2 `oborozuki-staging`；沒有新增服務、購買、migration 或 Production 操作。
- 一般瀏覽器可登入後台、本人專區及上傳圖片，無需診斷 Bearer 或預建 Session。新增開關不取代 Session、強制改密碼、CSRF、角色／本人權限、限流或 guarded write。
- 保留 `trial-admin`（ADMIN＋STAFF、綁定本人）與 `trial-staff`（STAFF、綁定本人）兩個合成帳號／店員；皆啟用、首次登入須改密碼，店員預設不公開。暫時密碼隨機生成，沒有放入 repo、API 回應或日誌；以本機權限 **600**、Git 忽略的憑證檔交付。交付前未用這兩個帳號登入或消耗暫時密碼。
- 自動流程另建 `trial-bf2d9ef5-check`；已清理此帳號、店員、Session、限流及稽核與兩個 R2 圖片。最終只保留人工驗收帳號 2、店員 2，Session／媒體／login attempts 0，migration 仍 3。後續不自動刪除人工驗收資料或使用者上傳的圖片。

## 實作與必要檢查

- 既有 PBKDF2 格式白名單新增 5000，保留舊格式 reader、隨機 16-byte salt、32-byte 輸出及固定時間比較。Staging 開放必須同時具 AUTH enabled 與明確 `5000` 設定；缺值或錯值關閘，不回落舊算法。建立、登入／未知帳號、改密碼、重設與復職共用同一候選來源。沒有重做 AUTH 查詢優化。
- 後台／AUTH 與圖片寫入分開控制，精確限 `dev.oborozuki-in.net`。config generator 只對 staging 產生試用設定；Production 無這些 vars，保持關閉。
- 圖片未改規格：Canvas 長邊≤4096、不放大、Q95／91／87 後縮尺寸、≤1,572,864 bytes，選圖不直接上傳；後端維持 WebP 結構、大小、尺寸、動畫／metadata、本人／角色、相簿五張與 D1／R2 發布及補償檢查。沒有 codec、ImageKit 或新服務。
- `npm run ci:check` **通過**：lint、typecheck、15 files／57 tests、build。新增 5k 的獨立 Python 向量、格式／salt／舊格式測試與完整本機 HTTP 密碼生命周期；新增試用 host、錯誤參數關閘、圖片獨立開關、CSRF、匿名與未知帳號回歸。未額外重跑四組雲端 KDF 或整套長時間矩陣。
- 首次 Wrangler `--strict` 因前輪已知 API 設定紀錄拒絕上傳；重新核對 active 仍為本輪基準 `40b8001e-e735-4690-8c1b-66111dc44b38` 後，才移除 strict 執行授權部署。沒有覆蓋未知的中途部署。
- 帳號以受控一次性本機腳本直接準備 Staging，使用 `auth_bootstrap`、首次改密碼與稽核；沒有公開初始化 API。暫時密碼不在 shell 參數或輸出中。

## 最小實際操作結果

使用支援 Canvas WebP 的 Chromium，一般瀏覽器／正常登入取得 Cookie，未設驗證密鑰、假回應或預建 Session：

| 操作 | 實際結果 |
|---|---|
| 登入 → 首次改密碼 → 重新登入 | POST 200 → 204 → 200，前後頁面導向正確 |
| 帳號／店員管理 | 頁面與實際 GET 正常 |
| 本人文字儲存 → 重整 | PATCH／GET 200，原 5 秒 textbox 值斷言通過 |
| 小圖：選檔 → 儲存 → 讀取 | 成品 **86 bytes**，PUT 201／GET 200，瀏覽器能解碼顯示 |
| 大圖替換：選檔 → 儲存 → 讀取 | 輸入為先前 1,534,370-byte 合規合成 WebP，依相同 Canvas 政策再次編碼；實際上傳 **1,442,264 bytes（約 1.38 MiB）**，PUT 201／GET 200，瀏覽器可顯示 |
| 替換後舊網址 | 404，不再供應 |
| 收尾匿名確認 | me GET 與 avatar PUT 均 401，已開放入口仍強制登入 |

自動操作頁面 21 個 API 回應均符合預期，未收到 1102／5xx；另有受控讀取確認。完整 PUT 瀏覽器經過時間小圖約 1,819 ms、大圖約 2,709 ms，**不是 CPU**。[逐筆證據、Ray ID、狀態與收尾](validation/staging-trial-2026-12-12.json)

**本輪 CPU、平台 outcome 日誌及峰值記憶體未取得。** 沒有開新的 profiling／觀測服務，不能由 HTTP 成功推定 Free CPU 合格；沿用先前大圖超 10 ms 的證據。本次只依授權開放人工試用，不補滿固定批次，不宣稱 T08／T10 全通過。D1／R2 操作以既有流程執行，總讀寫列數與計費用量本輪未彙總。

## 開關、限制與回復

| Staging 變數 | 本輪值 | 關閉／錯誤時 |
|---|---|---|
| `STAGING_AUTH_TRIAL` | `enabled` | 改為 `disabled`：一般 AUTH／後台及圖片寫入回 503 |
| `STAGING_PBKDF2_ITERATIONS` | `5000` | 缺值或其他值：一般試用關閘，不使用昂貴 fallback |
| `STAGING_MEDIA_TRIAL` | `enabled` | 改為 `disabled`：只關圖片 mutation，後台與既有引用判權讀圖仍可用 |

可於既有 Staging Worker 的設定修改 vars 關閉；不要動 Production。若需持續關閉，亦須同步 `scripts/cloudflare-config.mjs` 的 Staging 值，避免下次部署重開。建議保留本次兼容 5k reader 的程式並關開關，不直接回滾到不認 5000 記錄的舊 binary。帳號、資料與稽核保留，未核准不批次重設。

原生 Safari 的 Canvas WebP encoder、實體手機、自然照片畫質、大檔並發、失敗注入／重試、多來源限流、自然七日清理與 T11 驗收本輪未補。七日到期與清理 service 已有，**目前 hosted scheduled handler 仍只允許 Local，Staging 未配置 Cron**，不能宣稱會自動在七日後清理；此輪自動測試物件已受控清除，人工試用圖片則保留。後續需另補排程配置及自然觸發證據。

本次沒有改前端，未重新執行完整本機 E2E；沿用既有 UI 證據並完成上述實際 Staging 小流程。工作樹含既有跨對話修改，分支 HEAD／dev 仍為 `c175a2f`，沒有 push／merge；舊 dev 自動部署會覆蓋新手動部署，尚需後續選擇要整合的變更。沒有將整個工作樹一次提交或合併 main。
