# 階段 2 R2 圖片

## 圖片選取後編輯（本輪已確認，待實作）

對應 SRS MEDIA-01～MEDIA-03；本機功能與 UIUX 已確認；本輪已整合 dev／Staging，雲端 CI、自動部署及定向工程驗證通過，詳見 [發布紀錄](IMAGE_EDITOR_STAGING.md)。使用者已確認本輪圖片編輯與 Safari 功能人工驗收通過，未涵蓋專項保留原狀態。下列需求及候選紀錄保留，實際選型見本節交付。

- 共用編輯器接入店員形象照、相簿與菜單商品圖片，涵蓋本人與管理者現有選檔入口。
- 旋轉範圍 −180°～180°，以滑桿及角度數值輸入操作；裁切框可移動、拖動四邊及四角，自由改變長寬，不固定比例。另提供縮放及重設完整原圖／角度／縮放的操作。未修改可直接完成。
- 流程：驗證來源 → 本機編輯 → 完成後依原圖及參數產生成品並壓縮 → 原編輯畫面預覽 → 使用既有儲存按鈕上傳。完成不是上傳；取消、關閉或處理失敗保留原圖、其他待存圖片及表單，不建立遠端物件。
- 維持 JPEG／PNG／WebP、20,000,000 bytes、24 MP、單邊 8192 px 的來源限制；成品長邊 ≤4096 px、≤1,572,864 bytes，品質 95／91／87 後縮尺寸重試，沿用 metadata 移除、成品驗證與 Safari 本機 WASM fallback。不以放大裁切區增加解析度；不先有損編碼再裁切、重編碼。
- 原檔及裁切／旋轉參數僅存本機本次編輯生命週期；首版不提供遠端舊圖重新下載編輯。取消、換圖及離開時釋放 URL、bitmap、canvas 與非必要任務，防止舊處理結果覆蓋新圖。
- 任意角度需核對預覽與成品座標、EXIF 方向及透明度；避免為旋轉建立超大完整中間畫布。裁切限制於有效圖像區；不得因旋轉默默裁掉使用者選取的內容；若允許露出圖像外區域，需先回報邊界／補色方案，不能自行選擇黑白底。
- 同一形象照在公開列表、詳情與排行榜的展示比例可能不同，抽查既有 object-fit 顯示，不保證單次裁切符合所有展示框，也不在本輪全面改版公開頁。
- 技術候選 [P]：優先驗證 react-advanced-cropper 的任意角度旋轉＋自由裁切＋縮放與 React 19 相容性；確認授權、依賴、延遲載入及打包影響，再鎖定版本。套件尚未選定；不新增外部服務或付費資源。沿用既有 Canvas／編碼模組，預期無 API 或 migration 變更。
- 驗收：三類入口、非直角及角度邊界、非固定比例裁切、縮放與重設、完成／取消／換圖、表單與待存圖片保留、僅儲存才上傳、EXIF／透明圖／小圖及大圖、Safari fallback、手機觸控與 dialog 焦點／關閉。檢查實際網路請求；未實測的實體裝置或峰值記憶體如實標示。


### 本機交付與驗證

Safari 驗收狀態補充（使用者再次確認）：既有 `@jsquash/webp` fallback 導入後的 Safari 圖片上傳已由使用者人工驗證通過，沿用該有效證據。使用者亦確認本輪新圖片編輯器在 Staging 及 Safari 測試通過，兩項均記為「使用者人工驗證通過」。未提供版本／機型，不推定所有 iOS／實體觸控或大圖專項皆已測試。

- 選用並鎖定 `react-advanced-cropper@0.20.1`（MIT、peer React >=16.8；本專案 React 19.3.1）。React 19 原型已能同時操作非直角旋轉、自由裁切與縮放，因此採用。共用編輯器以 `React.lazy` 載入，套件與 CSS 只由編輯器引用；Vite 預先掃描依賴，避免開發模式第一次選圖觸發依賴重整而丟失表單。正式 chunk／gzip 大小留待雲端 build 確認，未以套件原始檔大小冒充打包結果。
- 不使用套件的 `getCanvas()`：其實作會建立完整旋轉中間畫布。預覽用原圖解碼後縮至最長邊 1600 的無損 PNG（不是最終成品或先有損壓縮），EXIF 方向由 `createImageBitmap(..., {imageOrientation:'from-image'})` 正規化；完成時重新解碼原始檔，以同一座標直接繪入最多 4096 px 的輸出畫布，沿用 WebP 品質／縮尺寸／metadata 移除／Safari fallback 與成品檢查。小圖與裁切區不放大有效輸出解析度。
- 任意旋轉時，套件的矩形邊界不足以保證四角在原圖內；另以反旋轉檢查四角。超出圖像時顯示提示並禁止完成，使用者可移動／縮小框；不自動裁掉選取內容，也不補黑白底。原圖內本身的透明內容保持透明。
- 形象照、相簿（本人／ADMIN）與商品入口共用選圖生命週期。完成才替換該張本機待存圖；取消、讀取／編碼失敗保留舊圖、其他待存圖與表單。每次請求使用獨立識別與 AbortController，舊工作不得覆蓋新圖；離開釋放 URL、bitmap、canvas，取消停止 fallback 工作。首版不編輯遠端舊圖。
- 本機最小檢查：client／tools TypeScript、受影響檔案 ESLint、1 個幾何單元案例及 3 個聚焦 Chromium 案例。覆蓋 23° 旋轉＋自由比例拖角／移框＋縮放的畫面與成品色塊位置、重設完整原圖、未修改完成、2×2／401×301 小圖、完成／取消、形象照與相簿入口、390px dialog／Tab 焦點／Escape、檔案與編碼錯誤保留、換圖延遲競爭。WebP 色塊邊界採有損編碼容差核對；不是逐像素無損相等。API mock 寫入只驗請求契約，不當作遠端發布證據。
- 實際請求：編輯／完成／取消為 **0 次 API mutation**。商品儲存仍為既有 POST/PATCH 加有新圖時的一次 PUT（WebP、原 Idempotency-Key／版本保護）；店員每張仍用既有 PUT/POST，原 reload 不變。未修改後端、D1／R2／公開 DTO，不需 migration，不新增服務。既有圖片相關 E2E 已接入「完成」步驟，完整案例留待 CI／Staging，不宣稱本輪重跑通過。
- 瀏覽器成本：24 MP bitmap 約 96 MB RGBA、1600² 預覽約 10.24 MB RGBA、4096² 成品畫布最多約 67.11 MB RGBA（均為單一緩衝區估算，不是總峰值）；來源 byte buffer、PNG、瀏覽器解碼、WASM／Worker 額外記憶體未包含。編輯時先釋放原 bitmap，完成時重新解碼；未建立完整旋轉畫布。實體手機峰值／耗時與正式 bundle 尚未量測。
- 最新 Staging 驗收：一般圖片編輯、儲存及本輪 Safari 測試已由使用者人工確認通過；先前 @jsquash/webp Safari 上傳驗收亦通過。真實儲存／替換／重讀及取消／失敗重試的工程證據見 [發布紀錄](IMAGE_EDITOR_STAGING.md)。獨立 iOS／EXIF 方向／透明與大圖／1.5 MiB 縮尺寸／真實觸控／全套公開頁矩陣未另提供完整證據，保留待驗，不阻擋此次已核准發布。未跑完整 CI／E2E／KDF／CLI；未量測雲端 CPU，本輪沒有新增 Worker 計算路徑。


## 2026-12-19 Safari fallback 與託管清理（最新）

本機已實作：Canvas 原生輸出非 WebP／空值／拋錯時，延遲載入 @jsquash/webp 1.5.0 的非 SIMD、單執行緒 encoder，在瀏覽器 Web Worker 編碼；不加入 Cloudflare Worker 或圖片外部服務。跨選圖 WASM 工作排隊，閒置 30 秒釋放 Worker，取消會中止正在處理的 Worker。原品質／縮尺寸／來源上限／metadata 去除／成品檢查均保留，按儲存才上傳。此為編碼相容處理，不是完整解碼安全模型變更。

Hosted 設定生成 DEPLOYMENT_ENV＋MEDIA_CLEANUP_ENABLED 和每小時 UTC 第 17 分鐘 Cron。每批沿用最多 25 筆、到期與引用重驗、R2 刪除及 D1 PURGED；失敗延後五分鐘、下一個排程重試。已發布替換／刪除圖最少保留七日，未發布孤兒沿用到期規則；排程延遲／積壓會晚於七日，不保證精準七日刪除。只清圖片物件，不刪帳務／薪資／稽核。未新增備份或 R2 一律按建立年齡刪除規則。

Chromium／WebKit 本機 E2E 通過，原生 Safari／iOS 的實體裝置與峰值記憶體、雲端 Cron 尚未驗證。使用者已人工確認現有雲端 CPU 餘裕，歷史 CPU 待驗敘述不當成本輪阻擋。詳見 [交付](PRODUCTION_READINESS_2026-12-19.md)。


## 2026-12-12 Staging 人工試用授權（最新）

已開放 Staging 圖片寫入，支援的 Chromium 一般登入下實測小圖與 1,442,264-byte 大圖替換／讀取通過；`STAGING_MEDIA_TRIAL` 可單獨關閉圖片 mutation，後端驗證及圖片規格未改。CPU、Safari／實體手機及自然清理仍待驗，hosted Cron 尚未配置；人工驗收圖片保留。[本輪交付](STAGING_TRIAL_2026-12-12.md)

[C] 2026-12-12 最新 Staging 試用決策：使用者指定 PBKDF2-HMAC-SHA256 **5,000 次**，以維持 Free 且可正常操作為優先；授權開放一般瀏覽器登入／後台及現有圖片上傳供人工試用，不再以先補齊完整 CPU 餘裕證據作為 Staging 開放前置。這是較低密碼工作因子的測試站決策，不能視同與原方案相同安全強度；Production 參數與啟用不變。保留輸入／WebP 結構驗證、限流、角色與本人權限、Session 撤銷及 D1／R2 發布一致性，使用合成驗收帳號與測試資料。圖片規格不變，ImageKit 暫停。開放試用不等同 T08／T10 完整通過，CPU／相容性與失敗如實記錄；執行任務見 [ROADMAP](ROADMAP.md)。

以下未完成／關閉與暫停紀錄反映先前輪次；最新授權不改寫歷史實測，也不宣稱已完成啟用。

## 2026-12-12 最新核准政策

實作及雲端測試已完成本輪採樣，**T08 仍未通過 CPU 餘裕**。完整 R2 發布 40 筆 p50／p95／max=12／17／20 ms；原生 Safari 本輪不能 Canvas 編碼 WebP，會顯示錯誤、不傳原圖。新實作與未測項見 [Canvas 報告](CANVAS_PBKDF2_VALIDATION_2026-12-12.md)，下方歷史轉碼限制不適用新模型。

[C] 使用者已確認以下圖片政策。ImageKit 註冊、雙環境設定及整合暫停，後方相關內容與 Cloudflare Images 實測保留為歷史。開發依本節與 ROADMAP 最新任務實作。

| 項目 | 核准規則 |
|---|---|
| 本機來源 | JPEG／PNG／WebP，沿用 20,000,000 bytes、24 MP、單邊 8192 px 的選檔限制。 |
| 三種用途 | 形象照、相簿與商品圖統一長邊 ≤4096 px，保持比例且不放大小圖。 |
| 壓縮 | Canvas 輸出 WebP，依 0.95、0.91、0.87 嘗試。0.87 仍超限則縮尺寸後重試，輸出 ≤1,572,864 bytes（1.5 MiB）。 |
| 上傳時機 | 選圖只做本機壓縮／預覽，按儲存／發布才上傳，取消不產生遠端物件。 |
| Worker | 僅接受合規 WebP，驗實際大小、RIFF／WebP 結構、尺寸、動畫與 metadata，取消完整解碼及重新編碼。 |
| 儲存與生命週期 | 合規成品存既有私有 R2。本人授權、最多五張相簿、立即撤下及已發布舊物件七日清理沿用。 |

每次壓縮由原始解碼畫面產生，避免連續有損再壓縮；縮尺寸步距與次數由開發採有界演算法並回報。WebP encoder 不支援、回傳 PNG／空內容、解碼失敗或合理縮放後仍無法達標時，顯示錯誤並保留其他未儲存輸入。Canvas quality 為編碼提示，需驗實際 type／bytes，測試不同瀏覽器與手機記憶體及畫質。

本機實作縮長邊乘 0.8 向下取整，最多十組尺寸／三十次 encode；每次重畫原始 bitmap，最終移除 Canvas 的 ICCP／EXIF／XMP 並更新 VP8X flags。shared policy／parser 與後端分別驗成品，不帶 Images binding。選圖暫存 Blob 與 idempotency UUID，「儲存圖片」才送；取消／替換／離開釋放本機資源，相簿 pending 計入五張。成功但回應遺失重播同 ID，從未發布的失敗 intent 可按同內容／用途重試；已撤下成功物件不會因此復活。無 schema 變更。

Chromium 八種合成圖可解碼，覆蓋 95／91／87／縮尺寸、透明度與 EXIF 方向；Safari 七種案例均無 WebP encoder。尚無自然照片人工畫質、實體手機、大檔三並發與自然七日 Cron 證據。結構有效卻不能解碼的 entropy payload 仍屬已接受風險；不宣稱成品可反推原檔像素／bytes 或 quality。

伺服器可驗證的是實際上傳成品，原始本機檔案大小／像素及編碼品質設定無法由 WebP 成品反向證明。前端來源檢查是操作與資源保護，後端依自己的成品限制拒絕繞過前端的輸入。非必要 EXIF／XMP 等 metadata 及動畫在伺服器拒絕，允許合法透明度；前端預覽須處理 EXIF 方向。結構檢查無法保證像素資料可完整解碼，此取捨已由使用者接受，文件與驗收不得再要求後端完整重編碼。

沿用既有插槽、授權、D1 意圖與 R2 物件補償。選檔後移除／替換、壓縮中再次選圖與離開頁面需清理本機資源且避免舊結果覆蓋新選擇。儲存重試不得重複占位，失敗時原已發布圖片保持可用；如多個儲存步驟部分成功，畫面明示結果並支援重試剩餘項目。舊 Q85／各用途較小尺寸的既有圖片仍可讀，採新限制驗證新上傳。

新完整流程需重新量測真實 Worker CPU。原 26 ms 完整上傳包含轉碼以外成本，取消轉碼未代表已符合 Free。參考 [Canvas toBlob](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob) 與 [OWASP 上傳指引](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)。

店員本人可更新一張形象照與最多五張相簿照，ADMIN 可管理指定在職店員的圖片。固定品牌美術沿用 Worker Static Assets。商品圖片限額已核准，商品 API 留在第三階段。

## 先前 ImageKit Free 方案（已暫停）

[C] 使用者已選 ImageKit Free 作為圖片處理方向，授權接續整合與測試。來源格式、20 MB／24 MP／8192 px、輸出 WebP Q85、各用途尺寸、2 MB 上限、本人權限與撤下後七天清理等需求沿用。安全解碼及重編碼交由 ImageKit，Worker 保留必要來源／輸出檢查、身份與 owner 授權、引用發布及錯誤補償，避免再於 Worker 重做同一轉碼工作。

[P] 優先試作 ImageKit 受控處理後串流回存私有 R2，公開／本人讀取沿用既有媒體 ID 與 D1 權限判斷。ImageKit 原始／中間產物若有暫存，應為私有、轉碼完成即清除且失敗可重試，不套用已發布 R2 舊成品的七日保留。正式暫存、備份／版本及 CDN 刪除保證需在測試報告確認。若要長期直接使用 ImageKit CDN 或改變原檔留存，先回報相關權限與政策影響供決策。

上傳可先比較 Worker 代理與受控瀏覽器直傳的成本。直傳必須驗證授權參數能否限制 owner、檔案用途、路徑與短期權杖，完成時由 Worker 透過服務端查核已登記上傳意圖及供應商物件。客戶端宣稱已成功上傳／轉碼不能作為發布依據。所有尺寸與格式限制由伺服器或受信任供應商驗證。完整流程、外部原圖存取及故障測試見 [接續任務](ROADMAP.md#t08t10-接續測試任務canvas-結構驗證與低迭代-pbkdf2)。

2026-12-12 查核，ImageKit Free 列 20 GB／月流量、3 GB 儲存、單圖上傳 25 MB。基本私有檔案與簽名 URL 可用，簽名限制預設未強制，需實際設定與測試，私有檔案也可能透過 named transformation 存取。額度屬 ImageKit 帳號共享用量，測試前查核現有帳號與環境隔離。來源為 [官方方案](https://imagekit.io/plans/) 與 [存取控制](https://imagekit.io/docs/media-delivery-basic-security)。

## 先前 ImageKit 雙環境帳號準備（已暫停）

使用者要求先建立雙環境，再交由開發對話評估測試。規劃採 Staging／Production 各一個獨立 ImageKit 帳號、獨立 ImageKit ID／Endpoint 與 API key，建立進度與憑證可用性尚待使用者確認。Free 的 sub-account 功能不在本次方案內，兩組同帳號 key 仍共用媒體庫與設定。

| 環境 | ImageKit ID 建議（需以註冊時可用名稱為準） | 後續用途 |
|---|---|---|
| Staging | `oborozuki-staging` | 本機整合及 `oborozuki-staging` Worker 合成測試 |
| Production | `oborozuki-production` | 正式 Worker，啟用依測試結果與既有發布流程 |

各帳號完成 Email 驗證、ImageKit ID／processing region 設定與 Free 方案確認。處理區域建議均選 Singapore，以相同區域比較兩環境，實際延遲以測試為準。在 Developer options 的 API keys 建立各自專用 key，建議 Media Management 為 Read and write、Account Management 為 None，供上傳、查詢與刪除測試產物使用，實際能力再由開發驗證。

交接可記錄環境、ImageKit ID、URL Endpoint、Public Key、region 與 Free 狀態。Private Key 透過密碼管理器或環境 Secret 保管，程式開發對話協助設定本機／Staging，秘密不寫進對話、截圖、規格或 Git。兩帳號分別處理環境內容，用量按供應商規則管理。官方來源為 [建立帳號](https://imagekit.io/docs/overview)、[API keys](https://imagekit.io/docs/api-keys)、[環境與 sub-account](https://imagekit.io/docs/integration/connect-external-storage)、[使用條款](https://imagekit.io/terms/)。

## 舊版政策（已由本頁最新政策取代）

| 欄位 | 限制 |
|---|---|
| 來源 | JPEG、PNG、WebP。原檔上限 20 MB、24 MP，任一邊不超過 8192 px。 |
| 形象照／相簿／商品 | 最長邊 1600／2048／1200 px。 |
| 最終物件 | WebP Quality 85，單張上限 2 MB。移除非必要 metadata，原始檔不保留。 |
| 替換與刪除 | 立即解除對外引用，物件保留七天後永久清除。 |

## 先前本機實作（歷史，已由 Canvas 實作取代）

- UI 選檔後先驗來源限制，優先用瀏覽器縮放及轉成 WebP。後端以 bytes、檔頭與尺寸重驗接收檔，並使用本機 Images 模擬 binding 重新編碼。首版僅處理靜態圖片，拒絕動畫、異常格式與超限物件。輸出再次驗證 WebP、尺寸、bytes 及非必要 metadata。
- Worker 產生不可變 UUID 物件 key `staff/<staff-id>/<media-id>.webp`。上傳可以傳 `Idempotency-Key`，同一店員、來源內容與用途完成後重試回同一媒體 ID。
- D1 建立 PENDING 意圖，再寫入 R2。發布時重驗 Session／角色、owner、在職、舊頭像與存留期限，原子更新 READY、插槽與稽核。插槽在 D1 保證上限。失敗的新物件走孤兒清除，與七天留存的已發布物件區分。
- 私有 R2 只透過 `GET /api/media/:id` 讀取。每次依現行 D1 狀態與引用查核授權，公開訪客只讀在職、公開且仍被引用的圖。私有在職圖可由有權 ADMIN 與本人讀取。API 回 `Cache-Control: no-store`。
- 本機 scheduled handler 每批處理最多 25 個到期及未引用物件，失敗保留到下次重試。CLI 本機演練可用 `wrangler dev --test-scheduled` 的測試觸發器。尚無雲端 Cron，正式清除排程與遲到寫入對帳仍待託管驗證。[Cloudflare 排程處理](https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/)

## 先前轉碼方案的驗證要求（歷史）

正式寫入路由維持關閉。須以核准的 codec 或 binding 量測安全解碼及重編碼的 CPU、記憶體、併發及最壞影像樣本，驗證實際 WebP 品質、metadata、R2 孤兒清理與七天空窗。Cloudflare Images 是本機轉碼選項，若用於託管須先確認用量及計費。不得自動開通服務或升級方案。[Cloudflare Images binding](https://developers.cloudflare.com/images/optimization/binding/) · [Images 價格](https://developers.cloudflare.com/images/pricing/)

## 2026-12-12 Staging 實測：部分通過

使用者已另核准 Images Free binding、最多 100 次圖片請求。本輪 24 次相關請求，JPEG／PNG／WebP、24 MP／8192 px 邊界、metadata 輸出結構、私有／公開 R2、替換撤下及五張相簿並發限制有真實證據；三個並發轉碼有一個 503／1102，故不可啟用。峰值記憶體、最壞高熵／畸形樣本、真實七天清理及 Cron 尚未完成。末尾刪除八個合成物件屬驗證清理，不是正常七天保留期驗收。已撤下本輪 Images binding，不新增付費訂閱。詳見 [T08 實測報告](CLOUD_VALIDATION_2026-12-12.md)。

## 先前 Free 優化：瀏覽器先壓縮、後端持續驗證（歷史）

`prepareImage` 現在要求可用 Canvas／WebP encoder、非空且 ≤2,000,000 bytes 的 WebP；失敗即停止並顯示圖片提示，不再回傳原圖。已核准 Quality 85 與尺寸不變。來源上限是 20,000,000 bytes；24 MP／8192 px 政策也不變。瀏覽器不支援時需更換瀏覽器或先縮小原圖，不自行降低品質或放寬格式。

後端保留實際 bytes／格式／尺寸／metadata 檢查與 Images 解碼重編碼；優化僅移除多餘完整 Blob 複製及單 chunk 的合併。Staging 後續 20 次圖片相關請求，四類合規 WebP 各三次與三個並發轉碼均完成，但高熵圖 CPU 25–53 ms、完整授權 R2 上傳 26 ms，仍超 Free 10 ms。不能只依 HTTP 成功或簡單圖片判定 T08 已通過，峰值記憶體與完整清理仍待驗證。[優化結果、樣本與邊界](FREE_OPTIMIZATION_2026-12-12.md)

## 第二批商品圖片（2026-12-14，本機）

商品圖片已擴充現有媒體模組，而非套用店員本人權限。ADMIN 商品單圖、Canvas 按儲存才上傳、WebP 實際 bytes／結構驗證、PENDING→R2→READY、商品版本 CAS、權限重查、失敗舊圖保留與安全重播已實作。物件 key `menu/<item-id>/<media-id>.webp`；公開下架仍可讀、不公開圖只有 ADMIN 可讀，替換／撤下立即 404。共用清理同時檢查兩類 owner 引用。0004 修正舊 SQL 1600／2048 尺寸限制為已核准的 4096，保留原 ID 與物件。本輪沒有更改 Canvas／來源／成品限制，也沒有 Images／ImageKit 或付費資源。

本機結果與尚未驗證的雲端 CPU／Cron／記憶體見 [第二批交付](BATCH2_MENU_2026-12-14.md)。上方「商品 API 留在第三階段」為舊階段安排，本輪依最新 ROADMAP 第二批實作。

2026-12-14 Staging：商品圖片上傳／替換、撤下舊 URL、隱藏判權及既有店員圖片讀取抽查通過，本輪合成 R2／D1 產物已清理。CPU／Cron／峰值記憶體未驗證，詳見 [發布紀錄](BATCH2_STAGING_RELEASE_2026-12-14.md)。
