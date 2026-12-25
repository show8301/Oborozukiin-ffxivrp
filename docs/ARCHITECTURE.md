# 技術架構草案

## 2026-12-19 正式啟用相容修正

維持每環境一個 Cloudflare Worker／原 D1／私有 R2。Safari fallback 是同源靜態 WASM＋瀏覽器 Web Worker，不是新增託管服務；按需載入、不送外部編碼。原 scheduled handler 增託管環境 flag 及 hourly Cron，靜態／Worker 分別加一致安全標頭，受控 CLI 使用 binding 的原子 batch。未新增備份架構。[實作及負載](PRODUCTION_READINESS_2026-12-19.md)。


## 2026-12-18 菜單圖片與店員榜（僅本機）

重用 menu 管理／公開 DTO、pos 成交來源與 ranking_state／D1 CAS 快取；新增店員榜公開 DTO／查詢，無業績流水副本或薪資耦合。雙榜分表按月與環境隔離，資格與形象照變更同交易失效，店員圖片在 R2 I/O 後重查公開授權。無新服務／套件／付費或安全參數變更。[實作、請求與 D1 負載](BATCH6_MENU_RANKINGS_2026-12-18.md)。


## 2026-12-16 第五批本機進度

第五批薪資公式已確認並落地本機；沿用單 Worker／D1 與 route → service → repository，新增 shared/payroll 精確 BigInt 計算，無服務／付費／KDF 改動。[本輪模型、權限與一致性](BATCH5_PAYROLL_2026-12-16.md)。下方「公式未定不啟用」為歷史限制，不適用已核准 PAY-01～13。

## 2026-12-12 測試方向更新

此方向已落地本機及受控 Staging POC：client/shared source header guard 與成品 WebP parser；server route→service→repository 保留，Worker 僅結構驗證、授權及 D1／R2 發布。PBKDF2 改 async Web Crypto、顯式測試設定，舊 Argon reader 保留；未新增 package／服務。一般 entrypoint 不引入診斷，Images binding 已移除。完整流程仍超 Free 餘裕，正式參數及 gate 未變。[本輪驗證](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)

最新已核准圖片由瀏覽器 Canvas 壓縮，三用途長邊最高 4096 px、品質 95／91／87、87% 超限縮尺寸，成品 ≤1.5 MiB，儲存／發布才上傳。單一業務 Worker 執行成品 WebP 結構檢查與授權／發布，取消後端轉碼，沿用 D1 與私有 R2。ImageKit 註冊及整合暫停。T10 繼續伺服器低迭代 PBKDF2-HMAC-SHA256 評估，帳密及 D1 Session 流程沿用，正式迭代數待結果。詳細實作與驗收依 MEDIA、SECURITY 與 ROADMAP 最新任務。

## 選型（P，待正式核准）
React + Vite + TypeScript、React Router、TanStack Query、Tailwind CSS + shadcn/ui、Hono、Zod、Drizzle ORM / D1、R2、Cloudflare Vite Plugin + Wrangler、Vitest + Playwright。單一 package，npm 與 lockfile 為建議；不混用 Next.js。SPA 為基線，無 SSR 需求已確認。GitHub / Workers Builds 為候選 CI/CD。

階段 1 已採其中的 React、React Router、Vite、TypeScript、Hono、Cloudflare Vite Plugin 1.x、Wrangler、Vitest 與 Playwright 建立本機骨架。資料查詢、元件樣式、驗證與 ORM 套件留待有實際模組需求時評估。正式基線及實測版本見[決策紀錄](DECISIONS.md)。

```mermaid
flowchart TD
 B[Browser] --> E[Cloudflare HTTPS / Worker]
 E --> S[Static Assets React SPA]
 E --> A[Hono API]
 A --> M[Auth / domain services / repositories]
 M --> D[(D1)]
 M --> R[(R2)]
```

## 目錄
```text
src/
  client/
    pages/{public,staff-portal,pos,admin}/
    layouts/
    features/{auth,staff,menu,orders,customers,rankings,scheduling,payroll}/
    components/
    content/
    styles/
  server/
    modules/{auth,staff,menu,orders,customers,rankings,scheduling,payroll,media}/
    middleware/
    db/
    index.ts
  shared/{schemas,types,constants}/
public/
migrations/
tests/
docs/
```
每個 server module 可含 routes/service/repository，薪資 calculator 獨立且未定案前不啟用。消費紀錄歸 Orders，不另造交易來源。Media 集中上傳與授權；固定美術素材走 static assets。Public、Staff Portal、POS、Admin 各自 layout，API 同源。

階段 2 候選中，`auth` 管帳號憑證、Session 與角色，`staff` 管店員狀態與公開資料，`media` 管物件驗證、授權、引用及清理。離職由單一 use case 協調資料庫原子寫入。共用 HTTP contract 與 middleware 放 server 層，DTO 和可安全分享的 schema 放 shared 層。實際框架選型與模組交付順序見[階段 2 審查](STAGE2_REVIEW.md)。

## 路由與部署
`/`, `/about`, `/staff`, `/staff/:id`, `/menu`, `/rankings`, `/login`, `/staff-portal/*`, `/pos/*`, `/admin/*`, `/api/*`。SPA fallback 只對前端導航；未知 API 必須回 JSON 404，不可回 index.html。靜態檔案不得含私密資訊。受保護 API 不走公共 CDN cache。

## 依賴及一致性
Orders 使用 Customers/Menu；Rankings/Records 讀 Orders；Scheduling 使用 Staff；Payroll 讀 Orders/Staff，可能參照 Scheduling 但不把出勤意願當實際工時。避免循環依賴；跨模組透過 service contract。D1 原子 batch/條件更新需實測；不使用假設可用的長交易。R2 與 D1 不具跨資源原子性，設計失敗補償與孤兒清理。

## 官方參考（2026-12-09 查閱）
- https://developers.cloudflare.com/workers/vite-plugin/tutorial/
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.cloudflare.com/workers/local-development/
- https://developers.cloudflare.com/workers/platform/pricing/

### 公開頁分享預覽（本機開發）

六個公開路徑 /、/about、/staff、/menu、/menu/songs、/rankings 共用 `src/shared/public-metadata.ts`。首頁在 Wrangler 與託管設定中優先交給 Worker，其餘沿用靜態資源未命中時的入口。Worker 直接讀取靜態首頁，以 HTMLRewriter 寫入各頁標籤，HTML 設為 no-store，圖片獨立供應。網址取請求 origin 與白名單路徑，捨去查詢參數。React Router 切頁時同步 head，離開清單時清除分享資訊。無額外 D1 或業務 API 請求。

本機以通用 Accept 交錯檢查六頁原始 HTML 與共用 JPEG。待 Staging 公開後核對根路徑、各頁 canonical、圖片可讀性及 Discord、LINE、Facebook 卡片，再於正式環境核對正式網域。
