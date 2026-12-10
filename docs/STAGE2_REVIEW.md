# 階段 2 開發前技術設計審查

審查日期 2026-12-09。本頁保留核准前的歷史審查，後續決策以 [DECISIONS](DECISIONS.md) 與 SRS 為準。適用 AUTH-01～04、STF-01～04、SRS §11，以及 T07、T08、T10、T11。以 SRS [C] 與驗收為基準。本次只有 Markdown 異動，設計中的 [P] 和 [TBD] 等待核准，POS-06 與 PAY-04 等仍依原 SRS 阻擋。

## 1. Repository 與本機驗收

目前為單一 package、單一 Worker 的 React SPA 與 Hono 骨架。UI 只有首頁、關於頁與根導覽。業務資料無 migration，D1 SQL 位於隔離測試 fixture。Worker 使用相容日期 `2026-12-09`，D1 `DB` 和 R2 `ASSETS_BUCKET` 皆為 `remote: false`。尚無 Staging／Production 設定、正式登入、店員或媒體 API。Git 工作樹仍沒有初始 commit，因此本次結果以實際工作樹和 lockfile 為基線。

| 項目 | 本次實際執行與結果 |
|---|---|
| 套件 | `npm ls --depth=0` 正常。Node 22.14.0、npm 11.19.1，Vite 8.4.2、Cloudflare Vite Plugin 1.72.1、Wrangler 4.172.1、Hono 4.13.24。 |
| Lint、型別 | `npm run lint` 通過。 `npm run typecheck` 重新生成 Worker 綁定型別，前端、Worker、工具三份檢查通過。 |
| 單元與本機 Worker | `npm test` 3 個檔案共 6 項通過，含 1 項 Node 單元及 5 項 workerd 整合。 |
| 本機 D1 / R2 | D1 fixture 首次套用及重放，確認 ledger 只有一筆。R2 對測試物件執行寫入、讀回、刪除並確認不存在。尚未驗證真實業務 schema、遠端特性或跨資源原子性。 |
| Build 及 Chromium | `npm run test:e2e` 先執行 `npm run build`，前端與 Worker 產物建置通過。Chromium 4 項通過，含深連結、320 px viewport、API JSON 404 及資源 404。 |
| 託管 Cloudflare | 未執行。工作範圍為本機審查，無已核准的 Staging 帳號及資源。workerd 測試支持本機相容性，遠端 Worker 部署、CPU、區域一致性及用量屬後續驗收。 |

## 2. 密碼雜湊 POC 與 Free Plan 判定

本次 `npm run test:kdf` 在本機 workerd 獨立重跑，2 項通過。以下為每項一次樣本的本機經過時間。既有兩輪資料保留在決策紀錄。

| 測項 | 本機結果 | 本次時間 |
|---|---|---:|
| Argon2id 建立 | v0x13、19 MiB、2 次迭代、1 路並行、16-byte 隨機 salt、32-byte digest，同密碼不同 salt 得不同雜湊 | 84 ms |
| Argon2id 驗證 | 固定時間比較，正確密碼成功、錯誤密碼失敗 | 76 ms |
| Argon2id 重產雜湊 | 以新的 salt 和替換密碼建雜湊，舊密碼不通過新紀錄 | 69 ms |
| 原生 PBKDF2-HMAC-SHA256 | 600,000 次迭代、256-bit 輸出符合固定測試向量 | 42 ms |

Argon2id 參數符合 OWASP 的最低建議組合。PBKDF2 次數符合其 HMAC-SHA256 建議門檻，測試用固定 salt 只用於向量比對。這些證據只確認指定演算法和本機行為。POC 未涵蓋帳號端點、Session、重設交易、真實的登入限流或密碼政策，因此正式登入安全尚未驗收。[OWASP 密碼儲存](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

**T10 維持阻擋。** 本機四個樣本的經過時間數值均高於 Free 每次 invocation 的 **10 ms CPU** 預算，屬明顯效能風險。經過時間和 CPU 用量是不同指標。本次無雲端 CPU、記憶體及 PBKDF2 迭代上限的量測，無法判定 Free Plan 通過。上游有託管環境曾限制 PBKDF2 迭代次數的紀錄。[Workers 限制](https://developers.cloudflare.com/workers/platform/limits/) · [Workers 計時](https://developers.cloudflare.com/workers/runtime-apis/performance/) · [workerd PBKDF2 討論](https://github.com/cloudflare/workerd/issues/1346)

建議先以同強度且能在 Worker bundle 載入的 Argon2id 實作做本機比較。取得隔離 Staging 及部署許可後，逐項量測建立、登入成功／失敗／未知帳號、首次／正常改密碼與管理者重設，以平台 CPU 指標和 CPU profiling 驗證。包含冷／暖執行及預期併發，記錄 p50、p95、最大觀測值、資源超限與記憶體風險。上線門檻由店方核准，低於預算需保有完整 API 的安全餘裕。若無法達成，提請選擇核准較高預算或延後登入啟用。

## 3. 建議方案與設計索引

| 區塊 | 候選實作 |
|---|---|
| Authentication／Session／RBAC | Hono middleware 驗證同源、D1 Session 與最新角色，service 驗資源歸屬。使用隨機 token 和限定範圍 Cookie，後端集中處理待改密碼、重設、撤銷與稽核。[安全設計](SECURITY.md) |
| 第一批 Migration | 先 AUTH 與 STAFF，後 Media。帳號與店員可選一對一，角色多對多，Session 一對多。固定角色 seed 與首位管理者建立分開。使用 DB 約束及競爭測試。[資料庫設計](DATABASE.md) |
| API | 保留 envelope，新增每請求唯一 request ID、穩定 error codes、HTTP 對照及嚴格 route schema。圖片與 CSV 成功例外採指定串流格式。[API](API.md) |
| Media | 私有 R2，Worker 驗證權限、檔案與安全壓縮，D1 管公開與引用狀態，採不可變 key 及有界補償。[媒體](MEDIA.md) |
| UI | 四個巢狀 Layout、共用元件與語意 tokens。優先交付登入、本人資料、公開店員與管理入口。POS 與其他營運頁面按 Roadmap 推進。[UI](UI_DESIGN.md) |

## 4. 矛盾、未落地差距與風險

| 發現 | 分析及處理建議 |
|---|---|
| AUTH-02 [C] 與最後 ADMIN 保護 [P] 同時觸發 | 最後 ADMIN 若離職，不能讓保護邏輯使離職帳號持續有效。採事前交接；若無法交接仍需立即停用，緊急存取與復原流程須核准。 |
| 24 小時已確認，固定期限與輪替細節候選 | AUTH-03 的固定期限、重設撤銷所有 Session、改密碼後沿用原到期上限不可視同 [C]。核准前保留為設計候選。 |
| 已安裝套件與完整候選技術棧不同 | Zod、Drizzle、TanStack Query、Tailwind、shadcn/ui 尚未安裝。文件描述為候選。建議用現有骨架起步，按需要核准依賴。 |
| API 狀態及追蹤尚未統一 | 目前 requestId 只在錯誤產生，健康查詢沒有 header。POST `/api/health` 的測試固定 404，候選合約為可透露路徑回 405、含 Allow。核准時同步更新對應測試。 |
| 公開快取與撤下時效 | 目前所有 API no-store，SRS RANK-01 的五分鐘快取在未來階段另定。照片如果直接公開 R2 或被 CDN 長期快取，離職與隱藏後仍可抓到。階段 2 每次由 Worker 查 D1 且不快取，換取可預期的撤下生效時間。 |
| 關聯模型與跨資源一致性 | 既有 `avatar_key`／`staff_photos` 為舊候選。新設計使用單一 slot 關聯。D1 批次零筆更新不是自動回滾，D1、R2 也沒有共同交易。測試需涵蓋併發、補償與延遲寫入。 |
| 安全上傳與 Free Plan | 本機 R2 round-trip 已通過，無圖片驗證或重新編碼的雲端成本證據。高像素、異常解析和併發可能超過 CPU／記憶體預算。T08 限制與安全 codec 的合規性未確定前維持上傳閘門。 |

## 5. 人工核准事項

| 決策 | 建議及影響 |
|---|---|
| T07 角色與本人欄位 | 核准 STAFF／POS_OPERATOR／ADMIN 表、本人綁定與 ADMIN 自助限制、職位呈現順序。以 STF-03 已確認的介紹編輯為起點，形象照、相簿、標籤及其他欄位另確認。影響角色 seed、路由及 DTO。 |
| AUTH-03 候選政策 | 確認固定 24 小時、多裝置共存、撤銷及輪替、停用與復職／換綁、最後 ADMIN 交接及緊急復原。確認帳號正規化、初始密碼送達、首位 ADMIN 建立與密碼政策。影響第一批 schema 與帳號流程。 |
| T08 圖片政策 | 確認格式、每檔 bytes、長寬／像素、展示品質、動畫／透明度、原檔留存、離職圖片存取與永久刪除期限，以及可接受的 codec 或費用。商品下架呈現留給階段 3。 |
| T10 正式 KDF | 核准安全最低強度、實作與版本策略、CPU／記憶體餘裕和限流驗收；若免費方案不合格，核准預算或延後登入。 |
| T11 平台與維運 | 確認店方帳號、網域、環境隔離、免費方案額度、可用限流與圖片服務、資料備份／保留、人工作業權限及可依賴的套件。實際 Staging 變更另需授權。 |
| 共用合約與視覺 | 核准已知 API 錯方法的 405 政策、首版 DTO／驗證策略。T09 正式視覺、字體、素材等候店方來源。 |

## 6. 核准後的實作順序

1. 確認 T07 與 AUTH 政策、共用 API 規範及 T11 本機技術基線。先用本機第一批 migration 驗證外鍵、角色種子、原子批次、撤銷和重放。平行安排 T10 的同強度 KDF 比較。
2. 完成 Hono request ID、錯誤與驗證、同源防護。實作 AUTH／Session／RBAC 的本機流程及拒絕測試。KDF 上線旗標及真實帳號流程只有在 T10 和相關環境許可到齊後啟用。
3. 實作 STAFF 管理、公開列表／詳情及本人介紹。驗證跨帳號修改、首次改密碼與離職後 API／公開資料不可見。完成四個 layout 架構與共用元件，僅開放當階段核准的路由。
4. T07 圖片自助權限及 T08 核准後，做圖片 POC、第二批 migration、相簿容量及 R2 補償。通過錯誤注入、安全與預算驗收後再啟用上傳。
5. 經授權在隔離 Staging 驗證 CPU、限流、環境隔離、備份還原及全流程。正式部署仍由專案負責人另行核准。POS-06 與 PAY-04 照既有 SRS 閘門推進。
