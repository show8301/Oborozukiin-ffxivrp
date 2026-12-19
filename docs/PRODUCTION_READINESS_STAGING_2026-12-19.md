# Production 啟用修正：Staging 發布

2026-12-19。使用者核准僅提交／推送 dev 觸發 Staging 自動部署，供 Safari 圖片與相關流程驗收。main／Production 不操作，不建立 show8301、不呼叫正式初始化、不新增備份功能。無新 migration，Staging 已核對 0001～0011。

## 範圍與發布前狀態

- 起點 dev／origin/dev `10de61c`；原 Staging Worker `79909928-3c6c-4965-9414-283648a46c59`。
- 保留 D1 `48d93de6-899a-4cd5-a627-df77852e599e`、私有 R2 `oborozuki-staging`、原有帳密／角色及資料；不匯入本機資料。發布前 users=2、staff=2、migration=11，到期清理候選=0。
- Staging 繼續使用原 AUTH／MEDIA trial 及 PBKDF2 5,000；新增 DEPLOYMENT_ENV=staging、MEDIA_CLEANUP_ENABLED=enabled 及每小時第 17 分鐘 Cron。Production 配置程式僅納入版本，不套用正式環境。
- 同版有效本機證據：ci:check 32 檔／116 項、初始化 CLI 五項、Chromium／WebKit 八項 E2E；後續開發最佳化修正已補 lint／型別／build 與 4173 桌面手機選圖取消抽查。不重跑無關矩陣。
- 提交只納入本輪程式、套件、測試及對應文件段落；AGENTS、歷史規格／UI 文件及 handoff 等其他對話變更留在工作樹。

## 驗收入口

- [登入](https://dev.oborozuki-in.net/login)：沿用既有帳密。
- [菜單圖片](https://dev.oborozuki-in.net/admin/menu)：商品尾端編輯 → 選圖預覽 → 儲存。
- [店員圖片](https://dev.oborozuki-in.net/admin/staff) 或 [本人圖片](https://dev.oborozuki-in.net/staff-portal)：沿用原入口與權限。
- Safari 若 Canvas 無法輸出 WebP，自動使用同源 WASM encoder；不需手動切換。取消不送圖，上傳失敗保留舊圖／待存內容。

## 發布結果

功能 commit `3aafe809b5802604ecc7bc2a6c675e60215b04f6` 已推送 dev，自動部署 Worker `0cf46c44-cfdd-4c8b-a403-5fae1f56081b`、100% 流量。線上 `/assets/index-B229SMhr.js` SHA-256 與通過本機檢查的產物一致。DB／R2 綁定與 AUTH／MEDIA／5k 原值核對通過；新增環境／清理 flags 與 `17 * * * *` Cron 已由 Cloudflare API 確認。後續本文件同步會再次由同一 dev 管線部署相同功能，實際最後 UUID 於交付訊息提供。

- 既有管理帳號登入成功，頁面 CSP／DENY／nosniff／no-referrer 正常。使用 WebKit、390px、強制 Canvas 回傳 PNG，實測同源 WASM fallback；選圖零上傳、按儲存上傳、重讀、替換、舊圖七日退休時間、503 保舊圖／待存內容與重試、取消零寫入均通過。沒有以重新編碼外部服務替代。
- 既有店員帳號登入、本人形象照 fallback 預覽及取消通過，沒有圖片／本人 mutation，GET profile 前後相同。兩種帳號未重設密碼、未變更角色，測試 Session 已登出。
- 每輪建立一個隱藏且下架的可辨識合成品項；兩次定向圖片抽查各兩個 R2 成品均依本輪 UUID／upload key／物件 key 確認後刪除，品項／媒體／插槽也已清理。未建立訂單、店員或薪資，正常操作稽核保留。
- 發布前後既有六張圖片全部 200、SHA-256 一致，包含飲品茶點四項及店員圖。D1 以私密摘要比對 33 張非暫態表：無變更；原帳號／角色／店員／菜單／場次／訂單／薪資／媒體及 migration 保留。Session／登入限流／正常操作稽核為預期暫態異動，不刪舊紀錄；未匯出備份或保存表內帳密／薪資全文。
- 初輪捕捉一次 WebKit `/api/auth/me` access-control 訊息，當輪合成資料已清理。獨立快速與就緒後換頁診斷未再出現 pageerror：快速離頁見 request cancelled，後續 me 為 200；等待登入實際頁面就緒再完整補跑圖片流程，保留相同錯誤斷言，結果通過。尚無持續故障證據，不能完全定論最初訊息原因；未為此降低安全標頭、加長 timeout 或略過斷言。原生 Safari／iOS 人工驗收尚待使用者進行，不以 WebKit 自動化當成全部實體裝置驗收。現有 CPU 餘裕採使用者人工確認完成，本輪不補造新版本 CPU 數字。

本輪不作資料庫復原、全域清理或重設帳號。若需程式回復，優先回復相容 Worker；Worker rollback 不會還原 D1／R2。新 Cron 的自然七日到期尚待觀察。
