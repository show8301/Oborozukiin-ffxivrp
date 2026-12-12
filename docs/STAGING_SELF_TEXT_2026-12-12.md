# Staging 本人文字儲存與重整補驗

需求 STF-03／04。依本輪授權只驗「本人介紹儲存後重新整理」，使用合成資料，完成後清理；不擴大帳號生命周期、T10／T08 或完整矩陣。接續[本機定位診斷](SELF_TEXT_DIAGNOSIS_2026-12-12.md)。

## 環境與方法

- 實際 HTTPS `https://dev.oborozuki-in.net`、既有 `oborozuki-staging`／Staging D1；開始時版本 `2a688096-f607-4916-8d5b-80e3afcb0276`，業務資料皆零，migration 0001～0003 已有，沒有執行 migration。
- 沒有建置或上傳新程式／前端資產。對同一現有 Worker 暫加既有 `STAGING_VALIDATION_TOKEN` secret 與 30 分鐘期限，沿用 hostname＋密鑰＋期限的既有 gate；未開放一般訪客。設定修改透過 [Cloudflare settings API](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/edit/)，仍會產生版本紀錄。
- Run `text-5d7c72b9`，只建立一位隱藏的合成店員、STAFF 帳號及 Session fixture。Session 經正常後端 middleware 驗證本人／角色；使用 Chromium 實際表單與真正 PATCH／GET，沒有替換 API 回應。測試 context 才帶驗證密鑰，第三方請求被阻擋。
- Session 由受控測試資料準備，不經登入／改密碼流程。本機僅產合成帳號既有 10k 測試候選雜湊，沒有變更或設定雲端 KDF 參數，不構成正式採用決策。本輪不驗登入或密碼安全／CPU。

## 實際結果：單一案例通過

| 檢查 | 結果 |
|---|---|
| 初次本人 GET | 200，初始介紹為空 |
| 填寫兩行合成文字並按「儲存個人資料」 | PATCH 200；response body 為新文字；成功訊息出現 |
| 獨立 GET | 200，response body 與新文字一致 |
| 一次完整重整後 GET | 200，response body 與新文字一致 |
| 畫面值 | textbox 角色／名稱定位在原 **5,000 ms** 斷言限制內確認正確；重整開始至斷言約 **1,911 ms** |
| 原定位器比較 | 精確 label 匹配 **0**、textbox 匹配 **1**；label DOM 包含「個人介紹」接合成文字，與本機診斷一致 |
| D1 獨立讀取 | 本輪指定店員的 introduction 與新文字一致 |

瀏覽器頁面共 5 個 API 請求：初次與重整各一組 `/auth/me`、`/staff-portal/profile` GET，及一次 profile PATCH；另由同 context 發送一次獨立 profile GET。沒有登入、圖片寫入或其他功能請求。測試版本 `b8b46e9c-bd49-476f-94aa-b7b083ed9da8`。[逐筆去敏感證據與瀏覽器時間線](validation/self-text-staging-2026-12-12.json)

這些時間是瀏覽器經過時間與網路 timing，**不是 Workers CPU**。雲端 CPU、平台 outcome 日誌與峰值記憶體本輪未量測，不能以功能通過宣稱 Free 效能或 T10／T08 合格。沒有修改產品流程或再增加 timeout。

## 清理與還原

- 以本輪 UUID 與 run 名稱核對所有權，只刪除本輪稽核、Session、角色、帳號、店員；沒有清空全表，沒有圖片或 R2 物件寫入。
- 清理後 users／staff／sessions／audit／login attempts／login blocks／media 均 **0**，migration 仍 **3**，與開始筆數一致。
- 還原設定後 Cloudflare 仍保留 secret binding，首次收尾檢查因此失敗；另以明確 secret DELETE 完成移除，重新讀取設定與 D1 筆數後均符合基準。這是收尾工具的中間失敗，不是文字案例失敗，也未重跑案例。
- 最終綁定僅 `ASSETS_BUCKET`、`DB`、`STATIC_CONTENT`，內容與基準一致，沒有殘留驗證密鑰／期限或 KDF 測試設定。舊密鑰再請求 profile PATCH、一般登入 POST 皆回 **503**，確認 gate 已關閉。
- 最終設定版本 `40b8001e-e735-4690-8c1b-66111dc44b38`；原程式與前端資產未重新部署，版本變動來自臨時設定與 secret 的修改／還原。未 push／merge，未動 Production、付費或新增服務。本機預覽未更動。

本案 Staging **功能補驗通過且已清理**。先前整套 Staging E2E **1 failed** 的歷史仍保留，不將這個單一案例當成整套通過；後續帳號流程、T10 效能／正式 KDF、T08 圖片與 T11 待驗項目狀態均不變。
