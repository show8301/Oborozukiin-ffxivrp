# 階段 2 R2 圖片

店員本人可更新一張形象照與最多五張相簿照，ADMIN 可管理指定在職店員的圖片。固定品牌美術沿用 Worker Static Assets。商品圖片限額已核准，商品 API 留在第三階段。

## 核准政策 [C]

| 欄位 | 限制 |
|---|---|
| 來源 | JPEG、PNG、WebP。原檔上限 20 MB、24 MP，任一邊不超過 8192 px。 |
| 形象照／相簿／商品 | 最長邊 1600／2048／1200 px。 |
| 最終物件 | WebP Quality 85，單張上限 2 MB。移除非必要 metadata，原始檔不保留。 |
| 替換與刪除 | 立即解除對外引用，物件保留七天後永久清除。 |

## 本機實作

- UI 選檔後先驗來源限制，優先用瀏覽器縮放及轉成 WebP。後端以 bytes、檔頭與尺寸重驗接收檔，並使用本機 Images 模擬 binding 重新編碼。首版僅處理靜態圖片，拒絕動畫、異常格式與超限物件。輸出再次驗證 WebP、尺寸、bytes 及非必要 metadata。
- Worker 產生不可變 UUID 物件 key `staff/<staff-id>/<media-id>.webp`。上傳可以傳 `Idempotency-Key`，同一店員、來源內容與用途完成後重試回同一媒體 ID。
- D1 建立 PENDING 意圖，再寫入 R2。發布時重驗 Session／角色、owner、在職、舊頭像與存留期限，原子更新 READY、插槽與稽核。插槽在 D1 保證上限。失敗的新物件走孤兒清除，與七天留存的已發布物件區分。
- 私有 R2 只透過 `GET /api/media/:id` 讀取。每次依現行 D1 狀態與引用查核授權，公開訪客只讀在職、公開且仍被引用的圖。私有在職圖可由有權 ADMIN 與本人讀取。API 回 `Cache-Control: no-store`。
- 本機 scheduled handler 每批處理最多 25 個到期及未引用物件，失敗保留到下次重試。CLI 本機演練可用 `wrangler dev --test-scheduled` 的測試觸發器。尚無雲端 Cron，正式清除排程與遲到寫入對帳仍待託管驗證。[Cloudflare 排程處理](https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/)

## 待實際 Workers 驗證

正式寫入路由維持關閉。須以核准的 codec 或 binding 量測安全解碼及重編碼的 CPU、記憶體、併發及最壞影像樣本，驗證實際 WebP 品質、metadata、R2 孤兒清理與七天空窗。Cloudflare Images 是本機轉碼選項，若用於託管須先確認用量及計費。不得自動開通服務或升級方案。[Cloudflare Images binding](https://developers.cloudflare.com/images/optimization/binding/) · [Images 價格](https://developers.cloudflare.com/images/pricing/)
