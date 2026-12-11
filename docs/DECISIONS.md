# 專案決策紀錄

日期 2026-12-09。SRS、AGENTS 與 Roadmap 為開發依據。

## 2026-12-11 第一批本機實作與驗收

- 依 AUTH-01～06、STF-01～04、ADM-01 補齊管理操作頁、桌面／手機導覽及本人整合。沿用現有依賴、單一 package／Worker、後端授權及 KDF 強度；四項後續管理功能維持開發中且停用。
- `0003_account_lifecycle.sql` 新增不可換綁及重新啟用須重設憑證的 DB 不變量。API 重新啟用使用 `PATCH /admin/users/:id` 同時提供 `active: true`、`password`，狀態／憑證／撤銷／稽核同批提交。既有資料升級保留 ID 與雜湊。
- 新密碼共用驗證採 8–32 個可列印 ASCII 字元，英文與數字至少各一個，可含 ASCII 符號與空格，不 trim。這是 AUTH-05 的本批字元集合實作說明，未擴充為任意 Unicode 密碼政策；登入/currentPassword 仍相容原 1–256 字憑證。
- E2E／CLI 使用新的獨立本機狀態目錄與合成資料。完整結果、公開資料接線及剩餘託管閘門見 [第一批驗收](BATCH1_ACCEPTANCE.md)。本輪未推送、部署、遠端 migration 或開通付費資源。

## 2026-12-11 五批開發與第一批後台導覽定案

- [C] 使用者核准五批順序，依序為登入／共用後台／帳號／店員／本人資料、菜單、營業規劃與出勤回覆、POS／消費紀錄／正式消費榜、薪資。執行範圍與原技術階段的對照見 [Roadmap](ROADMAP.md#已核准的五批開發順序)。
- [C] 第一批包含後台共用導覽。桌面側邊欄、手機收合選單列出六大管理項目，第一批開放帳號與店員管理，其餘四項標示「開發中」並停用入口。後續批次使用同一框架。已新增 ADM-01，並同步 UI_DESIGN、第一批任務與導覽驗收案例。
- 第一批開發交接入口沿用 [既有任務](ROADMAP.md#第一批開發任務登入帳號與店員管理)，由「程式開發系統架構與部署」對話接續。

## 2026-12-11 第一批帳號政策定案與交接

- [C] 使用者核准第一批登入、帳號管理、店員管理與本人專區的開發交接，交由「程式開發系統架構與部署」對話接續。任務與驗收入口見 [Roadmap](ROADMAP.md#第一批開發任務登入帳號與店員管理)。
- [C] 帳號沿用大小寫不敏感的 3–64 字英數及 `_`、`.`、`-`。密碼改為 8–32 字；經追問確認，英文、數字與符號均允許，英文與數字至少各一個。管理者設定暫時密碼後私訊交付本人，登入強制修改。
- [C] 復職沿用原店員及帳號，由管理者重新啟用並重設暫時密碼，舊 Session 持續失效。帳號維持原本人綁定，不換綁其他人。以上同步為 AUTH-05／06，取代下方恢復開發紀錄的待確認事項。
- 本批沿用既有 KDF、限流、同源防護、Session 撤銷與 T08／T10 雲端驗收要求。規劃交接的交付範圍為文件，業務程式由開發對話執行。

## 2026-12-11 恢復登入與後台業務開發

- [C] 使用者同意開始開發登入、後台管理頁面及相關業務邏輯，取代先前暫停安排。本規劃對話維持需求分析與文件維護的分工。
- [P] 第一批補齊既有 AUTH、帳號管理、店員管理、本人資料流程及後台操作頁。既有多角色、固定 24 小時 Session、首次改密碼、管理者重設、離職停用、自助欄位權限依 SRS 執行。
- [待確認] 帳號格式與密碼政策、初始／重設密碼交付方式、復職與帳號換綁政策。現有本機帳號為大小寫不敏感的 3–64 位英數及 `_`、`.`、`-`，新密碼長度為 15–256；正式政策仍待核准。復職是否沿用原帳號、是否強制重設與重新啟用，以及換綁限制需明確。
- T10 託管 KDF／限流及 T08 圖片安全轉碼仍待驗收，影響雲端啟用。T02 與 PAY 未決規則不阻擋第一批登入、帳號與店員管理。正式部署、遠端 migration 及付費資源依既有核准規則辦理。

## 2026-12-11 老闆視覺評審與店員頁待改善

- [C] 使用者回報老闆已確認現有色調與視覺元素符合期待，雙方同意以此為主軸繼續其他工作。
- [待改善] 老闆擔心店員增加後，繪馬數量過多會影響美觀與頁面呈現。店員頁的名單／選人方式保留待改善，替代方案尚未定案。過往繪馬與卷軸的確認保留為設計沿革，後續以本次評審狀態為準。
- 目前可沿用視覺主軸推進其他公開前台靜態設計，店員頁改善不阻擋其他頁面。後台與業務邏輯恢復時點待後續指示，現階段沿用既有暫停安排。相關需求為 PUB-03、STF-01～03，T09 正式素材與文案仍待提供。

## 2026-12-10 指名業績與前台設計優先順序

- [C] 販售項目包含餐飲與指名服務，僅指名服務計入店員個人業績。客人指名 A、B、C 等多位店員時，各依自己的指名時數計算，即使同時服務也各自計算。已同步 MENU-04、POS-06 與 T02。指名計價、時數單位／取整、未歸屬處理及明細保存／合併方式仍待確認。
- [C] 目前先完成大部分公開前台的 UI／UX 靜態呈現，整理供老闆定案的設計。後台管理頁面與業務邏輯工作暫停。設計範圍與協作入口見 [UI Design](UI_DESIGN.md) 及 [Roadmap](ROADMAP.md)。

## T11 技術基線與 Cloudflare 配置待核准

本機採單一 npm package、單一 Worker、React SPA 與同源 Hono API。實測使用 macOS arm64、Node.js 22.14.0、npm 11.19.1。候選技術的實裝版本如下，完整版本由 lockfile 固定。

| 類別 | 實測版本 |
|---|---|
| 前端 | React 19.3.1、React Router 7.18.7、Vite 8.4.2、React Plugin 6.3.1 |
| Worker | Hono 4.13.24、Cloudflare Vite Plugin 1.72.1、Wrangler 4.172.1 |
| 檢查及測試 | TypeScript 5.9.3、ESLint 10.16.0、Vitest 4.1.12、Cloudflare Vitest Plugin 1.11.1、Playwright 1.65.2 |
| KDF POC | `@noble/hashes` 2.5.0 與 workerd Web Crypto |

Cloudflare Vite Plugin 2.x 改讀 `cloudflare.config.ts`。本機採用 1.x，以 `wrangler.jsonc` 供 Vite、Wrangler 型別生成及 Vitest 共用。正式基線建議先核准這組已驗證版本，再評估是否遷移。TanStack Query、Tailwind CSS、shadcn/ui、Zod、Drizzle 依後續功能需求評估。[Cloudflare Vite Plugin 版本配置說明](https://developers.cloudflare.com/workers/vite-plugin/v2-beta/)

實測內建 SPA fallback 搭配 API 路徑優先設定時，缺失的 JavaScript 請求會取得 HTML 200。改由 Worker 只對頁面導覽提供 SPA fallback，保留 JSON API 404 及缺失資源 404。已存在的靜態檔仍先由 Cloudflare 提供。直接開啟前端子頁會消耗一次 Worker 請求。[Cloudflare SPA 路由](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)

帳號、方案、網域、DNS、Staging 與 Production 各自的 D1/R2 資源尚待店方確認。Workers Free 為每日 100,000 次 Worker 請求、每次 10 ms CPU。D1 免費方案每日 500 萬列讀取、10 萬列寫入與帳號合計 5 GB 儲存。R2 Standard 每月含 10 GB-month、100 萬次 Class A、1,000 萬次 Class B，超額可計費。正式環境需依帳號共用用量與實際流量驗證。[Workers 價格](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 價格](https://developers.cloudflare.com/d1/platform/pricing/) · [R2 價格](https://developers.cloudflare.com/r2/pricing/)

## T10 密碼雜湊本機可執行，免費方案可行性待確認

`npm run test:kdf` 在本機 workerd 驗證 Argon2id v0x13（19 MiB、2 次迭代、1 路並行、16-byte 隨機 salt、32-byte 雜湊），涵蓋正確與錯誤密碼、獨立 salt 及重設後舊密碼失效。原生 PBKDF2-HMAC-SHA256 使用 600,000 次迭代，比對已知輸出。POC 使用合成測試字串，部署產物未包含測試程式。[OWASP 密碼儲存指引](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

| 操作 | 本機經過時間（兩次執行，各一次樣本） |
|---|---:|
| Argon2id 建立 | 87–88 ms |
| Argon2id 驗證 | 72–77 ms |
| Argon2id 重設雜湊 | 71–75 ms |
| 原生 PBKDF2 推導 | 42–46 ms |

本機經過時間只能初估。Cloudflare 託管環境的 PBKDF2 迭代限制也可能與本機不同。建議維持 OWASP 強度，先比較可在 Workers 執行的 Argon2id WASM 實作。取得 T11 資源與部署許可後，再用隔離 Staging 驗證參數上限、完整帳號流程 CPU 與記憶體用量。若免費方案仍無法容納，提請店方決定預算或暫緩啟用登入。[Workers 計時說明](https://developers.cloudflare.com/workers/runtime-apis/performance/) · [workerd PBKDF2 迭代限制討論](https://github.com/cloudflare/workerd/issues/1346)

## 驗收與後續

- 暫存目錄的離線 `npm ci`、ESLint、前端／Worker／工具 TypeScript 檢查及前後端建置皆通過。
- Vitest 1 項單元測試及 5 項本機 workerd 整合測試通過，包含健康路由、D1 fixture migration 重放、R2 寫入與讀回、2 項 KDF 測試。
- 建置後的 Chromium E2E 共 4 項通過，涵蓋頁面導覽、深連結重新整理、320 px 版面、API JSON 404 與資源 404。
- Vite 開發模式 smoke 通過，包含健康檢查 200、Chromium 直接開啟 `/about` 得到 200 並渲染頁面、未知 API 導覽得到 JSON 404。
- Staging、Production、雲端 KDF CPU 與環境隔離測試尚未執行。本階段限本機，未建立遠端資源或執行遠端 migration。
- 下一階段先確認 T07 的角色矩陣及欄位權限，並平行推進 T10 驗證規劃。AUTH 上線前需完成 T10。T02 阻擋 POS 業績 schema 與正式 POS，T01–T04 阻擋 PAY 正式結算與發放。

## 階段 2 開發前設計審查

- 已重跑本機驗收。T10 仍阻擋正式登入，本輪 KDF 經過時間及雲端驗證計畫另列，階段 1 數據保留。
- 待核准項目包含 T07 角色與自助欄位、AUTH-03 固定 Session 與管理者交接策略、T08 圖片限制及清除策略，以及 T11 技術選型、帳號與預算。建議階段 2 維持單一 Worker，圖片以 D1 授權與私有 R2 管理。
- 本次以設計審查為限，未新增 SQL migration、業務程式、套件或遠端資源。完整重測、候選方案與決策表見[階段 2 審查](STAGE2_REVIEW.md)。

## 階段 2 核准事項

- [C] STAFF、POS_OPERATOR、ADMIN 角色可疊加。ADMIN 自助需要 STAFF 及本人綁定。本人只可編輯頭像、相簿、介紹、關鍵詞、服務與 RP 程度。角色名稱、暱稱、職位、排序、公開及在職狀態屬 ADMIN。固定職位的展示順序仍待確認。
- [C] 每次登入固定 24 小時，多裝置獨立。登出只撤銷當前 Session。改密碼、重設、停用撤銷全部，初始／重設密碼須先更換。權限下次請求生效。首位 ADMIN 與緊急復原使用受控 CLI，保留稽核。普通操作須防止最後一位有效 ADMIN 失權，緊急停用及離職優先立即停用。
- [C] 已知路徑不支援的方法回 405 與 Allow，未知路徑回 404。
- [C] 圖片接受 JPEG、PNG、WebP，輸出 WebP Quality 85，原始上限 20 MB、24 MP、8192 px，輸出上限 2 MB。頭像、相簿與商品長邊分別 1600、2048、1200 px，相簿最多五張。原檔不留，移除非必要 metadata，替換／刪除的圖片停止供應後保留七天再永久清除。
- [C] 登入限流為帳號 15 分鐘內 5 次失敗、IP 15 分鐘內 30 次嘗試，限制 15 分鐘。統一登入失敗訊息，無永久鎖定。各環境資源隔離，正式資源以店方持有為方向。
- [待雲端驗證] KDF 實作及安全餘裕、圖片安全解碼與重新編碼、實際資源隔離及免費額度。帳號與權限仍待確認。只有人工核准後才可取得雲端資源或升級方案。

## 公開首頁視覺方向

2026-12-09 店方選定方案 1「月庭迎客」作為公開首頁與公開網站的視覺基礎。保留夜庭 Banner、緊接其下的營業與地址，以及和紙室內的簡介與公告。PUB-01、PUB-03 與 SCH-03 的首輪候選規格已整理，待後續驗證並逐步延伸到其他公開頁面。正式素材、標語、地址與公告沿用 T09 追蹤。技術選型及 Cloudflare 配置沿用 T11 核准流程。[公開網站 Design System](design/PUBLIC_DESIGN_SYSTEM.md)

已完成公開內頁首輪視覺提案 [P]，涵蓋 PUB-02、STF、MENU 與 RANK，供店方確認跨頁一致性與手機資訊層級。職位排序、商品下架呈現與榜單邊界依原有待確認事項追蹤。[公開內頁延伸](design/PUBLIC_DESIGN_SYSTEM.md#公開內頁延伸-p)

2026-12-10 店方調整「關於本院」視覺稿，本院故事、入店須知、服務流程改為單欄直排，移除頁內 RP 程度段落與捷徑。PUB-02 [C] 目前仍列有輕／中／重 RP 說明。建議正式實作前同步將該項自 PUB-02 移除，店員個人 RP 標籤仍依 STF-02、STF-04 辦理。

同日調整「店員介紹」為同頁個人資料與職位分組名單。右欄候選採繪馬選人，手機改用可展開的名單。固定職位展示順序沿用 T07 追蹤。

同日加入手機和紙捲軸試作 [P]。按下「選擇店員」後展開依職位分組的名單，選定後收卷並更新個人區。原型使用三位示意角色，以獨立本機預覽驗證 STF-01～03 的選人動線。[互動原型](design/prototypes/staff-scroll/index.html)

店方暫定桌面稿的個人區與右側分組名單。手機保留職位分組和名牌排法，收合控制改為印有「選擇店員」的橫放卷身，開合以可見的下卷移動和厚度變化呈現。[手機卷軸修訂驗收](design/prototypes/staff-scroll/design-qa.md)

2026-12-10 店方確認新版手機卷軸可作為後續開發方向，桌面沿用暫定稿。確認範圍為橫放卷身、展卷與收卷、職位分組名單及選人後更新同頁個人區。動畫時長可隨實機驗收微調，固定職位展示順序仍由 T07 追蹤。[手機卷軸互動原型](design/prototypes/staff-scroll/index.html)

### 階段 2 本機驗收

- 兩批 migration 已套用到 Repository 的本機 D1，並在隔離資料庫確認重放無待套用項目。受控 CLI 的首次 bootstrap、重複拒絕、緊急停用、復原及稽核均通過。
- Lint、TypeScript、build、Vitest 12 項及 Playwright 建置後 smoke 4 項通過。Vitest 驗證本機角色變更、撤銷、離職、限流、圖片轉碼、R2 授權、相簿並發、到期清理及重試操作。
- 另在全新隔離 D1 以 Chromium 驗證首次改密碼、ADMIN 建立店員帳號、本人更新介紹與上傳形象照，以及匿名訪客可見更新後的介紹與可解碼圖片。
- KDF 獨立重測 2 項通過。Argon2id 建立／驗證／重產雜湊分別 86／75／71 ms，PBKDF2 600,000 次迭代為 45 ms。仍是本機經過時間。
- 正式登入及圖片上傳未啟用。計價與替代方案須等同強度 KDF、安全轉碼及完整流程有實際 Workers 數據後提案。未建立任何雲端資源，未做遠端 migration、部署或升級。

## Cloudflare 環境建置準備

- 2026-12-10 核對部署架構，保留 Local 與兩套託管環境的獨立 D1／R2，並成功以合成 ID 執行兩份 Wrangler deploy dry-run。正式配置預設無網域路由及公開預覽，待確認上線入口。
- 店方已完成 Cloudflare 授權，兩套 Worker、D1、R2 已建立，兩批 schema 已分別套用。測試站已通過 HTTP smoke，正式部署維持無公開路由。託管 AUTH 及媒體上傳仍依 T08／T10 驗證。實際版本與剩餘閘門見[部署文件](DEPLOYMENT.md)。

## Git 分支與自動部署

- [C] 2026-12-10 店方指定 dev 作為測試分支、main 作為正式分支，兩者均啟用自動部署，取代先前 develop 候選名稱及逐次手動正式部署建議。
- 採 Cloudflare Workers Builds，各 Worker 僅監聽對應分支。先依 lockfile 安裝，再通過 lint、typecheck、Vitest 及 build 才部署。其他分支不建立預覽環境。
- 部署沿用各環境既有 D1／R2。新遠端 migration 另依目標核准，不由每次 push 自動套用。T08／T10 未驗證項目維持待驗證。設定及首輪驗收見[部署文件](DEPLOYMENT.md)。
- 2026-12-10 店方完成 GitHub App 儲存庫授權，並手動連接兩環境及建立分開的建置 Token。實際分別推送 dev、main，兩邊均完成雲端檢查與自動部署，且只更新對應 Worker。已重查 D1／R2 綁定與預覽關閉狀態，Staging 公開 API 及瀏覽器深連結驗證通過。Production HTTP 驗證仍受公開入口核准限制，建置 Token 預設權限較廣，最小權限調整待處理。

## 自訂網域入口

- [C] 2026-12-10 店方授權使用帳號已購買的 oborozuki-in.net 綁定測試與正式環境。
- 本輪實作選擇 Production 使用 oborozuki-in.net，Staging 使用 dev.oborozuki-in.net。生成的 Wrangler 設定以 Custom Domains 宣告路由，讓後續 Git 部署持續管理。
- TLS、HTTP 與環境綁定驗收進度見[部署文件](DEPLOYMENT.md)，T08／T10 未驗證功能仍保留閘門。
- 兩環境 Custom Domains 自動部署已通過，DNS Worker 記錄及 HTTPS/API/瀏覽器深連結均已實測，Cloudflare API 已比對各自 Worker 與 D1／R2。正式入口已可公開存取，登入與圖片上傳仍回 503，待原安全閘門通過。

## 公開前台靜態細調 · 2026-12-10

店方要求先形成一版給老闆評審，採靜態資料。沿用月庭迎客，調整首頁獨立公告與店員橫列、補充 About 示意文字、掛軸與直式繪馬、每道菜和紙襯底及前三名醒目的雙榜。新增店員熱門榜是確認的展示需求，人氣計算／期間／同分／隱藏／公開欄位仍待確認，不新增後端公式。[設計紀錄](design/refinement-2026-12-10/README.md)
