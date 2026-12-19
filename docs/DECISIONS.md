# 專案決策紀錄

## 2026-12-19 Production 決策與本機落地

[C] Production 接受 PBKDF2-HMAC-SHA256 5,000；Safari 增加本機編碼器 fallback；show8301 綁定「真的很爆開」／同暱稱、在職副店長、不公開，三角色完整權限，首次強制改密碼。暫時密碼未產生。取消新增備份功能及自動備份排程，保留圖片七日清理；D1 內建復原不變。

[C] 現有 Staging 功能及 CPU 餘裕由使用者人工確認完成，無固定矩陣要求、不補造數字；帳號／網域管理權不需移轉。最新 UI 已在 dev 10de61c。

已完成本機程式、CI／定向 E2E，遠端設定與初始化尚未執行。實作及限制見 [交付](PRODUCTION_READINESS_2026-12-19.md)；下方較早的「正式 KDF 未選／備份候選／未完成人工驗收」不再代表本輪已確認狀態。


2026-12-18 發布更新：使用者已核准本輪 dev／Staging 發布；功能 `fb668d8`、D1 備份驗讀／0011 升級、圖片開關與店員榜／排序抽查及合成產物清理完成，既有資料保留。[入口與發布紀錄](BATCH6_STAGING_RELEASE_2026-12-18.md)。尚待 Staging 人工驗收，雲端 CPU 未驗證，Production 不變；下方「僅本機／尚未授權發布」為本輪發布前紀錄。

## 2026-12-18 薪資人工驗收與後續需求

- [C] 使用者回報 Staging 人工驗收沒有問題，第五批薪資記為人工通過；不推定雲端 CPU 或其他既有未驗證項目通過。
- [C] 新增菜單品項圖片開關需求；接續規劃店員熱門榜，以每月個人服務成交金額排名。
- [C] 使用者全部採用圖片逐品項公開顯示開關，以及榜單期間／狀態／公開資格／並列／金額展示建議，依 SRS MENU-07、RANK-04。新增 RANK-05：兩個公開榜單皆不提供重新讀取按鈕。店員榜不公開成交金額（公開 API 亦排除），客人榜金額展示不變。
- [C] 整理菜單圖片開關與店員熱門榜同批本機開發交接；不新增推送、部署或遠端 migration 授權。本輪僅維護規格與交接指令，不修改程式。


## 2026-12-16 第五批本機進度

[C] 使用者核准第五批本機開發及兩項補充：舊職位代碼不改，MANAGER／FRONT_DESK／SERVER 分別顯示現場經理／櫃檯接待／服務人員；新增 OWNER／DEPUTY 選項不自動派任、不增刪角色。薪資權限由在職且綁定本人、具 STAFF 的 OWNER／DEPUTY／MANAGER 取得，不等於 ADMIN。所有無店員歸屬的一般商品收入列公共盈利，指名／個人服務列個人盈利。[實作與驗證](BATCH5_PAYROLL_2026-12-16.md)。本機實作為維持正式來源快照，已結算場次停止新增訂單；此為本輪一致性保護設計，非額外擴張為新業務功能。作廢仍可由 ADMIN 操作並建立原人員差額，後場抵扣不改原發放。


日期 2026-12-09。SRS、AGENTS 與 Roadmap 為開發依據。

日期 2026-12-09。SRS、AGENTS 與 Roadmap 為開發依據。

## 2026-12-12 Staging 5,000次 PBKDF2 與圖片開放試用

- [C] 使用者指定密碼參數先用5,000次，以不改Free且正常操作為優先，並要求圖片先在Staging開放觀察。延續前文測試站操作目標，範圍為Staging，未核准Production參數或啟用；不再要求對相同Staging試用重複取得安全強度調整許可。
- [C] 開放一般瀏覽器登入與既有圖片流程，部署／設定及受控建立驗收帳號由開發對話執行，保留帳號與人工上傳供使用者操作；自動測試資料另行精確清理。一般使用者不需診斷密鑰。圖片規格、後端驗權與一致性、Free與既有資源沿用，ImageKit仍暫停。
- [範圍／風險] 較低工作因子降低離線猜測成本；本次是測試站先行試用，不宣稱安全強度等同、Free效能保證或T08／T10完整通過。既有大圖CPU超標與Safari不支援證據保留。異常回報與獨立關閉能力納入交付，不自行再降參數／付費／更換架構。
- [待執行] 現行參數白名單尚無5,000，普通gate仍關閉；本次只更新規格與ROADMAP，程式、驗收帳號及實際部署待開發對話完成。完整任務見[ROADMAP](ROADMAP.md)。

## 2026-12-12 Roadmap 整理與鹿苑對照核對

- [規劃整理] 依使用者更新的 AGENTS、ROADMAP.v2 與鹿苑對照，將 ROADMAP.md 整理為唯一開發入口，維持已核准五批順序，移除重複初始化指令與並行階段待辦。原始提案／對照及歷次驗收報告保留，既有任務錨點不變。
- [現況同步] 最新 AUTH 查詢優化已實作，本機與部分 Staging 證據依 [補缺報告](STAGING_BATCH1_FOLLOWUP_2026-12-12.md)；下一個小任務先本機定位文字重整 timeout，不重做已完成查詢優化、不自動恢復整套雲端測試。圖片沿最新執行安排獨立暫停補驗。
- [候選／未決] 精簡公開名單並按需取詳情可作後續相容設計；目前公開列表已含 photoIds 等欄位，不能直接刪改 API。寫入核對與安全重試已有實作，優先重用。使用者描述鹿苑用 ImageKit，對照記部分圖片存 D1 BLOB，未核對原始碼及用途／版本差異，不據此更換朧月館架構。
- [不變] 工程 CPU 餘裕與採樣數是建議，正式 KDF 參數／安全取捨待決，ImageKit 暫停；未新增付費服務、業務規則、程式修改或部署授權。本輪只維護文件。

## 2026-12-12 Canvas／低迭代 PBKDF2 接續實測結果

- [已實作] 按最新確認政策完成 Canvas 95／91／87、0.8 縮尺寸最多十組、4096 px／1.5 MiB、按儲存上傳；Worker 只驗 WebP 結構，移除 Images 依賴。失敗 intent 同 key 重試、成功回應遺失重播、撤下不復活均有回歸。
- [已測] 本機 ci:check 49 tests／lint／typecheck／build、10 E2E、KDF 10 tests、舊候選及四個 PBKDF2 候選 CLI 各 9 斷言通過。Chromium 八種合成圖可用，原生 Safari 七種案例無 Canvas WebP encoder，安全停止；實體手機與自然照片人工品質未驗收。
- [雲端部分通過／閘門未通過] Staging 552 個請求符合預期、未觀測 1102，但 10k 完整改密碼兩批各 20 筆 p95 均 11 ms、max 18／12 ms；大圖 R2 發布 40 筆 p95 17／max 20 ms。100k／50k／25k 更無完整餘裕；不推薦任一作正式參數。
- [仍待人工] 全部 PBKDF2 比較點低於 OWASP SHA256 600k 建議，正式工作因子與離線風險接受未定，不能寫成同強度。舊 Argon 格式保留；真實重設／移轉、雙 reader 回滾及混合成本風險另核准。本輪不自動再降迭代或縮小已核准圖片政策。
- [已還原] 既有 Staging 精確還原原 version，D1 合成資料歸零、46 個 R2 測試物件清理、secret／vars 撤下、一般登入上傳 503／診斷 404。無 Production、遠端 migration、新服務或付費；ImageKit 暫停。下一步建議 profile 完整改密碼與圖片發布，保留授權、原子一致性及 gate。[完整證據與未完成項](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)

## 2026-12-12 Canvas 圖片與結構檢查定案

- [C] 使用者確認形象照、相簿及商品圖統一長邊最高 4096 px。Canvas 品質 95%、91%、87%，87% 仍超限則縮小尺寸，成品 ≤1.5 MiB（1,572,864 bytes），按儲存／發布才上傳。取代舊用途尺寸、Q85 與 2 MB 限制，本機來源 20 MB／24 MP／8192 px 限制沿用。
- [C] 後端改做上傳 WebP 的結構／尺寸／實際大小／動畫／metadata 檢查，取消完整解碼與重新編碼，使用者接受相關取捨。授權、五張相簿、R2／D1 發布與撤下／清理規則沿用。ImageKit 保持暫停。
- [C] 密碼繼續評估伺服器低迭代 PBKDF2，正式迭代數、風險與啟用待實測決策。本批聚焦既有帳密模式。
- 已同步 SRS、MEDIA、SECURITY、API、ARCHITECTURE 與 ROADMAP 的修改方向及驗收。這是規格與測試任務定案，測試結果由開發對話接續取得。

## 2026-12-12 暫停 ImageKit，重新評估瀏覽器處理

- [C] 使用者要求暫時不使用 ImageKit，重新檢視 T08 與 T10。ImageKit 註冊、雙環境設定及整合測試暫停，先前方向保留為歷史紀錄。
- [P] 圖片候選流程為選圖後以 Canvas 產生 WebP，長邊最多 4096 px，品質依 0.95／0.91／0.87 嘗試，目標 ≤1.5 MiB（1,572,864 bytes），按儲存／發布後才上傳。此為可行性討論，尚未取代既有各用途尺寸／Q85／2 MB 的核准政策。Q87 後仍超限時縮尺寸或拒絕、4096 是否套用所有用途，均待確認。
- [待決策] 若主要為減少 Worker CPU，需評估將後端解碼／重新編碼改成有界 bytes、WebP 結構／尺寸／metadata 檢查及既有授權／安全供檔。此調整會失去完整解碼／重編碼的保證，不能把瀏覽器輸出當成可信證據。完整上傳原已達 26 ms，調整後仍需實測。
- [P] 密碼重運算可研究客戶端協助，但固定 client hash 若直接儲存比對會成為可重放憑證。安全協定與伺服器驗證、限流、重設及舊憑證相容需共同設計。低迭代 PBKDF2 及客戶端協助方案仍屬候選，正式 T10 選型未定。
- 本輪維持規劃與文件工作，未修改業務程式、建立服務或執行部署。

## 2026-12-12 選定 ImageKit 與低迭代 PBKDF2 測試

- [C] 使用者選擇圖片先使用 ImageKit Free，登入保留現有帳號密碼模式，接續評估降低迭代次數的 PBKDF2。此授權取代先前限於單一 Worker 內轉碼、密碼強度一律不降低的評估限制；業務 Worker、D1、R2 及 Free Plan 基線沿用。
- [C] 本次交付為供「程式開發系統架構與部署」對話執行的修改方向及驗收條件。具體 PBKDF2 迭代數與正式啟用尚未核准。ImageKit 與 PBKDF2 可在測試版本實作，沿用已授權 Staging 合成驗證的安全邊界。
- [P] ImageKit 處理後成品回存私有 R2，外部中間產物暫存／清理保證須實測確認。PBKDF2 使用標準 Web Crypto HMAC-SHA256、16-byte 隨機 salt、32-byte 輸出與版本化格式，候選參數及效能餘裕由開發測試提出，正式風險接受待結果。
- 已同步 SRS、SECURITY、MEDIA、ARCHITECTURE；任務、樣本、失敗處理及啟用判準見 [接續測試](ROADMAP.md#t08t10-接續測試任務canvas-結構驗證與低迭代-pbkdf2)。先前報告保留為歷史實測證據。

## 2026-12-12 T08／T10 免費方案替代方向評估

- [C] 使用者要求維持 Free Plan，提出修改 T08／T10 規則以解決實際 CPU 限制。具體 KDF 參數、圖片供應商及相關架構變更尚未定案。
- 現況依 [最新 Free 優化報告](FREE_OPTIMIZATION_2026-12-12.md)，WASM Argon2id CPU 71–158 ms、高熵圖片 25–53 ms、完整上傳 26 ms。現有同強度密碼及 Images Free 完整路徑均未符合 10 ms 預算。
- [P] T10 比較託管免費認證服務與降低工作因子的標準 PBKDF2。降低工作因子需明列與現行基準的安全差異、完整登入／改密碼成本與離線猜測風險，取得決策後才調整正式政策。單次 SHA-256 加鹽的計算速度過快，評估建議採具工作因子的密碼雜湊。參考 [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)。
- [P] 外部認證候選 Supabase Auth，Free 列 50,000 MAU、最多兩個活躍專案，閒置一週可能暫停。帳密以 email／phone 為識別，須評估現有 username、管理者建帳／重設、強制改密碼、24 小時 Session 及撤銷流程的整合。來源為 [方案](https://supabase.com/pricing)、[帳密介面](https://supabase.com/docs/guides/auth/passwords)、[密碼儲存](https://supabase.com/docs/guides/auth/password-security)。
- [P] T08 候選 ImageKit Free（20 GB／月流量、3 GB 儲存、單圖上傳 25 MB）與 Cloudinary Free（25 共用 credits、單圖 10 MB）。前者可優先驗證現有 20 MB 來源限制；後者須評估瀏覽器預壓縮或來源限額調整。來源為 [ImageKit 方案](https://imagekit.io/plans/)、[Cloudinary 方案](https://cloudinary.com/pricing)、[credits 定義](https://cloudinary.com/documentation/developer_onboarding_faq_credits)、[上傳上限](https://cloudinary.com/pricing/compare-plans)。資料查核日為 2026-12-12。
- [待決策] 是否接受外部免費認證、圖片採哪個供應商，以及原檔暫存／刪除、公開／隱藏及 CDN 撤下流程。可評估第三方轉碼後以串流回存既有私有 R2，需實測完整授權及發布路徑 CPU。保留尺寸、輸出上限、metadata 與本人授權等需求逐項確認相容性，不能以供應商存在免費方案視同驗收通過。
- 本次為文件評估，尚未變更 SRS 的正式密碼與媒體政策，未新增外部帳號／服務、未修改業務程式或部署。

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

## 2026-12-12 T10／T08 實際雲端驗證

- [C] 使用者核准只在 Staging 以合成資料驗證，Production 不動；其後明確核准 Staging Images Free binding、最多 100 次圖片請求，不開通 Paid 或 Images 儲存。
- [已執行] Staging D1 備份、0003 migration、受控短期 POC、真實 HTTPS／D1／R2／Images 流程及 CPU 觀測。測後合成資料清空、臨時密鑰及 Images 撤下、Worker 還原原版本，Production 與帳號方案未修改。
- [未通過] 現行 Argon2id 續測 24 次有 20 次 CPU 超限，原生 PBKDF2-SHA256 600,000 次不受託管 runtime 接受；三個並發圖片轉碼有一個 CPU 超限。不得降低 KDF 強度，T10／T08 維持阻擋，峰值記憶體與完整清理驗收仍待證據。
- [P／待人工決策] 保持 Free 評估同強度 WASM／呼叫端優化，或核准帳號層級 Workers Paid（US$5／月起）後重測。Paid 不是已核准決策，也不代表直接通過上線。數據、影響及價格來源見 [雲端報告](CLOUD_VALIDATION_2026-12-12.md)。

## 2026-12-12 後續決策：先優化單一 Worker／Free

- [C] 使用者選擇單一 Worker／Free，同強度更有效率 KDF、瀏覽器先壓縮及後端安全驗證，只在 Staging 測。不得操作 Production、付費升級或另開新服務。前節的「選擇是否先做 Free 評估」已有答案，付費依然未核准。
- [已實作／已測] WASM POC 維持 Argon2id v19／19456 KiB／t2／p1，不改憑證格式；瀏覽器無法產出合規 WebP 時拒絕，移除回傳原圖的 fallback，顯示可信圖片錯誤；後端依然安全解碼／重編碼，減少 Blob 及單一 chunk 的複製。
- [未通過] Staging WASM 24／24 完成但 CPU 71–158 ms，圖片高熵樣本 25–53 ms、完整上傳 26 ms，均不能依 HTTP 成功認定符合 Free。T10／T08 不解除，WASM 不替換一般 AUTH 路徑，不縮減圖片政策或 KDF 強度。
- [已還原] 本輪 53 個請求／20 次圖片相關請求，合成 D1／R2 已清理，臨時密鑰、Images、驗證變數及 observability 撤下，還原原 Staging 版本；未推送 dev/main。[優化報告與後續待決](FREE_OPTIMIZATION_2026-12-12.md)
# 2026-12-12 第一批補缺後先部署

使用者後續指示暫緩擴充驗收、先部署新增功能；已部署普通 Staging 目前工作樹 build，未操作正式環境。AUTH 改密碼重用專用 Session 查詢中的憑證，D1 RPC 3→2，安全及原子更新保留。這不是正式 PBKDF2 10k 或風險接受決策；AUTH／圖片普通寫入 gate 仍在。第二批 CPU、完整 Staging 網頁及 T08 補缺保留待驗；ImageKit 暫停。[本輪紀錄](STAGING_BATCH1_FOLLOWUP_2026-12-12.md)

## 2026-12-12 Staging 人工試用執行結果

依最新使用者決策採 Staging PBKDF2 5,000 次、一般瀏覽器後台與圖片寫入獨立開關；Production 未變，沒有付費／服務／migration。ci:check 57 tests 與最小實際操作通過，保留首次須改密碼的兩個合成驗收帳號，自動測試產物已清理；CPU／完整 T08／T10 及自然清理未宣稱通過。部署版本、風險、憑證交付方式與回復見[試用交付](STAGING_TRIAL_2026-12-12.md)。

## 2026-12-14 第三批場次政策與本機實作

[C] 使用者確認同營業日可多場、禁止時間重疊；本批不提供候選時間修改及取消後重開。以完整 `[starts_at,ends_at)` 區間檢查非取消場次，不以結束日當唯一營業日期；開始日依台灣時間。首尾相接可並存；取消不再佔用時段。這些是營業規劃規則，不決定 POS／排名／薪資跨日歸屬。SCH-04 其他候選不因此核准。

實作選擇：場次共用 version，任何回覆也增加版本，確認與回覆競爭時其中一方 409、需重讀；整批新增（每次最多 10 場）、回覆、確認及取消以 operationId＋actor＋canonical payload 去重，業務寫入、紀錄與權限 guard 同批提交。ADMIN 不自動擁有店員本人入口。FRONT_DESK 是職位碼，不新增或授予系統角色。只驗證本機，未提交推送／遠端 migration／部署，雲端 CPU 與託管 migration 待驗證。[交付紀錄](BATCH3_SCHEDULES_2026-12-14.md)。

## 2026-12-15 第四批補充核准及本機設計

使用者對本輪集中問題回覆「全部採用上述建議」：[C] 客人改名／轉服撞到既有名稱＋伺服器時拒絕，不合併；成交訂單保留成交姓名／伺服器，客人頁現名。[C] 消費榜第十名並列全部列出、0 Gil 不列、隱藏者先排除。[C] CSV 匯出完整篩選結果、UTF-8 BOM／防公式注入；有效消費僅 COMPLETED，結帳日期篩選排除未結帳。

本輪技術實作：0007 additive `is_appointment`，只將舊 RP kind 明確映射為 true，不以名稱猜測；kind 保留相容，新增任意品項可自行勾選指名。客人 key 採 trim＋NFKC＋小寫的識別字串與伺服器唯一組合，顯示仍保留輸入名稱；不追蹤遊戲改名、不合併。訂單使用版本化完整 cart JSON、成交快照、唯一 OPEN partial index、操作 receipt／事件原子寫入；指名來源獨立保存 item／staff／節數／20 分鐘單位／金額，無薪資公式。

安全範圍：未改 KDF、圖片政策、既有角色配置、架構或服務；不因職位改權限。單請求最多 100 個明細輸入與原有 16 KiB JSON 屬技術上限，不是指名節數的業務上限；金額及節數乘 20 要在安全整數內。CSV 單次完整一致快照最多 10,000 筆，超量明確 413，需縮小篩選，不截斷假稱完整。記憶體／雲端 CPU 仍待實測，不以本機通過冒充 Free 全面驗收。PAY／店員熱門榜未決維持不實作。

## 2026-12-15 POS 操作調整（使用者核准，取代歷史一客一張 OPEN）

- 同客可多張 OPEN，各單獨立儲存／結帳，依同一客人 ID 累計有效消費；不合併結帳。名稱＋固定伺服器原子解析、找不到才建立，保留帳號、舊單及快照。
- 新單與既有 OPEN 採 dialog 草稿，按儲存才寫入／建立；前往結帳先儲存，失敗保留輸入且不繼續。未儲存關閉須提醒。
- POS 主畫面是所選場次全狀態列表；另查其他場次未結單，保留開始日、起訖與原歸屬。既有成交／取消／作廢權限與改價核對不變。
- 本機技術選擇為新增版本化 0008、相容新 drafts／精簡 order-list API、既有 Cart／checkout／ADMIN void 重用；大型 dialog 與局部 CSS，暫緩其他後台全面調整。沒有提交／推送／遠端操作，Free CPU／記憶體仍未驗證。
