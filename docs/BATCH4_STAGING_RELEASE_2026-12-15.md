# 第四批 POS 與店員服務 Staging 發布（2026-12-15）

使用者本機人工測試基本通過，已授權整合 dev 並發布 Staging 供網路驗收。本輪包含第四批 POS／客人／紀錄／CSV／月消費榜、公開店員串接、POS 草稿 dialog 與同客多單，以及 STF-06／07、POS-12／13 店員服務。沿用現有登入帳密；不操作 main／Production、不重灌本機資料、不改 KDF／圖片政策或付費方案。

## 發布前檢查

- dev／origin/dev 起點 `6a600b0`；main 保持 `dbcce0d`。僅提交本批 source、migrations、tests 與相關文件片段；AGENTS、舊批次／設計及交接等其他對話變更留在工作樹。
- Staging Worker `oborozuki-staging`、D1 `48d93de6-899a-4cd5-a627-df77852e599e`、私有 R2 `oborozuki-staging`；原 active version `d35e21cc-2cff-439e-95c7-0ac568c52e8c`。原 Staging AUTH／MEDIA 開關及 PBKDF2 5,000 次保持。
- 本次 lint、typecheck、build、8 files／33 tests 定向 workerd 測試通過（4.53 秒）。既有本機 Chromium／人工證據沿用，不重跑無關 KDF、CLI 或全套雲端矩陣；自動建置依既有必要 CI。發布前既有 npm test 首次因沙箱 workerd 連接埠被擋；授權後發現兩個舊 migration 測試混用了歷史及最新 schema，修正目標版本並保留資料比對／新增最新欄位相容檢查後，25 files／94 tests 全通過（6.17 秒）。未新增額外 KDF POC 或 CLI 測試。

## 備份與資料升級

私有 D1 備份 `.wrangler/batch4-release/staging-before-0007.sql`，父目錄 0700、檔案 0600、Git 忽略；40158 bytes，SHA256 `d52301676f0c00c5715e351a30bdb05c0a1d70ca693f611826ba53d5187f819a`。備份已匯入獨立本機 SQLite，integrity_check=ok、foreign_key_check 無異常；預演 0007→0008→0009 後逐列比對舊資料通過。

Staging 已依序成功套用 0007／0008／0009；遠端回報 18 commands／2.34 ms、4 commands／0.39 ms、14 commands／4.62 ms，這是 D1 命令時間，並非 Worker CPU。0009 只新增相容欄位／表與六個穩定服務對應，保留 ID／價格／原單位／圖片／舊標籤；既有三個拍照／帶出場 seed ID 設為指定服務並遞增版本。沒有自動將自由標籤轉成個人服務，也不自動授予角色。

升級前：2 帳號、3 角色列、2 店員、3 分類、10 菜單（含飲品茶點四項）、6 媒體、2 店員插槽、4 菜單插槽、6 migration；營業場次為 0。不搬入本機整理過的分類、55 品項或 E2E 帳號／訂單；網路 POS 試用前請由 ADMIN 建立並確認營業場次，再依實際需求設定店員可提供服務。

回復方式：優先部署與 0009 相容的修復 Worker。0009 調整 appointment_sources 寫入契約，不能只退回舊 Worker 繼續寫入；若必須回復資料庫，先匯出最新資料並核對發布後增量，再決定 Time Travel／匯入。不得用本次舊備份直接覆蓋發布後新增交易。備份驗讀與升級預演完成，未執行遠端覆蓋還原演練。

## 發布及最小抽查狀態

功能 commit `a0f85d7`，發布／歷史 migration 測試相容修正 commit `f273bcc` 已推送 dev，自動部署觀察到 active Worker `c6b10a0f-837d-4f17-b508-9c193cd2c3ea`、100% 流量。實際公開 JS `/assets/index-BYXkJWgk.js` 與本機本次建置 SHA256 相同，新服務 API／結帳來源亦已實際運作。未讀取 Workers Builds 詳細日誌；部署成功依 active version、同版資源及 HTTPS 功能驗證。後續文件同步仍會觸發同功能自動部署，最終版本以交付回覆為準。

最小 Chromium／實際 API 抽查通過：

- 原 ADMIN／STAFF 帳號正常登入、本人服務表單、純 STAFF 存取 POS 回 403；未重設或更改密碼。沒有場次時「開新訂單」停用且提示正確。
- 一位合成店員設定 RP／拍照及個人服務；ADMIN 桌面／390px 編輯 dialog 正常，實際公開頁與公開 DTO 顯示個人服務且沒有管理 version。
- 合成跨午夜確認場次，POS 按原營業日選場；未選店員不列服務、選後列個人服務；桌面／390px 總計與儲存入口可操作。
- 明確儲存後重讀，個人服務單價 500→600、單位「次」→「回」列差異，確認 sync 後再結帳成功；同一開單及結帳操作重試無重複結果。指定服務業績來源兩筆、各有來源與成交金額，unit_minutes=NULL。
- 同一合成客人另開單沿用 customer ID、取消正常；消費摘要與 CSV 正確。未擴大為完整雲端矩陣。
- 第一次公開頁腳本錯把含價格的 li 當成獨立名稱文字，因此定位失敗；已清理當輪合成資料，再依實際 DOM 修正定位後同流程通過，未加長 timeout 或改產品程式。

兩輪合成資料均按本輪 UUID／建立者清理：店員、個人服務、場次、客人、訂單、來源、事件及操作去重資料無殘留。原帳號均登出 204，generic audit／登入紀錄正常保留；正常登入會清理過期 login_attempts／login_blocks，榜單 revision 保留正常遞增，不倒寫計數。沒有建立／修改／刪除 R2 物件。

最終比對通過：原有 2 帳號、3 角色列、2 店員、3 分類、10 菜單、6 媒體、2 店員插槽、4 菜單插槽及舊 Session／audit 列保留；新增欄位與明確的三個 seed 版本調整除外。四張飲品茶點圖片 SHA256 不變，foreign_key_check 無異常；私有結果 after.json。原兩個店員圖片插槽可讀取 HTTP 200。雲端 CPU／platform outcome／實際記憶體峰值尚未驗證，不以本機時間或 HTTP 成功推定 Free 效能通過。

## 驗收入口

- [登入](https://dev.oborozuki-in.net/login)，沿用原人工驗收帳密，未重設密碼。
- [POS 點餐結帳](https://dev.oborozuki-in.net/pos)
- [店員管理／服務設定](https://dev.oborozuki-in.net/admin/staff)
- [本人服務編輯](https://dev.oborozuki-in.net/staff-portal)
- [公開店員與個人服務](https://dev.oborozuki-in.net/staff)
- [營業規劃](https://dev.oborozuki-in.net/admin/schedules)
- [消費紀錄](https://dev.oborozuki-in.net/admin/orders)

功能／介面與本機測試細節見 [第四批交付](BATCH4_POS_2026-12-15.md)、[店員服務交付](STAFF_SERVICES_2026-12-15.md)。熱門榜算法及薪資費率／公式仍 TBD。
