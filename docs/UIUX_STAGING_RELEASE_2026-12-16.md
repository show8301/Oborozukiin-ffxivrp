# UIUX Staging 發布（2026-12-16）

使用者已確認各步本機預覽，授權整合 dev 並部署 Staging。範圍為後台帳號／店員／菜單／營業規劃／訂單紀錄、POS、修改密碼、登入與本人專區的共用夜藍／和紙視覺，以及公開店員掛軸內的服務資訊整理。公開店員保留原照片／介紹／繪馬及手機展卷選人。

## 發布檢查

- 起點 dev 與 origin/dev 同為 `67381e7`，直接將本輪已確認變更提交 dev，沿用 dev → `oborozuki-staging` Workers Builds 自動部署。
- 本機 `npm run ci:check` 通過 lint、完整 typecheck、25 files／94 tests 及 build。首次在沙箱內因 workerd 開埠限制中止，授權沙箱外重跑後通過。
- 無 server、API、schema、migration、套件或部署設定變更；保留既有權限、Session、KDF、圖片規格、交易與計價。帳號新增／編輯改為 dialog，初始焦點／未儲存保護與 busy 鎖定依前輪本機紀錄驗證。
- 各步桌面／手機實測與未驗證範圍見 [店員管理](design/admin-preview-2026-12-15/README.md)、[公開店員](design/public-staff-preview-2026-12-15/README.md)、[管理延伸](design/admin-extension-2026-12-15/README.md)、[POS／密碼](design/pos-password-2026-12-15/README.md)、[登入／本人專區](design/staff-login-2026-12-15/README.md)。不重跑無關 KDF／CLI／完整寫入及圖片矩陣。
- 僅提交本輪 source、設計預覽與 UI_DESIGN 對應片段；AGENTS、API、DATABASE、DECISIONS、ROADMAP、SRS、舊批次文件、PUBLIC_DESIGN_SYSTEM 及交接等其他變更留在工作樹。
- 不匯入本機合成資料、不執行遠端 migration、不重設既有帳密，不操作 main／Production。雲端 CPU／platform outcome 未量測，不推定 Free 效能驗收通過。

## 驗收入口

- [登入](https://dev.oborozuki-in.net/login)
- [店員管理](https://dev.oborozuki-in.net/admin/staff)
- [帳號與權限](https://dev.oborozuki-in.net/admin/users)
- [POS](https://dev.oborozuki-in.net/pos)
- [本人資料](https://dev.oborozuki-in.net/staff-portal)
- [出勤回覆](https://dev.oborozuki-in.net/staff-portal/schedules)
- [公開店員](https://dev.oborozuki-in.net/staff)

沿用既有 Staging 帳密及角色，本人頁需綁定店員。發布版本與線上抽查結果於部署完成後補記。

## 實際發布及線上抽查

功能 commit `763d3f0` 已推送 dev。Cloudflare Workers Builds `584cb738-5dfa-47be-b9a0-8854bad09ae7` 顯示就緒，Worker 版本前綴 `07afef40` 接收 100% 流量（台灣時間 2026-12-16 00:50）。Staging 原 D1 `48d93de6-899a-4cd5-a627-df77852e599e`、R2 `oborozuki-staging` 與 STATIC_CONTENT 綁定已於部署前儀表板核對；未變更設定或資料。

線上 `/assets/index-Bag4SGKN.js`、`/assets/index-Do5d5dQ1.css` 都是 HTTP 200，SHA256 與通過本機檢查的產物完全一致。health 200。一般非瀏覽器導覽 `/login` 404 符合既有 SPA fallback 契約，真實瀏覽器直接導覽正常。

沿用 Chrome 既有 trial-admin Session，桌面店員列表／約 80% 編輯 dialog、帳號新增 dialog 開啟關閉、POS 場次空狀態正常；390px 修改密碼表單、手機導覽及本人資料正常，主頁寬度 390／scrollWidth 390。本人出勤頁真實空場次狀態正常。公開店員保留照片與介紹，服務內容及「棉花糖 20,000 Gil ／ 次」由真實資料顯示；手機展卷選人開啟正常。未登入的登入入口已顯示新視覺。

本輪線上抽查未填入／送出資料、未建立合成產物、未上傳圖片、未改密碼或重排，因此無需資料清理。未重驗完整帳號生命週期、交易結帳、實體手機、其他瀏覽器及雲端 CPU；先前功能人工驗收與本機 UI 驗證紀錄保留。Wrangler CLI 本輪無登入，部署透過已連接的 Workers Builds，結果由儀表板及實際資源比對確認。

本紀錄後續同步 dev 僅為文件更新，會再觸發相同功能的自動部署；不把後續 UUID 當作另一次功能修改。回復可對 dev 提交反向 UI 修正，再由同管線發布；本輪無資料 migration，勿還原 D1／R2 或覆蓋發布後人工資料。
