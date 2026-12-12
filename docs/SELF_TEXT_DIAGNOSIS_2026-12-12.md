# 本人文字重整：本機定位診斷

後續已按單一案例授權完成 [Staging 補驗](STAGING_SELF_TEXT_2026-12-12.md)：PATCH／GET／重整畫面通過，合成資料與短期設定已清理。下文保留本機任務當時的執行範圍與待驗紀錄。

範圍 STF-03／04，沿用現有 AUTH 及隔離本機 E2E 基礎設施。未 push、merge、部署、執行遠端 migration 或補測圖片；保留開始時既有工作樹。需求、安全政策、正式 KDF、API 及產品行為均未改變。

## 原因與證據

先讀取既有 `.wrangler/auth-profile/browser-output/.../error-context.md`、`web-evidence.json`、Staging 測試及本人 PATCH／GET 與 React 流程。歷史記錄只有狀態及 server 經過時間，沒有瀏覽器時間線或回應 body，不能僅由 HTTP 200 推定文字正確。

本機使用實際 Worker／D1、合成 STAFF 與真正表單寫入，重現原本 5 秒 `element(s) not found`，失敗 snapshot 同樣包含正確文字。根因是測試定位：元件以 `<label>個人介紹<textarea defaultValue={profile.introduction} /></label>` 呈現，重新掛載後 textarea 的預設文字成為 DOM 文字子節點。Playwright 的精確 label 文字比對包含這段內容，與只有「個人介紹」不相等；無障礙 textbox 名稱仍為「個人介紹」。寫入前 textarea 原本為空時定位可用，因此原測試能儲存，卻在重整後失敗。

改用 `getByRole("textbox", { name: "個人介紹", exact: true })`，維持 5 秒 assertion，不增加等待時間、不跳過驗證。實測三次重整：

| 次數 | 重整至成功 assertion（本機經過時間） | 精確 label 匹配數 | textbox 匹配數 | GET |
|---|---:|---:|---:|---:|
| 1 | 60 ms | 0 | 1 | 200 |
| 2 | 137 ms | 0 | 1 | 200 |
| 3 | 66 ms | 0 | 1 | 200 |

每次 label DOM 文字均為「個人介紹」接完整合成介紹；PATCH body、獨立 GET body、三次重整 GET body 與畫面值均一致。測試包含換行。這是定位問題的本機證據，沒有證據要求改動資料儲存、重讀、React 更新或後端。上述時間不是雲端 CPU，也不能證明歷史 Staging 沒有其他網路延遲。[去敏感證據](validation/self-text-local-2026-12-12.json)

## 修改及測試

- `tests/staging/batch-one.spec.ts`：只替換重整後介紹的定位器；不變更 timeout、其他測項或授權。
- 於既有 `tests/e2e/admin.spec.ts` 新增案例（與原管理測試同檔順序執行，避免另一個檔案並行建資料干擾空清單斷言）：真正 PATCH、獨立 GET、三次重整與同一 5 秒值斷言，並保存定位數、label DOM 與本機時間附件；使用既有每次獨立 `.wrangler/e2e-*` 資料，不使用日常開發或雲端資料。沒有改業務程式。
- `npm run build` 通過；`npm run lint` 通過；`npm run typecheck` 通過；修改完成後另跑 tools TypeScript 檢查通過。未重跑完整 CI、單元／整合、AUTH／KDF、圖片或完整生命周期矩陣，因產品實作未改。
- 修正前本機確實失敗；修正後單獨執行新增的 `self text persists` E2E 案例 **1 passed**，含三次重整。移至既有管理測試檔後，重用隔離預覽再跑該案例亦 **1 passed**（33／27／27 ms），最終 lint／tools 型別檢查與 `git diff --check` 通過。診斷時另曾受沙箱 loopback 限制、測試 API 準備缺 Origin 被 CSRF 403 拒絕；已用正常本機權限及正確同源 Origin 重跑，不將這些嘗試列為通過。原 typecheck 的沙箱日誌權限問題亦已重跑排除。

## 本機預覽

本輪以 `node --experimental-strip-types scripts/e2e-preview.mjs` 保留隔離預覽於 `http://127.0.0.1:4173/login`。另以本機 API 建立合成 `local-text-preview` 店員帳號並完成首次改密碼；操作用憑證只於交付對話提供。可登入後進 `/staff-portal`，修改介紹 →「儲存個人資料」→ 確認成功 → 重新整理。另以 Chromium 確認此預覽能完成登入、儲存與重整。這是 build 預覽，並非熱更新開發服務；程序停止後需要重新建立隔離帳號。

## 最小 Staging 補驗（本次未執行）

1. 有效授權與隔離合成帳號具備後，只補本人介紹儲存 → 重整，以修正定位器維持原 5 秒驗證。
2. 同次記錄 PATCH／重整 GET 的狀態、合成文字 body、瀏覽器時間線及 textbox 值；失敗時保存 snapshot、label DOM 與定位匹配數，分辨新失敗是否仍為相同原因。
3. 依該輪識別碼清理合成資料及短期診斷。一般雲端 gate 不因本機定位修正而解除；後續帳號生命周期、T10 雲端成本與 T08 仍獨立待驗。

原 Staging 整套 **1 failed** 歷史不改為通過；修正後 Staging **尚未驗證**。本次沒有連線查核或更改雲端版本。
