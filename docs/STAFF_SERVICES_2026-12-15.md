# 店員可提供服務、個人服務與 POS 本機交付（2026-12-15）

2026-12-15 發布更新：使用者本機人工測試基本通過，已整合 dev／Staging，0007～0009 升級、必要抽查與清理通過；下列僅本機內容為當時證據。遠端 migration／部署／抽查結果見 [發布紀錄](BATCH4_STAGING_RELEASE_2026-12-15.md)，不推定雲端 CPU 通過。

依 SRS STF-06／07、POS-12／13。已完成本機實作及定向測試，待使用者驗收；未提交、推送、遠端 migration 或部署。Staging 仍為第三批。AGENTS.md 本輪未修改，原有其他對話變更保留。

## 操作預覽

沿用 [本機登入](http://127.0.0.1:4173/login) 與既有本機帳號，密碼未變。帳密只留在 Git 忽略的 `.wrangler/batch4-local/credentials.txt`，本文件不收錄。

1. [管理店員](http://127.0.0.1:4173/admin/staff)：列表尾端「編輯」，約 80% dialog；原有欄位、形象照／相簿、RP 勾選保留，新增拍照／帶出場勾選及個人服務名稱、Gil 單價、單位。文字按「儲存」，圖片沿用獨立「儲存圖片」，選圖不會先上傳。關閉未儲存內容會提醒。拖曳把手或上下按鈕調整後，按「儲存排序」。
2. [本人資料](http://127.0.0.1:4173/staff-portal)：STAFF 且有綁定的本人可維護相同服務設定；主體版面保留，移除自由輸入擅長服務欄位。
3. [菜單管理](http://127.0.0.1:4173/admin/menu)：服務仍由既有菜單管理名稱、價格、計價單位及上下架，新增穩定「服務資格對應」。代碼唯一，不靠名稱比對；對應項目須勾選指定店員服務。未對應的舊合成指名品項保留，POS 不會任意開放給所有人。
4. [POS](http://127.0.0.1:4173/pos)：指名服務先選店員，再列可提供 RP／拍照／帶出場及其個人服務；切換不清除右側。點一次一單位，右側調量，未儲存不寫入。保存後照原流程檢查／確認變更、核對新總額及逐單結帳。
5. [公開店員](http://127.0.0.1:4173/staff)：沿用既有選人方式，個人服務顯示名稱／價格／單位；無項目顯示空狀態，不再展示舊擅長服務標籤。

本輪合成驗證店員、帳號、個人服務、訂單、客人及圖片已清理，沒有留下新正式定價。人工試用可直接編輯既有本機店員。新拍照／帶出場資格預設未勾選，需本人或 ADMIN 明確設定，不替既有店員自動勾選。

## 最小相容資料與介面

新增 `0009_staff_services.sql`，不改 0001～0008：

- `staff_profiles.version` 與 `offerings_json`；既有 `rp_levels_json` 直接決定 RP 資格。`services_json` 不刪、不轉收費。
- `menu_items.service_code` 可空，六個唯一代碼：RP_LIGHT、RP_MEDIUM、RP_HEAVY、PHOTO_UNSIGNED、PHOTO_SIGNED、OUTING。RP 依既有 kind 明確回填，兩種拍照／帶出場只對應 0004 的三個穩定種子 ID，設 `is_appointment=1`；不比對名稱，不改價格、ID、分類及圖片。單位使用現有 `unit_label`，不再由程式強制改為 20 分鐘。舊 RP 實際存值若為「份」，本輪亦保留，可在菜單明確修改。
- `personal_services`：獨立 UUID、staff FK、名稱、非負安全整數價格、單位、版本及刪除時間。刪除為軟刪除，不復用已刪 ID；改名與同名不會混淆來源。當前採每位 20 項、名稱 100 字／單位 40 字與既有 JSON body 大小限制，作為請求／D1 batch 保護，非服務數量／薪資規則。
- 相容重建 `appointment_sources`：`source_type + source_id`、可空 menu/personal FK、staff、quantity、unit_label、amount、snapshot；舊 unit_minutes=20 及 snapshot_json 原樣複製，新來源 unit_minutes=NULL。以 order JOIN 可查成交時間與 COMPLETED／VOIDED，保留來源，不做薪資或熱門榜。
- 新明細為 `{menuItemId: UUID, staffId, quantity}` 或 `{menuItemId:null, personalServiceId:UUID, staffId, quantity}`，兩種來源互斥。舊菜單 payload 仍可用。快照新增 unitLabel，保留 unitMinutes 相容欄位。合併鍵為來源類型／ID＋店員；前端不提交可信價格。
- 本人／ADMIN 原 profile PATCH 擴充 `version, offerings, personalServices`；個人服務為完整可用清單，省略不改、空陣列刪除。新增設定必須提供 profile version，服務 owner／刪除狀態與 profile CAS、權限再查、稽核同一原子 batch。舊欄位 payload 相容，仍有提交時 CAS，舊 client 未帶版本無法保證跨畫面 stale-edit 偵測；本輪 UI 均帶版本。
- `PATCH /api/admin/staff/order {entries:[{id,version}]}` 檢查完整集合／版本，單一交易更新排序；只更新順位改變的列，失敗不顯示成功。
- `/api/pos/catalog` 一批載入店員 RP／資格與個人服務。`serviceCategoryId` 優先保留既有種子指名分類 ID；該分類不存在時才取明確服務對應分類，所有菜單服務暫停／未對應時仍可操作個人服務，不以分類字串判資格。指定服務在該頁籤集中呈現，一般分類只列非指名品項；原菜單分類不重寫。
- 公開列表／詳情 DTO 只擴充必要公開服務欄位，無帳號、profile version／管理狀態；舊 services 欄位相容保留但前台不依賴。資格仍為在職且公開。個人服務不加入全站公開菜單。

資格、owner、上下架或刪除失效於後端拒絕新增／增加；已有 OPEN 的失效明細允許保留／減量保存，結帳列出將移除項目，須確認 sync。改名／單位／單價差異同樣提示；正式提交再次核對訂單、菜單、個人服務、店員資格版本及 Session／角色。離職店員個人服務也可正常確認移除。成交快照與舊業績不回寫，不使用數量乘 20。

## 實際本機證據

- workerd 定向整合：8 files／32 tests 通過（3.52 秒）；後續補離職個人服務同步移除後，POS／服務 2 files／18 tests 通過（1.73 秒），合計 33 個不同測項。範圍為 staff-services、staff-services-migration、pos、pos-migration、pos-multiple-migration、auth-staff、menu、menu-order。涵蓋新庫、0008 升級與舊快照／時間來源保存、本人／ADMIN／純 POS 權限、偽造來源／店員、價格單位改動、取消提供／刪除／離職、空單／0 Gil／安全大數量、版本、成交重試、排序一致性及既有菜單／圖片必要回歸。
- Chromium 實際 API 操作：本人新增／修改後重整、ADMIN dialog 桌面 1280×900／手機 390×844、原資料編輯、圖片選擇零上傳→儲存一次 WebP 上傳、公開頁實際服務、POS 先選店員、不同資格、切換保留明細、同來源合併、明確儲存→重開→改價／改單位確認→結帳通過。4 筆指定服務業績均有來源／金額、unit_minutes=NULL。
- UI 拖曳把手與明確儲存使用受控成功回應，避免修改現有店員順序；真實 D1 原子排序、GET 順序與 stale／權限拒絕由 workerd 整合驗證，未宣稱這段為瀏覽器端真實 D1 排序驗收。
- 版本化 `pos-quantity.spec.ts` 1 case 通過（2.2 秒），涵蓋未選不列、單位、同服務同店員合併／不同店員分列、一般品項 staffId=null、零選品請求、503 保留草稿及手機總計捲動。mock 資料僅瀏覽器，不灌入 D1。
- lint、typecheck、build 通過；Worker 233.08 kB（gzip 58.72）、client JS 366.52 kB（gzip 113.14）、CSS 36.49 kB（gzip 7.50）。大小不是 CPU／記憶體實測。
- 既有 9 帳號、9 角色列、16 店員、13 客人、17 訂單、1 舊業績來源、21 場次、55 菜單、8 媒體及原插槽關聯保留。升級前私有備份 `.wrangler/batch4-local/before-0009.json`；升級後／合成測試清理後逐列比對既有資料一致，FK check 無錯。合法登入會留下 Session／登入稽核，測試成交會遞增榜單 cache revision，沒有逆寫此遞增值。
- 環境阻擋：初次 workerd／Chromium 因沙箱連接埠與啟動限制失敗，授權後正常執行。一次私有 UI 清理輔助腳本誤引用不存在的 media_operations，已修正並限定來源清理殘留兩位本輪合成店員，再跑流程及舊資料比對通過。未加長等待或略過測項宣稱通過。

## 請求、D1 與限制

- 選店員／分類／品項／增減／個人服務表單草稿全在瀏覽器；實測 POS 選品段 0 請求，不加輪詢。保存及結帳請求數維持既有流程：一次 mutation，接詳情／列表更新；未修改已存單直接進 check。
- catalog 每次 D1 從原 4 statements→5（不含 Session），新增單次個人服務查詢；非逐店員／逐服務請求。本人／公開／管理 profile SQL 以 staff 索引聚合個人服務，不產生 N+1 HTTP／D1 round trips。傳輸／記憶體增量與當前可用服務總數成正比。
- check 的內部 catalog 省略不需要的場次查詢：菜單 2＋店員 1＋個人服務 1，再讀訂單；相較舊版多讀服務資格。sync／complete 以同一份 catalog 產生 token 與提交 guard，避免第二次目錄讀取混合版本；三個來源集合以 JSON 一批 guard，不逐明細查詢。
- profile 儲存一個 PATCH，一個原子 batch：owner／CAS guard、軟刪除及每個可用服務最多一個 upsert，再更新 profile／稽核。未改動服務不增寫服務列。排序為一個 PATCH、一個集合 guard＋UPDATE＋稽核，不在 pointer move 寫 D1。圖片 R2 流程與政策不變。
- CPU 密集部分僅既有 SHA-256 token、JSON 與清單處理，無 KDF 改動、轉碼、新套件／服務或薪資運算。雲端 CPU、platform outcome、實際記憶體峰值、大規模資料與真實手機觸控未驗證；不把本機耗時當雲端 CPU。完整 KDF／CLI／雲端矩陣未重跑。
- Staging／Production 均未操作，遠端仍未驗證。將來發布要先備份並套 0007→0008→0009，再部署相容 Worker。0009 改過來源表插入契約，不能只退回舊 Worker 而繼續寫新表；回復須使用相容版本或在確認無新資料時恢復備份，不能覆寫發布後新增資料。

熱門榜算法及薪資費率仍 TBD。本輪無需新增業務決策，待使用者本機驗收後另行授權 Staging。
