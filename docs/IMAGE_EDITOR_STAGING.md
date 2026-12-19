# 共用圖片編輯器 Staging 發布

本輪授權僅 dev／Staging。圖片功能與已確認 UIUX 合併發布，保留既有公開頁與其他對話工作樹；沒有後端、API、權限、圖片政策或 migration 變更，main／Production 不操作。

- 功能：react-advanced-cropper 0.20.1（MIT）延遲載入；自由裁切、任意角度旋轉、縮放、重設；完成僅產生本機預覽，原儲存才上傳。沿用原圖輸出及 Safari fallback。
- UIUX：桌面預覽／工具分欄、手機上下排列、底部操作與狀態可見；Escape 只關閉最上層，父層未儲存提醒保留；移除店員 1.5 MiB 提示文案，限制不變。詳見 [本機交接](design/IMAGE_EDITOR_UIUX_LOCAL.md)。
- 整合最小檢查：受影響檔案 ESLint、diff whitespace 通過；3 個聚焦 Chromium 案例通過（7.1 秒），涵蓋自由比例、23°／重設／縮放、預覽與成品色塊、取消與錯誤保留、換圖競爭、手機焦點及儲存邊界。幾何單元與桌面／320／390px UIUX 先前有效證據沿用。沒有本機重跑完整 CI／E2E。
- 發布：待本輪提交後由既有 Cloudflare Builds 執行 ci:check 及自動部署；部署版本與 Staging 抽查結果稍後補入。
- Staging 入口：[本人](https://dev.oborozuki-in.net/staff-portal)、[店員管理](https://dev.oborozuki-in.net/admin/staff)、[菜單管理](https://dev.oborozuki-in.net/admin/menu)，使用既有驗收帳號。
- 待驗：真實儲存／重整／圖片讀取、儲存失敗保留／重試、取消／Escape／Tab 及請求計數。實體觸控、原生 Safari／iOS、EXIF、透明／大圖及記憶體峰值尚未驗證，不由既有 fallback 驗收推定通過。
- 負載：編輯與完成無 API mutation；儲存沿用既有每張一次上傳及商品文字儲存，無新增輪詢／Worker 轉碼／D1 路徑。新增成本在瀏覽器，詳見 [MEDIA](MEDIA.md#本機交付與驗證)。雲端 CPU 本輪不重新量測。
