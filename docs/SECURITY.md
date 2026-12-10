# 安全設計草案與上線閘門

## 密碼與 Session
- 使用安全 KDF（優先 Argon2id 或可行的 PBKDF2），每帳號隨機 salt、演算法及參數版本；不可明文、可逆加密或單次 SHA-256。正式參數遵循最新 OWASP Password Storage 指引並於 Workers 部署實測。
- Workers Free 每次 invocation CPU 限制目前文件列為 10 ms；安全 KDF 必須以實際環境 POC 評估建立/驗證/重設。不得為免費額度降低安全強度；不符合則暫停正式登入並請負責人評估付費或其他方案。
- 隨機不可預測 Session token（至少 256 bits），D1 存 SHA-256 token hash，與密碼雜湊用途不同。Cookie 建議 `__Host-oborozuki_session`、Path=/、Secure、HttpOnly、SameSite=Lax、無 Domain；固定 24h，伺服器檢查 expires_at、revoked_at、user active 與角色。Local HTTP 例外獨立配置不得外流。
- 登入時輪替 token；改密碼/重設/離職撤銷既有 Session，強制改密碼流程只開放必要 API。角色即時讀取，不信任 client；管理帳號初始化使用一次性安全流程，不硬編碼初始密碼。
- 登入限流依帳號與 IP 綜合，通用錯誤避免帳號枚舉；實測 free plan 可用的限流機制。錯誤訊息、日誌不含秘密。

## Web / 資料安全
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
| 建立帳號 | 現有 ADMIN 建立帳號並配置角色，可依規則選擇綁定店員。後端驗證再儲存版本化密碼雜湊，設 `must_change_password`。初始密碼交付方式、帳號名稱正規化與密碼政策需人工核准。 |
| 登入 | 同源檢查及限流先於 KDF。用正規化帳號索引查詢，未知／停用／錯誤密碼採統一 401 與等價驗證工作量，未知帳號使用同成本 dummy hash；禁止未經核准的低成本 fallback。驗證後以當下帳號狀態及憑證版本條件建立新 Session，舊憑證在並發重設或離職後無法建立有效 Session。回傳最少的使用者狀態。 |
| 首次改密碼／自行改密碼 | 登入但待改密碼時，僅可使用 me、logout、change-password 這三個受保護端點。改密碼驗證現有密碼並更新雜湊、清除待改標記、遞增憑證版本及撤銷舊 Session，成功後清除 Cookie，使用者重新登入。 |
| 管理者重設 | 核對行為人權限與目標狀態，以單一原子操作更新雜湊、增加憑證版本、設待改標記、撤銷目標全部 Session 並稽核。以店方核准的安全方式交付初始密碼，API 成功回應不含密碼。 |
| 登出／停用／離職 | 登出撤銷當前 Session 及清 Cookie。停用／離職撤銷帳號所有 Session。離職用 D1 原子操作更新店員狀態、停用關聯帳號與寫稽核。日後復職或換綁政策待核准，舊 Session 一律失效。 |

候選憑證格式含演算法、版本、參數、每次產生的 salt 與 digest，使用參數白名單避免不合理成本，固定時間比較 digest。優先驗證維持 OWASP 強度的 Argon2id 實作，正式實作、參數和執行預算由 T10 核准。以 D1 主庫原子保留並發驗證名額，對同一帳號 15 分鐘內 5 次錯誤及同一 IP 15 分鐘內 30 次嘗試套用 15 分鐘的暫時限制。不存在的帳號走等成本驗證且用相同失敗訊息。Local 使用單一 loopback IP 配額，實際 Cloudflare 來源位址、用量與限流效果待驗證。登入日誌只記可稽核事件及結果，不存請求原文、密碼或 Cookie。[OWASP 密碼儲存](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [Cloudflare Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)

### Session 與 middleware

- 以 Web Crypto 產生 32-byte 隨機 opaque token，base64url 編碼進 Cookie。D1 只存唯一的 SHA-256 token hash，依 token hash 查有效 Session、目前帳號及角色。正式 Cookie 使用 `__Host-oborozuki_session`、`Secure`、`HttpOnly`、`SameSite=Lax`、`Path=/`，省略 Domain。登出用相同名稱與 Path 清除。Local 優先 HTTPS，HTTP 測試若需要例外，使用獨立 cookie 名稱與明確本機設定。Staging 與 Production 使用獨立網域、資料與 Secrets。
- 每次受保護請求檢查 UTC 到期（`now >= expires_at` 失效）、撤銷、帳號狀態、憑證版本及已綁定店員的在職狀態，再讀目前角色。24 小時固定期限為 AUTH-03 已核准規則，沒有 refresh token 或滑動更新。撤銷敏感讀取走 D1 主庫。高風險寫入在 D1 執行 mutation 時再次以條件或約束核對 Session、權限及目標，涵蓋並發撤銷。[D1 Read Replication](https://developers.cloudflare.com/d1/best-practices/read-replication/)
- Hono 順序建議為 request ID／錯誤處理 → JSON 或上傳早期界限與非安全方法的 Origin 檢查 → Session 載入 → 待改密碼限制 → 路由權限與資源歸屬 → 詳細驗證與 service。瀏覽器 mutation 含登入走固定環境 origin 精確比對，缺少或跨來源 Origin 拒絕。SameSite 僅為補強，CORS 預設不開放。容許的 Origin 來自設定，回跳目標另限制為已知同源路徑。
- [C，T07] STAFF 且綁定在職店員可使用本人專區，已核准的自助欄位見 STF-04。POS_OPERATOR 或 ADMIN 可使用 POS。ADMIN 可管理後台，若兼具 STAFF 且綁本人才能使用店員自助流程。訪客只讀公開 DTO。Middleware 集中做能力判斷，service 以 actor 派生本人 ID 或查核被操作資源，依據明確欄位白名單。未宣告權限的業務路由預設拒絕。
- 建議將最後一位有效 ADMIN 的保護放在 D1 的原子不變量，覆蓋停用、離職、解除角色及並發異動。正常離職先交接可登入的 ADMIN。若未完成交接仍須立即離職，AUTH-02 的停用條件優先，需核准緊急流程及受控復原方式。
- 驗收含未知帳號與錯誤密碼無法區辨、限流優先於 KDF、Cookie 屬性、過期邊界、首次改密碼允許清單、不同角色組合與資源歸屬、角色變更立即生效、並發重設／離職與登入、最後 ADMIN 的並發保護。Session 續期、重新啟用及換綁的政策需明確驗收後才開放。

參考：https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html ；https://developers.cloudflare.com/workers/platform/pricing/

本機 CLI 帳號規則暫以大小寫不敏感的 3–64 位 ASCII 帳號、15–256 字元新密碼驗證流程。正式帳號輸入政策與安全交付方式待另核准。CLI 可在本機首次初始化或緊急停用，僅在無有效 ADMIN 時允許復原，所有操作留下稽核事件。
