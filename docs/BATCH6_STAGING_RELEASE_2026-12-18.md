# 菜單圖片、店員熱門榜與排序：Staging 發布（2026-12-18）

使用者核准本輪合入 dev、先備份 D1 再升級及部署 Staging。main／Production 不操作，未調整 KDF、薪資公式、圖片政策或新增服務／付費資源。第五批人工驗收已依使用者回報通過。

## 入口與版本

- [Staging 登入](https://dev.oborozuki-in.net/login)：沿用既有帳號／密碼，不重設。
- [菜單管理](https://dev.oborozuki-in.net/admin/menu)：商品編輯 dialog 的「公開菜單顯示圖片」開關，儲存才生效。
- [公開菜單](https://dev.oborozuki-in.net/menu)、[雙榜](https://dev.oborozuki-in.net/rankings)；店員榜僅公開暱稱、照片、名次。
- 功能 commit `fb668d8`，由 origin/dev 自動部署；首輪功能 Worker `8987f462-f64d-404d-813e-0e54161d255a`，100% 流量。後續交付紀錄提交不變更前後端程式。原 Worker `011d5da8-6d02-43e9-a896-6f0024e6ce27`。
- 發布檔案僅本輪程式、0011、測試與相關規格段落，24 個檔案。其他對話的 AGENTS／歷史文件修改及 handoff 檔留在工作樹，沒有一併提交。

## 備份、升級與回復

已核對 Staging Worker `oborozuki-staging`、D1 `48d93de6-899a-4cd5-a627-df77852e599e`、私有 R2 `oborozuki-staging`；AUTH／MEDIA trial 與 PBKDF2 5,000 維持原值。

備份在 Git 忽略 `.wrangler/batch6-release/staging-before-0011.sql`，65,315 bytes，SHA-256 `236c16bdf7a011978fb1e0623d30fc918f0bce49176790828cbbdb13f8d4b7b3`；私密目錄 0700、備份及 D1 快照 0600，不納入提交。SQL 已匯入本機 SQLite 驗讀，integrity_check=ok、FK 無錯；以該實際備份演練 0011，39 個原表的既有列與欄位保持一致，既有 show_image 預設 1。

實際遠端只套用 `0011_menu_images_staff_rankings.sql`：7 commands／D1 3.02ms（非 Worker CPU），migration ledger 10→11。升級後、發布前再比對既有資料、四張商品圖片雜湊、綁定及外鍵，全數一致。沒有清庫或導入本機 E2E 資料。

回復優先用保留 0011 的相容 Worker；schema 為新增欄位／表／trigger，勿直接刪除。舊 Worker 不識別圖片關閉狀態及新店員榜，回復需先考慮顯示行為，不能當成完全等價。若需回復資料庫，先保存發布後新增或變更資料，再制定合併還原；不得直接舊備份覆蓋新資料。已測備份驗讀及本機升級演練，**未實際執行遠端全庫還原**。

## 實際驗證

發布前 `npm run ci:check`：lint、typecheck、30 files／110 tests、build 通過；沿用同版定向 E2E 及桌面排序補正證據，沒有另跑 KDF／CLI／圖片專項或完整雲端矩陣。[本機功能及驗證](BATCH6_MENU_RANKINGS_2026-12-18.md)。

正式網址抽查與清理結果記錄於下方發布完成註記；尚未人工驗收完成。雲端 CPU p50／p95／max、平台 outcome、記憶體峰值及高資料量仍未驗證；HTTP 成功與 D1 migration 時間不視為 Free CPU 通過。

## 發布完成抽查與資料保留

- 原有 ADMIN／STAFF 帳號正常登入、維持原密碼／角色；兩張店員形象照可讀。
- 用本輪唯一 `batch6-stage-*` 合成分類、商品及圖片完成正常 Canvas 上傳，再驗證取消零寫入、明確儲存關閉、重整保留原圖及後台預覽、公開圖片欄收起、再次開啟。開關操作只有商品 PATCH、零圖片 PUT／DELETE；POS 仍可點。
- 三位合成公開店員各一筆個人服務，由實際 POS 草稿儲存及結帳產生成交來源；正確得到名次 1／2／3、公開 API 僅 staffId／nickname／imageId／rank，沒有金額／薪資／帳號欄位；客人榜保留合計金額。
- 先暖空榜再成交，確認失效；重複讀取命中同一快取（expires_at／revision／result_json 未重寫）。隱藏、離職、作廢後立即排除合成人員，沿用原月份口徑。
- 實際遠端 Chromium 1280／390 px 操作雙榜，視覺次序 1／2／3、無水平溢出、無重新讀取／重試按鈕。多人並列、跨月等沿用同版本機證據，不擴大遠端矩陣。
- 清理僅本輪分類／商品、三位未綁帳號的合成店員／個人服務、訂單／客人、操作收據及一張新 R2 物件；使用精確 UUID、批次名稱與新物件 key 保護，不呼叫全域清理。沿用原已確認場次，沒有修改原場次、建立薪資結算或發放。正常管理操作稽核保留，不刪除原操作紀錄。
- 清理後再次比對所有原列原欄位，原 2 帳號、4 角色綁定、2 店員、1 場次、3 分類、10 品項、1 個人服務、6 媒體物件（2 店員圖／4 商品圖）及薪資表保持一致；既有訂單、客人與薪資業務表本輪開始時為空，清理後仍為空。四項「飲品茶點」及圖片 SHA-256 完全一致，FK 無錯。
- 正常登入／登出新增兩筆 Session，舊 Session 全保留；audit_events 69→87，為本輪正常操作紀錄。限流短期資料及快取／revision 按既有流程更新；無業務測試產物殘留。
- 公開 JS 資產 `/assets/index-DR5MnM6D.js` 雜湊與本機 build 相符；health、public staff／menu、POS、店員管理、payroll、rankings 及 staff rankings API 均回 200，綁定與安全變數保持一致。

店員熱門榜若顯示空狀態，代表目前沒有符合公開資格的本月有效成交；本輪合成業績已清理，不保留假榜單。可使用既有帳號正常 POS 成交後自行驗收。尚待使用者 Staging 人工驗收；本輪不代表雲端 CPU 或跨節點效能已驗證。main 與 origin/main 仍為 `dbcce0d8ec98af8d77752a3490999d368c005aed`。
