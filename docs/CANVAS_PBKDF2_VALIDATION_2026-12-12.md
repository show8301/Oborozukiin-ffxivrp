# Canvas 結構驗證與低迭代 PBKDF2 實測

2026-12-12，AUTH-01～06、STF-01～04、SRS §11、T08／T10。依最新 SRS／MEDIA／SECURITY 與 ROADMAP 接續任務執行。**本機功能已落地，T08／T10 仍未通過 Free CPU 餘裕目標，未啟用託管登入或圖片寫入。** ImageKit 保持暫停。

## 範圍與證據

只用合成帳號、幾何圖、漸層及固定種子雜訊圖，既有 Staging Worker／D1／私有 R2；沒有正式資料、Production 操作、遠端 migration、新服務或付費升級。分支 `codex/staging-security-validation`，未推送 dev/main。保留原工作樹及跨對話規格。

- 本機：`npm run ci:check`，lint／typecheck／13 files、49 tests／build 通過；`test:kdf` 2 files、10 tests 通過；`test:cli` 舊候選 9 個斷言，四個 PBKDF2 候選各 9 個斷言通過；`test:e2e` Chromium 10／10 通過。
- 沙箱內重跑曾因 workerd 監聽埠與 Wrangler 日誌 EPERM 無法完成；獲准在沙箱外重跑後通過，不把該次中斷列為通過。Canvas 工具亦只把實際啟動成功的瀏覽器列為已測。
- Staging run `cb-5cd675a2`：552 個 HTTP 請求均符合預期 status，含預期 401／403／409／413／415；不是 552 個業務成功。未觀測平台 1102，Dashboard invocation outcome 圖表 Errors=0。
- CPU 來源是 Dashboard Workers invocation logs 的 `$workers.cpuTimeMs`，非 HTTP 往返時間；檢視 542 筆唯一 invocation，公開保留完整關鍵批次及裸 KDF 篩選值。整數顯示精度不可推論次毫秒餘裕。分位數使用 nearest-rank，包含首次樣本。
- 相容日期 `2026-12-09`，Wrangler `4.172.1`，真實 Workers runtime（平台內部 build 未提供）；本輪所有 client Ray 後綴均 SJC，非跨節點／跨時段容量保證。第一次量到的操作不等於可證明的冷啟動。

公開證據：[CPU 原值](validation/canvas-pbkdf2-cpu-2026-12-12.json)、[CPU 分組摘要](validation/canvas-pbkdf2-summary-2026-12-12.json)、[552 個 HTTP 結果](validation/canvas-pbkdf2-http-2026-12-12.json)、[瀏覽器](validation/canvas-browser-2026-12-12.json)、[CLI](validation/canvas-pbkdf2-cli-2026-12-12.json)、[還原](validation/canvas-pbkdf2-restored-2026-12-12.json)。HTTP 檔的 `clientElapsedMs` 明確是 wall time。公開檔不含密碼、雜湊、Cookie 或驗證 token；原始秘密留在忽略的本機 `.wrangler/`。

## T10：實作與安全差異

使用標準 Web Crypto PBKDF2-HMAC-SHA256、隨機 16-byte salt、32-byte digest、原生固定時間比較。格式為 `pbkdf2-sha256$v=1$i=<iterations>$<salt-hex>$<digest-hex>`，解析只允許 100000／50000／25000／10000、固定 hex 長度及版本。不接受任意成本或未知算法；無效記錄及未知帳號做目前測試候選的 dummy 工作。

`hashPassword`／`verifyPassword` 改為 async，HTTP／service／受控 CLI／fixtures 同步 await。API 使用 `KDF_TEST_ITERATIONS`，CLI 使用 `OBOROZUKI_KDF_TEST_ITERATIONS`，均須顯式設定允許值；省略保留原本機 Argon2id 候選，**沒有選定正式低迭代預設**。託管 gate 與精確 Staging host／短期密鑰／到期條件仍生效。沒有公開 bootstrap API。

獨立 Python hashlib 向量與 workerd 比對四個候選；Node crypto 獨立驗證 CLI 寫入的 PBKDF2 記錄。四候選各完成建立、正確／錯誤／未知登入、首次／一般改密碼、重設、停用、重新啟用及 Session 撤銷；新密碼政策、大小寫帳號、角色與 D1 guarded write 沿用。完整改密碼包含驗舊與產新兩次 KDF。

### 裸 KDF 篩選（每格 n=4，p50／p95／max，ms）

| 次數 | 建立 | 正確驗證 | 錯誤驗證 | 未知 dummy |
|---|---|---|---|---|
| 100,000 | 28／39／39 | 28／29／29 | 30／33／33 | 26／31／31 |
| 50,000 | 12／15／15 | 17／18／18 | 13／14／14 | 13／15／15 |
| 25,000 | 8／9／9 | 7／8／8 | 8／9／9 | 7／9／9 |
| 10,000 | 2／2／2 | 2／2／2 | 2／2／2 | 2／3／3 |

四個候選第一個裸建立請求 CPU 依序 39／12／8／2 ms；後三筆依序 28–29／12–15／6–9／2 ms。不得以裸 KDF 低於 10 ms 判定完整 AUTH 合格。

### 完整 HTTP 篩選（CPU ms）

100k／50k／25k 各兩組完整帳號生命週期；登入各 n=8，其他操作各 n=2。這是篩選小樣本，不是穩定 p95 證據。

| 次數 | ADMIN 建立 max | 登入 p50／p95／max | 首次改密碼 max | 一般改密碼 max | ADMIN 重設 max | 重新啟用 max | 錯誤／未知登入 max |
|---|---|---|---|---|---|---|---|
| 100,000 | 40 | 35／47／47 | 64 | 85 | 32 | 35 | 34／50 |
| 50,000 | 21 | 19／22／22 | 34 | 32 | 19 | 18 | 17／22 |
| 25,000 | 17 | 10／17／17 | 17 | 24 | 11 | 9 | 13／11 |

10k 篩選兩次首次改密碼為 7／6 ms、一般改密碼 8／5 ms，登入 n=8、p50／p95／max=5／6／6 ms，重設 4／4、重新啟用 4／3、錯誤與未知登入最大均 4 ms。建立的完整 CPU 比較採下方完整 40 筆重複批次，避免將未保留的篩選 CPU 樣本假稱已量到。

### 關鍵操作重複批次（完整 request，CPU ms）

| 次數／操作 | 第一批 n，p50／p95／max | 第二批 n，p50／p95／max | 首筆 CPU（第一／第二批） |
|---|---|---|---|
| 25k 一般改密碼 | 20，16／18／25 | 20，16／19／20 | 25／16 |
| 25k 登入 | 20，10／11／13 | 20，8／13／14 | 11／8 |
| 10k 一般改密碼 | 20，8／11／18 | 20，7／11／12 | 18／11 |
| 10k 登入（含重設後恢復） | 22，6／8／8 | 22，5／7／8 | 8／5 |
| 10k ADMIN 建立 | 20，5／6／6 | 20，4／5／5 | 4／5 |
| 10k ADMIN 重設 | 20，5／7／8 | 20，5／6／7 | 5／5 |
| 10k 未知登入 | 20，5／6／8 | 20，5／8／8 | 5／4 |

10k 改密碼第一批首筆 18 ms，其餘 19 筆仍有 11 ms；第二批首筆 11 ms，其餘仍有 12 ms。不能刪掉首次樣本便宣告通過。合併兩批改密碼 n=40，p95=11、max=18 ms。100k／50k 已明顯不適用，不再浪費請求跑各 40 次。25k 裸 KDF 雖較低，完整操作仍失敗。

完整請求通過建議為 p95≤8 ms、觀測 max<10 ms、無 1102；**四候選沒有一個證明全部 AUTH 流程具此餘裕，故不推薦任一作正式參數**。10k 只能是後續 profiling 比較基線，不能因可成功回 HTTP 就核准。

本輪使用真實 CF-Connecting-IP 與 D1 限流。為避免同一測試來源 30 次配額阻擋 benchmark，批次間透過受控診斷清理本 run 限流資料，先確定沒有其他帳號共用該測試 IP 記錄；正常 AUTH 路由並未略過限流。這不能視為高流量限流驗收。本輪沒有執行診斷的 limiter-proof、多來源／自然 15 分鐘恢復；本機限流回歸與先前雲端部分證據仍各自保留。

### 離線風險、舊憑證與回滾

全部候選低於本輪查核的 OWASP PBKDF2-HMAC-SHA256 600,000 次建議。較低工作因子減少資料庫外洩後每次離線猜測的成本；salt 防預先計算，線上限流不能限制離線攻擊，額外秘密也不能證明同等 KDF 強度。不能以迭代比例線性推估破解時間，亦不宣稱等同原 Argon2id。[OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

Argon2id v19／19456 KiB／t2／p1 格式及驗證保留，沒有重標算法或透明改寫。本機測過舊 Argon 驗證、ADMIN 重設成顯式 PBKDF2 候選；Staging 開始 users=0、舊 Argon=0，測後 users=0。Production 未查詢，不推論正式帳號數。舊算法雲端驗證仍可能超限，無明文無法直接把 hash 轉另一算法。

[P] 真實移轉先盤點並備份，核准後由 ADMIN 或受控離線工具重設暫時密碼、撤銷全部 Session、強制修改並私訊交付；不批次捏造密碼。本輪 CLI 僅本機，沒有實作／執行遠端 bootstrap 或真實移轉。新 binary 能讀兩格式，舊 binary 不能讀 PBKDF2：若未來已寫入新格式，回滾必須保留雙格式 reader，或關閉登入後按核准備份／重設計畫處理，不直接退回舊 binary。混合成本記錄會有運算時間差，正式政策及移轉期 enum 防護仍待設計確認。

## T08：實作與功能驗收

- 共用成品限制三用途 4096 px／1,572,864 bytes。來源先讀 header 檢查 20,000,000 bytes、24 MP／8192，再 browser decode；EXIF 使用 from-image 方向。不放大，95→91→87；超限長邊乘 0.8 向下取整、最多 10 組尺寸／30 次編碼，每組重畫原 bitmap，不串接有損成品。
- Chromium Canvas 會帶 ICCP；client 移除 ICCP／EXIF／XMP 並同步 VP8X flags、RIFF 長度後再次驗成品。Backend 仍拒絕這些 metadata，沒有為讓 client 通過而放寬驗證。
- 選圖只壓縮、預覽、暫存 Blob／UUID；明確「儲存圖片」才上傳。快速換圖／取消丟棄舊 encode；釋放 object URL、bitmap 與 canvas。相簿待存項計入五張。多張部分成功會保留失敗項與原 key，明示成功與剩餘，不覆蓋其他未存介紹。
- Backend 限定 image/webp，串流累計真實 bytes，驗 RIFF 長度、chunk 邊界／完整消耗／padding、VP8／VP8L／VP8X 尺寸與 flags、ALPH 順序與透明度；拒絕動畫、metadata、未知／重複 chunk。沒有完整 codec、沒有 Images／ImageKit binding，合規 bytes 原樣存 R2。
- 授權／owner、在職／公開、D1 guarded intent／publish、五張插槽、不可變 key 及補償沿用。對從未發布的失敗 intent 記用途稽核，重試可釋放舊 upload key 後重建；曾成功但已撤下的 key 不會重播而復活。成功 HTTP 回應遺失後重試回同一媒體 ID。
- 保留原媒體 ID 讀取與舊 Q85／較小圖；只對新上傳採新限制。商品只共用政策，未新增商品業務 API。

### 真實 Canvas 成品

| 合成樣本 | 來源 | 最終尺寸／bytes | 採用品質／行為 |
|---|---|---|---|
| 小圖 | PNG 2×2／101 B | 2×2／88 B | 95，不放大 |
| 漸層、字樣、幾何 scene | JPEG 4096×2048／211,575 B | 4096×2048／72,966 B | 95 |
| 高熵 dense-a | PNG 1500×1200／5,769,010 B | 1500×1200／1,534,370 B | 95 超限、91 達標 |
| 高熵 dense-b | PNG 1600×1200／5,346,332 B | 1600×1200／1,481,124 B | 95／91 超限、87 達標 |
| 高熵 dense-large | JPEG 3000×2000／6,083,953 B | 1920×1280／1,536,006 B | 3000、2400 長邊三品質皆超限；1920 的 87 達標，共九次 |
| 透明 | PNG 32×24／694 B | 32×24／208 B | 95，讀回 alpha=0 |
| EXIF orientation=6 | JPEG 200×100／1,186 B | 100×200／216 B | 95，方向交換 |
| WebP 來源 | WebP 64×48／740 B | 64×48／280 B | 95，無放大 |

八種成品由 Chromium 實際解碼；人工檢視 scene 字樣與邊線可讀、漸層存在，透明圖無黑底；高熵雜訊仍可呈現但縮尺寸有細節損失。**沒有一般自然照片或 FF14 實際截圖的人工畫質驗收**；以上合成圖不能代表正式素材畫質已認可。所有 quality 是 encoder 提示，跨瀏覽器不保證等效。

原生 Safari UA 為 Version/27.0、AppleWebKit/605.1.15，七種合成輸入均無可用 Canvas WebP encoder，程式明確報錯、不回原檔／PNG、不上傳。Playwright WebKit executable 未安裝，未下載或算通過。390 px Chromium E2E 是 viewport 模擬，未取得實體 Android／iPhone 相簿選圖、相機 EXIF／記憶體及行動 Safari 證據。Safari 可讀 WebP 不代表能以 Canvas 編碼 WebP；任何 fallback codec／服務需另核准，不自行加依賴。

### 安全與一致性覆蓋

本機單元／整合測試覆蓋 4096／4097、精確 1.5 MiB／多一 byte、來源 8192／8193、24 MP／超限、無／虛報 Content-Length、空／偽 MIME／JPEG／PNG／SVG／HTML、RIFF 長度、截斷／padding／trailer、動畫／metadata、ALPH／VP8X／VP8L；結構有效但像素壞掉的 fixture **明確接受**，符合已核准殘餘風險。參考 [WebP container 規範](https://developers.google.com/speed/webp/docs/riff_container)。

本機回歸另含未登入／越權／跨本人、R2 put 中撤角色／停用／離職拒絕發布、六張並發限額、R2／D1 失敗補償、失敗 intent 同 key 重試、成功回應遺失重播、撤下及七天 controlled-clock 邊界。E2E 覆蓋選圖零請求、快速換圖／取消、五張待存、按儲存才上傳、Canvas 失敗、兩張部分成功後只重試剩餘、原介紹輸入保留、離開清 URL 及桌面／手機導覽。

### 完整雲端 R2 發布 CPU

使用 dense-a 成品 1,534,370 bytes，auth／owner／body／結構／SHA256／D1 意圖與發布／R2 put／稽核全部計入，同一 Worker，原樣存成品。

| 批次 | n | p50 | p95 | max | 首筆 |
|---|---|---|---|---|---|
| 第一批 | 20 | 12 | 17 | 17 | 17 |
| 第二批 | 20 | 11 | 19 | 20 | 11 |
| 合併 | 40 | 12 | 17 | 20 | — |

單位 ms；40／40 HTTP 201，仍不符 10 ms 與建議餘裕，**T08 不啟用**。未把單獨 parser 的速度當完整發布成本。另五種繞過 client 輸入均按預期拒絕（四個 415，一個 413）；六張小圖同時競爭恰好五個 201、一個 409。大成品並發三張、單獨畸形 parser 的雲端 CPU profiling、長時段測試未完成，不以六張小圖等同高熵並發。

發布後 retired 記錄驗到七天 `delete_after`（與建立時間差約 604,803 秒），一個未發布補償物件為短期清理；不是等七天的自然 Cron 驗收。測後刪掉 46 個本 run 合成物件是測試清理，不是驗證正式保留政策。自然七日排程、遲到寫入對帳／真實平台故障仍待測。

### 記憶體限制

來源 24 MP RGBA 約 96 MB，加 4096² canvas 約 67 MB（十進位估算），還有 source bytes／bitmap／encoder 及 Blob；不是實測瀏覽器峰值。高熵九次處理本機約 5.7 秒，實體手機可能更慢或受記憶體限制。已實作釋放，未宣稱可保證所有裝置可處理最大來源。

Worker 僅收 ≤1.5 MiB、header parser 有界、不完整解碼；仍有原 chunks、合併 buffer、digest／R2 runtime 緩衝及並發成本。平台未提供可信的逐請求 isolate 峰值，不能由 JS bytes 或未 OOM 推論總峰值已測得。Free 的 128 MB isolate 與 10 ms CPU 限制依 [Cloudflare 官方限制](https://developers.cloudflare.com/workers/platform/limits/)；短暫超過仍成功不構成額度保證。

## 部署與清理

| 候選 | 暫時 Staging version |
|---|---|
| 100k | bb7d72bf-c23e-4b72-addd-effb80203e21 |
| 50k | 01db8c58-b26a-4e41-9e5c-19b60d4c0ce8 |
| 25k | e43356ef-7d8b-4d5a-af40-4bb9bcda88e1 |
| 10k／圖片 | 25027fa2-4382-4aa2-8b0b-97e09ff5524f |

診斷 entrypoint 與一般 server 分離，只允許 Staging 精確 hostname／短期秘密／3 小時上限。測後先部署關閘普通版本 `1805619e-4faa-4e89-ae97-d1d40d3e86f5`，刪短期 secret，再精確回到原 `1d9530e9-3519-42e3-a020-b81fa73451e6`。普通 bundle 不引入診斷。

已驗 D1 users／staff／sessions／media／audit／attempts／blocks 全 0、既有三筆 migrations 保留；R2 Dashboard Staging 無物件、0 B、公開存取停用。只剩既有 DB／ASSETS_BUCKET／STATIC_CONTENT bindings，無測試 KDF vars、Images、秘密或本輪 observability。health=200、一般 login/upload=503、帶原秘密診斷=404。未提交／推送／合併分支，未改 Production。

## 待確認與下一步

1. [P] 保留 gate，先 profile 改密碼兩次 KDF 以外的 D1／middleware 成本、圖片 SHA256／body 複製／稽核發布成本；維持權限、原子撤銷與一致性。這輪沒有證據支持直接選正式迭代數，也不建議再自動降低迭代。
2. [TBD／人工] 正式 PBKDF2 工作因子及離線風險接受；若完整流程仍無法符合 Free，另提方案與當時費用後再確認。本輪未新增或升級任何服務。
3. [TBD／人工] Safari／行動裝置支援範圍與替代編碼策略；先取得合成自然場景或核准素材的人工畫質驗收與實體手機測試。ImageKit 維持暫停。
4. [待驗證] 多來源限流／15 分鐘自然恢復、高熵大檔並發、跨節點／時段 CPU、自然七日清理／Cron、平台記憶體與還原演練、T11 權限交接。未完成項不標記通過。
5. [OUT／不變] 未做菜單／POS／業績或薪資 TBD 正式邏輯；本輪不代表正式開放或部署授權。

## 文件與重現入口

本任務更新 README、SRS、ROADMAP、DECISIONS、MEDIA、SECURITY、API、DATABASE、ARCHITECTURE、UI_DESIGN、DEPLOYMENT、BATCH1_ACCEPTANCE，新增本報告與六份 `docs/validation/canvas-*2026-12-12.json`。其他對話既有規格／公開 Design System／交接內容保留，不將整個 dirty tree 當成本任務新增。

本機回歸沿 README 指令；合成 Canvas 用 `node scripts/staging-validation/canvas-fixtures.mjs`，原生 Safari loopback helper 為 `canvas-safari.mjs`。Staging controller 為 `run-canvas-batches.mjs`／`canvas-pbkdf2.mjs`，拒絕靜默覆蓋已完成 run、僅允許固定 Staging，**會部署／寫入／清理，不能當唯讀命令重跑**。本輪已完成且已還原，後續先檢查當下工作樹、環境及授權，不保留公開測試入口。

`summarize-canvas.mjs` 只從本機 run artifacts 白名單匯出去秘密 HTTP／瀏覽器／CLI／還原證據並核對 CPU 分組樣本數；CPU JSON 是 Dashboard 原值摘錄，不由 client elapsed 推算。部分 private artifacts 含短期憑證，維持忽略且不可提交。
