# 照片柔化與分類文字 · 2026-12-11

影響 PUB-01、STF-01、MENU-01／02。依店方要求減弱照片的裁切分界，保留低對比乾筆紋理，改成透明度連續淡出；分類文字向左5px、向上4px移至筆觸厚處，不移動連結點擊區。

素材 `public/design/photo-brush-soft-mask.webp` 為內建 ImageGen 編輯既有遮罩所得，768×768，保留alpha。最終提示：keep opaque filled black central55%, broad soft semitransparent feather on all four sides, gradual alpha255→0, low-opacity irregular dry-brush texture, no center hole or hard cutout, transparent exterior。PNG生成結果已檢查alpha：中心252、近邊帶45～212、外側0。照片主體不模糊，透出底下和紙。

截圖：桌面1440×1000、手機390×844，密度1。前後比較圖以同尺寸截圖同座標裁切並排，未縮放。檢查店員面部及餐點主體保持清楚，邊緣明顯比前輪柔和；分類文字兩字完整落在濃色筆觸內。320px無水平溢出；茶點分類連結可跳至#sweets；console errors為空。

Lint、client TypeScript與build已執行；本輪只改遮罩及分類文字定位，未重跑後端測試或Playwright CLI E2E。
