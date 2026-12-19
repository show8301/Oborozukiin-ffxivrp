# Production 啟用準備：本機交付

後續功能已獲授權合入 dev 並發布 Staging，詳見 [Staging 發布紀錄](PRODUCTION_READINESS_STAGING_2026-12-19.md)。下方為本機完成時紀錄；main／Production 與正式帳號仍未操作。

2026-12-19；起點 dev `10de61c`。本輪未提交、推送、部署、遠端 migration 或建立正式帳號，保留其他對話的工作樹與日常本機／雲端資料。未修改 AGENTS；無新 migration，未新增備份功能、資源或付費服務。

## 完成內容

- **正式登入／圖片**：精確限定 `https://oborozuki-in.net`，獨立 Production 環境／登入／圖片 flags 與固定 PBKDF2 5,000；錯 host、HTTP、port、環境或參數關閘。沿用舊 hash reader、未知帳號同成本、限流、固定 24h Session、撤銷與提交時權限保護。此較低離線工作因子已由使用者明確接受，不宣稱達到較高工作因子的強度。
- **Safari fallback**：Canvas 正常 WebP 時不載入 codec；不支援／空值／例外時，載入同源 `@jsquash/webp@1.5.0` 的單執行緒、非 SIMD encoder。瀏覽器 Web Worker 執行，不是新增 Cloudflare Worker。跨選圖排隊、取消終止、閒置 30 秒釋放，編碼逾時或下載失敗明示錯誤，不上傳原檔。仍用 95／91／87、最多十組尺寸、原尺寸／bytes 限制、metadata 去除及後端 WebP 結構／授權驗證。只使用 encoder，不引入 WASM decoder。Apache-2.0／libwebp 授權隨靜態資源提供於 `/licenses/jsquash-webp.txt`。
- **受控初始化**：`scripts/production-admin.mjs` 不放入部署 hook，沒有公開 API。Production 必須精確 apply／confirm、受控 token、隱藏 stdin 密碼，先 GET 比對正式帳號／D1 UUID／Worker 綁定與 KDF flags，再使用 Wrangler remote D1 binding 的 `DB.batch`。原子建立 bootstrap 記號、帳號、本人、三角色及稽核；有有效 ADMIN 或任何後段失敗則回復整批；成功重播不覆寫密碼／資料。Wrangler 檔案日誌停用，例外統一輸出，不寫秘密 SQL 或密碼檔。
- **核准人物配置**：show8301／名稱及暱稱「真的很爆開」／DEPUTY／在職／不公開／ADMIN＋POS_OPERATOR＋STAFF，強制首次改密碼。STAFF 和在職本人綁定提供本人功能，DEPUTY 提供薪資管理，ADMIN 提供後台與作廢；不是僅給 ADMIN。沿用不可換綁限制；本輪只以不同名稱的隔離合成人物測試。
- **清理**：生成兩環境每小時 UTC 第 17 分鐘 Cron，獨立清理 flags，沿用每批最多 25 個到期 PENDING／RETIRED、引用再驗、R2 delete／D1 PURGED 與失敗延後五分鐘。每日理論容量最多 600 個成功物件；積壓或失敗會延後。已發布舊圖至少保留七日，未發布孤兒仍用原到期規則。不刪帳號、交易、薪資或稽核，不按所有 R2 物件年齡清桶。
- **安全標頭**：`public/_headers` 處理直出的資源，Hono middleware 處理 SPA fallback／API／錯誤。CSP、frame-ancestors none／X-Frame-Options DENY、nosniff、no-referrer；WASM 僅用 wasm-unsafe-eval，沒有 JS unsafe-eval。保留同源 blob 圖片預覽及既有 inline React 樣式、Cloudflare Insights 網域。Vite 開發 HMR 例外不影響正式建置預覽。

## 實際檢查

- `npm run ci:check`：lint、client／worker／tools 型別、32 檔／116 項測試、build 通過。首次沙箱 workerd 開埠受阻，改在授權沙箱外執行；初輪新增測試缺少 Node 型別已修正，不以失敗輪宣稱通過。
- `npm run test:production-cli`：五項隔離 CLI 案例通過，包含錯參數／錯環境確認、無效密碼、建立與重跑；驗證一帳號／一店員／三角色／兩稽核、5k 格式、重跑不變密碼、輸出無密碼／hash。正式路徑未呼叫。
- `production-readiness.test.ts`：正式 gate、獨立圖片關閉、Origin、並發初始化只建立一次、後段 FK 失敗完整回復、已有 ADMIN 拒絕、首次改密碼與舊 Session 失效、完整權限與保圖清理通過；原圖片 failure/retry、Staging trial 及其他有效測試沿用 CI。
- `npx playwright test --config playwright.production.config.ts`：Chromium、WebKit 各四項，共八項通過（9.7 秒）。實際靜態資源／SPA 導覽／API 錯誤標頭、原生 encoder／延遲載入、強制 Canvas PNG／null 後 WASM 成功、透明合成圖由後端接受、儲存重開、取消零上傳、503 保舊圖／保待存內容與重試、codec 下載失敗不送原檔、390px 操作與無水平溢出。強制模擬與真實 WebKit 區分，沒有宣稱為原生 Safari 實體裝置驗收。
- 本機生成 Staging／Production hosted config，核對原 D1／R2 隔離、相應旗標與 Cron；沒有執行 `wrangler deploy` 或 remote migration。
- 安全標頭一致性單元測試涵蓋靜態規則、SPA、API／404；正式建置 Chromium／WebKit 實際圖片編碼流程沒有 pageerror。SPA 使用真實瀏覽器導覽驗證，非導覽 GET 的既有 404 契約不變。雲端實際標頭仍未驗證。

## 本機操作

已實看既有 4173 的 WebKit 桌面 1440px／手機 390px：強制 fallback 預覽成功，menu mutation=0、無 pageerror／水平溢出，取消並登出本輪 Session。首次動態載入曾觸發 Vite dependency optimizer 重載，已以 optimizeDeps.exclude 排除 codec 修正；修後首次選圖成功，未延長等待或跳過測試。最終另跑 lint、tools 型別、diff 檢查及 build 通過。

沿用 [登入](http://127.0.0.1:4173/login) → [菜單管理](http://127.0.0.1:4173/admin/menu) 或 [店員管理](http://127.0.0.1:4173/admin/staff)；使用既有本機合成管理帳號，未重設密碼或建立 show8301。本機登入資訊存於 Git 忽略的 `.wrangler/production-readiness/credentials.txt`（0600），不納入提交。編輯項目選圖只預覽，按儲存才上傳；Safari 可沿此原流程測 fallback，無額外開關。

隔離自動測試使用 4180、每輪隨機 `.wrangler/e2e-*`，不使用日常 4173 資料。重跑先 `npm run build`，再執行上述 production Playwright config。WebKit 需本機已安裝 `npx playwright install webkit`；本輪已安裝。

受控初始化只供未來取得發布／帳號授權後執行：`npm run admin:production -- --production --apply --confirm oborozuki-production`。token 僅透過受控環境，密碼用隱藏讀入後 `printf '%s'` 管線至 stdin，結束立即清除變數。不把真實秘密放範例、命令參數或歷史。`--local .wrangler/production-bootstrap-test-<id>/v3` 只接隔離本機資料，使用合成人物、不同帳號，不自動 migrate。正式初始化要求先有完整 schema／正式 Worker 配置；本輪沒有真實遠端通道、權限與還原驗證。

## 負載、限制與下一步

- fallback 額外靜態產物約 281.26 kB WASM、20.97 kB Worker、1.01 kB loader，僅需要時由瀏覽器同源下載，沒有外部服務／額外業務 API 或輪詢。編碼 CPU 在瀏覽器，Worker 沿用原成品驗證。
- 最大 4096² RGBA 單一 buffer 約 64 MiB，另有來源 bitmap、Canvas 及 WASM heap；這是 buffer 估算，不是瀏覽器峰值實測。codec 排隊及閒置釋放降低同時 heap 數，原生 Safari／iOS 大圖峰值與實體裝置仍未驗證。
- 清理先查最多 25 個物件，不讀 R2 圖片 body；每候選一個 guarded UPDATE，成功一個 R2 delete 加 D1 狀態 UPDATE，失敗一個延後 UPDATE。不新增前台請求。空批僅一次 D1 查詢。
- 既有雲端 CPU 餘裕狀態為「使用者人工確認完成」，不要求固定矩陣、不補造 p50／p95／max。本輪新 Cron／正式初始化／headers 及新版本雲端 CPU 未驗證，留待另行授權的發布階段，不以本機經過時間冒充。
- 無新 schema；既有新庫／舊庫升級證據沿用。Production 仍需於正式發布輪處理 0003～0011，保留 D1／R2 與歷史快照。回滾只能選相容版本，不能假設 Worker 回滾同步還原 D1／R2。未新增備份功能，已永久清理圖無系統副本可復原。
- 仍需原生 Safari／iOS 人工操作與正式授權後的目標／連線／Cron／初始化抽查。遠端 CLI 復原與緊急停用沒有因新增 initializer 自動完成；如需要，另作受控實作，不得誤用本機 `admin:local` 操作正式庫。

參考：[Workers 靜態標頭](https://developers.cloudflare.com/workers/static-assets/headers/)、[Wrangler binding proxy](https://developers.cloudflare.com/workers/wrangler/api/)、[D1 原子 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)、[jSquash](https://github.com/jamsinclair/jSquash)。
