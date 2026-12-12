# 受控 Staging 驗證工具

僅供經授權的短期 T10／T08 POC，不是正式初始化、公開診斷或正式登入方案。目標固定為既有 oborozuki-staging／Staging D1／R2。Production mutation 由 API helper 拒絕。Images Free 必須另先取得使用者核准；Paid／新服務不由工具開通。

本輪結果及未通過閘門見 [實測報告](../../docs/CLOUD_VALIDATION_2026-12-12.md)。本輪已完成清理及還原；**不要為查看報告重新部署、seed 或刪除資料**。

- `inspect.mjs` 核對目標及業務筆數，保存部署前設定。重跑前先檢查並封存舊的忽略狀態目錄，避免覆寫還原基準。
- `prepare.mjs` 只產生本機忽略的設定／隨機短期密鑰；不自行部署、migration 或購買方案。臨時入口有固定 Staging hostname、密鑰及時效三重條件。
- 遠端備份、0003 migration、POC 部署須明確檢查目標後執行。備份與終端輸出應保護；不要將 export 下載憑證或 SQL 放入版本庫。
- `probe.mjs` 固定強度 KDF，不能以到期後的 404 或 client latency 代替 CPU 判定。
- `exercise.mjs`、`auth-flows.mjs` 寫入合成資料並於 finally 清理，只能在本輪已核准視窗使用。`exercise` 計圖片相關請求，最多 100；含前置拒絕，不是宣稱帳單獨特轉換次數。合成圖放在忽略的 fixtures 目錄，使用本機 Pillow 產生。
- `cleanup-state.mjs` 只刪除本輪可確定的合成 limiter key，複查資料筆數，不刪除其他人的帳號／資料。
- `telemetry.mjs` 只查 Staging 內建 logs；本輪 OAuth 回 403，改由既有登入 dashboard 顯示 CPU 欄位讀取，沒有擴大權限。
- 還原 Worker、撤銷臨時密鑰後跑 `verify-restored.mjs`。Cloudflare 在舊 rollback 版本上可能拒絕 secret mutation；須先用無診斷／無驗證旗標普通 Staging 版本撤銷，再回原版本。不得重新部署未保護的測試入口來規避限制。
- `report.mjs` 只輸出不含密碼、完整 Cookie 或 bearer token 的報告；仍需人工核對樣本範圍、CPU censoring 與未執行事項，不能將狀態 200 等同完整驗收通過。

`.wrangler/staging-validation/` 含短期憑證、合成雜湊、備份、配置與暫存證據，保持忽略及檔案權限；不提交／分享此目錄。版控僅保留工具、去除憑證的結果及文件。任何重測都需重新確認雲端環境、剩餘免費額度及恢復方式。

## 後續 Free 優化工具

`optimization.mjs`、`optimization-restore.mjs` 使用獨立 `.wrangler/free-optimization/staging/`，不覆寫第一輪證據。執行需 Node 的 `--experimental-strip-types`；瀏覽器測試沿用 Playwright Chromium，暫時 bundle 使用 lockfile 內既有 esbuild。工具不是 CI 自動部署工作，不得在 Production 執行。

1. 先完成本機檢查與 build。`optimization.mjs prepare` 只讀 Staging 配置及計數，要求業務資料全空、產生 2 小時憑證和獨立 run ID；有既有 state 時拒絕覆寫。
2. `optimization.mjs browser` 用真實 Chromium 及專案 `prepareImage` 產生合成 WebP，記錄原圖／輸出 bytes。所有檔案留在忽略目錄。
3. 經授權才用產生的 Wrangler config／secrets-file 暫時部署同一 Staging Worker；`probe` 只打固定 Staging host，24 次 KDF、圖片請求上限 40（本輪實際 20），以本輪 UUID 範圍的 D1／R2 物件做測試並 finally 清理。不得把 HTTP 200／client elapsed／`performance.now()` 認定為 CPU 驗收。
4. 憑證到期前完成清理；若遇中斷，先核對本輪 state／DB／R2，不得盲目重跑或刪別人的資料。原 token 已失效時須走經核准的受控維運方式，不解除 hostname／到期檢查。
5. 先產生並部署普通關閘 Staging config，再執行 `optimization-restore.mjs` 刪 secret、還原記錄的 baseline、撤下 observability、核對 bindings、HTTP gate 及 D1 零業務資料。R2 空桶另由 dashboard 驗證。不要直接拿尚有到期旗標的 config 當普通版本部署。
6. 手動匯出只含合成樣本及 CPU 數字的證據，掃描所有 token／雜湊後才保存到 docs；不提交 state／secrets／完整備份。

WASM 來源與 static import 說明在 `src/server/validation/vendor/README.md`；普通 server entrypoint 不引入 POC。最新結果見 [Free 優化報告](../../docs/FREE_OPTIMIZATION_2026-12-12.md)。
