# 圖片編輯器 UIUX 本機交接

本輪僅本機調整，未提交、推送或部署。依使用者要求，待畫面確認後交由「程式開發系統架構與部署」整合圖片功能及 UIUX 一起發布。

## 本輪改動範圍

- `src/client/features/media/image-editor.tsx`：在現有本機圖片編輯功能上調整 JSX 分區、檔名／尺寸、縮放數值及狀態提示；裁切、旋轉、縮放、重設、編碼及完成／取消 callback 沿用。
- `src/client/features/media/image-editor.css`：桌面大預覽＋右側工具、手機上下排列；工作區獨立捲動、底部操作及錯誤／處理提示持續可見。沿用墨色、和紙白及酒紅；原生滑桿保留鍵盤操作，44px 操作高度。短淡入只在 `prefers-reduced-motion: no-preference` 啟用。
- `src/client/features/menu/menu-dialog.tsx`：使用者另行確認修正 Escape 穿透問題；`onCancel` 增加 `stopPropagation()`，阻止 React 將圖片編輯器 cancel 事件傳到父層 dialog。原關閉、未儲存確認、忙碌保護及焦點返回邏輯保留。
- `src/client/features/staff/images.tsx`：只移除共用圖片區的「每張最多 1.5 MiB。」展示文字。此元件也用於本人專區，因此同步簡化同一句提示；圖片政策與驗證未改。

接手時上述 media 檔案原本尚未追蹤，其他圖片功能及文件也有開發對話的未提交變更；整合時必須一併保留，不能僅提交本次 UI 或覆寫整檔。原 package／lock／Vite 與圖片處理功能改動並非本輪新增。

## 實際參考

以下只借鑑視覺與分區，沒有複製外部程式碼、安裝套件或使用付費素材。

- [MotionSites Dashboard](https://motionsites.ai/dashboards)：主工作區與次要控制區的資訊分層。
- [Aceternity Animated Modal](https://ui.aceternity.com/components/animated-modal)：內容與底部操作分區，繼續使用專案既有 MenuDialog。
- [Uiverse Input](https://uiverse.io/satyamchaudharydev/plastic-bobcat-37)：清楚的欄位邊界及聚焦回饋，保留原生 number／range。
- [React Bits Fade Content](https://reactbits.dev/animations/fade-content)：短淡入的節制方向；不採滾動觸發、模糊或額外動畫依賴。

## 本機入口及檢查

- 沿用 `http://127.0.0.1:4173` 現有服務與資料。
- `/admin/staff` → 編輯店員 → 形象照與相簿 → 選擇形象照／新增相簿照片。
- `/admin/menu` → 新增商品／服務或編輯商品 → 選擇商品圖片。
- `/staff-portal` → 形象照與相簿 → 選擇形象照。
- 實際查看 1280×720、1440×900 桌面及 390×844、320×568 手機視窗。320px dialog 寬度與 scrollWidth 同為 302px，完成／取消均在可視範圍；390px 本人專區 dialog／工作區／控制區沒有橫向溢出。
- 試用自由比例拖角（裁切框 824×404.8 → 734×334.8）、23° 旋轉超界提示及禁止完成、縮放方向鍵、重設、完成返回待存預覽、再次選圖取消保留原待存圖片、損壞圖片讀取錯誤及停用狀態。
- 10 次 Tab 焦點皆留在圖片編輯器；完成／取消返回選圖入口。Escape 修正後在店員／菜單入口都只關閉圖片編輯器，保留未儲存介紹，沒有連帶詢問關閉父層；另對父層按 Escape 仍會出現未儲存確認。
- 移除 1.5 MiB 提示後已在店員 dialog 與本人專區確認文字更新。
- 選圖及待存內容只在瀏覽器測試，沒有按儲存／發布；測試待存圖片與介紹已取消，沒有刻意新增或修改資料庫資料。
- 最小檢查：受影響 TSX ESLint；既有 `tests/unit/image-editor.test.ts` 1 案例通過。

## 未驗證與保留限制

- 本輪未重跑完整 build、CI／E2E，也未發布 Staging。
- 實體手機觸控／雙指縮放、Safari／iOS fallback、EXIF／透明圖片、大圖編碼及記憶體峰值仍由功能整合驗收確認。
- 處理中提示沿用既有 busy 狀態；未以延遲注入或大型圖片量測該狀態停留時間。
- 沒有修改資料載入或 API 請求程式；本輪沒有另做網路請求擷取及真實儲存上傳回歸，不能把本輪 UI 檢查當成遠端圖片發布的驗收證據。
