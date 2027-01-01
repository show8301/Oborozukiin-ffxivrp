# 安全設計草案與上線閘門

## 2026-12-19 已確認正式啟用決策（最新）

[C] 使用者接受 Production PBKDF2-HMAC-SHA256 5,000 次（隨機 16-byte salt、32-byte digest、版本化格式）；此強度低於 OWASP 建議，線上限流不等同離線強度。舊 Argon／PBKDF2 reader、同成本未知帳號、24h Session、撤銷、RBAC／本人檢查均保留。Production gate 精確限定 HTTPS 根網域、DEPLOYMENT_ENV=production、AUTH enabled 及 iterations=5000；圖片獨立開關。不得將本機或 Staging trial 配置當正式設定。

受控 CLI 另需 production apply／confirm、驗證帳號／D1／Worker 綁定及正式 KDF，再透過 D1 batch 原子初始化帳號、本人、三角色與稽核。秘密僅從 stdin／受控環境取得，不寫檔或日誌；WRANGLER_WRITE_LOGS=false，失敗輸出統一訊息；無 HTTP 初始化入口，不放進 build/deploy hook。正式帳號尚未建立。

靜態資源 public/_headers 與 Worker middleware 同一 CSP、DENY、nosniff、no-referrer。CSP 僅允許同源程式／WASM／Worker，保留現有 Cloudflare Insights 網域；wasm-unsafe-eval 供 fallback，未允許 JS unsafe-eval；style unsafe-inline 為既有 React 樣式所需。本機 Vite HMR 不套 hosted CSP，正式建置預覽有套。

既有雲端 CPU 由使用者人工確認完成；本輪新程式未部署，遠端實際行為未驗證。未新增備份功能；內建 D1 Time Travel 不變，已永久清除的 R2 圖片本系統無副本可還原。詳見 [交付](PRODUCTION_READINESS_2026-12-19.md)。


## 2026-12-12 Staging 人工試用授權（最新）

已實作並部署：一般瀏覽器以正常 Session 使用 Staging 後台及圖片；`STAGING_AUTH_TRIAL`＋精確 `STAGING_PBKDF2_ITERATIONS=5000` 與圖片寫入開關分開判斷，限既有測試網域；Production 不開放。5k 本機向量及 HTTP lifecycle、關閘／權限測試已通過，Staging 最小操作通過但 CPU 未測，不視為 T08／T10 完整通過。保留人工驗收帳號並強制首次改密碼。[交付與回復](STAGING_TRIAL_2026-12-12.md)

[C] 2026-12-12 最新 Staging 試用決策：使用者指定 PBKDF2-HMAC-SHA256 **5,000 次**，以維持 Free 且可正常操作為優先；授權開放一般瀏覽器登入／後台及現有圖片上傳供人工試用，不再以先補齊完整 CPU 餘裕證據作為 Staging 開放前置。這是較低密碼工作因子的測試站決策，不能視同與原方案相同安全強度；Production 參數與啟用不變。保留輸入／WebP 結構驗證、限流、角色與本人權限、Session 撤銷及 D1／R2 發布一致性，使用合成驗收帳號與測試資料。圖片規格不變，ImageKit 暫停。開放試用不等同 T08／T10 完整通過，CPU／相容性與失敗如實記錄；執行任務見 [ROADMAP](ROADMAP.md)。

以下未完成／關閉與暫停紀錄反映先前輪次；最新授權不改寫歷史實測，也不宣稱已完成啟用。

## 密碼與 Session

最新第一批補缺：改密碼專用 Session 查詢取得 server-only 憑證，省去一次 users 重讀；沒有加入 Actor／公開 DTO，guarded write 仍重驗憑證版本並撤銷全部 Session。52 本機 tests 通過，10k 候選第一批完整改密碼 CPU p95 6／max 9 ms，第二批 CPU 未補採，不視為正式參數或啟用核准。使用者改為先部署普通 Staging，診斷及合成資料已清理，一般登入維持關閉。[本輪證據／限制](STAGING_BATCH1_FOLLOWUP_2026-12-12.md)

最新實測：四候選完整流程均未證明 Free 餘裕。10k 一般改密碼兩批各 20 筆 p95 均 11 ms、max 18／12 ms；故不選正式參數、不開放託管登入。全部候選低於 OWASP SHA256 600k 建議，不能以線上限流視為等同離線強度。[本輪比較、風險與移轉／回滾](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)

2026-12-12 使用者確認密碼繼續採伺服器低迭代 PBKDF2 評估。客戶端密碼運算及 PAKE 僅保留為先前討論，本次測試以現有帳密／Session 流程為範圍，正式迭代數待結果定案。

2026-12-12 最新評估授權優先於下列歷史選型說明。使用者選擇維持原帳密方式與 Workers Free，允許實作並測試較低迭代的標準 PBKDF2-HMAC-SHA256。正式迭代數需依完整帳號流程 CPU 與風險報告定案。先前同強度 Argon2id／600,000 次 PBKDF2 的限制保留為歷史實測基準。

候選使用 Web Crypto、每次隨機 16-byte salt、32-byte 輸出、明確版本與迭代數及參數允許清單。以完整建立、登入、首次／一般改密碼、重設、CLI 及未知帳號流程比較各候選，特別計入改密碼的兩次 KDF。參數不足 OWASP 現行建議的離線猜測風險需明示，線上限流與額外秘密不能當成等同強度的證據。舊 Argon2id 雜湊以原算法識別，雲端舊憑證移轉方案與回滾相容性須另列，不可重新標記成 PBKDF2 或無紀錄地覆寫。

已實作 async KDF：`pbkdf2-sha256$v=1$i=<iterations>$<salt-hex>$<digest-hex>`，嚴格限制 100000／50000／25000／10000／5000、版本、16-byte salt／32-byte digest；Web Crypto 與原生固定時間比較。未知／畸形記錄以當前候選 dummy 工作，舊 Argon 記錄維持原算法。API 的 `KDF_TEST_ITERATIONS` 及 CLI 的 `OBOROZUKI_KDF_TEST_ITERATIONS` 只作顯式測試選項，省略仍用原本機 Argon 候選；正式預設未選。

Staging 開始及結束均無帳號，未移轉真實憑證；Production 未盤點。本機已測 ADMIN 受控重設舊 Argon 為候選，但不能從 hash 直接轉算法。未來若寫入 PBKDF2，回滾須保留雙格式 reader 或先關閘並按核准備份／重設計畫處理，不能退回不認新格式的 binary。混合工作因子的運算時間差與實際舊帳號移轉仍待設計及核准。

本輪 552 個合成請求符合預期，未觀測 1102，仍有超 10 ms CPU。benchmark 間只透過精確 Staging 受控入口清理本 run 限流，正常登入仍走真實 IP／D1 限流；未跑多來源／自然 15 分鐘恢復，不宣稱完整限流雲端驗收完成。測後秘密、驗證入口及變數已撤下，保留 503 gate。

候選及驗收詳見 [T08／T10 接續測試任務](ROADMAP.md#t08t10-接續測試任務canvas-結構驗證與低迭代-pbkdf2)。目前為測試授權，正式登入啟用狀態仍由測試結果與決策紀錄管理。

- 使用具工作因子的 KDF，每帳號隨機 salt、演算法及參數版本；不可明文、可逆加密或單次 SHA-256。Argon2id／PBKDF2 的原基準保留供比較，低迭代 PBKDF2 依本節最新授權與 OWASP 建議差異進行實測及風險決策。
- Workers Free 每次 invocation CPU 限制目前文件列為 10 ms；KDF 必須以實際環境 POC 評估建立/驗證/重設。低迭代 PBKDF2 依本節最新授權測試，正式風險與參數待定案。
- 隨機不可預測 Session token（至少 256 bits），D1 存 SHA-256 token hash，與密碼雜湊用途不同。Cookie 建議 `__Host-oborozuki_session`、Path=/、Secure、HttpOnly、SameSite=Lax、無 Domain；固定 24h，伺服器檢查 expires_at、revoked_at、user active 與角色。Local HTTP 例外獨立配置不得外流。
- 登入時輪替 token；改密碼/重設/離職撤銷既有 Session，強制改密碼流程只開放必要 API。角色即時讀取，不信任 client；管理帳號初始化使用一次性安全流程，不硬編碼初始密碼。
- 登入限流依帳號與 IP 綜合，通用錯誤避免帳號枚舉；實測 free plan 可用的限流機制。錯誤訊息、日誌不含秘密。

## Web / 資料安全

2026-12-12 已核准圖片安全模型調整。Canvas 產生 ≤4096 px、≤1.5 MiB WebP，按儲存／發布才上傳。Worker 獨立檢查 body 上限、RIFF／WebP 結構、尺寸、動畫及 metadata，保留身份／owner、插槽與 D1／R2 一致性，取消完整解碼／重編碼。使用者接受結構有效不能等同完整解碼成功的殘餘風險。安全供檔採固定 image/webp、nosniff 與現有 no-store／現行引用判權，異常檔案與非必要 metadata 拒絕，詳見 MEDIA。

- 所有 mutation 驗證 Origin/CSRF token 等同源防護；CORS 預設不開放；設定 CSP、frame-ancestors、nosniff、Referrer-Policy；HTTPS。
- 驗證輸入長度、枚舉、整數、日期、ID、業務權限；SQL 全部參數化，動態排序白名單；React 文字預設轉義，禁止未消毒 HTML。
- R2 private bucket，Worker 控制公開/私有圖片；不可允許任意路徑或覆蓋他人檔案；上傳檔案大小/數量/格式由後端限制，驗證 magic bytes，拒絕 SVG/HTML 等主動內容（候選）；前端壓縮不是安全檢查。圖片撤下時處理 cache，避免離職/隱藏內容長期公開。
- CSV UTF-8 BOM、正確 escaping，使用者文字欄防 spreadsheet formula injection（=,+,-,@,tab,CR 等前綴）；匯出限管理者。
- 公開榜允許隱藏；版本化快取或等效全域失效方案，禁止隱藏者因舊 edge cache 繼續曝光。Cloudflare Cache API 單節點 delete 不能假設全域生效。候選：D1 revision 每次查詢後用 env/month/revision 取 300s cache，隱藏/作廢與 revision 同原子更新，測試多節點；client 不持久快取敏感內容。
- 內部 API、薪資及管理頁資料 `Cache-Control: no-store`；R2 及 D1 不共用正式/測試環境；不記錄密碼、Cookie、Session token 或薪資全文。

## 驗收
未登入/越權/IDOR、跨站 mutation、登入暴力嘗試、重設及離職撤銷、首次改密碼繞過、並發結帳、惡意上傳、CSV 注入、公開資料洩漏、排行榜隱藏跨快取均需測試。正式部署前驗證安全 KDF、備份恢復與環境隔離。

## 階段 1 密碼雜湊驗證

執行 `npm run test:kdf` 可在本機 workerd 重跑 Argon2id 與原生 PBKDF2-HMAC-SHA256。測試使用固定測試字串和隨機 salt 驗證 Argon2id 雜湊及重設，並以固定測試向量驗證 PBKDF2。KDF POC 測試本身留在測試環境，Argon2id 候選實作也供階段 2 本機驗證使用。

正式 KDF 參數、完整帳號流程的 CPU 用量及雲端 PBKDF2 迭代上限由 T10 驗證。執行結果與建議見[決策紀錄](DECISIONS.md)。

## 階段 2 Authentication、Session 與 RBAC

**需求基線。** AUTH-01 [C] 規定管理者建立多角色帳號、設定初始密碼、首次登入改密碼及管理者重設。AUTH-02 [C] 規定 24 小時有效期，離職即停用帳號及撤銷 Session。T07 的固定期限、角色碼、撤銷策略及受控管理方式已核准。KDF、限流部署驗收與店方資源仍待 T10／T11 託管測試。

### 帳號與憑證流程

| 操作 | 後端候選流程 |
|---|---|
| 首位管理者 | 經授權的每環境一次性維運流程，使用同一核准 KDF，從安全輸入取得初始密碼。原子檢查 bootstrap 尚未執行，新增帳號、角色、完成記號與稽核。公共 HTTP 無 bootstrap 或註冊端點，密碼與雜湊不進種子 SQL、命令參數、歷史或日誌。離線復原流程另核准。 |
| 建立帳號 | 現有 ADMIN 建立帳號並配置角色，可依規則首次綁定本人店員資料。後端驗證 AUTH-05 後儲存版本化密碼雜湊，設 `must_change_password`。管理者以私訊交付暫時密碼。 |
| 登入 | 同源檢查及限流先於 KDF。用正規化帳號索引查詢，未知／停用／錯誤密碼採統一 401 與等價驗證工作量，未知帳號使用同成本 dummy hash；禁止未經核准的低成本 fallback。驗證後以當下帳號狀態及憑證版本條件建立新 Session，舊憑證在並發重設或離職後無法建立有效 Session。回傳最少的使用者狀態。 |
| 首次改密碼／自行改密碼 | 登入但待改密碼時，僅可使用 me、logout、change-password 這三個受保護端點。改密碼驗證現有密碼並更新雜湊、清除待改標記、遞增憑證版本及撤銷舊 Session，成功後清除 Cookie，使用者重新登入。 |
| 管理者重設 | 核對行為人權限與目標狀態，以單一原子操作更新雜湊、增加憑證版本、設待改標記、撤銷目標全部 Session 並稽核。以店方核准的安全方式交付初始密碼，API 成功回應不含密碼。 |
| 登出／停用／離職 | 登出撤銷當前 Session 及清 Cookie。停用／離職撤銷帳號所有 Session。離職用 D1 原子操作更新店員狀態、停用關聯帳號與寫稽核。復職依 AUTH-06 沿用本人資料及帳號，由 ADMIN 重新啟用並重設暫時密碼，強制下次改密碼，舊 Session 持續失效。帳號維持原本人綁定。 |

候選憑證格式含演算法、版本、參數、每次產生的 salt 與 digest，使用參數白名單避免不合理成本，固定時間比較 digest。優先驗證維持 OWASP 強度的 Argon2id 實作，正式實作、參數和執行預算由 T10 核准。以 D1 主庫原子保留並發驗證名額，對同一帳號 15 分鐘內 5 次錯誤及同一 IP 15 分鐘內 30 次嘗試套用 15 分鐘的暫時限制。不存在的帳號走等成本驗證且用相同失敗訊息。Local 使用單一 loopback IP 配額，實際 Cloudflare 來源位址、用量與限流效果待驗證。登入日誌只記可稽核事件及結果，不存請求原文、密碼或 Cookie。[OWASP 密碼儲存](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [Cloudflare Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)

### Session 與 middleware

- 以 Web Crypto 產生 32-byte 隨機 opaque token，base64url 編碼進 Cookie。D1 只存唯一的 SHA-256 token hash，依 token hash 查有效 Session、目前帳號及角色。正式 Cookie 使用 `__Host-oborozuki_session`、`Secure`、`HttpOnly`、`SameSite=Lax`、`Path=/`，省略 Domain。登出用相同名稱與 Path 清除。Local 優先 HTTPS，HTTP 測試若需要例外，使用獨立 cookie 名稱與明確本機設定。Staging 與 Production 使用獨立網域、資料與 Secrets。
- 每次受保護請求檢查 UTC 到期（`now >= expires_at` 失效）、撤銷、帳號狀態、憑證版本及已綁定店員的在職狀態，再讀目前角色。24 小時固定期限為 AUTH-03 已核准規則，沒有 refresh token 或滑動更新。撤銷敏感讀取走 D1 主庫。高風險寫入在 D1 執行 mutation 時再次以條件或約束核對 Session、權限及目標，涵蓋並發撤銷。[D1 Read Replication](https://developers.cloudflare.com/d1/best-practices/read-replication/)
- Hono 順序建議為 request ID／錯誤處理 → JSON 或上傳早期界限與非安全方法的 Origin 檢查 → Session 載入 → 待改密碼限制 → 路由權限與資源歸屬 → 詳細驗證與 service。瀏覽器 mutation 含登入走固定環境 origin 精確比對，缺少或跨來源 Origin 拒絕。SameSite 僅為補強，CORS 預設不開放。容許的 Origin 來自設定，回跳目標另限制為已知同源路徑。
- [C，T07] STAFF 且綁定在職店員可使用本人專區，已核准的自助欄位見 STF-04。POS_OPERATOR 或 ADMIN 可使用 POS。ADMIN 可管理後台，若兼具 STAFF 且綁本人才能使用店員自助流程。訪客只讀公開 DTO。Middleware 集中做能力判斷，service 以 actor 派生本人 ID 或查核被操作資源，依據明確欄位白名單。未宣告權限的業務路由預設拒絕。
- 建議將最後一位有效 ADMIN 的保護放在 D1 的原子不變量，覆蓋停用、離職、解除角色及並發異動。正常離職先交接可登入的 ADMIN。若未完成交接仍須立即離職，AUTH-02 的停用條件優先，需核准緊急流程及受控復原方式。
- 驗收含未知帳號與錯誤密碼無法區辨、限流優先於 KDF、Cookie 屬性、過期邊界、首次改密碼允許清單、不同角色組合與資源歸屬、角色變更立即生效、並發重設／離職與登入、最後 ADMIN 的並發保護，以及 AUTH-06 復職與禁止換綁。

參考：https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html ；https://developers.cloudflare.com/workers/platform/pricing/

2026-12-11 已核准 AUTH-05。帳號 3–64 字，允許英文字母、數字與 `_`、`.`、`-`，大小寫視為相同。新密碼 8–32 字，允許英文、數字與符號，至少包含一個英文字母及一個數字。此規則取代原本機新密碼 15–256 字限制，需同步 API、前端及 CLI。登入與驗證目前密碼須保留舊憑證相容性，避免以新密碼格式限制阻擋既有帳號更換密碼。管理者設定暫時密碼後私訊交付，API 回應、日誌與稽核不回存密碼。CLI 可在本機首次初始化或緊急停用，僅在無有效 ADMIN 時允許復原，所有操作留下稽核事件。

## 第一批實作與驗收補充（2026-12-11）

新密碼規則由 `src/shared/password-policy.ts` 共用至 HTTP、service、CLI 與表單；舊密碼只做原憑證驗證，不套新格式，不 trim／截斷／轉小寫。表單密碼不進持久儲存，送出完成後清空秘密欄位，非秘密失敗輸入保留。初始化／復原透過 stdin 原樣讀取，請用 README 的 `printf '%s'`，不自動移除尾端換行。

管理與本人 Layout 進入時讀取 me，API 401 清除記憶體狀態並導向登入，權限不足顯示說明；角色失權與待改密碼會重讀最新 Session。已載入 Session 到固定到期時間亦離開頁面。側欄、停用入口與前端驗證均不取代 API 授權，D1 guarded write 再次核對 Session、憑證版本、角色及本人。原生確認對話框用於敏感管理操作及撤下圖片。

已測試固定到期前 1 ms 有效／到期當下失效、讀取 actor 後角色被移除的寫入拒絕、重設／離職後舊版本登入完成寫入零筆、Session 撤銷及復職舊憑證失效；禁止換綁與重新啟用約束均在 D1 原子批次中。詳細測項、CLI 與瀏覽器證據見 [第一批驗收](BATCH1_ACCEPTANCE.md)。此為本機相容性與安全流程證據，不能推論託管 CPU／記憶體、限流部署效果或 Free Plan 安全餘裕已通過。

## 2026-12-12 Staging T10／T08 實測

已在使用者核准的 Staging 及 Images Free 做合成資料驗證。現有 Argon2id（19 MiB／t2／p1）24 個續測樣本中 20 個 503／1102，完成樣本的實際 CPU 亦超過 Free 的 10 ms 額度；原生 PBKDF2-SHA256 600,000 次 4／4 被 runtime 拒絕。未降低 KDF 強度。Images 三個並發轉碼有一個 CPU 中止，峰值記憶體未取得，T10／T08 均不得標記通過。

Session／角色／同源、重設／改密碼／停用／最後 ADMIN 離職，以及圖片授權與相簿上限已取得部分實際雲端證據；完整多來源限流、長時間與最壞樣本仍待驗證。驗證入口採精確 Staging host＋短期密鑰＋到期條件，一般入口始終未開放；已撤銷密鑰、清理合成資料及還原 Worker。完整證據、量測限制與付費方案待決事項見 [雲端報告](CLOUD_VALIDATION_2026-12-12.md)。

### 同強度 WASM／瀏覽器壓縮後續複測

使用者已核准先維持單一 Worker／Free 優化。固定 Argon2id 參數的 WASM POC 與 noble 交叉驗證通過，實際 Staging 24／24 完成，但 Dashboard CPU 為 71–158 ms，仍超 Free 10 ms，不替換一般 AUTH 路徑或啟用登入。未知帳號仍做同成本運算，沒有較弱 fallback。linear memory 20,119,552 bytes 不代表整個 isolate 峰值已驗收。

瀏覽器必須先產出合規 WebP，失敗不傳原檔；後端仍解碼／重新編碼、驗 metadata、授權及 R2 物件。一般小圖約 5–9 ms，但高熵圖 25–53 ms、完整上傳 26 ms，T08 仍未通過。臨時能力已撤下、合成資料清空、Staging 還原，Production 與方案未動。[本輪實際證據及限制](FREE_OPTIMIZATION_2026-12-12.md)

## ORDER 第一批（本機後端）

新操作從 Session 重驗在職、本人、角色及意願；一般 STAFF 須有在職本人綁定、該場願意出勤並開始當班才有茶點權限，指定服務限本人。ADMIN 查閱、審核及直接作廢另判。櫃檯接待須綁本人及 STAFF，或由 ADMIN 辦理入場及停點。POS_OPERATOR 僅沿用舊入口。新模組未掛 HTTP；切換前須補查舊成交查詢與作廢申請入口的可見範圍，避免繞過逐單授權。

第二批本機已接入發碼、補發、身分核對和團組。詳見下方入場邊界。


<a id="guest-admission"></a>

## ORDER 第二批本機入場邊界

第六批只限本機或經授權的 Staging 試用。GUEST_CODE_SECRET 使用每環境獨立亂數，放在 Git 忽略的本機 .dev.vars，測試臨時生成。缺少密鑰拒絕發碼。六位碼以 Web Crypto 無偏抽樣，D1 只存 HMAC-SHA-256；僅成功回應顯示一次，不記在 URL、日誌或瀏覽器儲存。併發輸家只能查原紀錄，遺失回應須核對後補發。
驗碼依來源、填團號依已驗入場 ID，分別每 60 秒 5 次嘗試，含成功，一次 SQL 原子限流。這是本機防猜參數，正式共用 IP 影響待第六批評估。裝置持久 Cookie 為 32 隨機位元組、HttpOnly、SameSite=Strict、30 天；localhost 採獨立 HTTP 名稱，非本機設定 Secure 與 __Host- 前綴，未開遠端。停止點餐、補發、離開即由後端拒絕舊憑證。與員工登入、選團完全分離。


## ORDER 第三批本機送單

當班讀寫重驗本人及在職資格，開放接單另看公開、意願和版本；未授予額外 STAFF／ADMIN／薪資管理。客人憑證及同團選單不等同查看團員消費的授權。送單只接受本人操作、同場同團消費者，來源及價格由後端重驗，寫入時再次檢查手動停點、場次、占用、版本與服務資格。草稿以非祕密識別碼分隔，僅保留品名、選項、價格和數量及重送 ID；共用裝置使用後可逐人移除草稿，離開後須重新核對身分。


## ORDER 第四批本機查單邊界

看板利用同一 D1 快照解析 Session、帳號、本人、STAFF、在職、意願、當班及指定者；明細只投影所需行，禁止回傳整份送單 payload、其他子單或資格憑證。櫃檯發碼、舊 POS_OPERATOR、已登入但未當班都不能替代。ADMIN 可查，未同時符合當班操作資格時無法接單或收款。舊 POS 查詢另隔離自助收款憑證；客人代點只回預約店員、消費者、金額、時間與撤回定位資訊。版本及原操作人再由受保護交易核對，失敗須核對最新狀態。

## ORDER-11 · Staging 演練

測試站限 https://dev.oborozuki-in.net、DEPLOYMENT_ENV=staging、既有登入試用精確參數及 STAGING_GUEST_TRIAL=enabled；不開 workers.dev、正式網域或一般測試權杖旁路。GUEST_CODE_SECRET 由測試 Worker 獨立 secret 提供，啟用前須存在，不能重用本機值。原碼與補發碼不寫入追蹤或提交。Worker 讀取模式作授權，關閉舊入口時既有登入及舊分頁也必須遵守。
