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

## ORDER-01～11 第一批（僅本機）

沿用單 Worker 與 D1。新模組 [guest](../src/server/modules/guest/) 沿用 guardedWrite、POS 價格及版本防護，跨表操作用同一 D1 batch。客人尚未收款的子單獨立存放，成交銜接既有訂單、薪資與雙榜，避免舊 POS 編輯待接快照。[資料及回復](DATABASE.md#guest-schema)。
單次入場通常一次查重＋一次寫入批次；重發、當班、接單各一次受保護批次。送單讀重放、同團資格、既有菜單與服務清單，單次批次以 json_each 驗證及拆單；明細和事件寫入隨子單數成長。收款一次批次寫成交、服務來源、事件及榜單版本。讀取交易和薪資仍依現有索引，沒有新增輪詢或 R2 存取。Worker 記憶體主要為菜單、店員與沿用 POS 上限的 100 行輸入及快照，CPU 主要為合併、資格查找、序列化。後續量測完整目錄讀量、D1 寫入與索引成本、最大購物車及雲端 CPU；本輪未驗證。

## ORDER 第二批本機請求

櫃檯進入讀權限與場次，舊客搜尋、查重與收款各由人員觸發。收款內含月曆解析、同場檢查、一次原子寫入及發碼歸屬確認。驗碼一次限流批次、一次索引查詢及一次消耗批次；建團／入團用同一場次查詢和條件式批次。重開讀一次 me，伺服器查 session、本人與本人子單，不輪詢、不逐人查詢，無 R2 存取。Worker 主要為 HMAC、Session 摘要、序列化與訂單明細投影，記憶體隨個人單量及菜單快照成長。尚未量測雲端 CPU、記憶體、D1 實際計費或大型場次。


<a id="guest-ordering"></a>

## ORDER 第三批當班與送單（僅本機）

當班頁使用原場次、本人 STAFF、出勤回覆及 guest_duties，僅本人且在職願意出勤可開始；開放接單另查公開資格。首次當班可在受保護批次中實體化月曆。讀取當班、選定消費者與當班資格均由後端推導，不採用網址團號或職稱授權。當班不寫薪資出席。
客人每次進入確認後讀本人與菜單各一次。菜單取一次同團名單、沿用 POS catalog(false) 與一次接單狀態查詢，僅投影可售項目與公開服務。不按店員逐次讀取，無輪詢。草稿分場次、操作人及消費者儲存於 localStorage，無憑證、角色清單或機密；改品與加減、切換、核對均不寫 D1。重開預設本人，失效品須移除或重新接受更動。
送出發一次 POST，成功後重新載入本人訂單及菜單。Worker 讀授權、原操作及資料版本，按店員拆單，D1 以 JSON 集合檢查、部分唯一索引及原子批次保障。每次一筆 submission，每子單一筆 guest_orders 及一筆事件；快照與業務行數成長，尚未成交不動業績或薪資。當班動作一個 POST 及一次狀態更新。負載重點為清單目錄、鎖價快照及序列化，索引與 D1 實際用量、Worker CPU、記憶體及正式高峰併發未驗證。


## ORDER 第四批本機當班看板

沿用 guest 服務與訂單資料庫，不依賴排程或外部服務。看板每次載入／手動更新一個分頁請求，同一 D1 batch 讀場次資格與授權後最多 51 筆快照，利用 guest_history 索引取每單事件時間。無背景輪詢。店員動作一次 POST 寫入，完成後更新當班狀態和該場清單；收款額外寫一張成交單、業績來源、收據事件及榜單版本。客人讀 me 多一次限本人未接代點摘要查詢。舊 POS 非管理者的單號查詢用訂單事件索引排除私人收據。Worker 主要負載是投影最多 50 張單與品項 JSON，沒有重新載入整份菜單、R2 或 KDF；雲端 CPU、記憶體及 D1 實際讀寫量尚未驗證。
