# Cloudflare 部署草案

## 排行榜進場與 POS 作廢審核

- Staging 依序納入 `54c911d`（排行榜進場）、`711c022`（場次排序、作廢申請與 ADMIN 審核）、`e7bfefb`（待審清單與明細 UIUX）。使用者確認整合版人工驗收通過。
- 工程抽查涵蓋兩榜進場與切換、兩個場次選單、跨場次審核、越權拒絕、駁回再送、雙視窗 409 保留輸入、原成交明細、雙榜排除及已結算薪資沖銷。Staging 合成資料已清理並回查。
- 發布範圍為上述 dev 版本合入 main，推送觸發既有 Production 自動部署。無 migration、綁定或遠端資料操作。正式組建與部署結果、正式人工驗收待確認。

> 公開歌單（MENU-08）：使用者已確認 dev `01adc98` 通過 Staging 人工驗收，並授權合入 main 觸發 Production 自動組建與部署。發布包含 126 首靜態曲目、Coverflow、原生捲動切換及菜單雙向入口。依要求停在觸發部署，正式組建、部署完成及人工驗收待確認。無遠端 migration、設定或資料操作。[UIUX 紀錄](UI_DESIGN.md#公開歌單menu-08)

> 本輪發布：店員形象照預讀與相簿切換動畫，使用者已確認 dev `8d5af24` Staging 人工驗收通過，授權合入 main。合併提交 `753fab6` 正式程式與驗收版本一致，隨本輪發布文件推送 main 觸發 Production 自動組建／部署。依要求停止於部署觸發，組建、部署完成及正式站人工驗收待確認。無遠端 migration、設定或資料操作。詳 [UIUX 紀錄](UI_DESIGN.md#店員形象照預讀與相簿切換動畫staging-已驗收)。

> 本輪發布：公開五頁第二次字級調整，使用者確認 dev `9c65305` Staging 人工驗收通過，並授權合入 main。合併提交 `495a087` 保持已驗收程式，隨本輪文件提交推送 main 觸發 Production 自動組建／部署；依要求於觸發後停止。Production 組建、部署完成及人工驗收待確認。本輪僅 CSS 與文件，無遠端 migration、設定或資料操作。詳 [UIUX 更新紀錄](UI_DESIGN.md#公開五頁第二次字級調整staging-已驗收)。

> 本輪正式發布：使用者確認 dev `fed8246` Staging 人工驗收通過（確認密碼、照片比例 `b255b82`、Footer 留白 `94fc2a8`），並授權合入 main 觸發 Production 自動部署。依要求於部署觸發後停止，Production 組建、部署完成及人工驗收待確認。 本輪為前端及測試／文件修改，無遠端 migration、設定或資料操作。詳見 [UIUX 更新紀錄](UI_DESIGN.md#公開頁照片尺寸與-footer-留白)。

## 2026-12-19 Production 啟用準備（僅本機，未發布）

正式 PBKDF2 5,000、登入／圖片獨立 flags、七日清理排程及安全標頭已具本機程式；本輪不推送／部署／遠端 migration／建立正式帳號，不新增備份功能。show8301 初始化不會隨部署自動執行。

正式配置由 cloudflare-config 生成：DEPLOYMENT_ENV=production、PRODUCTION_AUTH_ENABLED=enabled、PRODUCTION_MEDIA_ENABLED=enabled、PRODUCTION_PBKDF2_ITERATIONS=5000、MEDIA_CLEANUP_ENABLED=enabled；Staging 保留 trial flags 並加其 DEPLOYMENT_ENV 和清理 flags。兩環境生成 hourly Cron（17 * * * *），綁定仍隔離。將來發布將啟用這些設定，必須先授權及完成 0003～0011 的正式相容升級，不可只先推 main。

受控初始化：npm run admin:production -- --production --apply --confirm oborozuki-production。初始密碼須以隱藏輸入經 stdin 傳入，CLOUDFLARE_API_TOKEN 由受控環境取得；禁止命令參數／明文 SQL／文件寫密碼或 hash。CLI GET 核對正式 D1 名稱／UUID 及 Worker DB／KDF flags，再透過 Wrangler 遠端 D1 binding 執行原子 batch。正式路徑本輪未呼叫／尚未雲端驗證，需發布授權時驗證連線權限與目標；現有回復／緊急停用的本機工具不因此自動變成正式工具。

Worker 回滾不會回滾 D1／R2。已有新資料時優先相容修復；關閉 auth/media/cleanup 各自 flags 需另行設定發布，不可退回不識別 PBKDF2／服務來源／薪資 schema 的舊版本。取消新增常態備份功能，不變更原生 Time Travel；正式發布前是否做一次性安全匯出由該輪發布授權明定。

[本機測試、入口及未驗證範圍](PRODUCTION_READINESS_2026-12-19.md)。


## 2026-12-13 dev 自動部署對齊

本輪將已手動部署的 Canvas／WebP、AUTH 查詢優化、文字定位修正及 Staging 5,000 次人工試用設定納入 dev。沿用既有 Workers Builds：`dev` → `oborozuki-staging`，`npm ci && npm run ci:check` → `npm run deploy:staging`，無 migration 或帳號初始化命令；保留驗收帳號與使用者資料。main／Production 不在本輪範圍。

Cloudflare 新版 UUID 會隨自動部署改變，應以該次 Git commit、建置成功與實際 active version／綁定核對。憑證與 `.wrangler/` 不納入 Git；未改動的公開設計、交接與 AGENTS 編輯另保留工作樹。過往「尚未合入 dev」為當時紀錄，不代表本輪整合狀態。

2026-12-12 最新 Staging 已部署人工試用版 `30dd9212-20f0-41d5-bd63-1806cc66b661`：一般登入及圖片開放，5k PBKDF2 僅限 Staging；Production 未動。開關、保留帳號、實測及回復見[試用交付](STAGING_TRIAL_2026-12-12.md)。歷史關閉紀錄保留。

## 最新 Staging Canvas／PBKDF2 驗證（2026-12-12）

已沿用既有 Staging Worker／D1／R2 跑四候選及 Canvas 結構驗證，無 Images binding、新資源、付費或遠端 migration。552 個合成請求符合預期，但完整 AUTH／大圖發布 CPU 不符 Free 餘裕，gate 不解除。暫時版本／操作清單見 [本輪報告](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)。

清理 46 個本 run R2 物件及全部合成 D1 資料，先用普通關閘版本撤秘密，再回原 `1d9530e9-3519-42e3-a020-b81fa73451e6`。已驗 DB／ASSETS_BUCKET／STATIC_CONTENT 三個原 bindings，無 KDF_TEST_ITERATIONS／診斷 vars／Images／臨時秘密，本輪 observability 關閉。R2 Staging 物件頁空白、0 B、公開存取停用。health 200、login/upload 503、原密鑰診斷 404。未推送 dev/main、未動 Production；ImageKit 維持暫停。

## 公開網站視覺預覽

2026-12-10 本輪將「月庭迎客」設計接入五個公開路由。首頁營業與地址沿用籌備／待提供狀態，店員、菜單、消費榜使用標示清楚的靜態示意資料。店員列表含桌面繪馬與手機卷軸切換，供測試環境視覺驗收，正式公開資料接線仍待後續開發。本輪加入簡單手機主導覽和頁尾，以支援五頁完整切換。

本機 ci:check 通過 lint、typecheck、12 項測試及 build，Chromium E2E 5 項通過，含手機卷軸選人與焦點復原。本輪部署目標為 dev 分支對應的 Staging。

店方已授權將既有 `oborozuki-in.net` 綁定兩環境。正式站使用根網域，測試站使用 dev 子網域，透過 Workers Custom Domains 管理 DNS 與 TLS。實際啟用進度見本文末節。
| 環境 | 網址 | Worker | D1 | R2 |
|---|---|---|---|---|
| Local | localhost:5173 | Vite/workerd | local | local |
| Staging | [測試站](https://dev.oborozuki-in.net) | oborozuki-staging | oborozuki-staging | oborozuki-staging |
| Production | [正式站](https://oborozuki-in.net) | oborozuki-production | oborozuki-production | oborozuki-production |

使用 Cloudflare Vite Plugin、Wrangler environment 及 custom domains；環境 bindings 使用同名 DB/ASSETS_BUCKET，資源 ID 不同；Secrets 每環境分開。Local 預設模擬，不得預設 remote。`wrangler.jsonc` 為輸入配置，Vite 可能產生 deployment config；以實際版本驗證環境選擇及部署命令，避免對錯誤 config deploy。禁止把 placeholder 當真實 ID。

Git 流程為 feature → dev（Staging）→ main（Production），單 repo。2026-12-10 店方核准兩條分支自動部署。推送或合併至 dev 部署測試 Worker，推送或合併至 main 部署正式 Worker。合併 main 是正式程式版本的發布動作。migration 要明確選擇目標環境，先備份、採向後相容修改，再部署程式；不得假設 Worker rollback 會 rollback D1。Staging 可使用 Cloudflare Access（候選，確認帳號/方案），非網站 OAuth 登入需求。

## 免費方案與成本
官方文件目前 Workers Free 100,000 requests/day、10ms CPU/invocation；D1/R2 額度另計且需考慮帳號共享用量。D1 超額可能停止查詢，R2 超出免費用量可能計費。靜態資源優先直接提供，API 使用索引與分頁，圖片壓縮，排行快取，避免頻繁輪詢。不得假設免費方案必然足夠；設定用量監控與告警（可用能力待確認），先由負責人批准任何付費資源。正式資源建議店家控制帳號，移交方案另行確認。

## 階段 1 本機配置

`wrangler.jsonc` 使用相容日期 `2026-12-09`。`DB` 使用全零 UUID 作為本機 D1 佔位，`ASSETS_BUCKET` 使用同名本機 R2 bucket。兩個 binding 均設 `remote: false`，Staging 和 Production 配置待 T11 核准。`npm run build` 會在 `dist/oborozuki_local/` 產生 Worker 設定與程式碼，前端產物位於 `dist/client/`。

`/api` 與 `/api/*` 先進 Worker。Cloudflare 優先提供已存在的靜態資源。未命中資源的頁面導覽由 Worker 使用 `STATIC_CONTENT` 回傳 SPA 入口，因此直接開啟子頁會占用一次 Worker 請求。缺失的資源回傳 404。詳見[決策紀錄](DECISIONS.md)。

## 階段 2 本機與託管邊界

AUTH 與圖片 mutation 僅開放 loopback 本機。管理者 CLI、D1、R2 與 Images binding 本機模擬使用獨立本機資料。託管的 KDF、圖片安全轉碼及正式清理排程仍待驗證。

## 上線 checklist
- [x] 真實域名、DNS、TLS、Worker、D1、R2 環境綁定驗證（2026-12-10）
- [ ] 安全 KDF POC、session、權限、CSRF、限流、首個管理者安全建立
- [x] 靜態資源與 SPA deep link；API 404 不回 HTML（2026-12-10 兩環境）
- [ ] 本機及 Staging migration 重放、備份及恢復測試
- [ ] 正式素材與使用授權、RWD、POS 及排行驗收
- [ ] 敏感日誌檢查、用量監控、故障回復與管理者交接

官方參考（2026-12-09 查閱）：
- https://developers.cloudflare.com/workers/vite-plugin/tutorial/
- https://developers.cloudflare.com/workers/local-development/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/d1/reference/faq/
- https://developers.cloudflare.com/r2/pricing/ （部署前核對最新額度）

## 測試與正式環境建置

單一店方帳號下，各環境用獨立的 Worker、D1 與私有 R2 bucket。以 `oborozuki-staging`、`oborozuki-production` 作為各組資源名稱。帳號確認後先查既存資源與 R2 訂閱狀態。若名稱已被使用，先核對資源歸屬與用途。R2 訂閱啟用或新增付款設定需店方另行核准。

1. 建立各環境同名 D1 與 R2，保留帳號與 D1 UUID。D1 不使用本機全零 ID，R2 保持私有，不啟用 r2.dev 或公開網域。
2. 執行 `npm run build`，用 `npm run cloudflare:config -- staging <account-id> <staging-d1-id>` 與對應的 `production` 指令生成兩份 Wrangler 設定。兩份設定都使用 `DB`、`ASSETS_BUCKET` 綁定名稱，並省略本機登入旗標與 Images 模擬綁定。產物位於 `dist/oborozuki_local/wrangler.<environment>.json`，重建後再生成。
3. 一律明確指定生成的設定。以 `npx wrangler deploy --dry-run --config dist/oborozuki_local/wrangler.staging.json` 查核建置及綁定。接著以同一份設定執行 `npx wrangler d1 migrations list DB --remote --config <config>` 核對目標。空環境只套用版本庫 schema，不複製本機資料。
4. 先部署測試 Worker 並驗證 `/api/health`、深連結、`/api/public/staff`、寫入閘門與綁定。測試站預設使用帳號既有的 `workers.dev` 網址。
5. 正式 Worker 的配置關閉 `workers.dev` 和版本預覽，公開入口使用下節核准的自訂網域。T08／T10 驗證完成前，兩環境均維持正式登入及圖片上傳關閉。

[Wrangler 部署設定](https://developers.cloudflare.com/workers/wrangler/configuration/) · [R2 啟用條件](https://developers.cloudflare.com/r2/get-started/)

### 2026-12-10 建置與驗收

| 環境 | 部署版本 | D1 UUID |
|---|---|---|
| Staging | `7aa7ba73-a17d-4d46-9a66-2b3f54011967` | `48d93de6-899a-4cd5-a627-df77852e599e` |
| Production | `9a05fe7b-9f09-4dfc-ba49-f0994018ddff` | `fb2e4d70-4bcc-4b34-aefc-15214ea62bf7` |

- 兩個 D1 均套用 `0001_staff_auth.sql`、`0002_staff_media.sql`，複查無待套用項目。未匯入本機測試資料。
- 已用 Cloudflare API 實際比對兩個 Worker 的 D1 UUID、R2 bucket 與 `r2.dev` 關閉狀態，並確認兩個 Worker 均無自訂網域或版本預覽。R2 本輪為綁定和存取設定驗證，未寫入雲端測試物件。
- 測試站實際回應健康檢查、`/about` 及公開店員查詢 200，未知 API 404，錯誤方法 405 並附 `Allow`。登入及圖片寫入回 503。正式 Worker 已部署版本，維持無公開路由，未跑正式站 HTTP smoke。
- 建置沿用帳號現有 R2 訂閱，未變更方案或付款設定。公開正式站前另確認網域、DNS、TLS、KDF 和安全圖片轉碼。

## 分支自動部署

[C] 店方於 2026-12-10 指定 dev 為測試分支、main 為正式分支，兩者均自動部署。採用 Cloudflare Workers Builds，每個既存 Worker 連接同一儲存庫並監聽各自的分支。Git 連接、分支條件與建置憑證由 Cloudflare 保存，部署命令及綁定生成邏輯隨程式碼版本管理。

| Worker | 監聽分支 | 根目錄 | 組建命令 | 部署命令 |
|---|---|---|---|---|
| oborozuki-staging | dev | / | `npm ci && npm run ci:check` | `npm run deploy:staging` |
| oborozuki-production | main | / | `npm ci && npm run ci:check` | `npm run deploy:production` |

- Node.js 版本由 `.node-version` 固定。`npm ci` 依 lockfile 安裝，`ci:check` 依序執行 lint、typecheck、Vitest（含本機 workerd／D1／R2）及 Vite build。任一步失敗即停止，無法進入部署。Chromium E2E 由本機執行，目前未納入 Workers Builds。
- 關閉兩個 Worker 的預覽建置，避免其他分支部署或產生共用資料的 Preview。開發時由 dev 建立 feature 分支，完成後合併 dev 驗證，再將已驗收版本合併 main。
- 部署命令使用版本庫中已驗證的帳號與各環境 D1 UUID，重新生成明確的 hosted Wrangler config，再以 strict 模式部署。每環境單一 Worker、獨立 D1 及私有 R2。Production 使用根網域入口，Staging 使用 dev 子網域。
- 自動流程僅部署程式與靜態資源。新 migration 需另依目標環境核准、備份、執行及驗證，採與舊版程式相容的變更順序。程式回滾不會還原 D1 schema 或 R2 物件。
- AUTH 與圖片上傳的正式啟用仍受 T08／T10 驗收閘門控制。CI 通過不能取代實際託管 KDF、安全轉碼 CPU／記憶體與完整流程驗證。

### 分支設定驗證進度

- main、dev 已從共同初始 commit `78618fd` 建立並推送至 GitHub，各自追蹤 origin 同名分支。
- 本機 `npm run ci:check` 已通過 lint、typecheck、12 項測試及 build。
- 本機 Chromium E2E 重跑 4 項全數通過。首輪因缺少 lockfile 對應瀏覽器而失敗，安裝該版本 Chromium 後已排除。
- 店方已手動授權 GitHub App 存取本專案，並於兩個 Worker 完成連線。已核對同一儲存庫、dev／main 分支、上表組建及部署命令，兩邊預覽分支建置均關閉。
- 兩邊分別使用店方手動建立的 `oborozuki-staging-builds`、`oborozuki-production-builds`。目前為 Cloudflare 自動產生的使用者建置 Token，其帳號層級預設權限超出單一 Worker 部署需求。最小權限調整仍待處理，憑證值不寫入版本庫或文件。
- 首輪 Git push 自動部署已通過。先推送 dev，確認只有 Staging 建置並更新版本；再將相同 commit `751203c` fast-forward 至 main，確認只有 Production 建置並更新版本。兩環境雲端建置均成功完成 `npm ci`、lint、typecheck、Vitest 及 build，再執行各自的部署命令。

| 環境 | 首輪自動建置 ID | 部署版本 |
|---|---|---|
| Staging／dev | `c39e103e-180b-4c4c-9a57-530dc3a432a7` | `ae12b9f7-6c15-4405-81c3-c984acc8798f` |
| Production／main | `2cb265ab`（儀表板顯示前綴） | `eae1d556-2324-446d-b1aa-6f5ba686e642` |

- 自動部署後再次以 Cloudflare API 比對各自 D1 UUID、R2 bucket 與 STATIC_CONTENT 綁定。Staging workers.dev 開啟，Production 關閉，兩邊版本預覽關閉，均無本機 AUTH 旗標或 Images 模擬綁定。
- Staging HTTP smoke 已確認 health 與公開店員查詢 200、未知 API 404、錯誤方法 405 並附 `Allow: GET, HEAD`、登入與圖片寫入 503。Chromium 直接開啟 `/about` 可顯示「關於本院」。一般 fetch 的 `/about` 回 404，符合只為瀏覽器導覽提供 SPA fallback 的既有契約。
- Production 在首輪分支驗收時無公開路由，當時驗收範圍為雲端檢查、部署與綁定。本輪自訂網域 HTTP smoke 結果見下節。託管 KDF、安全轉碼、正式排程與 Token 最小權限仍保留待驗證／待處理狀態。

[Workers Builds 設定](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

## 自訂網域綁定

2026-12-10 店方授權使用已購買的 oborozuki-in.net。綁定前 DNS 記錄頁顯示 0 筆記錄。實作選擇根網域供 Production、dev 子網域供 Staging。

- `scripts/cloudflare-config.mjs` 將各自的 hostname 以 `routes`、`custom_domain: true` 寫入生成的 hosted 設定，讓 Git 自動部署持續管理路由。
- 保留 Staging 既有 workers.dev 入口。Production workers.dev 及兩邊版本預覽沿用關閉設定。
- Custom Domains 由 Cloudflare 管理 DNS 與憑證。只更新 Worker 的路由配置，不新增遠端 migration 或資料寫入步驟。
- 自訂網域已經由 dev／main 各自的自動部署建立，對應版本前綴為 `237febd4`／`9775fe2b`（commit `ab539a9`）。DNS 記錄頁已實際顯示兩筆 Worker 記錄，分別指向 oborozuki-staging 與 oborozuki-production。
- 兩個 hostname 均通過正常 TLS 憑證驗證的 HTTPS 請求，首頁、health、公開店員 API 回 200，未知 API 回 404，錯誤方法回 405 並附 `Allow: GET, HEAD`。兩邊 Chromium 直接開啟 `/about` 均正常顯示頁面。
- 已透過 Cloudflare API 比對 Custom Domain → Worker → D1／R2 的對應，兩環境均通過。登入與圖片寫入回 503，託管 AUTH、安全圖片轉碼與正式排程仍依原有驗收閘門。
- 本輪為配置、API smoke 與瀏覽器導覽驗證，本機 ci:check 通過 lint、typecheck、12 項測試及 build；完整 E2E 沿用前次 4 項通過紀錄，本輪未重跑。

[Custom Domains 官方設定](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

2026-12-10 靜態評審細調提交 `c2f3a3f` 已推送 dev 並由 Workers Builds 更新測試站。線上 HTML 資源為 `index-DC30IHHw.js`／`index-BOtnA_3T.css`。瀏覽器確認新首頁公告與店員列、客人／店員榜切換、掛軸／直式繪馬與單品和紙素材均可載入。建置切換期間短暫空白，重新導覽後恢復並通過驗證。未推送 main。

同日筆觸與留白細調 `5b609ef` 已推送 dev 並完成自動部署。瀏覽器確認線上菜單 photo-brush-mask／毛筆分類／新和紙可載入，掛軸 align-items:center 與96px 72px內距、首頁照片220×260、第一名透明外底均符合本輪修訂。正式環境未更新。

2026-12-11 柔化照片邊緣與分類文字定位提交 `a1a44f8` 已推送dev並完成自動部署。線上瀏覽器確認`photo-brush-soft-mask.webp`載入、飲品／茶點文字位移(-5px,-4px)、390px畫面正確且console errors為空。未更新main。

## 2026-12-11 第一批開發與託管驗證邊界

本輪於 `codex/batch-one-admin` 完成本機功能與隔離驗收，未推送 dev／main、未部署、未執行遠端 migration。新 `0003_account_lifecycle.sql` 必須在目標環境核准、備份與套用後才可驗收對應帳號寫入；既有自動部署不會套用 migration。託管 AUTH／媒體旗標不變，T08／T10 未通過前仍回 503。

測試／正式站目前不能用來驗收新後台操作；本輪結果不代表已上線。KDF／媒體的託管樣本、CPU、記憶體、限流、R2 補償及還原驗收準備見 [第一批驗收](BATCH1_ACCEPTANCE.md#託管驗證準備仍待實際執行)。不要將本機暫時密碼或合成資料移入託管資料庫。

### 第一批合入 dev 的授權

使用者後續明確指示合入 dev，包含推送觸發既有 Staging 自動部署。此授權不包含 main／Production 發布、遠端 migration、付費變更或移除 T08／T10 閘門。上述「未推送」為本機實作完成時紀錄；本次將提交已驗收程式、需求基線與本批文件後合入 dev，部署結果需另行觀測。合併前發現上一輪文件更新誤將資料庫內容帶入 DEPLOYMENT／SECURITY／UI_DESIGN，已依原文件與本批開始時讀取的需求更新還原，保留各文件所屬補充。

## 2026-12-12 T10／T08 Staging 驗證與還原

使用者授權只在 Staging 做雲端合成資料驗證，其後另核准 Images Free binding，最多 100 次圖片請求，未核准付費。已匯出空業務資料的 Staging D1 備份並套用 0003；兩個暫時 POC 版本為 `481272fd-5136-4249-957b-e768ebefb479`、`b707d590-df2f-4084-a8f9-921105707097`。使用現有 Worker、D1、R2 與新增核准的 Images Free binding，內建 invocation logs 供 CPU 觀測。

現行 KDF 與一個並發轉碼請求出現 CPU 超限，T10／T08 維持未通過。測試後已移除八個合成 R2 物件，D1 帳號／店員／Session／媒體／稽核／限流資料均回到 0；0003 保留於 Staging。臨時密鑰、驗證變數、Images 綁定及本輪 observability 設定均撤下，最終 Worker 精確還原 `1d9530e9-3519-42e3-a020-b81fa73451e6`。複驗 health 200、一般登入／上傳 503、原密鑰呼叫診斷入口 404、Staging 綁定正確。

本輪不操作 Production、不升級帳號方案、未合併或推送 dev/main。完整數據、備份／還原細節與費用決策見 [雲端驗證](CLOUD_VALIDATION_2026-12-12.md)。Workers Paid 為帳號層級，若考慮採用需另確認同帳號其他 Worker 的影響，不能以本輪僅測 Staging 為由自行升級。

### 後續單一 Worker／Free 優化驗證

只在 Staging 暫時部署 `6877371a-e545-453b-81d4-760a1cadb375`，執行同強度 WASM 與瀏覽器預壓縮圖片 POC，未跑遠端 migration、未開新資源或付費方案。53 個合成請求包含 20 次圖片相關請求。WASM 與較重圖片流程仍超 Free CPU，T10／T08 不解除。

已清空本輪 D1 合成帳號／Session／媒體／稽核與一個 R2 物件。依「一般關閘版本 → 刪短期 secret → rollback」還原 `1d9530e9-3519-42e3-a020-b81fa73451e6`；DB/R2/Assets 三個 bindings 與原值相符，Images、驗證變數及 observability 已撤下。一般登入／上傳 503、診斷 404、health 200 已實測。Production 與 dev/main 不變。[本輪完整證據](FREE_OPTIMIZATION_2026-12-12.md)
# 2026-12-12 最新 Staging 手動部署

依使用者「先部署、暫緩追加驗收」指示，普通 Staging 已部署目前工作樹版本 `2a688096-f607-4916-8d5b-80e3afcb0276`，包含第一批既有功能、Canvas／結構檢查及改密碼 D1 RPC 3→2 修正。D1 migration 已有三批，沒有新增套用；短效診斷能力與合成資料已清理。一般登入／圖片仍關閉，不代表 T10／T08 已驗收；正式 KDF 參數待核准。未 push dev/main 或操作 Production，後續 Git 自動部署可能覆蓋手動版本。[交付與部署證據](STAGING_BATCH1_FOLLOWUP_2026-12-12.md)

## 第三批營業日期／出勤 Staging 發布（2026-12-14）

使用者本輪核准，功能 commit `bba3150` 已提交／推送 dev 並由既有 Workers Builds 自動部署，功能版本 `2f65681d-ef82-4e9d-9045-d6abe90b5e7c`、100%。Staging D1 先匯出並驗讀備份，再套用 0005／0006，原帳號／店員／餐飲四項與圖片引用保留。兩場最小合成抽查、取消歷史及精確清理完成；既有資料逐列與餐飲圖片 bytes 比對一致。沒有重設帳密或操作 main／Production，CPU／完整託管復原未宣稱通過。詳細備份、回復方式與抽查證據見 [第三批發布紀錄](BATCH3_STAGING_RELEASE_2026-12-14.md)。後續本輪文件同步仍依原 dev pipeline 自動部署相同功能；不含遠端 migration hook。
