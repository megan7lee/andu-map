# 案讀 · 台灣犯罪地圖

使用 Leaflet 與 OpenStreetMap 瀏覽台灣的公開統計與司法程序。本站不提供個人犯罪紀錄查詢，不對新聞照片進行人臉辨識。

## 案件追蹤

首頁依案件整理審理階段與歷次來源，可依狀態篩選、查看最久未更新案件，或在本機瀏覽器加入書籤。最新新聞頁同時顯示已核對的來源及尚待確認的新聞標籤。網站每天搜尋近期報導與待追蹤案件的後續線索。線索只做提示，不會從新聞標題推定判決或自動定讞。更新前須逐筆核對案件身分、案號、裁判範圍與後續程序，並在 site/assets/cases.json 依日期附上來源。地圖保留在 map.html。

## 人物照片與案件報導

[人物照片](https://megan7lee.github.io/andu-map/reports.html)由 Wikimedia Commons 直接載入經逐件查核的公開資料照。每張卡片列明新聞報導、照片出處、原作者與授權。畫面維持原比例，不代表當事人目前外貌、居住地或案發地。全台地圖和專題頁共用逐則審核的報導。可搜尋公眾人物及案名。每日比對 Commons 檔案版本、授權標示與署名，有變動或逾七日未核對便隱藏照片。新人物須另行核對報導與授權，新聞不自動配對照片。

## 功能與界線

- 犯罪分布採警政署八類犯罪季資料。縣市合計包含只有縣市、沒有鄉鎮的紀錄。地圖顏色表示件數，未經人口校正。
- 「未成年」呈現 12 至 17 歲少年嫌疑犯人數，依查獲機關分區。各月加總可能包含重複人次。嫌疑並不代表定罪。
- A1 死亡車禍以有座標的當事者順位 1 紀錄為準，酒駕以警方主要肇因研判為準。
- 案件新聞以 Google 新聞 RSS 的部分報導為來源，保留日期、事件標籤、提及縣市、媒體與原文連結。縣市可能只在標題被提及。不同媒體可能報導同一事件。每天查詢近七日及四組歷史搜尋，從 2011 年開始分區輪查 22 縣市，以原文連結去重。結果受 RSS 供應範圍限制。
- 裁判書僅收錄近 30 天搜尋首頁及七組詞的首批結果，依裁判連結去重。請到[司法院裁判書系統](https://judgment.judicial.gov.tw/FJUD/Default_AD.aspx)查詢完整歷年資料。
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
