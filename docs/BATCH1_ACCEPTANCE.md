# 第一批：登入、帳號與店員管理驗收

2026-12-12 最新補缺：52 本機 tests／10 E2E 通過；Staging 真實網頁僅部分完成，文字重整 assertion timeout 記為 1 failed，不覆寫成通過。使用者後續要求先部署、暫停追加驗收，普通 Staging 已更新，AUTH／圖片 gate 保留。D1 RPC 3→2 的成本比較、已測範圍及未走到的生命週期測項見 [最新交付](STAGING_BATCH1_FOLLOWUP_2026-12-12.md)。

2026-12-11。需求 AUTH-01～06、STF-01～04、ADM-01、SRS §11。狀態：**本機交付通過，託管安全及上線驗收待完成**。開發分支 `codex/batch-one-admin`，未推送 dev/main、未部署或執行遠端 migration。原有跨對話未提交規格及交接內容保留。本文件記錄本輪程式與實測，不覆蓋 SRS 的已確認／候選／TBD 分界。

## 已接線功能

最新 T08／T10 接續驗收（2026-12-12）：按新 Canvas／結構驗證與低迭代 PBKDF2 政策更新實作，本機 ci:check 13 files／49 tests、lint／typecheck／build、10 Chromium E2E、KDF 10 tests、CLI 五種政策各 9 斷言通過。Staging 552 個 HTTP 結果符合預期，但 10k 改密碼 p95 11 ms／max 18 ms、大圖完整發布 p95 17／max 20 ms，仍不符 Free 餘裕。Safari 本輪無 Canvas WebP encoder，實體手機、自然畫質與清理排程仍待驗證。最新證據及逐項未測限制見 [Canvas／PBKDF2 報告](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)，下方早期轉碼驗收表只作歷史，不覆蓋新政策；未啟用正式功能。

| 頁面／模組 | 本輪交付 |
|---|---|
| `/login`、`/change-password` | 登入後依角色進入管理或本人區；首次改密碼受限，改密碼後撤銷並重新登入；舊憑證可登入及更換，新密碼各設定入口共用 AUTH-05。 |
| `/admin/users` | 列表、建立、角色疊加、首次本人綁定、停用、重設、重新啟用並重設暫時密碼、啟用／待改密碼狀態。私訊交付由管理者人工處理，API 不回傳密碼。 |
| `/admin/staff` | 建立、身份／職位／排序／公開／在職、介紹／標籤／RP 維護，以及管理指定店員形象照與相簿。離職立即停用關聯帳號、撤銷 Session 及公開存取。 |
| `/staff-portal` | STAFF 且綁本人可維護核准文字欄位、形象照及最多五張相簿；ADMIN 本人使用同樣條件。 |
| Admin Layout | 桌面側欄與手機收合導覽、六項管理功能、當前頁面標示、鍵盤／Esc／選頁後主區焦點、登入狀態與登出。帳號與店員開放，其餘四項為可辨識的「開發中」停用按鈕，不導向頁面或呼叫業務 API。 |
| 共用 UI | `ProtectedLayout`、`ActionForm`、`StaffImages`、內部語意 tokens；錯誤／成功／空白／載入／送出中狀態，重複送出鎖定，敏感操作原生確認。未新增 UI 框架或服務。 |

公開資料接線：`GET /api/public/staff`、`GET /api/public/staff/:id`、前端 `/staff/:id` 與 `/api/media/:id` 使用實際 D1/R2。公開 `/staff` 主名單仍是已認可方向的靜態評審資料，**不會反映管理端異動**；正式名單串接及選人改版待 UI 評審，沒有擅自替換示意內容。POS、菜單、排班、排行與薪資不在本批；個人業績與薪資未決事項仍依 SRS。

## 資料與一致性

新增 `0003_account_lifecycle.sql`，不修改既有 0001／0002：

- 已綁 `staff_id` 的帳號不可清空或換成其他 ID，D1 trigger 防止解除後換綁及並發繞過；未綁管理帳號與首次綁本人保留。
- 停用轉啟用須在同一 UPDATE 更新雜湊、增加憑證版本、設待改密碼；API 接受 `active: true` 與 `password` 同批寫入並稽核。相關店員須在職，任何失敗整批回滾。
- 恢復店員在職本身不啟用帳號；原 user/staff ID、歷史及舊 Session 撤銷紀錄保留。先另外重設密碼再單獨啟用也會拒絕，避免繞過同批重設要求。
- 新庫三批重放與已有兩批資料的升級均測試，舊列 ID／雜湊／本人綁定未變。0003 尚未套用遠端；舊環境在此 migration 完成前不得啟用新帳號寫入流程。

新密碼採 8–32 個可列印 ASCII 字元，至少一個英文字母及一個數字，可含符號與空格；不 trim、轉小寫或截斷。登入/currentPassword 仍維持既有 1–256 字驗證範圍。CLI stdin 原樣讀取，不自動移除換行；README 使用 `printf '%s'`。這是本批 AUTH-05 字元集合的實作說明，任意 Unicode 密碼擴充另行確認。

## 實際執行結果

| 命令 | 最終結果 |
|---|---|
| `npm run ci:check` | 通過 lint、前端／Worker／工具 typecheck、Vitest **7 檔 28 項**、Worker 與 client build。 |
| `npm run test:kdf` | **2 項通過**；Argon2id 建立 85 ms、驗證 77 ms、重產 68 ms；PBKDF2-SHA256 600,000 次 42 ms。都是本機 workerd 經過時間、每操作單次樣本，非託管 CPU 或峰值記憶體。 |
| `npm run test:cli` | **9 個情境通過**；無效新密碼拒絕、8 字 bootstrap、重複 bootstrap／有效 ADMIN 存在時復原拒絕、緊急停用、32 字復原、強制改密碼與三筆稽核。全新隔離本機資料庫。 |
| `npm run test:e2e` | Chromium **9 項通過**（最後一輪 9.5 秒），包含原有公開 smoke 與本批實際後台操作。 |
| `git diff --check` | 通過，無空白錯誤。 |

首次 sandbox 執行受到 workerd 本機監聽與 Wrangler 日誌目錄權限限制，改以核准的 sandbox 外本機執行後通過。曾發現測試工具缺少 Node process import，修正後 lint 通過。首輪 E2E 的停用按鈕文字定位及選單 label 定位不符，改用可存取的 button／combobox role 後通過；沒有用跳過測試替代修正。完整流程上限保留 60 秒，最終該案例約 3.3 秒。

驗收涵蓋：

- 新密碼 7／8／32／33 字、純英／純數／英數／英數加符號、不自動 trim；各 HTTP 設定入口拒絕無效密碼，CLI 共用規則；舊格式密碼登入及修改，大小寫重複帳號 409。
- 401、403、未知欄位、跨帳號宣告拒絕、首次改密碼允許清單、角色疊加／下一請求失權、固定到期前 1 ms 與到期當下、單裝置登出、多裝置撤銷、帳號／IP 暫時限流、跨站寫入拒絕。
- 憑證驗證完成後才遇重設／離職的舊版本 Session 建立零筆；actor 讀取後失去角色的 guarded write 拒絕；最後兩位 ADMIN 並發移除角色仍保留一位，最後 ADMIN 緊急離職例外沿用。
- 離職／復職、原 ID 保留、單獨在職／啟用不能恢復舊登入、必須新憑證與首次改密碼；換綁／解除／並發繞過拒絕、直接 SQL 不變量及舊資料升級。
- 圖片格式／大小、轉 WebP、私有與公開讀取、替換七天留存、五張相簿並發上限、同一操作重試；相簿溢出孤兒清除、模擬 R2 put 失敗不改舊頭像、delete 失敗退避後重試成功。
- E2E 實際建立店員與帳號、首次改密碼重登、本人更新與 PNG 轉碼上傳、ADMIN 重設／停用、離職後圖片不可讀、復職新密碼登入；ADMIN 角色移除後 API 403 及頁面拒絕。
- 桌面切頁／選取、手機選單／Esc／鍵盤／主區焦點、深連結重整、四項停用且無跳頁與相關 API、匿名／非 ADMIN 直入、重複帳號錯誤保留非秘密輸入及清空密碼、空資料、送出中停用及連點只送一次。後台 390 px 無水平溢出，公開 320 px smoke 通過。

Session 失效前端導向的 E2E 以攔截 me 的 401 回應驗證畫面處理；資料庫真實過期邊界另由 workerd repository 測試驗證，未假裝等待 24 小時。圖片安全轉碼使用本機 Images 模擬，R2 故障使用 service 注入；不能視為真實雲端故障注入或資源成本證據。

E2E 及 CLI 每次建立獨立 `.wrangler/e2e-<uuid>`／`.wrangler/cli-test-<uuid>` 狀態，只含合成資料，未寫入日常本機庫或託管庫。`test-results/admin-desktop.png`、`admin-mobile.png` 為本輪可重產的忽略產物，已檢視畫面。沒有擴大為全瀏覽器／人工無障礙認證或長時間負載測試。

## 託管驗證準備（仍待實際執行）

以下為下一步建議 [P]；不代表本輪新增雲端變更授權、付費服務或公開診斷入口。

| 閘門 | 執行方式與需留下的證據 | 目前狀態 |
|---|---|---|
| T10 KDF | 在核准的既有 Staging 驗證版本及受控入口，以合成帳號跑建立、登入成功／失敗／未知、改密碼、重設、復職。比較同強度實作；記錄版本、參數、方案、冷／暖及併發條件、CPU p50/p95/max、失敗率與平台超限證據，保留完整 API 安全餘裕。 | 未跑託管；不能由本機經過時間推論 Free 合格。若不合格，提出相同強度替代與當時費用，再請人工決策。 |
| T10 Session／限流 | 驗證 HTTPS Cookie、真實來源 IP、帳號 5 次失敗／IP 30 次嘗試及 15 分鐘恢復、跨裝置、角色撤銷與並發；觀測 D1 讀寫與限流工作量。 | 現有 IP 僅 loopback；未實作／驗收正式來源 IP 路徑，不能直接移除 loopback 閘門。 |
| T08 codec | 先核准可用 codec／binding 與成本。測 JPEG／PNG／WebP、24 MP／8192 邊界、惡意與異常樣本、metadata、輸出尺寸／Quality 85／2 MB；量 CPU、峰值記憶體及併發。 | 本機模擬通過，不等同託管 Images 可免費使用。若平台無法提供可信的峰值記憶體證據，明列限制並維持待驗證，不能宣稱通過。 |
| T08 R2／清理 | 既有隔離 Staging bucket 測 intent／publish／撤下、並發、延遲寫入、孤兒對帳、七天保留與永久清除、失敗重試及正式排程；保留物件／D1 狀態與請求用量。 | 本機通過；實際 R2 故障、正式排程與用量未驗收。 |
| Migration／維運 | 明確核准目標、備份及還原演練後，先 Staging 套用 0003 並重跑，再依正式發布流程處理 Production；核對兩環境綁定、日誌秘密檢查及建置 Token 最小權限／交接。 | 遠端 0003、備份復原、Token 最小權限均待處理；自動部署不自動 migration。 |

不以合成資料啟用正式帳號。託管 AUTH／媒體維持 503。下一批菜單可在需求已確認範圍內另開任務，但不能把菜單、業績或薪資 TBD 帶入本批正式邏輯。

## 文件異動

本輪更新 README、API、DATABASE、SECURITY、UI_DESIGN、DEPLOYMENT、ROADMAP、DECISIONS、migrations/README，新增本驗收文件。SRS、公開 Design System 與 `oborozuki_handoff.md` 的既有跨對話異動保留，未覆寫其需求或示意素材。

## 2026-12-12 後續雲端驗證

本批先前已合入 dev（c175a2f）。使用者另核准 Staging 合成驗證及 Images Free，已備份並僅在 Staging 套用 0003。真實雲端功能部分通過，但 KDF 及並發轉碼出現 CPU 超限，T10／T08 未通過；測後合成資料與臨時能力已清理、Worker 還原。最新狀態與成本待決策見 [完整雲端驗證](CLOUD_VALIDATION_2026-12-12.md)，不以先前本機通過取代雲端閘門。

後續單一 Worker／Free 優化完成本機 lint／typecheck／30 tests／build、9 E2E；包含 WASM 同參數交叉驗證，以及 WebP 實際請求與 Canvas 失敗不傳原圖。Staging 53 個請求完成，WASM 24／24 HTTP 200 但實際 CPU 71–158 ms，圖片高熵 25–53 ms、完整上傳 26 ms，T10／T08 仍未通過。已清理並精確還原 Staging，未動 Production、未推送分支。[後續實測](FREE_OPTIMIZATION_2026-12-12.md)
