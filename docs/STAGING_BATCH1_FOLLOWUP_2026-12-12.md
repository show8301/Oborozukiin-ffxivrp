# 第一批 Staging 補缺與部署

後續本機診斷：已重現文字重整失敗，確認為 textarea 預設文字影響精確 label 定位，改用 textbox 角色與名稱；PATCH／獨立 GET／三次重整在原 5 秒限制下通過。沒有修改產品資料流程。修正後 Staging 尚未重跑，下文原雲端失敗紀錄保留，詳見[本機診斷](SELF_TEXT_DIAGNOSIS_2026-12-12.md)。

需求 AUTH-01～06、STF-01～04、ADM-01、T10／T11；圖片 T08 獨立追蹤。依最新 AGENTS 十項準則重用現有實作及先前 [Canvas／PBKDF2 證據](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)。本輪途中使用者改為「先不要做太多驗收檢查，先把這次要新增的功能部署上去」，因此停止擴充驗收，部署目前普通 Staging 版本，沒有回滾成舊 binary。

## 已完成

- 遠端 dev、工作分支 HEAD 均為 `c175a2f`；本輪及先前未提交變更保留，未 push／merge dev 或 main。
- 開始時實際 Staging 為 `1d9530e9-3519-42e3-a020-b81fa73451e6`，D1 已有 0001～0003，帳號／店員／媒體為零。沒有重複 migration，沒有新增雲端資源。
- 只修正一個業務成本問題：改密碼專用的 Session 查詢一併取得憑證，減少接續重讀 users。憑證留在 server request context，沒有加入 Actor、公開 DTO、回應或日誌；一般 Session 查詢不選取雜湊。
- 完整改密碼 D1 RPC **3→2**，SQL statement **6→5**；仍驗舊密碼、產新隨機 salt 及雜湊、重新原子檢查 Session／帳號／憑證版本、撤銷所有 Session 並稽核。沒有減少迭代或新增快取。
- service 直接呼叫保留原本的查詢相容路徑。新增競爭測試：Session／憑證快照取得後被重設，guarded write 拒絕、不覆寫新密碼、不產生成功稽核。
- 本機 `ci:check`：lint、typecheck、**14 files／52 tests**、build 通過；本機 Chromium E2E **10／10** 通過。最後新增收尾工具的 lint 亦通過；未更動套件或 migration。
- Staging 基準 104、修正後 103 個受控請求均符合 HTTP 預期；各有 40 次完整改密碼／登入及 20 次雙 KDF。使用相同 **10k 候選**，不視為正式參數核准。

### AUTH 成本證據

| 實際雲端 CPU，ms | n | p50 | p95 | max |
|---|---:|---:|---:|---:|
| 本輪基準改密碼，第 1 批 | 20 | 5 | 9 | 12 |
| 本輪基準改密碼，第 2 批 | 20 | 5 | 8 | 10 |
| 修正後改密碼，第 1 批 | 20 | 5 | 6 | 9 |
| 雙 KDF、第 1 批，無 D1 | 10 | 4 | 7 | 7 |
| 雙 KDF、第 2 批，無 D1 | 10 | 3 | 4 | 4 |
| 基準登入，第 1 批 | 20 | 4 | 8 | 8 |

來源為 Cloudflare Dashboard Workers Logs 的 `$workers.cpuTimeMs`，整數 ms、nearest-rank；不是 HTTP 耗時。修正後第二批雖有 20 個 HTTP 204，**CPU 未擷取**；使用者要求停止追加驗收後不再補採樣。不能以第一批或前輪不同時段的 18 ms 作保證改善比例，也不能宣稱 T10 全部通過。雙 KDF 與完整請求是獨立樣本，不能相減當作精確 middleware CPU。

診斷 wrapper 不改 SQL／bind／結果，只收 D1 呼叫與可取得的 metadata。完整改密碼 server 經過時間（含遠端 D1 等待）40 筆 p50／p95／max：基準 **555／566／571 ms**，修正後 **384／391／396 ms**。這是等待／往返改善，**不等於 CPU**。最後 mutation batch 的一筆代表樣本前後均為 8 rows read／7 rows written；`first()` 不提供 meta，故完整讀取總數未知，沒有捏造。限流仍走原本四個 statements 的 reserve batch、credentials、Session insert 與 finish，這輪沒有重構。峰值記憶體未取得；新增 adapter 只在診斷 entry 使用，普通 build 不包含它。

基準診斷版 `bfa530d7-676c-49cb-b45d-60592dc4e7b6`，修正版 `41c8110b-adfb-415f-9bf6-eb7e7df74b9b`。原值與每次 D1 呼叫見 [成本證據](validation/auth-cost-2026-12-12.json)。

### 網頁驗收：部分完成，未通過整套

使用實際 HTTPS Staging、合成帳號、現有頁面與 API；僅測試 browser context 帶短效 Staging 診斷授權，沒有公開 gate 或以假回應替代業務結果。

- 已記錄匿名直入轉登入，實際登入 Cookie 的 Secure／HttpOnly／SameSite=Lax／Path=/、固定約 24h 與 host-only scope；JavaScript 讀不到 Session Cookie。
- 桌面側欄選取／深連結重整、390 px 手機選單／鍵盤／Escape／主區焦點、四項開發中停用及無水平溢出通過。390 px 是桌面模擬，非實體手機。
- 網頁已實際建立合成店員／綁定帳號、首次改密碼、重新登入與本人文字儲存；API 回應成功。但文字重整的 5 秒 assertion timeout，整套 Staging E2E 記為 **1 failed**，沒有重跑或宣稱完整通過。事後 error snapshot 已含該文字，末次 profile GET 200；原因仍待釐清，不能把這個較晚畫面當成當時 assertion 通過。
- 後續重設／離職／復職／角色撤銷等本輪網頁測項未走到，沿用先前本機／API 證據，保留 Staging 網頁待驗。實際來源 IP 限流與自然 15 分鐘恢復沒有新增證據。
- 本輪沒有圖片發布請求；沒有再跑七日清理、備份復原或權限移交。

## 已部署與清理

使用者要求先部署後，已清理**僅本 run `cb-7872def6`** 的合成帳號、Session、限流與稽核，以及精確 ID／名稱匹配的合成店員。結束 users、staff、sessions、media、audit、attempts、blocks 均零，migration 維持 3；R2 cleanup 回報刪除零個測試物件，本輪未寫圖片。

目前普通 Staging 版本為 **`2a688096-f607-4916-8d5b-80e3afcb0276`**，網址 [dev.oborozuki-in.net](https://dev.oborozuki-in.net)。包含目前第一批功能、Canvas／結構檢查與本輪 AUTH 查詢修正。D1／R2／Assets 綁定保留，臨時 secret／變數／診斷 entry 已撤除，觀測設定亦撤下。沒有恢復舊版本，Production 未操作。

只做必要部署 smoke：health 200、登入頁正常導航 200；一般登入與圖片寫入 503、舊診斷入口 404。首次用 Node fetch 檢查 `/login` 得 404，因其 `Sec-Fetch-Mode:cors` 不符合導航條件；改用保留 `navigate` 標頭的 curl 得 200，API／非導航 fallback 沒有改寬。完整收尾見 [部署證據](validation/auth-staging-deployed-2026-12-12.json)。

## 仍阻擋與待決策

1. **程式已部署，普通 AUTH 尚未開放。** 正式 PBKDF2 迭代、低於 OWASP 建議的離線猜測風險接受、T10 啟用尚未核准。Free 的 10 ms 為平台限制；p95≤8 ms／max<10 ms 是工程餘裕建議，不擅自升格為新已確認需求。
2. 可維持 Free、現有架構與 gate，之後補採第二批 CPU 及網頁補缺，再決定正式候選；不再自動降迭代。若選 10k，仍需明確接受其安全差距，不能以限流等同離線強度。
3. 若希望保留較高成本 KDF，可另核准 Workers Paid，官方最低 **US$5／帳號／月**，含每月 1,000 萬次請求／3,000 萬 CPU-ms；超額另計，D1／R2 亦須依各自用量評估。單一 Worker 可維持，但不代表所有安全與維運驗收自動通過。本輪未購買或升級。[官方價格](https://developers.cloudflare.com/workers/platform/pricing/)
4. **T08 獨立暫停補驗。** 沿用 40 筆大圖發布 p95 17／max 20 ms、Safari Canvas WebP 不支援及手機／畫質未驗收證據。圖片 gate 保留；ImageKit 暫停，不新增 codec／服務、不改品質政策。
5. 本輪直接部署工作樹 build，尚未 commit／合併 dev；未來 dev 自動部署可能覆蓋這個手動版本，待使用者另指示整合。本次部署不包含薪資／業績 TBD 業務規則。

官方限制／安全基準於本輪再查核：[Cloudflare CPU 與記憶體限制](https://developers.cloudflare.com/workers/platform/limits/)、[OWASP PBKDF2-HMAC-SHA256](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)。普通登入、圖片或正式環境啟用不能由這份部署紀錄推定已核准。
