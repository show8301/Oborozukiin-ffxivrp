# API 與權限草案

## POS 場次與作廢審核

- GET /api/pos/catalog 的 schedules、orderSchedules 各自按 POS-07a 排序。GET /api/pos/orders/:id 對成交及作廢單附 voidRequests（申請 id、reason、requestedAt、decision、reviewReason、reviewedAt），decision 為 null 表待審。
- POST /api/pos/orders/:id/void-requests 傳 operationId、version、reason。GET /api/admin/orders/void-requests 回傳待審訂單摘要（id 為訂單 ID）。開啟明細後用申請 ID 呼叫 POST /api/admin/orders/void-requests/:id/review，傳 operationId、訂單 version、decision（APPROVED／REJECTED），駁回須另傳 reason。原因去空白後必填，輸入最多 2000 字元。
- 寫入成功 204，版號或待審狀態衝突 409，重讀後再決定。ADMIN 直接作廢遇待審必須改走審核。兼任 ADMIN 走管理流程。

| 路徑 | 權限 | 說明 |
|---|---|---|
| POST /pos/orders/:id/void-requests | POS_OPERATOR 且無 ADMIN | 已結帳整單申請，原因必填，訂單查詢提供申請結果 |
| GET /admin/orders/void-requests | A | 跨場次待審清單 |
| POST /admin/orders/void-requests/:id/review | A | 核准或駁回，駁回原因必填 |

## POS 席料（本機，PAY-10）

- `POST /api/pos/drafts` 及 `PUT /api/pos/orders/:id/cart` 可傳 `seatFee: boolean`。新單省略為 false，新版編修省略沿用。後端只計 0／30,000 Gil；不跨單查重。原 `POST /api/pos/orders` 建立未勾新單。
- 訂單與結帳檢查回傳 `chargeKind`（SEAT／MINIMUM），沿用 `minimumCharge` 表示該種費用實收額。舊請求可省略費用或單傳 0（不得清掉已收席料）；自訂非零、混傳、非布林會被拒絕。舊 OPEN 首次 PUT 必傳 seatFee，未轉換不可 sync／complete。沿用 version、operationId、token 與 expectedTotal。
- 無品項時只有勾選席料可完成；同步下架保留席料，需再次確認。薪資預覽 orders 新增 chargeKind，歷史快照缺欄位視為舊制。以下第五批自由金額輸入為歷史合約。

## 個人服務排序（本輪更新）

- 本人／ADMIN 店員 PATCH 沿用 `personalServices` 陣列，陣列位置為保存的排列順序；DTO 不新增必填欄位，不變更服務 ID。
- 本人、管理、公開列表／詳情及 POS catalog 均依 `sort_order, id` 回傳服務；公開 DTO 不新增管理欄位。
- 拖曳／上移／下移僅修改表單草稿，隨原儲存操作送出；沿用店員版本與本人／角色檢查，衝突不覆寫。
- 發布／驗證見 [個人服務排序紀錄](PERSONAL_SERVICE_ORDER.md)。


## 暫時密碼／月曆 API（2026-12-19）

`GET /api/{admin|staff-portal}/schedules/calendar?month=YYYY-MM` 回傳 CalendarMonth（days、schedules、replies、必要 staff）；無寫入。ADMIN／已綁定在職 STAFF 分別授權。
`PUT /api/{admin|staff-portal}/schedules/calendar/:id` 帶 operationId、version 及 willing；ADMIN 可指定 staffId，或改用 open 切換營業／店休。版本 0 為虛擬日期；開始後本人拒絕、店休不可回覆、訂單／薪資日期不可關閉；409 後重讀。舊場次 API 保留。
新增帳號 POST 合約不變，暫時密碼由瀏覽器產生；無讀回 API。詳見 [交付](CALENDAR_AUTH_2026-12-19.md)。


## 2026-12-19 正式啟用相容更新

既有 API 路由／DTO 不變。正式 AUTH gate 綁定 HTTPS 根網域及獨立 Production flags／PBKDF2 5,000，圖片寫入可獨立關閉；未啟用仍 503，啟用後原 Session／角色／本人／Origin 規則不變。沒有公開初始化、備份或手動清理 API。Worker 回應補安全標頭，圖片／內部 API 仍 no-store。[本機證據](PRODUCTION_READINESS_2026-12-19.md)。


2026-12-18 發布更新：使用者已核准本輪 dev／Staging 發布；功能 `fb668d8`、D1 備份驗讀／0011 升級、圖片開關與店員榜／排序抽查及合成產物清理完成，既有資料保留。[入口與發布紀錄](BATCH6_STAGING_RELEASE_2026-12-18.md)。尚待 Staging 人工驗收，雲端 CPU 未驗證，Production 不變；下方「僅本機／尚未授權發布」為本輪發布前紀錄。

## 2026-12-18 菜單圖片開關與店員榜：實際合約（僅本機）

- 管理菜單 POST/PATCH item 新增 optional boolean `showImage`；建立省略預設 true、修改省略保留原值，管理 GET 回傳實際值及原 imageId。沿用 ADMIN、CSRF、version、圖片獨立儲存契約；關閉不發圖片上傳／刪除。公開 `/api/public/menu` 不新增必要欄位，關閉的品項 imageId=null，公開／上架／POS 資格不變。
- `GET /api/public/rankings/staff` → `{data:{month,entries:[{staffId,nickname,imageId,rank}]}}`；只當月台灣結帳月份，不接受 query（400 VALIDATION_FAILED）。僅公開在職、正個人服務成交金額，rank() 前十及第十名全部並列；回應與快取不含金額／薪資／帳號欄位。POST 等已知不支援 method 為 405＋Allow: GET, HEAD。客人榜 URL／金額與規則不變。
- HTTP no-store，D1 300 秒：榜別分表、month key、環境各 DB。成交／作廢及店員資格／暱稱／形象照變更提升 revision，同 statement 核對快取，冷寫回 CAS；持續競爭 409 CONFLICT，不回舊榜。兩榜頁面均無重新讀取／重試按鈕、無輪詢。
- 店員媒體讀取在 R2 I/O 後再查公開／在職及現行插槽，阻擋途中隱藏／離職／替換的匿名照片；原 ADMIN／本人私圖規則保留。

[操作、測試與負載](BATCH6_MENU_RANKINGS_2026-12-18.md)。下方「熱門榜示意／未定」屬歷史，不代表最新規則。0011 未上雲。


## 2026-12-16 第五批本機進度

第五批新增實際 `/api/payroll` 合約及 POS optional minimumCharge，詳 [API 與權限](BATCH5_PAYROLL_2026-12-16.md#實際-api)。舊 future endpoints／公式未定 placeholder 為歷史，本輪不提供匯出或部分發薪。僅本機，尚未發布。


2026-12-15 最新發布狀態：第四批與店員服務已整合 dev／Staging，0007～0009 遠端升級、必要抽查與合成產物清理通過；[發布紀錄](BATCH4_STAGING_RELEASE_2026-12-15.md)。下方僅本機及未發布字樣為各輪歷史，Production 不變，雲端 CPU 未驗證。

2026-12-15 最新發布狀態：第四批與店員服務已整合 dev／Staging，0007～0009 遠端升級、必要抽查與合成產物清理通過；[發布紀錄](BATCH4_STAGING_RELEASE_2026-12-15.md)。下方僅本機及未發布字樣為各輪歷史，Production 不變，雲端 CPU 未驗證。

## 2026-12-15 店員服務：最新API 契約（本機已實作）

依 STF-06／07、POS-12／13，取代下方歷史固定每節 20 分鐘的服務／業績假設。新增 0009：菜單 serviceCode 明確對應六種資格、個人服務 UUID／owner／單位／軟刪除；profile version 與資格、服務 CAS；appointment_sources 區分 MENU／PERSONAL，保留舊時間欄位及 JSON，新成交僅記數量／單位／金額與快照，不推算服務時間。原菜單 ID、價格、圖片、帳號與訂單不清除。

本人／ADMIN profile PATCH 擴充 version、offerings、personalServices；ADMIN 新增 PATCH /admin/staff/order。POS 明細保留 menuItemId，個人服務使用 menuItemId=null＋personalServiceId，來源互斥；catalog 批次附資格與服務、serviceCategoryId；check／sync／complete 檢查 owner／現價／狀態／資格及提交版本。公開店員列表／詳情附個人服務名稱／價格／單位，不公開管理或帳號資料。完整 schema、payload、相容方式及證據見 [本輪交付](STAFF_SERVICES_2026-12-15.md#最小相容資料與介面)。尚未遠端 migration／部署，熱門榜及薪資不在本輪。

## 2026-12-12 接續測試方向

T10 已授權保留現有帳號／Session 與 API 權限模式，測試標準 PBKDF2-HMAC-SHA256 較低迭代候選。建立、改密碼、重設與復職等流程須一併驗證，算法格式與 API 錯誤一致。

T08 最新已核准 Canvas 產出 WebP，三用途長邊 ≤4096 px，品質 95／91／87、87% 超限縮尺寸，≤1.5 MiB，儲存／發布後上傳。既有上傳路由接收原始 body bytes，但新上傳格式僅為 `image/webp` 成品，由 Worker 檢查實際上限 1,572,864 bytes、結構、尺寸、動畫及 metadata，取消後端解碼／重新編碼。呼叫端、body validator 與錯誤提示同步調整；ImageKit 暫停。舊成品仍依既有媒體 ID 及 D1 權限讀取。測試任務及啟用判準見 Roadmap 最新 T08／T10 任務。

新上傳超過 body／尺寸上限回 413；非 WebP、結構異常、動畫或不允許 metadata 回 415，沿用既有錯誤 envelope。缺少或虛報 Content-Length 的串流仍受實際 bytes 限制。新 API 不驗證品質數值是否為 95／91／87，也不把客戶端傳來的來源尺寸／壓縮成功標記當成可信證據。

同源 `/api`，JSON，CSV 與圖片為例外。階段 2 採路由專用驗證。服務端從 session 取得 actor，不接受 client 自稱身份。以下 endpoint 為候選，需按 SRS 定案。P=公開、U=已登入、S=STAFF 且有本人資料、O=POS_OPERATOR 或 ADMIN、A=ADMIN。角色疊加。

| Method & Path（/api 下） | 權限 | 用途 |
|---|---|---|
| POST /auth/login | P | 帳密登入、建立 session |
| POST /auth/logout | U | 撤銷 session |
| GET /auth/me | U | 本人角色、強制改密碼標記 |
| POST /auth/change-password | U | 改密碼，首次登入可用 |
| GET /public/staff | P | 在職公開店員分組 |
| GET /public/staff/:id | P | 公開個人資料 |
| GET /public/menu | P | 公開分類與商品 |
| GET /public/rankings | P | 本月消費榜，快取 300s |
| GET /public/duty | P | 首頁值班，no-store。僅依 Asia/Taipei 今日月曆（含預設及人工例外）。營業時 isToday=true、date=今日 YYYY-MM-DD，people 僅列今日已確認場次願意出勤的在職公開店員，依 ID 去重，零人仍為營業。店休時 isToday=false、date=null，people 為全部在職公開店員，供前端隨機展示。兩者都可能為空，依 isToday 分流。每人限 id、nickname、characterName、avatarId、keywords。 |
| GET /public/next-business-date | P | 最近未開始的已確認日期（邊界 P） |
| GET /media/:id | P/U | 使用公開可引用的媒體 ID 查 D1，依目前公開狀態及資源權限返回圖片 |
| GET/PATCH /staff-portal/profile | S | 本人可編輯欄位 |
| POST /staff-portal/photos | S | 上傳本人照片 |
| DELETE /staff-portal/photos/:id | S | 移除本人照片 |
| GET /staff-portal/schedules | S | 營業日期及出勤矩陣 |
| PUT /staff-portal/schedules/:id/availability | S | 本人回覆或修改 |
| GET/POST /pos/customers | O | 搜尋/新增客人 |
| GET /pos/menu | O | 可點餐商品及內部資料 |
| GET/POST /pos/orders | O | 未結帳列表/建立 |
| GET /pos/orders/:id | O | 明細 |
| PATCH /pos/orders/:id | O | 整單備註或明細變更（版本控制） |
| POST /pos/orders/:id/items | O | 追加明細（歸屬 TBD） |
| PATCH/DELETE /pos/orders/:id/items/:itemId | O | 修改數量/移除 |
| POST /pos/orders/:id/complete | O | 確認 version、expectedTotal 後結帳 |
| POST /pos/orders/:id/cancel | O | 取消 OPEN |
| GET/POST /admin/staff | A | 列表/新增 |
| PATCH /admin/staff/:id | A | 編輯/離職/公開 |
| GET/POST /admin/users | A | 帳號管理 |
| PATCH /admin/users/:id | A | 啟停、角色及本人首次綁定，已綁帳號維持原本人 |
| POST /admin/users/:id/reset-password | A | 重設及撤銷 session |
| GET/POST /admin/menu/categories | A | 分類管理 |
| PATCH /admin/menu/categories/:id | A | 分類更新 |
| GET/POST /admin/menu/items | A | 商品管理 |
| PATCH /admin/menu/items/:id | A | 商品更新 |
| POST /admin/media | A | 管理圖片上傳 |
| GET /admin/orders | A | 查詢＋摘要 |
| GET /admin/orders/export | A | 相同條件 CSV |
| GET /admin/orders/:id | A | 歷史訂單詳細 |
| POST /admin/orders/:id/void | A | 作廢，原因必填 |
| GET /admin/customers/:id/history | A | 客人歷史及累計 |
| PATCH /admin/customers/:id/ranking-visibility | A | 隱藏/公開排行 |
| GET/POST /admin/schedules | A | 歷史/批次新增日期 |
| PATCH /admin/schedules/:id | A | 更新候選日期（規則 TBD） |
| PUT /admin/schedules/:id/availability/:staffId | A | 代填及稽核 |
| POST /admin/schedules/:id/confirm | A | 確認營業 |
| POST /admin/schedules/:id/cancel | A | 取消並稽核 |
| GET /admin/payroll/status | A | 公式未定時僅回狀態，不回虛構薪資 |

薪資 future endpoints：`/admin/payroll/batches`、`/:id/preview`、`/:id/finalize`、`/:id/payments`，T01–T04 未決前不開放有副作用操作。不要讓 placeholder 回傳假成功。

## 帳號政策更新（2026-12-11）

AUTH-05／06 為本批正式需求。新密碼 8–32 字，允許英文、數字與符號，至少含一個英文字母及一個數字；建立、改密碼、重設及 CLI 使用相同規則。登入與 currentPassword 驗證保留既有密碼相容性。帳號為大小寫不敏感的 3–64 字英數及 `_`、`.`、`-`。初始／重設暫時密碼由管理者私訊交付。

復職沿用原店員及帳號，ADMIN 重新啟用並重設密碼，強制下次改密碼。後端需防止只重新啟用而略過必要重設，並保留歷史與撤銷狀態。首次綁定本人與後續換綁需分辨，已綁帳號維持原本人，防止經解除再綁定繞過規則。2026-12-11 本機 API、service、CLI 與前端已同步，實測見 [第一批驗收](BATCH1_ACCEPTANCE.md)。第一批任務見 [Roadmap](ROADMAP.md#第一批開發任務登入帳號與店員管理)。

## 合約慣例
成功 `{data: ..., meta?: ...}`；錯誤 `{error:{code,message,requestId,details?}}`。200/201/204、400 無效請求、401 未登入、403 無權限、404 不存在/隱藏資源、409 狀態衝突、429 限流、500 通用錯誤。驗證失敗不回堆疊。所有 mutation 使用 CSRF 防護。首次改密碼前僅允許 me/logout/change-password。

階段 1 的 `GET /api/health` 回傳 `200` 與 `{"data":{"status":"ok"}}`。此路由驗證 Worker 可回應，無需讀取 D1 或 R2。未知 API 回傳 JSON 404，API 回應使用 `Cache-Control: no-store`。

列表 `page`、`pageSize`（候選最大 100）、固定白名單排序；消費查詢 `orderNo,characterName,worldId,from,to,dateField=created|completed,status`。日期輸入以台灣本地日轉 UTC 半開區間；摘要以全部篩選結果的 COMPLETED 計算，不受分頁。CSV 同條件，安全編碼與串流/容量上限待 POC。

## DTO 示例（非正式 schema）
```ts
type OrderStatus = 'OPEN' | 'COMPLETED' | 'CANCELLED' | 'VOIDED';
type Availability = 'AVAILABLE' | 'TENTATIVE' | 'UNAVAILABLE';
type AddItem = { menuItemId: string; quantity: number; version: number }; // 業績歸屬待定
 type CompleteOrder = { version: number; expectedTotal: number }; // 不以此金額入帳
```
Public DTO 明確 allowlist，禁止回傳帳密、內部備註、客人 ID 或完整歷史消費、出勤調查、薪資；圖片存取亦遵循公開狀態。所有寫入與查詢權限需有負面測試。

## 階段 2 共用 API 合約

2026-12-12 Canvas／PBKDF2 接續實作維持本節 status 與權限。新上傳只收 WebP 成品、≤1,572,864 bytes／4096 px，實際 body 串流計量、不信任 Content-Length；後端獨立結構驗證，取消解碼重編碼。來源 JPEG／PNG／WebP 的本機限制及 Canvas 品質不能由 API 成品反推。選圖不呼叫寫入，明確儲存才送。同 `Idempotency-Key`、內容及用途，已發布且仍引用者回同媒體 ID；從未發布的失敗 intent 可重試；已撤下成功者不復活，內容／用途不符回 409。既有授權／稽核／補償不變。

四個 PBKDF2 測試候選已接 async service／HTTP／CLI，沒有新增公開參數可讓 client 指定成本；由 server 顯式測試設定選取。一般託管 login／upload 仍 503，診斷 entrypoint 不屬本合約且已撤下。552 個實際雲端功能結果符合預期，CPU 仍未通過。[最新報告](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)

保留既有成功 `{data, meta?}` 與失敗 `{error:{code,message,requestId,details?}}`。每個進 API 的請求由 Worker 產生一次 request ID，同一 ID 用於 `X-Request-Id` 回應 header、錯誤 envelope 與安全日誌。客戶端判斷使用穩定的 `code`，`message` 可在地化。驗證 `details` 僅公開允許清單的 `fields: [{path, code}]`，不回原始輸入、堆疊、SQL、Cookie 或密碼。中央錯誤處理負責映射領域錯誤，預期的儲存暫時性錯誤與未預期錯誤分別處理。

| HTTP | 候選 Error Code／用途 |
|---|---|
| 200 / 201 | 查閱或更新回傳 DTO，新增回 201 並在可查回時提供 Location。JSON 明示 Content-Type。 |
| 204 | 成功且無 payload，例如登出，省略 envelope。 |
| 400 | `VALIDATION_FAILED`（body/query/path）、`MALFORMED_JSON`。 |
| 401 | `UNAUTHENTICATED`（缺 Session、無效、過期、撤銷、停用），登入統一用 `INVALID_CREDENTIALS`，勿揭露帳號是否存在。 |
| 403 | `FORBIDDEN`、`PASSWORD_CHANGE_REQUIRED`、`CSRF_REJECTED`。需隱藏資源存在性時採 404。 |
| 404 | `NOT_FOUND`（無路由、資源遺失或不可探知的隱藏資源）。 |
| 405 | `METHOD_NOT_ALLOWED` 加 Allow header，適用已註冊路徑。POST health 回 405 與 `Allow: GET, HEAD`，未註冊路徑回 404。 |
| 409 | `CONFLICT`（重複帳號或衝突更新）、`LAST_ADMIN`、`PHOTO_LIMIT_REACHED`。衝突後由 UI 重新取得最新狀態。 |
| 413 / 415 | `PAYLOAD_TOO_LARGE`、`UNSUPPORTED_MEDIA_TYPE`。 |
| 429 | `RATE_LIMITED`，可估算重試時間時附 Retry-After。 |
| 500 / 503 | `INTERNAL_ERROR`、`SERVICE_UNAVAILABLE`。後者留給確認為暫時的依賴故障或受控停用。 |

Validator 採 route 專用 schema。先檢查 Content-Type、body 上限及外來 Origin，再依路由授權處理細節。串流累計實際 bytes，即使無 Content-Length 也受限。嚴格寫入 schema 拒絕未知欄位，路徑／query 轉型需顯式且有界限，PATCH 區分欄位省略與清除。Zod 為候選，尚未安裝。業務不變量由 service／D1 強制，公開 DTO 逐欄選取，shared schema 不帶伺服器秘密。

同源 API 預設 `Cache-Control: no-store`。若未來啟用已確認的排行榜五分鐘快取，需先驗證隱藏及作廢失效，且限公開排行榜流程。圖片成功回應是受控 binary、CSV 成功回應是匯出串流，失敗維持 JSON。媒體路徑的識別碼與上傳／刪除授權見[媒體設計](MEDIA.md)。

### 階段 2 本機端點

- AUTH 支援 `POST /auth/login`、`GET /auth/me`、`POST /auth/logout` 及 `POST /auth/change-password`。改密碼成功回 204、清除 Session，使用者重新登入。ADMIN 可列出／建立帳號、修改角色及綁定、停用與重設密碼。
- `GET /public/staff` 回職位分組映射，`GET /public/staff/:id` 回在職且公開的 DTO。本人透過 `GET/PATCH /staff-portal/profile` 維護介紹、關鍵詞、服務與 RP 程度。ADMIN 透過 `/admin/staff` 建立／列出，透過 `/admin/staff/:id` 讀取／更新，寫入離職時同步撤銷 Session。
- `PUT/DELETE /staff-portal/avatar` 與 `POST /staff-portal/photos`、`DELETE /staff-portal/photos/:photoId` 管理本人圖片。ADMIN 使用 `/admin/staff/:id` 下同樣的子路徑。上傳 body 沿用 binary bytes；依 2026-12-12 新政策，新的上傳僅接收 `image/webp` 成品，大小 ≤1.5 MiB、長邊 ≤4096 px，按儲存／發布才送出。可傳 UUID 格式 `Idempotency-Key` 重試同一圖片操作。回傳媒體 ID 並經 `/api/media/:id` 讀取。
- 驗證與 write API 目前只在 loopback 本機開啟。非 loopback 回 503，正式 AUTH 與圖片上傳仍待雲端驗證。

## 第一批已實作合約（2026-12-11，本機）

- `PATCH /admin/users/:id` 接受 `roles?`、`staffId?`、`active?`、`password?`，拒絕其他欄位。`password` 只隨 `active: true` 使用，按 AUTH-05 驗證。停用帳號重新啟用必須在同一請求提供新的暫時密碼，原子重設憑證、強制改密碼、撤銷舊 Session 及稽核；未提供回 409 `CONFLICT`。已綁店員須在職，否則 403，狀態不變。單獨 `reset-password` 不會啟用停用帳號。
- `staffId` 省略表示維持，未綁定時可首次指定在職本人；已綁定後只有相同 ID 可維持，換綁或清空回 409 `CONFLICT`。D1 trigger 防止並發或先解除再換綁。所有相關欄位與角色更新同批回滾，不留下部分異動。
- 建立、改密碼、重設及重新啟用使用共用新密碼驗證。登入/currentPassword 仍接受既有 1–256 字，不 trim、不截斷、不改大小寫；帳號另以 `username_key` 小寫唯一。
- `/admin/users`、`/admin/staff` 為實際操作頁。公開 `/staff` 仍屬靜態評審頁，不會因管理資料變更而更新該示意名單。`GET /public/staff` 與 `/staff/:id` 已讀取真實公開資料，公開條件由後端判斷。
- API 未登入 401、角色不足 403；新密碼無效 400；重複帳號／換綁／未重設即啟用 409；最後 ADMIN 普通失權 409。既有 404／405+Allow、同源驗證、限流與 hosted 503 閘門維持。

## 2026-12-12 Staging 驗證邊界

本輪曾短暫以精確 Staging hostname＋短期 Authorization 密鑰＋到期條件允許合成驗證請求，並以 CF-Connecting-IP 走真正 HTTPS／Secure Cookie 路徑；未把託管請求偽裝為 loopback。POC entrypoint 不由一般 server entrypoint 引入，診斷 wrapper 的 422 只用於驗證，不改正式 API 合約。普通未授權 AUTH／上傳始終 503。測試結束後已還原普通 Worker、刪除臨時密鑰與 binding，診斷路徑 404。T10／T08 因 CPU 及剩餘驗收未通過，尚不提供公開 Staging 登入／上傳。[雲端實測](CLOUD_VALIDATION_2026-12-12.md)

後續 Free 優化維持 API 路由、HTTP status、授權與上傳政策。瀏覽器壓縮失敗時不發請求，顯示可信的圖片錯誤；API 仍驗證所有上傳並安全重編碼。新增的 WASM 診斷 operation 只存在短期 POC entrypoint，測後已撤下，不屬正式 API；T10／T08 仍未通過。[最新實測](FREE_OPTIMIZATION_2026-12-12.md)

## 第二批本機菜單合約（2026-12-14）

本節為目前實作，優先於上方候選端點描述；Staging 已發布本批，詳見 [發布紀錄](BATCH2_STAGING_RELEASE_2026-12-14.md)。

- `GET /public/menu` → `{data:{categories:[{id,name,items:[...]}]}}`，只含有公開商品的分類；分類與商品各依 sortOrder／id 穩定排序。商品公開欄位 `id,categoryId,name,description,price,kind,unitLabel,unitMinutes,isActive,imageId,isLimited,isRecommended`。下架仍返回、由 UI 標示暫停供應；隱藏商品與內部欄位不返回。
- ADMIN：`GET /admin/menu` 一次返回 `{categories,items}`；`GET /admin/menu/categories`、`GET /admin/menu/items` 分別返回管理列表。管理 category 為 `id,name,sortOrder,version`；item 在公開欄位外增加 `sortOrder,isPublic,gameItemName,internalNote,version`。
- `POST /admin/menu/categories`：`id`（client UUID）、`name`、`sortOrder`；`POST /admin/menu/items`：`id` 加下列完整商品欄位。相同 UUID／內容重播不重複新增；不同內容 409。新增回 201，Location 指向可讀回的管理列表。
- `PATCH /admin/menu/categories/:id`：`version,name,sortOrder`；`PATCH /admin/menu/items/:id`：`version,categoryId,name,description,unitLabel,price,sortOrder,isPublic,isActive,gameItemName,internalNote,isLimited,isRecommended`。此批表單提交完整可編輯欄位，非任意 sparse patch；未知／缺少欄位 400，找不到資源 404，版本不符 409。所有 mutation 同源＋已完成改密碼的 ADMIN，提交時再核對 Session／角色。
- 整數金額／排序 0～Number.MAX_SAFE_INTEGER，不接受小數、負數或不安全整數；名稱 trim 後 1～100 字、介紹／內部備註最多 4000 字、道具名稱最多 200 字、展示單位 trim 後 1～40 字。`kind` 不可由 client 更改；migration 建立的 RP_LIGHT／RP_MEDIUM／RP_HEAVY 各一筆，固定 unitMinutes=20／unitLabel=每節 20 分鐘，全員共同單價。GENERAL 的 unitMinutes=null，單位僅供展示，不代表計費規則已核准。
- `PUT /admin/menu/items/:id/image`：WebP binary，必填 UUID `Idempotency-Key`、十進位整數 `If-Match`（商品 version）。沿用 ≤1.5 MiB／4096 px 及結構驗證，201 `{data:{id}}`／Location `/api/media/:id`。同 key／內容已發布且仍引用可重播；失敗意圖可重試，已撤下成功不得復活。
- `DELETE /admin/menu/items/:id/image`：JSON `{version}`，204。圖片發布／撤下均使商品 version +1；文字與圖片分兩步儲存，圖片失敗保留舊引用並在前端明示部分成功。`GET /media/:id` 按當前商品公開狀態及 ADMIN 權限判斷，不公開圖對匿名／非 ADMIN 回 404；公開但下架仍可讀。

無分類停用／刪除、商品刪除、POS 或薪資 API。詳見 [本批交付](BATCH2_MENU_2026-12-14.md)。

## MENU-06 dialog／群組排序（2026-12-14，Staging 已部署）

新增 `PATCH /admin/menu/categories/order` body `{entries:[{id,version}]}`；`PATCH /admin/menu/items/order` body `{categoryId,entries:[{id,version}]}`。順序即陣列位置，必須包含整組且 ID 唯一，1～200 entries、既有 16 KiB body 上限；不是跨分類移動 API。ADMIN／同源／完成改密碼，提交時重新驗證角色、群組成員與每筆 version。原子更新真的改變的 sort_order／version＋一筆群組 audit；204 成功、400 無效資料、409 成員／版本衝突，失敗沒有部分更新。正常成功後重讀管理清單，回應不確定則提示重讀而不自動覆蓋。原單筆 PATCH 與圖片 API 相容；沒有 schema 變更。[本輪操作與驗證](BATCH2_MENU_DIALOG_SORT_2026-12-14.md)。

## 第三批實際合約（2026-12-14，Staging 已發布）

本節優先於上方 SCH 候選路由。所有寫入皆要求同源、完成改密碼的 Session；提交時重驗角色／本人綁定／Session 與場次版本。未登入 401、無角色／本人 403、輸入 400、找不到場次 404、不支援 Method 405＋Allow、過期版本／非法狀態／重疊或去重鍵內容不符 409。既有 16 KiB JSON 上限及錯誤 envelope 不變。

| 路徑（`/api` 下） | 權限／合約 |
|---|---|
| GET `/admin/schedules`、GET `/staff-portal/schedules` | ADMIN／STAFF＋本人；`view=upcoming`（預設，目前及未來非取消）、`view=history`（已結束或取消）、`offset` 非負整數；每頁 50 場。回 `{schedules,replies,staff,hasMore}`，同一 D1 batch snapshot，包含店員暱稱／在職標記及各場全員回覆與備註。 |
| POST `/admin/schedules` | ADMIN；`{operationId,entries:[{id,startsAt,endsAt,responseDeadline}]}`，ID 皆 client UUID；epoch ms 整數、完整起訖、結束必須晚於開始。每批 1～10 場、全部成功或全部回滾，同日可多場但非取消時間不可重疊。204。 |
| PUT `/staff-portal/schedules/:id/availability` | STAFF＋本人；`{operationId,version,availability,note}`，availability 為 YES／MAYBE／NO，note 最多 2000 字。staffId 僅由 Session 決定。僅候選狀態可改，不受截止提醒限制。204。 |
| PUT `/admin/schedules/:id/availability` | ADMIN；同上加必填 staffId，可對候選／已確認場次代填／修改，取消後不可寫。保留 before／after 及操作人。204。 |
| POST `/admin/schedules/:id/decision` | ADMIN；`{operationId,version,status}`，PENDING → CONFIRMED；PENDING／CONFIRMED → CANCELLED。無重開／時間編輯 API。204。 |
| GET `/admin/schedules/:id/events` | ADMIN；`offset` 分頁、每次 50 筆，含操作人、時間、類型及異動內容；404 不存在場次。不向匿名或一般店員公開完整管理操作紀錄。 |
| GET `/public/next-business-date` | 匿名；最近 startsAt > 現在、CONFIRMED 的一場，`{id,businessDate,startsAt,endsAt}` 或 null；不包含回覆、備註、操作人或全員名單。 |

Schedule DTO 為 `id,businessDate,startsAt,endsAt,responseDeadline,status,version`；Reply 為 `scheduleId,staffId,availability,note,updatedAt`。任何回覆使場次 version＋1，避免確認時略過剛變動的回覆；相同 operationId／actor／內容重試只產生一次業務結果與紀錄（不要求重讀結果仍是當時版本）。改內容須換 operationId；409 不自動覆寫。每人每場唯一回覆，同日多場互不合併。建立端目前日期輸入技術範圍 2000～2099 年；不是薪資或營業時數限制。

後台 `/admin/schedules`、本人 `/staff-portal/schedules` 沿用既有框架。批次儲存／回覆／決策成功後各重讀一次清單；無定時輪詢。首頁每次載入只讀一次 public API；失敗顯示讀取異常，成功且 null 才顯示「營業日期籌備中」。櫃檯使用 `FRONT_DESK`，既有店員 API 與圖片 API 相容，不授予系統角色。[本批紀錄](BATCH3_SCHEDULES_2026-12-14.md)。

### 第三批回覆介面補充（2026-12-14）

清單 DTO 的 staff 各列新增 `position`（既有職位碼），沿用同一個全員查詢，不增加查詢或 migration。管理者代填／紀錄改 dialog；店員本人狀態只依已儲存回覆顯示，radio／備註草稿不改變該狀態。其他人回覆 dialog 使用已載入清單，開關不發 GET；代填開關不讀寫 API，按儲存仍是一次既有 PUT＋成功後一次清單 GET。異動紀錄維持按需 GET，每次開啟一次，分頁另取。後端權限／狀態／版本規則不變。

## POS 操作調整實際合約（2026-12-15，0008；僅本機）

本節優先於下方初版／候選合約；原有端點保留相容，不開放 ADMIN API 給 POS_OPERATOR。

- `GET /pos/catalog` 相容新增 `orderSchedules`（已確認或已有訂單的場次，只含 id／businessDate／startsAt／endsAt），供歷史／已取消場次查單；原 `schedules` 仍僅已確認場次供新單使用，currentScheduleId 規則不變。
- `GET /pos/order-list?scheduleId=&q=&otherOpen=0|1&offset=0`：ADMIN 或 POS_OPERATOR；一般模式限該場全部狀態，otherOpen=1 只列非該場 OPEN（未指定場次時為全部 OPEN）。q 是訂單客人姓名快照的包含搜尋；每頁 100，以第 101 筆判斷 hasMore。回 `{orders:[{id,customer:{characterName,server},scheduleId,schedule:{businessDate,startsAt,endsAt},status,total}],hasMore}`，不回購物車／備註／客人 ID／操作人／稽核；每列表一個 SQL，不逐列 GET。原 GET /pos/orders 仍維持 OPEN 陣列供舊客戶端。
- `POST /pos/drafts`：same-origin，ADMIN 或 POS_OPERATOR；body `{operationId,id,characterName,server,scheduleId,lines:[{menuItemId,staffId,quantity}],note}`，204。名稱 trim、NFKC＋大小寫摺疊及固定伺服器識別，同一交易內 INSERT customer ON CONFLICT DO NOTHING，再依唯一鍵取同一 customer ID 建立完整單；不接受任意 customerId 或價格。客人解析、完整 cart、場次／菜單／新指名店員／權限 guards、receipt、事件與 audit 原子提交，失敗不留半張單或孤立新客人。相同操作 actor／key／payload 重試只成立一次；不同操作可為同客建立多張 OPEN。場次沿用目前場次優先，無可選場次阻擋。
- 既有 `PUT /pos/orders/:id/cart` 僅 OPEN，仍為 version CAS。前端只在儲存時一次提交全量草稿，不於每次點選寫入；不接受客人或場次更換。已存的下架／類型變更列可維持或減量以保存備註，再由既有 check→sync 明確移除，不能新增／增加失效列；菜單版本仍在 commit 核對。
- 前往結帳先儲存；若草稿與已存單一致則不做無意義 PUT，再 GET check。儲存錯誤保留草稿且不進入 check。close／Escape／瀏覽器離開保護沿用共用 dialog；寫入回應不確定時同一內容沿用 operationId 重試。409 不自動覆蓋草稿，可確認放棄後重新開啟取得最新單。
- 全部舊結帳／取消／ADMIN 作廢、快照、業績來源及排行累計規則保留。終態唯讀，純 POS 不可作廢；同客多單各自成交後依同一 customer ID 加總，不做合併結帳。

## 第四批實際本機 API（2026-12-15，0007；尚未發布）

本節為實際程式契約，優先於上方第四批候選端點／舊 TBD；已核准例外見最新 SRS／DECISIONS。本輪未改既有 AUTH／媒體 API。成功 JSON `{data}`、mutation 多為 204；400 驗證、401／403、404／405、409 競爭、413 body／匯出容量沿用共用格式。所有寫入 same-origin；讀寫均要求完成改密碼，提交時再查 Session／有效帳號及角色。

- POS 權限為 ADMIN **或** POS_OPERATOR，不要求 STAFF／本人綁定。ADMIN 記錄／客人維護／作廢則獨立 ADMIN middleware，無角色繼承。
- `GET /pos/catalog`：分類、所有管理用菜單（含未公開）、在職店員選項、所有已確認場次及 `currentScheduleId`。指名依 `isAppointment`，不依 kind／名稱／分類；`unitMinutes=20`。
- `GET /pos/customers?q=`：角色名稱包含搜尋，最多 50，超過應縮小搜尋；`POST /pos/customers` body `{operationId,id,characterName,server}`（UUID），201 `{data:{id}}`。伺服器 shared 白名單；名稱＋伺服器識別衝突 409，不合併。
- `GET /pos/orders?offset=0`：OPEN 每頁 100；前端「載入更多」，無輪詢。`POST /pos/orders` body `{operationId,id,customerId,scheduleId}`，204；進行中場次存在時只接受該場，否則手選已確認場次，無場阻擋。
- `GET /pos/orders/:id`：明細及快照。`PUT /pos/orders/:id/cart` body `{operationId,version,note,lines:[{menuItemId,staffId,quantity}]}`；note ≤2000，最多 100 個輸入、body 沿用 16 KiB；quantity 正安全整數，計價乘加及節數×20 不可溢位。非指名 staffId=null，指名必填 UUID；同品項／店員合併。新歸屬只選在職店員，不把新離職狀態回寫已成交歷史。既有明細保留待核對價，不因追加而靜默重算舊單價。
- `GET /pos/orders/:id/check`：`{order,changes,token,updatedLines,updatedTotal}`。下架、名稱／價格或指名類型改動列差異；類型改動整列移除，需按新類型重新加入。
- `POST /pos/orders/:id/sync` body `{operationId,version,token}`：僅確認目前提示的菜單版本後，原子套用全量改價／下架移除，204；失效 token／訂單版本 409，前端重讀並重新提示。
- `POST /pos/orders/:id/complete` body `{operationId,version,token,expectedTotal}`：必須無尚未確認差異、至少一筆明細且總額一致；0 Gil 可成交。提交再核對菜單及訂單版本，204；同 key／actor／內容重試不重複成交、來源或事件。完成後不可改 cart。
- `POST /pos/orders/:id/cancel` body `{operationId,version}`：僅 OPEN，204。
- `GET /admin/orders`：篩選 `orderNo,characterName,server,status,dateField=created|completed,from,to,customerId,offset`。日期 `YYYY-MM-DD` 為台灣日、from 含／to 含整天轉 UTC 半開區間；offset 每頁 50。`{orders,hasMore,summary:{matched,effectiveCount,effectiveTotal}}`；摘要涵蓋完整條件，COMPLETED 才有效。角色名稱搜尋可匹配成交快照或客人現名；server 篩選成交快照。
- `GET /admin/orders/export`：同篩選、不採 offset，UTF-8 BOM／引號跳脫／公式防護。單條 SELECT 一致快照，最多 10,000 筆；超量 413，請縮小篩選，沒有截斷輸出。CSV 建立／結帳時間欄明標 UTC。輸出前完成讀取，避免長時間串流分頁混入別人修改；大量匯出的 Free CPU 未驗證。
- `GET /admin/orders/:id`：`{order,events}`，事件最近 100（按時間排列），包含取消／作廢操作者／時間／原因；保留快照。`POST /admin/orders/:id/void` body `{operationId,version,reason}`，reason 非空 ≤2000，只能 COMPLETED→VOIDED，204。
- `GET /admin/customers/:id/history?offset=`：現名資料、分頁訂單、全客人有效摘要、最近 50 客人更正事件。`PATCH /admin/customers/:id` body `{operationId,version,characterName,server,hideRanking}`；保留 ID，撞名拒絕、更正留痕，不回寫歷史成交快照。
- `GET /public/rankings`：`{month,entries:[{rank,characterName,server,amount}]}`，只本月台灣結帳 COMPLETED、隱藏／零消費排除、rank 1/2/2/4、第十名並列全列；不含客人 ID。D1 快取 300 秒，成交／作廢／客人更正或隱藏同交易提升 revision，失效舊快取，不靠 TTL 延遲隱藏。HTTP 維持 no-store，月 key 在各環境 DB 隔離。店員熱門榜仍為明示示意，無統計 API。

菜單新增相容欄位 `isAppointment`，新客戶端完整寫布林；舊客戶端省略時 PATCH 保留原屬性、POST 預設 false。kind 保留舊回應相容，權威判定以新欄位為準；指名 unitLabel 由後端固定每節 20 分鐘，unitMinutes=20。公開 staff 列表已含完整介紹／媒體 ID，一次列表即可選人，不增加逐人詳情 GET。

<a id="guest-core"></a>

## ORDER 第一批內部契約（第一批當時未掛路由）

既有 POS、帳戶和 ADMIN API 照舊。下列入口位於 `src/server/modules/guest/`，僅供後續 service 組裝；客人雜湊和 Actor 都由可信後端產生。

- admission.ts：admit 以實體場次、customers.id 和新碼摘要入帳，回入場 ID；同場同人重讀原紀錄。reissue 須原 generation，撤銷原瀏覽器；redeem 原子消耗碼並綁新 session 摘要。confirm 於身分確認後建團或加入同場團，補發後沿用原團。第二批已接 resolveSchedule／materialize、既有客人搜尋與識別；客人驗碼不可直接取得店員 API 能力。
- access.ts：shiftAction 開始當班、接單、暫停及停點；readTicket 後端逐單驗權；ownTickets 僅回本人身分與本人消費。無場次授權或僅有團號不能代點。ADMIN 查閱與一般接單權分開。
- submission.ts：submit 收操作 ID、場次、消費者入場 ID 及商品來源與數量，回原操作 ID。固定同操作人、場次、消費者及同內容才重放。先核資格再從現有 POS 取價，提交重驗同團、停點、來源版本、當班及占用；衝突整批回滾。保留購物車、錯誤對應到特定品項及重送操作由第三批串接。
- tickets.ts：withdraw 僅原操作人於待接撤回。decide 由當班店員按版本接、拒或收款；reviewUnpaid 支援申請、駁回重送、ADMIN 核准及直接取消。待審不釋放占用。成交以 receipt_id 接既有訂單審核與沖銷。失敗重送不得再成交，舊版號須重讀。後續批次接看板查詢、收場、已付款審核入口和角色切換。

<a id="guest-admission"></a>

## ORDER-01～03 第二批本機契約

僅開發預覽的 loopback 主機與本機旗標可用。以下相對於 §/api/guest§，沿用 data／error、禁止快取及同源寫入。櫃檯須一般 Session 且完成改密，ADMIN 或 STAFF 綁在職櫃檯接待。僅 POS_OPERATOR 不足。價格固定 30,000 Gil。

- GET §desk/schedules§ 回已開始可入場的場次（含月曆推算及已開未手停的延長場）。GET §desk/customers?q=§ 僅回名稱及既有伺服器。POST §desk/check§ 用 schedule、characterName、server 查同場紀錄；未收時 entry 為 null。
- POST §desk/issue§ 另須 received=30000。重送同人同場回原紀錄與 code=null，只有發碼成功者收到六位數字串。POST §desk/reissue§ 傳相同身分與 id、generation，舊版拒絕。重發不建第二筆成交，已作廢的原席料交管理者核對。
- POST §verify§ 只收 code，成功 204 並設獨立裝置 Cookie。GET §me§ 無有效授權回 null，尚未確認只供核對角色、伺服器、日期及是否回原團；確認後回團號與本人消費的子單摘要、金額及鎖價品項。
- POST §confirm§ 傳本人入場 id 及選填 group；空白建團；新團號為六碼大寫英數，至少一個字母，輸入小寫自動轉大寫，同場碰撞重抽，補發沿用原團，錯團可重填。POST §leave§ 撤銷本裝置。團號不授權；過期或重用碼一律 401，猜碼超限 429，寫入衝突 409。客人沒有員工 Session 權限。
- 本批不提供編修歷史消費的入口；櫃檯可返回核對、查原紀錄及補發。原角色改名或轉服仍由 ADMIN 沿用既有客人更正。


<a id="guest-ordering"></a>

## ORDER 第三批本機契約

同第二批 /api/guest 限本機開發。所有寫入需同源；兩種登入不可互相代用。

- GET /duty/scenes 僅 STAFF 讀本人營業場次、意願、當班、接單、是否公開、占用及版號。POST /duty/change 收 schedule、action（START／RESUME／PAUSE）和 version。未當班使用 0，後續須最新版本。手動接單與占用分開；接單時仍忙就不能再成立新單。與首頁、薪資確認的出席無關。
- GET /menu 需已確認的入場 Cookie，回 schedule、operator、同團成員選單（只列入場 ID、角色和伺服器）、茶點及店員服務。只提供當場有資格的服務提供者；忙碌與暫停保留提示。本人訂單仍由 /me 提供，代點不傳他人帳單。
- POST /submit 收 id（本次操作 UUID）、operator（須符合 Cookie）、schedule、consumer 及 1～100 行 lines。行傳 menuItemId 或 personalServiceId 其一、staffId 或 null、quantity 正整數及核對過的 name、unitPrice、unitLabel、staffName。畫面值僅作變更比對，後端產生快照。成功回 id 及 tickets（id、total、service），不含其他人的歷史。固定操作碼、同人同場同內容可安全重送；改消費者或內容需新操作碼。停點、越權、失效、忙碌或改價不可留下部分子單；客人重讀菜單核對問題，草稿保留。


<a id="guest-board"></a>

## ORDER 第四批本機看板

沿用 /api/guest 本機防線、同源寫入及個別帳戶或客人授權。未開放遠端。

- GET /board/scenes 回場次、日期、起始與是否停點，營業中優先。ADMIN 可查全部有入場流程的場次；STAFF 需在職、當場願意出勤且已當班。GET /board/list?schedule=<UUID>&offset=0 使用相同判斷，先限茶點與指名本人，ADMIN 可查全場。每頁 50 張加 hasMore，未完成、指定單優先。回團號、消費者、操作人、送出時明細與小計、狀態、版本、接手與收款人、時間及可操作標記。以 canOperate 供顯示，寫入仍獨立驗權。第五批允許 ADMIN 查閱及審核作廢。
- POST /board/change 收單號 id、version、action。PENDING 限 ACCEPT 或 REJECT；ACCEPTED 在無待審且已全單履約並實收才可 COLLECT。收款不接受金額、顧客或品項。成功 204；未登入 401，無場次資格 403，競爭、舊版、未通過逐單寫入條件或待審回 409 並重讀。任何嘗試再收款不得新增第二張收據。具 ADMIN 且當班者仍按本人當班權操作。
- GET /me 本人票券增加 version、submittedAt 與 canWithdraw；delegated 只投影本人代點且未接手的摘要。POST /withdraw 收 id、version，僅原送單人可在停點前整張待接撤回。消費者有本人明細，不因同團就能撤回別人的操作。收場後仍可使用後台看板。

<a id="guest-closing"></a>

## ORDER 第五批本機收場與核帳

以下沿用 /api/guest、有效本人 Session、同源寫入及本機限制，寫入成功回 204。版本或狀態衝突 409，重新讀單再操作。

- GET /desk/closing 限 FRONT_DESK 在職 STAFF 或 ADMIN。只回已啟動場次、停點狀態、登記人數、待接及已接未收筆數。POST /desk/stop 傳 schedule，永久關閉該場新入場、驗碼與送單。當班人員從 /staff-portal/duty 選已停點場次追款。
- GET /board/list 增加 isAdmin、receipt、審核歷程 history 與 pending。ADMIN 可用 pending=1 在分頁前限定該場待審單。/admin/duty 可查送單快照、接手及收款人，成交編號可在 /admin/orders 依單號查明細及客人歷史。
- POST /board/void 帶 id、version、action、reason。當班非 ADMIN 對本人可操作的已接或已收款單 REQUEST。ADMIN 可 DIRECT，待審只能 APPROVE 或 DENY。除核准沿用申請原因外皆必填，去空白後不得空白，最多 2000 字。未付使用子單版號，已付使用成交版號，均取自最新看板。駁回可重送。待審未付款不可收款，已付款待審仍為有效消費。
- 薪資預覽 blockers 顯示未停點、待接或未收款。正式寫入仍受 D1 觸發器保護。當班、停止點餐及回覆意願都不代替實際出席。雙榜以台北結帳月計算，薪資用原場次。

- 核對前沿用舊 POS 入口及權限。僅有 POS_OPERATOR 不得從 /api/pos/order-list、/api/pos/orders/:id 及 /check 讀取客人自助訂單的收款明細。ADMIN 保留成交查閱、原訂單作廢機制。第六批依環境內模式判斷。

<a id="order-cutover"></a>

## 第六批 ORDER-11 · 本機切換

- 只有 ADMIN 能 GET /api/admin/cutover 讀取 mode、revision、全場 OPEN 筆數 open、待接 waiting、未收 unpaid、待審 reviews。手動核對，不輪詢。POST 同一路徑送 mode 與畫面讀到的 revision，同源且當下仍為 ADMIN。204 重新載入，409 重新核對。每次成功寫入稽核。
- GET /api/guest/availability 只回模式。/order 進入時確認入口，原團網址仍須有效瀏覽器授權。GET /api/auth/me 本機增加 orderMode。店員及櫃檯沿用本人綁定、職位、角色及當班檢查。LIVE 和 RECOVERY 都拒絕 /api/pos/*，含既有 Session、ADMIN 與 POS_OPERATOR。ADMIN 由 /api/admin/orders 繼續查歷史及審核，角色欄位保留相容。
- 入口受本機／指定 Staging 白名單與 D1 模式雙重控管。

本機操作：管理者 /admin/cutover → 停止新增舊單 → /pos 逐筆查詢及結清或取消 → 重新核對 → 啟用自助。更新已登入頁面，再從櫃檯 /desk 查詢客人、核對收費。另開手機瀏覽器 /order 驗碼、建團，第二瀏覽器晚到加入、選消費者代點；補碼僅用於原客人。操作暫停時先核對當班看板與原場次收款，恢復後重整。

成本：本機查入口模式單列 D1 讀 1 列／寫 0 列。原預覽 11 筆帳單、9 張子單的 ADMIN 摘要一次查詢讀 11 列／寫 0 列（本機 D1 meta）。每次查看或手動核對一次，切換一批交易、成功後重載；入口、工作階段與舊 POS 請求各查模式，客人初次及重返多一次 availability。待審關聯和全場統計隨歷史量增長，Worker 只帶回數量，未全表下載；無常駐輪詢、R2 或新增服務。本機不能代表雲端 CPU、記憶體或 D1 尖峰。第六批雲端啟用和模擬需另授權。

### ORDER Staging 演練

六批入口僅本機與指定 Staging 試用開放，沿用上述 API 契約；環境判斷以 [SECURITY](SECURITY.md#order-11--staging-演練) 為準。Staging 使用 HTTPS、HttpOnly、Strict 的 __Host-guest。正式站仍採用舊 POS。
