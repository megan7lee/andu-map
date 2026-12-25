# 案讀 · 台灣犯罪地圖

使用 Leaflet 與 OpenStreetMap 瀏覽台灣的公開統計與司法程序。本站不提供個人犯罪紀錄查詢，不對新聞照片進行人臉辨識。

## 案件追蹤

首頁依案件整理審理階段與歷次來源，可依狀態篩選、查看最久未更新案件，或在本機瀏覽器加入書籤。最新新聞頁同時顯示已核對的來源及尚待確認的新聞標籤。網站每天搜尋近期報導與待追蹤案件的後續線索。線索只做提示，不會從新聞標題推定判決或自動定讞。人工整理的專題保留在 site/assets/cases.json，須逐筆核對案件身分、案號、裁判範圍與後續程序。地圖保留在 map.html。

## 歷審資料與社群線索

- 每日增量查詢司法院刑事裁判及各法院新聞稿。初始資料是 2000 至 2026 年四組案由各年首批公開紀錄，並含後續查得的歷審關聯。排程按年份和頁次輪查不限案由的刑事文書，另查較早的最高法院資料。並未完整涵蓋全台案件。
- 法院代碼、刑事類別、年度、字別、號次均相符才歸入同一案號。跨院串接僅使用司法院歷審清單。法院新聞稿依發布機關和明載案號對應。案數是依目前連結分組的索引數，不等於犯罪發生數。
- 每天依序查有案號的專題及其他待查案件。控制請求速率並輪替，無法保證每天查完每一案。主文明確為上訴駁回且符合最高法院刑事上訴判決等條件時，才顯示該上訴範圍確定。發回、部分結果或未查得後續的案件保留待追蹤。上次成功的索引保存於 Pages 和 Actions 快取。
- Threads 和 Facebook 採 Google 新聞公開索引，僅留近 30 天符合條件的貼文線索，不另存帳號欄位、貼文原文、照片或留言。日期為索引提供的發布日，貼文可能重複、不實或已下架。
- 全站計數由獨立的 Sites 計數服務寫入 D1。每天一列，只計網頁載入，不識別個人。統計從啟用時開始，包含重整及測試流量，可能受阻擋、機器人或重複請求影響。

## 可選的 Meta 官方 API

排程會分開處理 Google 新聞公開索引與 Meta 授權來源，列出不同的筆數與查詢狀態。公開索引不代表平台發文總量。社群貼文不會直接變成涉案人名單或照片來源。連結可能含來源平台帳號，程式不另存帳號欄位、貼文原文或留言。

- [Threads 關鍵字搜尋](https://developers.facebook.com/documentation/threads/keyword-search)需取得 `threads_basic` 與 `threads_keyword_search` 授權。只有在審查通過後，於 GitHub Actions Secrets 設定 `THREADS_ACCESS_TOKEN`，並將 Variables 中的 `THREADS_PUBLIC_SEARCH_APPROVED` 設為 `true`。未啟用前不發布測試帳號的貼文。關鍵字可能受平台限制而無結果。
- Facebook 已授權粉絲頁使用 Secret `FACEBOOK_PAGE_TOKENS`，值為以數字粉絲頁 ID 為鍵、該頁讀取權杖為值的 JSON 物件。其他公開粉絲頁需有 [Page Public Content Access](https://developers.facebook.com/documentation/development/features-reference/page-public-content-access) 核准及有效授權，另設 Secret `FACEBOOK_PUBLIC_CONTENT_TOKEN` 與 Variable `FACEBOOK_PUBLIC_PAGE_IDS`，填入以逗號分隔的數字粉絲頁 ID。只查選定頁面，不抓個人動態或私人社團。
- 排程回查近兩日並依網址合併，保留近 30 個日曆日。每一關鍵字或粉絲頁最多查五頁，查詢達上限會顯示未完整更新。權杖到期或撤銷需更新，請勿將敏感值貼在對話、程式碼、前端或日誌。

## 人物照片與案件報導

[人物照片](https://megan7lee.github.io/andu-map/reports.html)由 Wikimedia Commons 直接載入經逐件查核的公開資料照。每張卡片列明新聞報導、照片出處、原作者與授權。畫面維持原比例，不代表當事人目前外貌、居住地或案發地。全台地圖和專題頁共用逐則審核的報導。可搜尋公眾人物及案名。每日比對 Commons 檔案版本、授權標示與署名，有變動或逾七日未核對便隱藏照片。新人物須另行核對報導與授權，新聞不自動配對照片。

## 功能與界線

- 犯罪分布採警政署八類犯罪季資料。縣市合計包含只有縣市、沒有鄉鎮的紀錄。地圖顏色表示件數，未經人口校正。
- 「未成年」呈現 12 至 17 歲少年嫌疑犯人數，依查獲機關分區。各月加總可能包含重複人次。嫌疑並不代表定罪。
- A1 死亡車禍以有座標的當事者順位 1 紀錄為準，酒駕以警方主要肇因研判為準。
- 案件新聞以 Google 新聞 RSS 的部分報導為來源，保留日期、事件標籤、提及縣市、媒體與原文連結。縣市可能只在標題被提及。不同媒體可能報導同一事件。每天查詢近七日及四組歷史搜尋，從 2011 年開始分區輪查 22 縣市，以原文連結去重。結果受 RSS 供應範圍限制。
- 裁判書整合歷審索引及近 30 天搜尋首頁與七組詞的首批結果，依裁判連結去重。請到[司法院裁判書系統](https://judgment.judicial.gov.tw/FJUD/Default_AD.aspx)查詢完整歷年資料。
- 案件審理流程分為一般刑事及少年程序，提供概覽，不判定個案目前進度。

## 執行

使用 Python 3.10 以上，在儲存庫根目錄執行以下命令，於瀏覽器開啟 http://127.0.0.1:8000/ 。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

## GitHub Pages

Pages 發布來源使用 GitHub Actions，預設分支為 main。推送後只發布 site 目錄。台灣時間每天 08:15 排程檢查更新，GitHub 可能延後執行，亦可從 Actions 手動啟動 Publish map。排程以快取延續上一次更新資料，快取失效則從儲存庫版本重新整理。來源讀取失敗時，右上角「查核狀態」會提示。若來源格式變更，請檢視更新程式。公開儲存庫長期無活動，GitHub 可能暫停排程。

## 資料及授權

[犯罪資料](https://data.gov.tw/dataset/14200)、[行政區界](https://data.gov.tw/dataset/7441)、[少年嫌疑犯](https://data.gov.tw/dataset/11959)、交通事故 [2023](https://data.gov.tw/dataset/167905)／[2024](https://data.gov.tw/dataset/172969)／[2025](https://data.gov.tw/dataset/177136)／[當期](https://data.gov.tw/dataset/12818)依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)整理。底圖 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。Leaflet 1.9.4 授權見 site/assets/LICENSE。新聞與裁判書以原站內容為準。
