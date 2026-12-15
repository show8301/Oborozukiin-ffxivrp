# 後台 UIUX 第一步：店員管理本機預覽

2026-12-15，待使用者評審方向。影響 ADM-01／02、STF-01～04／06／07 的前端呈現，保留現有 API、角色及業務規則。第二步公開店員頁與第三步其他後台內容尚未開始。

## 本輪範圍

- `layouts/protected.tsx`／`protected.css`：新增僅管理區使用的 `portal-admin` 視覺範圍，夜藍導覽、和紙色內容、深梅色主要操作，區分管理與帳號導覽；保留既有角色判斷、手機展收與路由。
- `features/admin/pages.tsx`／`staff-management.css`：以店員名單為主，暱稱／角色名分層，職位、公開與在職狀態分開。保留拖曳、方向鍵、上下按鈕與儲存／取消排序。
- 獨立「新增店員」按鈕改開共用 MenuDialog；POST 建立後接續原編輯 dialog。原建立欄位、驗證與 API payload 不變，新增 onBusy 連動避免重複操作。MenuDialog 的 dirty／busy、焦點與關閉保護沿用。
- 約 80% 編輯 dialog 分基本資料、公開／在職、介紹、服務設定、圖片。RP 與共同可提供服務分組；個人服務名稱／金額／單位各占欄，手機重排。圖片仍獨立儲存。
- `features/staff/service-fields.tsx` 只新增樣式 class，無事件、資料格式或驗證變更。所有新增視覺規則受 `portal-admin` 限定，未改 tokens、本人頁、POS 或 server。

## 本機入口

沿用正在運行且支援熱更新的 [店員管理](http://127.0.0.1:4173/admin/staff)。需登入時由 [登入頁](http://127.0.0.1:4173/login) 使用既有本機管理帳號；帳密沿用 Git 忽略的 `.wrangler/batch4-local/credentials.txt`，不在此複製。

## 實際檢查

- 1440×1000 桌面、390×844 手機查看列表、編輯、服務欄位；320×740 抽查新增 dialog，頁面 scrollWidth 320，dialog 內容無橫溢。
- 本機實際新增合成店員後自動開編輯；必填空值會阻擋送出。個人服務名稱／200,000 Gil／3 張儲存成功，關閉重開正確讀取，再移除並儲存。
- 滑鼠拖曳與鍵盤方向鍵皆能改序，取消恢復原排序，未儲存排序時編輯／新增停用。此輪未寫入排序，沿用既有儲存 API。
- 修改後關閉會確認；取消放棄可繼續編輯、確認放棄可關閉。手機導覽展開及選頁後收合通過，修正 Hover 對比。
- 新增 dialog 仍以 POST `/admin/staff` → 原 `load()` 同時重讀 users／staff → 編輯為流程；編輯仍 PATCH → 原 `load()`。未新增輪詢、逐人請求或更改載入時機；此輪未量測網路請求次數。
- 本輪合成店員及服務已按唯一名稱／ID 清理，本機店員回到原 16 位，FK check clean。原資料內容恢復，合法更新造成的版本／更新時間與稽核保留；沒有遠端操作。
- POS 320px 實際畫面抽查維持舊樣式，沒有 `portal-admin` class。本人頁從元件及選擇器確認隔離；目前登入為未綁 STAFF 的管理帳號，**未以本人身分開啟完整表單**。不據此宣稱本人頁完整驗收。
- lint、前端 TypeScript、git diff --check 通過；瀏覽器 console error 為空。依 AGENTS 略過完整 build／CI、CLI E2E、KDF、雲端效能及無關功能重測。實體手機未測。未提交、推送、部署。

## 預覽畫面

- [桌面列表](staff-list-desktop.jpg)
- [桌面編輯](staff-dialog-desktop.jpg)
- [手機列表](staff-list-mobile.jpg)
- [手機個人服務](staff-services-mobile.jpg)：為未儲存的版面檢查輸入，關閉時已放棄。
