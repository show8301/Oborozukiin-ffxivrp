# 朧月館 Oborozuki

## 2026-12-19 Production 啟用準備（僅本機）

已依使用者決策實作正式網域限定登入／圖片開關、PBKDF2 5,000、受控初始管理者 CLI、瀏覽器 WebP fallback、圖片到期清理 Cron 與安全標頭。尚未部署、遠端 migration 或建立正式帳號；未新增備份功能。操作與測試見 [本輪交付](docs/PRODUCTION_READINESS_2026-12-19.md)。最新菜單圖片／店員榜 Staging 人工驗收及現有雲端 CPU 餘裕採使用者人工確認完成，不再沿用下方歷史待驗收敘述。

後續本輪功能已由 dev 自動部署 Staging，Safari 圖片待使用者人工驗收，實際抽查與限制見 [Staging 發布紀錄](docs/PRODUCTION_READINESS_STAGING_2026-12-19.md)；不包含 main／Production 或正式帳號建立。


2026-12-18 發布更新：使用者已核准本輪 dev／Staging 發布；功能 `fb668d8`、D1 備份驗讀／0011 升級、圖片開關與店員榜／排序抽查及合成產物清理完成，既有資料保留。[入口與發布紀錄](docs/BATCH6_STAGING_RELEASE_2026-12-18.md)。尚待 Staging 人工驗收，雲端 CPU 未驗證，Production 不變；下方「僅本機／尚未授權發布」為本輪發布前紀錄。

## 2026-12-18 菜單圖片開關與店員熱門榜（僅本機）

第五批薪資 Staging 已由使用者人工驗收通過。MENU-07／RANK-04～05 已接實際資料：逐品項圖片展示開關、保圖、當月店員榜及版本快取失效、兩榜無重新讀取；本機 0011、CI 與定向瀏覽器檢查及限制見 [本輪交付](docs/BATCH6_MENU_RANKINGS_2026-12-18.md)。預覽 http://127.0.0.1:4173/menu、/rankings；未提交／推送／部署或遠端 migration。

2026-12-17：第五批薪資及場次選單／重新讀取按鈕修正已合入 dev 並發布 Staging，0010 升級與合成抽查通過；既有資料保留、測試產物清理。[發布與驗收入口](docs/BATCH5_STAGING_RELEASE_2026-12-17.md)。下方本機／未部署為歷史；雲端 CPU 未驗證，Production 不變。


## 2026-12-16 第五批本機進度

第五批出席制薪資已完成本機實作：實際出席、薪資專用權限、POS 人工低消差額、精確預覽／結算快照、逐人全額發放與跨場沖銷；尚未發布。入口及證據見 [本機交付](docs/BATCH5_PAYROLL_2026-12-16.md)。下方歷史「公式未定／薪資未實作」不代表最新狀態。


2026-12-15 最新：第四批 POS 與店員服務已整合 dev 並部署 Staging，0007～0009 升級、必要抽查及合成產物清理通過；驗收入口與限制見 [發布紀錄](docs/BATCH4_STAGING_RELEASE_2026-12-15.md)。下方保留各輪發布前歷史，Production 不變。

2026-12-15 店員服務／個人服務與 POS 已完成本機：本人服務編輯、ADMIN 列表／dialog、先選店員點服務、可設定單位、成交金額來源與公開個人服務；0009 僅本機，Staging 未變。[預覽與驗證](docs/STAFF_SERVICES_2026-12-15.md)。


2026-12-15 POS 操作調整已完成本機預覽：場次全部訂單、大型點餐 dialog 草稿、明確儲存、同客多單及其他場次未結單；0008 僅本機，尚未提交／發布。[操作與本輪證據](docs/BATCH4_POS_2026-12-15.md#pos-操作調整本輪本機更新)。

2026-12-15 第四批：POS、客人／消費紀錄、CSV、作廢、正式客人月消費榜與公開店員設計頁／首頁推薦串接已完成本機實作；本輪核准例外依 SRS。第三批 Staging 人工操作基本通過。尚未提交／推送／遠端 migration 或部署，Staging 仍為第三批。操作、測試與限制見 [第四批本機交付](docs/BATCH4_POS_2026-12-15.md)。

2026-12-14 第三批：第二批菜單管理已由使用者人工驗收通過。營業日期／出勤、首頁最近營業時間及櫃檯職位已完成本機實作；新增 migration 0005／0006 已套用 Staging，已由 dev 自動部署，可使用既有帳號於 Staging 驗收；[發布紀錄](docs/BATCH3_STAGING_RELEASE_2026-12-14.md)。操作、實際測試與限制見 [第三批本機交付](docs/BATCH3_SCHEDULES_2026-12-14.md)。下列各輪紀錄為歷史，不代表本批已上雲端。

2026-12-14：第一批 Staging 人工驗收依使用者回報通過；第二批菜單管理已完成本機實作（分類／商品、服務價格與單位、Canvas 圖片及公開 `/menu` 串接），Staging 已備份／套用 migration 0004 並由 dev 自動部署，必要抽查及合成產物清理通過。[Staging 發布紀錄](docs/BATCH2_STAGING_RELEASE_2026-12-14.md)。[本機操作與驗證紀錄](docs/BATCH2_MENU_2026-12-14.md)。下方第一批／T08／T10 紀錄保留各輪歷史，不推定雲端 CPU／完整安全驗收通過。

2026-12-12 人工試用已開放：[Staging 登入](https://dev.oborozuki-in.net/login)，PBKDF2 5,000 次、正常 Session 與圖片上傳；保留 ADMIN／STAFF 合成驗收帳號，首次登入須改密碼。15 files／57 tests 與最小 Staging 操作通過，CPU／完整 T08／T10 仍未驗收，Production 未動。[試用交付與限制](docs/STAGING_TRIAL_2026-12-12.md)。下列關閉紀錄保留為前輪歷史。

最新規劃：已核准僅Staging採PBKDF2 5,000次並開放登入／圖片供人工試用，維持Free及既有安全驗證；**尚待開發對話實作與部署，不表示目前已能登入**。交接依[ROADMAP](docs/ROADMAP.md)，下方部署與測試數據為各輪實際紀錄。

2026-12-12 最新：依使用者指示先部署目前功能至 [Staging](https://dev.oborozuki-in.net)，包含 AUTH 改密碼 D1 RPC 3→2 修正，合成資料與臨時診斷已清理。正式 KDF 未選，一般登入／圖片寫入仍關閉；本機 52 tests／10 E2E 通過，Staging 網頁驗收僅部分完成。未動 Production 或合併 Git 分支。[部署、成本與待決策](docs/STAGING_BATCH1_FOLLOWUP_2026-12-12.md)

FF14 RP 店公開網站及店務系統。現階段提供本機開發、登入、店員資料與圖片管理。正式 AUTH 與圖片上傳等待雲端安全及用量驗證。

## 本機開發

使用 Node.js 22.14.0 以上。套件版本以 `package-lock.json` 為準。

```sh
npm ci
npm run db:migrate:local
npm run dev
```

開啟 `http://127.0.0.1:5173`。可直接開啟 `/about` 驗證前端路由，或向 `GET /api/health` 發送請求確認 Worker 可回應。Wrangler 以本機模式提供 `DB`、`ASSETS_BUCKET`。健康檢查只驗證 Worker 回應，儲存連線另由整合測試驗證。

```sh
npm run lint
npm run typecheck
npm test
npm run test:kdf
npm run test:cli
npx playwright install chromium
npm run test:e2e
```

`npm run typecheck` 會先產生 Worker 型別。`npm test` 執行 Node.js 單元測試和 workerd 整合測試。D1 smoke migration 套用至獨立測試資料庫。`npm run test:e2e` 建置前後端，再以 Chromium 測試本機預覽。

### 受控本機管理者

套用 migration 後，從 stdin 傳入本機初始密碼。下列 zsh 指令使用隱藏輸入，密碼不放在命令列參數。

```zsh
read -rs oborozuki_local_password
printf '%s' "$oborozuki_local_password" | npm run admin:local -- bootstrap local-admin
unset oborozuki_local_password
```

開啟 `/login` 後以初始密碼登入，修改密碼後重新登入。沒有公開 bootstrap API。可由維運者用 `npm run admin:local -- emergency-disable <user-id>` 停用，無有效 ADMIN 時用 `recover <username>` 及相同的隱藏 stdin 流程復原，兩者都留下稽核。ADMIN 可從 `/admin/users`、`/admin/staff` 管理帳號與店員。公開 `/staff` 設計頁與首頁推薦已讀 `/api/public/staff`，詳情沿用 `/staff/:id`，無公開資料時顯示空狀態。ADMIN／POS_OPERATOR 由導覽前往 `/pos`，ADMIN 可在 `/admin/orders` 查消費與客人歷史。綁定店員且具 STAFF 角色者可透過 `/staff-portal` 編輯個人資料及圖片。

## 規格與開發順序

開發前先讀取 AGENTS.md 與 SRS，依照 Roadmap 的驗收閘門安排工作。

| 文件 | 用途 |
|---|---|
| [AGENTS.md](AGENTS.md) | Codex 工作規範 |
| [SRS](docs/SRS.md) | 已確認需求、建議與 TBD |
| [Architecture](docs/ARCHITECTURE.md) | 候選技術棧與模組 |
| [Database](docs/DATABASE.md) | 候選資料模型與一致性 |
| [API](docs/API.md) | 候選 API 與權限 |
| [Security](docs/SECURITY.md) | 安全及驗收閘門 |
| [UI Design](docs/UI_DESIGN.md) | 介面設計方向 |
| [Deployment](docs/DEPLOYMENT.md) | 環境與部署策略 |
| [Roadmap](docs/ROADMAP.md) | 唯一開發規劃入口：最新狀態、下一個小任務及五批順序；v2／鹿苑對照保留為參考 |
| [決策紀錄](docs/DECISIONS.md) | 本機驗證、需核准的選型與上線閘門 |
| [階段 2 開發前審查](docs/STAGE2_REVIEW.md) | 本機重測、候選設計、風險與核准事項 |
| [Media](docs/MEDIA.md) | 候選 R2 圖片驗證、授權及刪除流程 |

Cloudflare 兩環境及網域已建置；T11 的最小權限、移交與復原驗收仍待處理。登入上線依賴 T10。薪資公式與業績歸屬等決策依 SRS 待確認清單追蹤。

## 分支與部署

正式站為 https://oborozuki-in.net，測試站為 https://dev.oborozuki-in.net。

`dev` 對應 Cloudflare 測試環境，`main` 對應正式環境。兩個 Worker 已連接 Workers Builds 並通過 Git push 觸發的自動部署驗證。兩條分支各自執行 `npm ci`、`npm run ci:check` 再部署對應 Worker。開發從 dev 建立 feature 分支，先合併 dev 驗證，再將驗收版本合併 main 發布。完整設定與驗證進度見 [Deployment](docs/DEPLOYMENT.md)。

## 第一批後台本機驗收（2026-12-11）

先執行 `npm run db:migrate:local`，套用至 `0003_account_lifecycle.sql`。CLI 及表單的新密碼皆為 8–32 字，英文與數字至少各一個，可含符號；登入及目前密碼保留舊憑證相容性。離職再復職須先恢復在職，再於帳號頁勾選啟用並設定新暫時密碼。本人綁定一旦設定即不可解除或換綁。

後台共用桌面側欄、手機選單；帳號與店員管理開放，其餘四項顯示開發中且停用。完整本機驗收紀錄見 [第一批交付](docs/BATCH1_ACCEPTANCE.md)。E2E 與 CLI 驗收均建立獨立 `.wrangler/` 狀態目錄，只使用合成資料，不共用日常開發或雲端 D1/R2。未將本批推送 dev/main 或執行遠端 migration，雲端登入／圖片仍維持關閉。

## 2026-12-12 雲端安全驗證

最新 Canvas／低迭代 PBKDF2 任務已實作並完成 Staging 合成測試。本機 lint／typecheck／49 tests／build、10 E2E、KDF 10 tests 及五種 CLI 政策各 9 個斷言通過。552 個雲端請求符合預期，但 10k PBKDF2 完整改密碼兩批 p95 均 11 ms、最大 18／12 ms，1.5 MiB 附近圖片完整發布最大 20 ms，T10／T08 仍未符合 Free 餘裕。原生 Safari 本輪無 Canvas WebP encoder，會停止上傳並顯示錯誤。未選正式 KDF、未開放託管寫入；Staging 已清理還原，ImageKit 暫停，Production 未動。[最新完整報告](docs/CANVAS_PBKDF2_VALIDATION_2026-12-12.md)

最新接續政策已核准圖片改由 Canvas 處理，三用途最高 4096 px、品質 95／91／87、超限縮尺寸、≤1.5 MiB，按儲存／發布後才上傳。Worker 改 WebP 結構檢查並取消重新編碼，ImageKit 暫停，密碼維持低迭代 PBKDF2 評估。以下為先前轉碼／同強度 KDF 的實測歷史，新流程開發與驗收入口見 [T08／T10 最新任務](docs/ROADMAP.md#t08t10-接續測試任務canvas-結構驗證與低迭代-pbkdf2)。

第一批已於先前合入 dev（`c175a2f`）。本輪只在 Staging 使用合成資料跑 T10／T08，結果為 KDF 及一個並發轉碼請求觸發 CPU 超限，原生 PBKDF2 600,000 次遭 runtime 拒絕；兩道啟用閘門仍未通過。測完已清理合成資料並還原 Worker，登入／上傳維持關閉。Staging 已套用 0003，Production 未套用／未部署。詳細數據及需人工確認的費用選項見 [雲端驗證報告](docs/CLOUD_VALIDATION_2026-12-12.md)。

後續依授權完成單一 Worker／Free 優化：同參數 WASM Argon2id、瀏覽器 WebP 壓縮失敗即停止、後端保留安全重編碼並減少複製。Staging 複測 WASM 24／24 完成，但 CPU 71–158 ms；高熵圖片 25–53 ms、完整上傳 26 ms，仍未符合 Free 10 ms，T10／T08 不啟用。最終本機 30 tests、9 E2E、lint／typecheck／build 通過；Staging 已清理還原，未動 Production 或付費。[最新優化與實測](docs/FREE_OPTIMIZATION_2026-12-12.md)
