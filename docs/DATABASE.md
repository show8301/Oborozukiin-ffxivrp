# D1 資料庫設計草案（非 migration）

## POS 作廢審核（沿用 0014）

沿用 order_events 的 actor_id、occurred_at 及 detail_json.detail。VOID_REQUEST 的事件 ID 為申請 operationId，VOID_REVIEW 以 application 關聯原事件，保留 decision 及駁回 reason。尚無對應審核事件者為待審。申請與駁回只增加訂單版本並記錄事件、收據與稽核。寫入同一 D1 batch 核對資格、版本、成交及待審狀態，核准併入 VOID 交易。沿用訂單事件索引；跨場次清單由 ADMIN 手動載入，需篩查歷史事件，沒有輪詢。

## 0014 席料（僅本機）

`0014_seat_fee.sql` 只新增 orders.charge_kind。既有列預設 MINIMUM，不依金額猜測；新開單明寫 SEAT，CHECK 限制此類 minimum_charge 只能 0 或 30000。舊 OPEN 第一次明確選擇後，以同一筆版本保護更新種類、金額及總額，事件保存前額。成交、作廢與既有薪資快照不回填。新快照包含種類及原欄位金額。公共盈利加一次，客榜用 total，指名來源不含席料。

升級先核對環境、舊單與快照，先套欄位再發布，切換期間暫停 POS 寫入。未產生新制資料時可保留欄位回退舊程式；已有新制寫入時須用識別種類的相容版本修復，避免舊程式誤標或改價。不可直接刪欄、反算或覆蓋後續成交。

## 0013 個人服務排序（相容升級）

- `personal_services.sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order >= 0)`；新增 `(staff_id, deleted_at, sort_order, id)` 索引。
- 舊可用服務依原 profile 索引的 ID 順序建立每位店員的 0 起算位置；原本沒有保存的手動順序無法追溯還原。刪除紀錄保留。
- PATCH 按輸入陣列位置 upsert 排序，保留穩定服務 ID；不改訂單、成交／業績或薪資快照。既有欄位與 API 相容。
- 詳見 [個人服務排序紀錄](PERSONAL_SERVICE_ORDER.md)。


## 0012 月曆相容升級（2026-12-19）

新增 calendar_policy(id=1,effective_date)、business_dates.calendar_date（nullable、partial UNIQUE）與 business_date 索引。原日期／MAYBE／備註／快照不回填。固定日期 UUID 首次修改／開單／出席確認落地，讀月份不建場；新日期單場、既有多場保留。trigger 防止已有訂單或薪資日期轉店休、重開重疊及新同日多場；操作沿用 schedule_operations／events、版本及 guarded batch。詳見 [交付](CALENDAR_AUTH_2026-12-19.md)。


## 2026-12-19 初始化與清理（本機）

無新 migration，沿用 0001～0011。受控 initializer 將 auth_bootstrap／staff_profiles／users／user_roles／audit_events 放在單一 D1 batch，首次密碼 must_change_password=1；並發／重試不重建或覆寫。人物副店長、不公開及三角色依使用者核准，不改其他人員職位。清理沿用 media_objects 狀態、到期與插槽引用，不刪帳號／成交／薪資快照。[本機與未驗證項目](PRODUCTION_READINESS_2026-12-19.md)。


2026-12-18 發布更新：使用者已核准本輪 dev／Staging 發布；功能 `fb668d8`、D1 備份驗讀／0011 升級、圖片開關與店員榜／排序抽查及合成產物清理完成，既有資料保留。[入口與發布紀錄](BATCH6_STAGING_RELEASE_2026-12-18.md)。尚待 Staging 人工驗收，雲端 CPU 未驗證，Production 不變；下方「僅本機／尚未授權發布」為本輪發布前紀錄。

## 2026-12-18 0011 菜單圖片及店員榜（僅本機）

`0011_menu_images_staff_rankings.sql`：menu_items.show_image INTEGER NOT NULL DEFAULT 1 CHECK IN(0,1)，獨立於 is_public／is_active，不改 media_objects／menu_image_slots；staff_ranking_cache(month PK,result_json,expires_at,revision) 與客人 ranking_cache 分離，各環境 D1 隔離。result_json 僅公開 DTO，沒有業績金額。重用 ranking_state，店員公開／在職／暱稱實際改變、形象照 slot 0 新增／刪除／更新 trigger 同交易提升 revision；成交／作廢沿用既有失效寫入。快取命中核對 revision，寫回 CAS 防止資格變更期間重新發布舊結果。

彙總 appointment_sources 成交來源（MENU／PERSONAL、staff_id、amount），JOIN orders COMPLETED 與 completed_at 的台灣當月範圍，資格篩選先於 rank()。不讀菜單現價／名稱或薪資資料，不新增第二套業績帳。使用既有 orders_completed 與來源 order_id 複合主鍵／店員與形象照索引；無新增索引。新庫及 populated 0010 升級／原欄位保留／FK 已測，日常本機備份後套用，未遠端 migration。[實測與限制](BATCH6_MENU_RANKINGS_2026-12-18.md)。


## 2026-12-16 第五批本機進度

第五批新增本機 `0010_attendance_payroll.sql`：相容職位、orders.minimum_charge、獨立實際出席、精確結算／來源快照、發放、原領取者債務及後場沖銷帳本。詳 [實際結構及相容性](BATCH5_PAYROLL_2026-12-16.md#實際資料模型與相容性)。下方候選薪資模型由本輪實作取代；未遠端 migration。


2026-12-15 最新發布狀態：第四批與店員服務已整合 dev／Staging，0007～0009 遠端升級、必要抽查與合成產物清理通過；[發布紀錄](BATCH4_STAGING_RELEASE_2026-12-15.md)。下方僅本機及未發布字樣為各輪歷史，Production 不變，雲端 CPU 未驗證。

2026-12-15 最新發布狀態：第四批與店員服務已整合 dev／Staging，0007～0009 遠端升級、必要抽查與合成產物清理通過；[發布紀錄](BATCH4_STAGING_RELEASE_2026-12-15.md)。下方僅本機及未發布字樣為各輪歷史，Production 不變，雲端 CPU 未驗證。

## 2026-12-15 店員服務：最新資料相容設計（本機已實作）

依 STF-06／07、POS-12／13，取代下方歷史固定每節 20 分鐘的服務／業績假設。新增 0009：菜單 serviceCode 明確對應六種資格、個人服務 UUID／owner／單位／軟刪除；profile version 與資格、服務 CAS；appointment_sources 區分 MENU／PERSONAL，保留舊時間欄位及 JSON，新成交僅記數量／單位／金額與快照，不推算服務時間。原菜單 ID、價格、圖片、帳號與訂單不清除。

本人／ADMIN profile PATCH 擴充 version、offerings、personalServices；ADMIN 新增 PATCH /admin/staff/order。POS 明細保留 menuItemId，個人服務使用 menuItemId=null＋personalServiceId，來源互斥；catalog 批次附資格與服務、serviceCategoryId；check／sync／complete 檢查 owner／現價／狀態／資格及提交版本。公開店員列表／詳情附個人服務名稱／價格／單位，不公開管理或帳號資料。完整 schema、payload、相容方式及證據見 [本輪交付](STAFF_SERVICES_2026-12-15.md#最小相容資料與介面)。尚未遠端 migration／部署，熱門榜及薪資不在本輪。

2026-12-12 Canvas／PBKDF2 接續任務沒有 schema 或 migration 變更。既有 `password_hash` 以算法／版本／白名單參數讀取新舊格式；未移轉真實憑證。媒體 intent 增加 `STAFF_AVATAR_INTENT`／`STAFF_PHOTO_INTENT` 稽核，允許同內容／用途且從未發布的 RETIRED intent 釋放 upload_key 後受控重試，保留舊物件清理及歷史；曾成功發布的已撤下 key 不復活。既有 guarded writes、唯一鍵、五張插槽與七日 retirement 保留。Staging 合成資料已清空，原三筆 migrations 不變。[實測及回滾限制](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)

以下欄位為候選邏輯模型。AUTH、STF、Media 的第一批 migration 設計見本節後方，需先通過相關審查閘門。POS 業績與 PAY schema 仍依賴 SRS T01–T04，MENU 計佣屬性依賴 T02。SQLite/D1；ID 建議 UUID TEXT，金額 INTEGER Gil，UTC 時間統一 INTEGER epoch milliseconds；布林值 0/1；必要欄位 NOT NULL、外鍵與 CHECK。所有金額計算需檢查 JS 安全整數範圍及乘加溢位。

2026-12-11 更新，AUTH-05／06 已核准帳號正規化與復職政策。`username_key` 依英文字母大小寫不敏感判斷唯一性。復職沿用原 staff/user ID 與歷史關聯，原子完成必要狀態、重設憑證、強制改密碼、Session 撤銷及稽核。已綁帳號維持原本人，需防止解除後再綁定他人及並發繞過。依既有資料與 trigger 評估是否需要新增 migration，所有已套用 migration 保留，升級與重放都需驗證。

| Table | 候選欄位（除 id 外） | 約束與用途 |
|---|---|---|
| users | username, password_hash, staff_id nullable, is_active, must_change_password, created_at, updated_at | username canonical unique；staff_id unique nullable |
| roles | code, name | code unique，固定 STAFF/POS_OPERATOR/ADMIN |
| user_roles | user_id, role_id | composite PK |
| sessions | user_id, token_hash, created_at, expires_at, revoked_at | token_hash unique；user_id index |
| staff_profiles | character_name, nickname, position, avatar_key, introduction, keywords_json, services_json, rp_levels_json, sort_order, is_public, employment_status | position enum；標籤 JSON 經 schema 驗證 |
| staff_photos | staff_id, object_key, sort_order | 外鍵；最多 5 張須防併發 |
| worlds | name, is_active | unique name；官方清單來源待核准 |
| customers | character_name, normalized_name, world_id, hide_ranking, created_at | unique(world_id, normalized_name)；改名/轉服政策 TBD |
| menu_categories | name, sort_order, is_active | name unique（規則待核准） |
| menu_items | category_id, name, description, image_key, price, sort_order, is_active, is_public, game_item_name, internal_note, is_limited, is_recommended | price>=0；歷史引用不得刪除 |
| orders | customer_id, status, total_amount, note, created_by, created_at, completed_by, completed_at, cancelled_by, cancelled_at, voided_by, voided_at, void_reason, version | 狀態及金額 CHECK；唯一 OPEN |
| order_items | order_id, menu_item_id, item_name_snapshot, unit_price, quantity | quantity>0；業績欄位待 T02 |
| business_dates | business_date, starts_at, ends_at, response_deadline, status, created_by, decided_by, decided_at, version | ends_at>starts_at；一日一場為候選，非已確認限制 |
| staff_availabilities | staff_id, business_date_id, availability, note, updated_by, updated_at | unique(staff_id,business_date_id) |
| audit_events | actor_user_id, action, entity_type, entity_id, occurred_at, change_json | 禁止存密碼、token、非必要薪資敏感資訊 |
| ranking_revision | scope, revision | 候選：快取版本控制，隱藏/作廢同批更新 |

共通 created_at/updated_at 視需求補充。歷史關聯採 RESTRICT 或軟停用，不 cascade 刪除交易。無必要不建立 ranks、inventory、attendance、group_orders。

## 階段 2 首批本機 Migration

已新增 `0001_staff_auth.sql` 和 `0002_staff_media.sql`。沿用參數化 SQL 與 D1 原生 binding。使用 `npm run db:migrate:local` 套用，0001／0002 已依前次授權套用兩個託管環境；0003 本輪僅於隔離本機驗證。下表說明欄位與約束的設計來源。

| 候選 Migration | 資料表與約束 |
|---|---|
| `0001_staff_and_auth.sql` | 先建 `staff_profiles`，包含已確認的文字欄位、職位、標籤、排序與公開／在職狀態。四職位與狀態用 CHECK，標籤型態及值由 service 驗證，提供公開查詢索引 `(employment_status, is_public, position, sort_order, id)`。圖像關聯由下一批加入。 |
| 同批帳號及授權 | `users` 保留顯示帳號與 `username_key UNIQUE NOT NULL`，正規化依 AUTH-05 大小寫不敏感。帳號各可綁零或一位店員，`staff_id UNIQUE NULL` 外鍵 RESTRICT，店員資料可先建立，已綁帳號依 AUTH-06 維持原本人。加入 `password_hash` 版本化格式、`credential_version`、`is_active`、`must_change_password` 與 UTC 時戳。店內職位與系統角色分開。已以 migration 種入 `roles(code PK, …)`，透過 `user_roles(user_id, role_code)` 複合主鍵形成多對多，另建 `(role_code, user_id)` 索引供角色管理與最後 ADMIN 檢查。 |
| 同批 Session 及稽核 | 一帳號可有多個 `sessions`。存 `id`、`user_id` 外鍵、`token_hash UNIQUE`、建立時憑證版本、`created_at`、`expires_at`、`revoked_at`，檢查時間順序。對 `(user_id, revoked_at)`、`expires_at` 建索引，以撤銷和預留後續保留期清理。`audit_events` 採允許清單記錄 actor、事件、目標、request ID 與 UTC 時間。bootstrap 完成標記用單列約束，維運操作可記系統行為人。保留期與稽核可見範圍待核准。 |
| `0002_staff_media.sql` | 候選 `media_objects` 記不可變物件 ID/key、店員 owner、經驗證的 MIME／大小／尺寸、上傳狀態與清理狀態。`staff_image_slots` 使用 `PRIMARY KEY(staff_id, slot)` 與 `CHECK(slot BETWEEN 0 AND 5)`，0 表形象照、1–5 表相簿，DB 結構強制五張上限。以複合 FK 查核媒體與插槽同屬店員，媒體 ID 唯一避免重用。對待清理狀態與時間建索引。此關聯取代上方候選表的 `avatar_key`／`staff_photos` 直接存 key 方案，避免雙份引用。T08 圖片政策已核准，雲端轉碼及用量仍待驗證。[媒體設計](MEDIA.md) |

### 原子操作與重放驗收

- 帳號建立、角色配置、離職／停用、重設、首次改密碼與稽核依操作合併到已證實原子的 D1 寫入。角色權限、Session 狀態、憑證版本與目標版本在寫入時重驗。條件更新若傳回零筆，D1 不會自動將批次視為失敗。後續語句必須隨操作成功受同一條件約束，或採 trigger／約束使衝突回滾。驗證正確密碼與寫入間發生重設時，禁止用已換掉的憑證完成登入。[D1 Batch API](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)
- 離職需同時關閉公開存取、停用已綁定帳號、撤銷 Session 及寫稽核。禁止先提交一部分再依靠非同步補寫。角色移除、停用與離職可能同時觸發最後 ADMIN 保護，核准交接／緊急離職的優先序後才落地約束。
- 第一批 migration 驗收需在全新本機庫與既有的前一版 schema 重放，同版再次執行不重複套用。驗證唯一鍵、外鍵、刪除限制、憑證版本競爭、會出現零筆更新的寫入、最後 ADMIN 及五張相簿並發。固定角色碼可種入，帳密與正式店員資料由獨立流程建立。Staging 重放與備份復原另待授權。

## ERD
```mermaid
erDiagram
 STAFF_PROFILES o|--o| USERS : binds
 USERS ||--o{ SESSIONS : authenticates
 USERS ||--o{ USER_ROLES : holds
 ROLES ||--o{ USER_ROLES : grants
 STAFF_PROFILES ||--o{ STAFF_PHOTOS : owns
 WORLDS ||--o{ CUSTOMERS : identifies
 CUSTOMERS ||--o{ ORDERS : places
 ORDERS ||--o{ ORDER_ITEMS : contains
 MENU_ITEMS ||--o{ ORDER_ITEMS : snapshot
 MENU_CATEGORIES ||--o{ MENU_ITEMS : groups
 STAFF_PROFILES ||--o{ STAFF_AVAILABILITIES : replies
 BUSINESS_DATES ||--o{ STAFF_AVAILABILITIES : collects
```

## 重要約束與索引
```sql
-- 示意，不是可直接執行的完整 migration
CREATE UNIQUE INDEX ux_orders_one_open ON orders(customer_id) WHERE status = 'OPEN';
CREATE INDEX ix_orders_status_completed ON orders(status, completed_at, customer_id);
CREATE INDEX ix_orders_created ON orders(created_at);
CREATE INDEX ix_orders_customer_created ON orders(customer_id, created_at);
CREATE INDEX ix_order_items_order ON order_items(order_id);
CREATE UNIQUE INDEX ux_availability ON staff_availabilities(business_date_id, staff_id);
CREATE INDEX ix_business_dates_status_starts ON business_dates(status, starts_at);
```
依實際查詢 EXPLAIN QUERY PLAN 調整；避免全表 scan 消耗 D1 額度。明細合併鍵 T02 未定：如果單店員歸屬核准，為 order_id/menu_item_id/unit_price/attributed_staff_id，注意 NULL 唯一索引語義（可用分開的 partial indexes）。若多人分配需另表並定義金額不重複計算。

## 原子性與併發
- 建單由 partial unique index 強制，衝突回傳已有訂單或 409。
- 修改明細/結帳/取消以 OPEN + version CAS 防覆蓋；D1 batch 內每個 dependent statement 必須受同一操作成功條件約束，不能只因前一 SQL 影響 0 rows 就假設整批 rollback。可用約束、trigger、操作 token 或單一 SQL 設計，實作前驗證。
- 結帳以伺服器端當前明細總額及確認版本檢查；若金額已改變回 409 並重新確認。狀態轉換與金額、操作者、時間、必要稽核同原子單位。重試無重複交易。
- 出勤回覆及營業決策亦需條件更新，避免確認後仍被店員寫入；離職/撤銷 session、作廢/排名版本更新需一致。
- R2 檔案先上傳並驗證，成功後更新 D1；舊物件移除失敗可重試，禁止先刪仍被引用的圖片。

## 排名
按台灣月份轉換 UTC 半開區間 [start,end)，有效 COMPLETED；隱藏者排除後聚合 SUM(total_amount)，SQL RANK() 按總額降冪；展示順序可用 customer_id 次排序（不影響名次）。TOP10 邊界 T05 待定。

## 薪資預留（不得產生正式 migration 直到必要決策確認）
| 候選表 | 資料 |
|---|---|
| payroll_batches | 結算營業區間/候選 business_date_id、狀態、公式版本、結算人及時間、快照總額 |
| payroll_details | batch_id/staff_id、職位快照、人工工時（建議分鐘整數）、時薪、比例、業績、底薪、分潤、應發金額、來源及算法版本 |
| payroll_sources | detail_id、訂單明細或業績分配來源、有效業績快照；防重複結算依 T03 |
| payroll_payments | detail_id、發放金額、日期、操作者、備註/狀態；分次發放規則 T04 |

確認後快照不可覆寫；已發放後的修正、作廢衝銷方式待客戶核准。不可從當前職位/價格重新推算歷史薪資。

本機 migration 以 SQLite trigger 強制離職停用帳號、憑證版本／停用變更撤銷 Session、一般操作不得使最後 ADMIN 失權。緊急維運 CLI 記稽核後可停用。媒體插槽以複合 FK 保證同 owner，slot 0 為頭像，1–5 為相簿。七日保留在 D1 表示為可清除時間，物件刪除必須發生於解除引用之後。

## 第一批帳號生命週期 migration（2026-12-11）

新增 `0003_account_lifecycle.sql`，不修改既有 migration，也不重寫帳號 ID、店員 ID、既有雜湊或歷史。

- `immutable_staff_binding`：`OLD.staff_id IS NOT NULL` 時禁止改為其他 ID 或 NULL。第一個成功綁定後，並發的其他綁定會被 trigger 拒絕；批次全部回滾。
- `require_reset_on_reactivation`：停用轉啟用必須在同一 UPDATE 帶新雜湊、更高 `credential_version` 與 `must_change_password=1`。由既有撤銷 trigger 撤銷所有舊 Session。新版本 API 將密碼重設、狀態與稽核置於同一 guarded batch。
- 店員復職只更新 employment_status，不啟用帳號；帳號啟用時再次於同一 batch 核對本人在職。離職仍由既有 trigger 即時停用及撤銷，歷史不刪除。
- 已驗證全新三批重放，以及只套 0001／0002 且已有帳號／綁定／憑證的資料庫升級。升級前後原列完全一致，新的禁止換綁與啟用條件生效。遠端 0003、備份恢復仍待目標環境核准與實測。

## 2026-12-12 Staging schema 狀態

經使用者本輪 Staging 驗證授權，已匯出備份後在測試庫套用 `0003_account_lifecycle.sql`。本輪合成資料全部清理，users／staff_profiles／sessions／media_objects／audit_events／login_attempts／login_blocks 複查皆為 0，migration ledger 為 3。Staging 現為 0001～0003；Production 仍維持原狀，未套用 0003。Worker 還原不回滾 schema，完整備份復原演練仍待安排。[實測紀錄](CLOUD_VALIDATION_2026-12-12.md)

## 第二批本機 migration 0004（2026-12-14）

`0004_menu.sql` 已實作分類、商品與商品單圖引用；本機驗證／升級證據見 [本批交付](BATCH2_MENU_2026-12-14.md)。Staging 已備份並套用本批，Production 未操作，詳見 [發布紀錄](BATCH2_STAGING_RELEASE_2026-12-14.md)。

分類名稱不設唯一限制，不加入停用／刪除連動。商品以非負安全整數 Gil、獨立公開／上架布林、限定／推薦布林、展示 unit_label 與版本 CAS 表示。三筆 RP kind 各唯一、計價單位由 API 固定為 20 分鐘；其餘展示單位不推定任何 POS 計算。已確認的初始指名價及既有拍攝／帶出場展示以 migration 種入，不建立任何交易、業績或薪資表。

media_objects 保留既有列並新增 nullable menu_item_id，CHECK 強制 staff_id／menu_item_id 二擇一；複合 FK 保證商品媒體只被其 owner 商品引用，menu_image_slots 每商品最多一張。重建原媒體／店員插槽，修正舊尺寸限制為 4096，READY trigger 與原有 owner／五張限制保留；byte_size 舊資料上限 2,000,000 保留讀取相容，新上傳仍由 API 強制 ≤1,572,864 bytes。清理須同時無店員及商品引用，不能刪仍在使用的圖片。遠端須先備份、migration，再部署；沒有自動遠端 migration。

## 第三批本機 migration 0005／0006（2026-12-14）

未修改 0001～0004。0005 在 D1 migration 單一交易使用 defer_foreign_keys，重建 staff_profiles 的 position CHECK 以加入 FRONT_DESK。複製所有原列與 ID，重建 staff_public 及 departure trigger；短暫移除後原樣重建引用父表的最後 ADMIN 停用 trigger。users／Session／綁定／角色／媒體／插槽／菜單列不重寫。已在 workerd 驗證既有 0004 資料逐列相同、FK 檢查、離職撤銷及最後 ADMIN 保護；本輪 Staging 已套用並確認原列／FK／trigger 保留，見 [發布紀錄](BATCH3_STAGING_RELEASE_2026-12-14.md)。

0006 新增：

- business_dates：UTC epoch ms 完整起訖、台灣開始日 business_date、提醒截止、status、version、created_by／建立更新時間。business_date **不設 UNIQUE**；以 starts_at／id 及 status／starts_at 建索引。INSERT trigger 禁止與非取消場次重疊，使用半開區間，涵蓋同批與並發建立。
- staff_availabilities：主鍵 `(business_date_id,staff_id)`，YES／MAYBE／NO、備註及更新人／時間。沒有記錄表示未回覆的技術表示，不新增未核准的人力自動排除或逐人核准規則。
- schedule_operations：operationId 主鍵、actor、canonical payload、時間，與業務寫入同批，安全重試不重複新增／稽核。payload 含回覆時可能有內部備註，僅後端去重使用，不是公開 DTO；保留期未核准，未自動刪除。
- schedule_events：場次 FK、操作人、類型、時間及 JSON before／after。建立、本人回覆、管理者代填、確認／取消均與 audit_events 同批；管理者可分頁讀取，沒有薪資或客戶資料。

所有回覆與決策共用場次 version；同一 guarded batch 重驗當前權限、版本與狀態，不依賴「零列 UPDATE 仍算交易成功」。正式計畫出勤名單由當前 YES 回覆推導；確認後僅 ADMIN 可改，並保留 before／after，沒有打卡／實際出勤／計薪工時表。歷史標示離職者並保留回覆，不自動套用 SCH-04 未核准的未來人力排除。

Staging 已在本輪備份、核對並套用 0005／0006（Production 未操作），相容 Worker 發布進度見發布紀錄。若已有 FRONT_DESK 新列，不可假設四職位舊 Worker 完全可相容回復；優先以相容修復版本處理，禁止用舊備份覆蓋發布後新增資料。[測試與發布待辦](BATCH3_SCHEDULES_2026-12-14.md)。

## 第四批 0007 實際本機結構（2026-12-15；遠端未套用）

只新增 `0007_pos.sql`，未改 0001～0006。菜單 additive `is_appointment`，舊 `kind<>'GENERAL'` 明確回填 true，所有原 ID、價格、kind、排序與媒體參照保留；新服務不限三種。舊參數省略兼容，後端不依名稱分類推論。

新增 customers（名稱 key＋固定伺服器 unique，hide_ranking／version）、orders（客人／場次 FK、customer_json／schedule_json／cart_json、總額與版本、狀態與操作者／UTC 時間）、pos_operations（key／actor／payload／result 原子收據）、order_events／customer_events（前後資料及 actor／requestId）、appointment_sources（order／item／staff 複合主鍵、整數節數、20 分鐘單位、金額及來源 JSON）。無薪資／工時表；作廢保留業績來源但只查有效 COMPLETED，不定義薪資沖回。

初版 0007 的唯一 partial index `orders_one_open(customer_id) WHERE status='OPEN'` 已由本機 0008 移除（新政策同客多單）；所有明細 mutation 先重查 Session／角色，再 CAS 狀態／版本、核對相關菜單版本、寫入及事件同 D1 batch，任一失敗全回滾；同一 operation receipt 只產生一次結果。cart 用版本化 JSON 完整更新（不接受前端價錢）；服務層合併同品項／店員與安全整數計量。正式結帳後 JSON 不再編修，客人快照在成交時固定；場次快照開單即固定，跨日不換場。

索引包括 status／completed_at／customer_id、created_at／id、completed_at／id、customer_id／created_at、事件的 order／time。記錄篩選依有提供的條件建參數化 WHERE，日期／狀態可用索引，角色名稱包含／快照搜尋可能掃描匹配訂單。摘要與列表在同一 batch；個別客人摘要不受分頁影響。查詢／批次來源寫入使用 json_each，無逐品項 API 或逐人 SQL 查詢。

ranking_state／ranking_cache 位於同環境 D1；revision 與成交、作廢、客人更正同交易增加。cache 寫回必須 revision 相同才接受，避免正在計算的舊公開名單於隱藏後被重新發布；五分鐘與台灣年月 key 隔離。快取／交易事件清理年限未定，本輪不自動刪除。

升級測試從已填資料 0006→0007，對照舊欄位及帳號、角色、店員、場次、媒體參照一致，FK clean；新庫由 0001～0007 建立。預覽沿用原隔離 E2E state，僅套 0007 並確認原資料，沒有雲端 migration。回復以保留 schema、相容 Worker 修正為優先；Staging 發布仍須另行備份與授權，不能用舊備份覆蓋上線後新消費。

## 0008 POS 多單與場次查詢（2026-12-15，僅本機）

新增 `0008_pos_multiple_orders.sql`，不修改 0007：DROP INDEX orders_one_open；增加 orders_schedule_created(schedule_id,created_at,id) 及部分 orders_open_schedule(schedule_id,created_at,id) WHERE status='OPEN'。沒有改表／搬移／刪除資料；保留所有客人、訂單、成交快照、指名來源、帳號／角色、菜單、場次及媒體。

customers 的 UNIQUE(name_key,server) 不變。新草稿建單在同一 guarded D1 batch 以 ON CONFLICT(name_key,server) DO NOTHING 解析客人，再 INSERT order SELECT customer；不同開單操作可同客多單，相同操作以 pos_operations 去重。不使用 SELECT 後分開 INSERT 的競爭流程，不自行合併不同客人 ID。訂單 id、操作 key、版本、狀態、Session／角色及菜單／場次 guard 仍是提交防線。

主列表只 SELECT 六個必要欄位，依 schedule_id 查全部狀態；其他場次 OPEN 採部分索引掃描、OFFSET 分頁，各次 101 筆判斷下一頁。名稱含字搜尋 json_extract(customer_json) 可能掃描場次內訂單；不增加逐列客人／明細查詢。沒有新增 R2 操作或薪資邏輯。

已測：新庫全部 migration，填入 0007 的既有資料升級 0008、ledger 重播、逐表資料相等、FK clean、多 OPEN 成功且客人唯一仍有效。既有隔離預覽原始資料另逐表比對保留；遠端 migration 尚未執行。

<a id="guest-schema"></a>

## ORDER 第一批：0015_guest_orders（僅本機）

- 從 0014 向前加表、索引及觸發器，舊表不重建、不回填。guest_shifts 對應實體 business_dates.id，既有同日多場不合併。guest_duties 表示當班及手動接單意願，獨立於薪資出勤。guest_entries 同場同 customer 唯一，連到唯一席料成交單。guest_groups 及場次複合外鍵限制團員與代點範圍。
- guest_submissions 以操作 ID 保留原請求、操作人及消費者。guest_orders 依送單與服務者分單，無服務者合為茶點。菜單及個人服務 ID、提供者、數量、原價與總額送出即固定。待接、已接以部分唯一索引占用該店員，離開兩狀態即釋放，不修改手動接單意願。guest_events 留下操作者、原因與時間。接單與收款人分欄；實收一單只對應一張 orders 成交單。席料直接以既有 SEAT 成交，服務成交附 appointment_sources，代點歸消費者。薪資與雙榜仍讀既有成交來源。沿用原 ADMIN 成交作廢時同步標記服務單，保留原成交與異動。
- 未停點或仍有待接／已接單，D1 阻擋新增薪資結算。場次與服務單轉換推進薪資版本，防止舊預覽結算。未收款不寫成交表。場次不以預定結束或跨午夜判斷停點。
- 隔離驗證先建立 0014 與合成舊帳號、角色、OPEN／成交／作廢、稽核、指名來源、薪資結算與付款，再升級逐表比對及 foreign_key_check；另一庫從空庫套用到 0015。見 [升級測試](../tests/integration/guest-migration.test.ts) 和 [流程測試](../tests/integration/guest.test.ts)。

### 升級、切換與回復

1. 經另行授權後核對目標 D1、匯出、記錄版本並抽核帳戶、歷史單與薪資。套用 0015 後查外鍵和快照，先發布能辨識兩種單的相容版本。保留 0015，回復不反向刪表。
2. 第六批才實施寫入閘門：先封鎖舊開單及草稿建立（含舊頁請求），仍允許逐單處理；用 D1 同一寫入交易核對所有場次 OPEN 為零並切換模式，舊開單交易也須讀同一模式。確認後才撤舊操作權。禁止自動結單、批次取消或沿用角色看私人單。本批沒有啟動閘門或執行清單。
3. 尚無新資料可退舊程式並留表。已有入場或新單時先凍結新入場和送單，保留 D1、事件及付款對照。回復須留相容後台逐筆按原場次、鎖價、占用、版本和代點歸屬處理中途單；完全舊版無法接手待接／已接資料。若缺相容處理程式，先暫停寫入並向前修復，禁止搬成舊 OPEN、重收或以舊匯出覆蓋。核對未結、收據、作廢及薪資後才重開單一入口。已付單可由舊帳務查閱；舊版不解讀待處理狀態或新授權。正式切換與接續演練留第六批。

<a id="guest-admission"></a>

## ORDER 第二批 0016_guest_admission（僅本機）

先套 0015 再套 0016。guest_issued_codes 收錄仍在庫的碼摘要；插入及補發觸發器同交易保留摘要及入場版號，撞碼整筆回滾後換碼。對已消耗、已補發的舊碼，0015 本來沒有保留摘要，無法回推；第一批尚無對外發碼。guest_attempts 依限流桶保存次數與到期時間，請求順帶清除過期列。無修改舊收據或席料規則。
同場客人唯一鍵負責併發查重。首次收款以一次 batch 實體化場次、沿用或新增 customers、記入席料及榜單版號、建立入場與摘要。補發以 generation 比對更新，保留 entry、原團與消費關聯。回復時停發、停驗並保留表及原金鑰，使用相容程式接續；不可用舊快照覆蓋現況。正式開放前評估六位碼摘要保留範圍與換鑰，固定金鑰下永久排除已發碼的空間上限為一百萬組。


## ORDER 第三批（本機，無額外 migration）

沿用 0015 的 guest_duties、guest_submissions、guest_orders 與 guest_events，及 0016 的入場授權。送出識別碼對應一份請求、同場操作人與消費者。服務提供者為 null 的茶點共一張，其他按店員 ID 分單；紀錄伺服器驗價後的明細和金額。待接與已接共用 provider 唯一占用，手動暫停不改寫已成立單。重試回原單；席料維持入場時實收，送單不另加收。保留 0015 相容回復程序。


## ORDER 第四批本機看板（無新 migration）

同一子單以 state、version、pending_reason 與當下授權制約。PENDING 可接受、拒絕或由操作人撤回；ACCEPTED 仍占用指定店員。PAID 只由已接單確認收款建立，唯一 receipt_id 對應 orders，accepted_by 和 collected_by 分開，接單與收款事件由 guest_events 記錄。沿用送單時 lines、total、消費者和原場次，無新席料。拒絕或撤回不寫成交也不改其他單。收款沿用既有指名來源、榜單失效及薪資版本。競爭、稽核失敗均同批回滾，覆核以 guest_orders、guest_events、orders 和 appointment_sources 四者對照。

## ORDER 第五批（本機，沿用 0015、0016）

guest_shifts.stopped_at 只允許由營業轉停點。按原場次查詢 guest_submissions 和 guest_orders，PENDING 與 ACCEPTED 均阻擋結算。未收款的作廢歷程在 guest_events，核准改 CANCELLED，不產生成交或薪資差額。已收款依 receipt_id 讀 orders.version 與 order_events，核准或直接作廢沿用原成交交易、guest_void、榜單版本及薪資沖銷。席料繼續由 fee_order_id 單獨記帳。無新 migration，保留歷史成交和結算快照。舊版回復須保留核對待審事項的能力，切換前先確認未清單及原場次。

<a id="order-cutover"></a>

## 0017 · 點餐入口切換

先備妥 0015、0016，再套 0017。order_cutover 單列初值 LEGACY，沒有自動結帳、改角色或改歷史。ADMIN 進 DRAIN 後舊單可結清或取消；新開和重開由 SQLite 觸發器阻擋，跨場 OPEN 未清零不得進 LIVE。核對中可以回 LEGACY。切 LIVE 後只可切至 RECOVERY，再回 LIVE；提交使用最新 revision、當下 Session、角色、狀態與同批稽核。核對若發現舊場次已鎖或無法操作須先處理該筆異常，不能直接改單清零。

回復演練：暫停入場與新送單；以原帳號從當班看板選原場次，保留 PENDING／ACCEPTED 與送單快照及占用，核對已收、待審和未清單；依原流程處理收款與作廢。不可轉回舊 OPEN、刪表、重收或用舊備份覆寫。確認後才恢復 LIVE。不可回退至未實作相容守門的程式碼。

### 第六批 Staging 升級

一次性私有 D1 匯出已驗讀。原先 0014，全部場次 OPEN=0。套用 0015、0016、0017，啟動值 LEGACY。遠端再匯出到記憶體還原，前後 40 張既有資料表逐列摘要一致（不含系統及 migration 表）；完整性、外鍵通過。保留 2 個帳號、2 位店員、2 張既有帳單。入口啟用另需核對未結單。正式庫未套用。
