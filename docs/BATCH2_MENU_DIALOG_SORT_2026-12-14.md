# 第二批人工驗收修正：dialog 與排序（2026-12-14）

最新狀態：本輪已提交 dev 並完成 Staging 自動部署與非破壞性抽查；下方本機階段敘述保留為歷史，發布結果見本文末「Staging 發布」。

## 狀態與範圍

依最新 AGENTS、SRS MENU-06 與 ROADMAP 頂端「第二批人工驗收修正」完成本機實作。第二批整體 Staging 人工驗收仍進行中，本輪不是雲端發布／驗收通過。本輪未提交、push、遠端 migration、部署或讀寫 Staging／Production；Staging 已保留的「飲品茶點」四項商品、圖片、其他人工資料與帳號完全不操作。沒有套件、binding、schema、KDF 或圖片規格變更。

工作樹原有 AGENTS、SRS、DECISIONS、BATCH1_ACCEPTANCE、DATABASE、設計文件及交接檔差異保留；API／ROADMAP 只補本輪段落。沿用既有菜單、媒體與版本控制，不重新初始化專案。

## 操作

- 分類改為清單，獨立「新增分類」、每列尾端「編輯」。商品／服務依分類分組，標明含飲品／茶點，獨立「新增商品／服務」、每列尾端「編輯」。兩類表單皆由原生 dialog 開啟，原欄位與計價單位保留。
- dialog 初始焦點進入名稱欄；Tab／Shift+Tab 首尾循環，關閉回到開啟按鈕（儲存後清單重建時改回新增入口）。手機可在 dialog 內捲動，頁面背景鎖定。取消／Escape／瀏覽器返回遇未儲存文字或選圖先確認；重整／關頁以 beforeunload 提醒。送出中禁止關閉；點 backdrop 不會關閉。確認放棄不發新增、PATCH 或圖片 PUT。
- BrowserRouter 會同步卸載 POP 對應的 dialog，故選單 dialog 的 POP guard 在 Router 掛載前註冊；只在 dialog 開啟時有 active guard，取消返回時依既有 Router 的 history idx 還原。沒有改換 Router。完整文件離開採瀏覽器原生 beforeunload，不能保證阻止系統強制關閉／瀏覽器終止。
- 圖片仍重用 prepareImage／WebP 與原媒體意圖：選圖只在本機處理，按儲存才送出；取消會終止處理並釋放預覽 URL。文字先存、圖片後存，失敗保留待存 Blob／key、顯示部分成功並可重試。圖片原有後端權限、結構驗證、版本與補償規則不變。
- 分類與每個分類內商品皆提供明確「⋮⋮」把手；滑鼠／觸控可拖曳，落點外框提示，移動中不寫入後端。把手支援上／下方向鍵，另有 44px 上移／下移按鈕。只在同一清單內落點；跨分類拖曳不改分類，歸屬仍由編輯表單修改。
- 一次只暫存一組排序，明示「尚未儲存」，其他組排序與編輯入口暫時停用。按「儲存排序」才一次提交、成功重讀後才顯示已儲存；「取消排序」只還原本機清單。失敗保留暫存並提示；版本衝突須取消／重新讀取，不默默採用新版本覆蓋別人。重新讀取前確認捨棄。

## API 與一致性

新增 ADMIN＋同源＋完成改密碼的 `PATCH /api/admin/menu/categories/order`、`PATCH /api/admin/menu/items/order`。body 為完整群組排序的 `entries:[{id,version}]`，商品另帶 `categoryId`；陣列位置正規化為 sort_order=0..N−1，不接收分類搬移或其他商品欄位。完整成功 204；重複／無效 entry 400，成員或版本不符 409，未知路由 404／已知錯誤 method 405+Allow 沿用。

單一 guarded D1 batch 重新核對 Session／ADMIN／憑證、群組成員數與每筆 owner／version，再只更新排序真的改變的列（version+1）、新增一筆群組稽核。全部成功或全部回滾；其他管理者新增／移動／修改其中任一成員，舊請求整組失敗，沒有部分成功或改寫名稱、價格、圖片。並發排序一成一敗。回應遺失／重讀失敗時保守顯示「尚未確認」，不自動以最新版本重送；重新讀取確認即可，不能以重試覆蓋他人。

沿用 JSON body 16 KiB，上限 200 entries／組是有界驗證與 payload 的技術限制，不是商品業務總數上限；超過時排序 API 明確拒絕，現有單筆編輯排序欄仍可用，未做大型清單分頁。既有 ID／欄位、0004 與媒體 schema 相容，不需 0005。

## 實際測試

- 本機 workerd：`menu-order.test.ts` 新增 4 tests，加既有 `menu.test.ts` 4 tests，合計 2 files／8 tests 通過。涵蓋權限、CSRF、400／405、完整成員／同分類約束、分類與商品順序持久化、公開順序、非排序欄位保留、過期版本整組拒絕、新增／移動成員衝突、稽核寫入失敗後全部回滾、並發僅一勝。既有圖片失敗重試、私有圖、角色撤銷與舊圖保留證據同步通過。
- Chromium：最終 5 tests／7.4 秒通過（三個本輪菜單案例＋兩個既有後台導覽／匿名入口案例）。驗證正確新增／編輯 dialog、名稱初始焦點、取消／Escape／返回未儲存提醒及焦點返回；分類與商品新增修改／重整；選圖零 PUT、合成圖片 503 保留待存圖並重試成功、取消選圖不更換舊圖片、公開下架顯示；滑鼠拖曳分類／商品、方向鍵與上移下移、一次儲存請求、合成排序 503 不顯示成功、實際另一位編輯者修改後 409 不覆蓋；重整清單與公開順序一致。
- 390×844 手機模擬使用 Chromium 實際 touchStart／touchMove／touchEnd（非僅派送 React handler）驗證拖曳、tap 排序與取消；連續 24 次 Tab 不離開 dialog，實際捲動到儲存鈕且可見，畫面無水平溢出。已檢視桌面／手機截圖。
- 測試曾找出原生 dialog 單用 showModal 在最後控制項 Tab 可移出，已補明確首尾循環；POP listener 晚於 Router 會先被卸載，已提前註冊並實測取消返回保留原 dialog／內容。另兩項測試修正為重整後等待清單實際載入、手機先開後台選單，未延長 5 秒斷言或跳過案例。捲動驗收先實際捲到儲存按鈕，不假設填寫備註後底部按鈕一定自動在畫面內。
- lint、TypeScript client／Worker／tools、Vite build、git diff --check 通過。未重跑無關 KDF、CLI、完整 E2E 或雲端矩陣。原第一批／T08／T10 雲端缺項不改記完成。

```sh
npm run lint
npx tsc -p tsconfig.client.json
npx tsc -p tsconfig.worker.json
npx tsc -p tsconfig.tools.json
npx vitest run --project workers tests/integration/menu-order.test.ts tests/integration/menu.test.ts
npm run build
npx playwright test menu.spec.ts admin.spec.ts --grep 'menu dialogs|menu ordering|menu mobile|admin navigation' --workers=1
```

本輪 Playwright 使用忽略的 `.wrangler/menu-batch2/playwright.config.ts`，重用 **本輪隔離合成本機狀態**，不把 fixture 指向 Staging 或日常真實資料。

## 本機預覽

<http://127.0.0.1:4173/login> → 合成本機帳號 `e2e-admin`（密碼為既有 e2e-preview fixture，另在交付訊息提供）→ <http://127.0.0.1:4173/admin/menu>。公開頁 <http://127.0.0.1:4173/menu>。本機資料不是 Staging 飲品茶點四項，不從雲端複製資料；可用合成分類／商品操作。

沿用前輪 `.wrangler/e2e-4fcd5ad2-e375-43f0-bcd7-03c72d7673cf` 的隔離 D1／R2，沒有清空舊本機狀態。本輪改用同埠 Vite dev 供熱更新並保持運行：

```sh
OBOROZUKI_TEST_STATE="$PWD/.wrangler/e2e-4fcd5ad2-e375-43f0-bcd7-03c72d7673cf" npm run dev -- --port 4173 --strictPort
```

預覽包含各次本機驗證的 `dialog-*`／`sort-*`／`touch-*` 合成項目；不是正式菜單。一般不需重新初始化或重新執行 e2e-preview helper（該 helper 會另建狀態）。

## 負載與剩餘限制

拖曳移動／落下、方向鍵或上移下移只改本機狀態，無 API；每次明確儲存一個 PATCH，成功後一個管理 GET。PATCH Session 讀取一次，再一個 D1 batch 共 6 statements（權限 guard、成員／版本 guard、排序 UPDATE、稽核及兩個 guard 清理）；UPDATE 只寫排序改變的列，另有索引維護寫入。首次會正規化既有排序數字，可能更新整組；後續通常只改移動區間。GET 沿用一次 Session 查詢＋分類／商品兩查詢。商品／分類沒有逐列 HTTP 寫入；不碰 R2、沒有密碼 KDF。公開讀取負載不變。

SQL 透過有界 JSON array 做查核與相依查找，最壞更新時仍有每列 JSON 查找成本，未作大規模清單效能承諾。本機 HTTP 經過時間不能當 Worker 雲端 CPU；本輪雲端 CPU／outcome／峰值記憶體「未驗證」。Safari、實體 iOS／Android 亦未驗證，現有七日清理 Cron 限制保留。

取得本輪 Staging 發布授權後，只需部署（無 migration），以既有帳號及既有「飲品茶點」四項做非破壞性讀取與必要合成排序／dialog 抽查；保存人工順序與圖片，不能重灌或清空。未取得授權前不推送 dev 觸發部署。


## Staging 發布（2026-12-14）

本次已取得 dev 提交／推送與 Staging 發布授權，禁止操作 main／Production。沿用本機 8 個整合測試、5 個瀏覽器案例及 lint／typecheck／build 證據，不重跑無關矩陣。程式與原 0004 相容，不執行遠端 migration。

發布前核對 Worker `oborozuki-staging`、D1 `48d93de6-899a-4cd5-a627-df77852e599e`、R2 `oborozuki-staging` 及現有三項 trial 變數，PBKDF2 仍為 5,000。基準版本 `b4823694-e3cf-470c-b223-94001703cede`。私密逐列快照與四張飲品茶點圖片的 bytes 雜湊留於 Git 忽略且受限權限的 `.wrangler/dialog-sort-release/`，不提交帳密、hash 或原始資料。

基準資料：users=2、roles=3、staff=2、categories=3、items=10、media=6（店員 2、商品 4）、migration ledger=4。「飲品茶點」焙茶／櫻花茶／和菓子／迎客茶點均在，四張匿名圖片皆 200。此次不新增、重設、清空或更新既有菜單／圖片／帳號；不以既有分類排序做成功寫入測試，以免正規化排序或遞增版本。

提交範圍僅 dialog／排序前後端、受影響測試與相應文件段落；SRS 只選 MENU-06，API 只選排序合約，ROADMAP 只選本輪發布段落。其他對話未提交差異保留。發布功能 commit `696bb6776a6ee4ad144d194e376f7465d6216482` 已推送 dev，自動部署 Worker `0f0dec19-1fa9-4229-ba06-fd261ca2d924` 100% 流量；後續純紀錄提交沿用同一份程式及自動部署。沒有執行 migration、重灌或 R2 寫入。

實際 Staging 抽查：

- 既有 ADMIN 透過一般瀏覽器登入、分類／商品獨立新增按鈕可開正確 dialog，名稱欄取得焦點，乾淨取消／Escape 關閉，不送出業務變更。
- 「飲品茶點」分類與焙茶各列編輯開啟正確內容；既有商品圖片可解碼。分類及商品排序暫存／取消零 mutation request、原順序保留。
- 兩個排序 API 都以刻意過期版本回 409 CONFLICT，交易回滾，沒有正規化既有排序或增加其 version。成功排序寫入／重新整理沿用本機證據，雲端未以既有人工資料做成功寫入測試，保留供使用者驗收。
- 390px dialog 可捲至儲存鈕，連續 24 次 Tab 保持在 dialog，無水平溢出。
- 公開頁四項飲品茶點均可見。初次精確 heading 名稱定位未計入推薦／限定標籤而失敗；改為項目名稱前綴、維持原 5 秒等待後通過，沒有改資料、程式或 timeout。原始失敗與修正結果皆留忽略目錄，不隱藏失敗歷程。
- 發布及抽查後，users／roles／staff／categories／items／media／兩種圖片插槽／migration ledger 與發布前逐列相同；四張飲品圖片 bytes 雜湊相同。bindings 也完全相同。原有帳密、角色、圖片、人工內容及排序保留；本輪沒有建立業務測試產物，僅登入 Session 已登出，保留正常安全紀錄。
- 本輪沒有取得雲端 CPU／outcome／峰值記憶體樣本，維持「未驗證」，不將 HTTP 成功視為效能驗收。實體手機／Safari 與既有 Cron 限制保留；第二批整體人工驗收仍待使用者回報。

驗收入口：<https://dev.oborozuki-in.net/login> → <https://dev.oborozuki-in.net/admin/menu>；公開頁 <https://dev.oborozuki-in.net/menu>。既有帳密不變。若程式有異常可回復發布前 Worker，保留現有 D1／R2；沒有 schema 回滾需求，也不以舊快照覆蓋發布後人工新資料。
