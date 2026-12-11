# 朧月館 Oborozuki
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

開啟 `/login` 後以初始密碼登入，修改密碼後重新登入。沒有公開 bootstrap API。可由維運者用 `npm run admin:local -- emergency-disable <user-id>` 停用，無有效 ADMIN 時用 `recover <username>` 及相同的隱藏 stdin 流程復原，兩者都留下稽核。ADMIN 可從 `/admin/users`、`/admin/staff` 管理帳號與店員。公開 `/staff` 目前仍是靜態評審名單；真實公開資料由 `/api/public/staff` 與 `/staff/:id` 提供。綁定店員且具 STAFF 角色者可透過 `/staff-portal` 編輯個人資料及圖片。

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
| [Roadmap](docs/ROADMAP.md) | 實作順序與驗收 |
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
