# AGENTS.md — 朧月館開發規範

## 開始工作
讀 README.md、docs/SRS.md、docs/ROADMAP.md 及當前任務相關設計文件。SRS 的 [C] 優先於候選技術規格；[P] 為待核准設計，[TBD] 不可自行定案，[OUT] 不實作。發現衝突先記錄並提出決策，不要用假設覆蓋需求。可先完成不受阻擋的工作。

## 實作約束
- 單一 repo、單一 package、每環境單一 Worker；除非明確批准，不新增服務、OAuth、WebSocket、CMS、金流或付費資源。
- 採 feature/module 分層：route → service → repository；業務規則在 server，client 不直接存取 D1/R2；共享 DTO/schema 不得輸出 server secrets。
- TypeScript strict，避免 any；使用參數化 SQL；金額為非負整數 Gil，時間 UTC 儲存、Asia/Taipei 顯示與月統計。
- 權限後端強制；不可依賴前端隱藏。驗證、錯誤格式、狀態轉換與原子更新集中實作。
- 禁止將帳密、token、真實客戶/薪資資料提交；禁止未授權正式部署、遠端 migration、付費升級、刪除資料。
- PAY 公式、歸屬規則未核准前，只能做骨架及無副作用測試，不生成正式薪資。不要捏造時薪或套用通用百分比作所有職位公式。
- 不將本機測試資料寫入正式環境。所有 migrations 加入版本管理；保留歷史交易與薪資快照。

## 每個任務的交付
先說明目標、受影響需求 ID、阻擋事項；小步修改；跑適用 lint/typecheck/unit/integration/E2E；回報實際執行結果、未執行原因與剩餘風險。更新相關文件與決策紀錄。禁止宣稱未跑的測試已通過。

## 首次任務
先確認候選技術棧與實際 Cloudflare 配置，建立最小骨架及本機 smoke test，並做安全密碼雜湊 POC。不要一次實作全部功能；不要自動建立正式資源。命令與套件版本以實際 scaffold/lockfile 為準。
