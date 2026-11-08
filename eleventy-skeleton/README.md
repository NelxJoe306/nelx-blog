# Eleventy 靜態內容骨架

本目錄是已接受設計的隔離副本。根目錄 `index.html`、`styles.css`、資產與歷史設計檢查保留；實際模板在 `src/`，HTTP 輸出在 `dist/`，獨立離線示例在 `offline-dist/`。不含後端/API，不發布、不推送、不合併。建置不連網、不使用瀏覽器，也不安裝依賴。

## 建置與驗證

使用已備妥的 Node.js（建議 22+）、Eleventy 3.1.8、markdown-it 15.0.3、gray-matter 4.0.3。離線成品開啟不需 Node.js、Python 或伺服器；`test:offline` 只用 Node.js。原 `npm test` 另沿用既有 Python 3 / BeautifulSoup，不會自動安裝。

```sh
npm run build          # 清空 dist，僅輸出 approved + public；目前清單為空
npm run build:demo     # 清空 dist，明確加入 demo + public，所有頁面/訂閱均有示例提醒
DEMO_MODE=1 npm run build  # 與 build:demo 相同；預設不開啟
npm run build:offline  # 只清空 offline-dist，強制 demo；不改寫 dist
npm run test:offline   # Node：實際離線輸出、連結、重現性、安全及腳本 stub 驗證
npm test               # 原有內容、安全、HTTP 輸出與配色驗證；最後保留 demo dist
```

每次建置均先清理對應輸出；內容驗證或離線轉換失敗會移除該次輸出，避免殘留舊頁。只有上述建置命令包含此清理保證。`dist/` 維持原有根路徑 HTTP 格式與 `<base href="/">`，供既有 HTTP 預覽流程使用。

要交付「解壓後雙擊」示例，取 **`offline-dist/` 內的完整內容**，保留目錄結構；解壓後雙擊其中 `index.html`，以 `file://` 開啟。不要只複製首頁。此成品沒有 `<base>`，本地頁面路由明確指向 `index.html`，樣式與圖片依各頁深度使用相對路徑；同頁 `#錨點` 保留供首頁 scrollspy 使用。橫幅直接讀取內嵌 scene JSON，沒有 fetch/XHR 或本地 JSON 請求，執行腳本逐字保留，只調整 scene 圖片路徑。localStorage 不可用時沿用原有系統主題 fallback，切換仍先更新頁面。離線建置拒絕依賴遠端的圖片／CSS／script；公開外部連結僅供點選導航。RSS/sitemap 的 `example.invalid` 絕對網址仍是明示占位。

離線輸出仍使用同一公開白名單，強制開啟 demo 顯示，並不核准內容；既有四份示例均維持 `status: demo`。成品只有 HTML、CSS、公開資產及 XML，沒有測試、稽核文件或 node_modules。實際檢查與限制見 [OFFLINE-VERIFICATION.md](OFFLINE-VERIFICATION.md)。**未以瀏覽器測試繪製、互動或 file:// 視覺效果。** ZIP 由協調者另行驗證與封裝。

## 候選內容契約

候選 Markdown 放在 `content/blog/`、`content/notes/`、`content/projects/`（可含子目錄）。只接受純 `---` YAML 圍欄，不接受 JavaScript frontmatter。所有記錄，包括私人與未核准記錄，都需通過下列結構檢查；多餘 frontmatter 不會傳入模板。

| 欄位 | 規則 |
| --- | --- |
| `id` | 必填，全域唯一，最長 80 字元，小寫英數與單一連字號分段 |
| `type` | 必填，`blog` / `notes` / `projects`，必須符合所在類別目錄；類型決定分類，不以來源決定 |
| `title` | 必填，非空且無前後空白，最多 160 字元，不含控制字元 |
| `slug` | 必填，規則同 id；全域唯一，連私人/草稿之間也不得重複 |
| `summary` | 必填，非空且無前後空白，最多 500 字元，不含控制字元 |
| `tags` | 必填，不重複字串陣列，可為 `[]`，最多 20 個；每個非空且最多 40 字元 |
| `lang` | 必填，語言標記，例如 `zh-Hant`、`en` |
| `published_at` | 必填，**加引號的字串**；有效 `YYYY-MM-DD`，或含時區的 ISO 時間戳，例如 `'2026-10-28T09:00:00+08:00'`（此日期為示例） |
| `updated_at` | 必填，格式同上，不早於 published_at |
| `source_url` | 選填，只能是經本人確認可公開的 HTTP(S) URL；不得放私人分享、檔案、Obsidian 路徑或含憑證網址 |
| `status` | 必填，`draft` / `review` / `approved` / `rejected` / `demo` |
| `visibility` | 必填，`public` / `private` |

日期檢查包含真實日曆、閏年、時間範圍與時區（最大 ±14:00）；時間戳須有秒，可含 1–3 位小數秒。日期字串在無時間時按 UTC 午夜比較；排序依發布時間遞減，同時刻按 id 排序，無建置時鐘。

## 正式內容、示例與核准

正式建置白名單只有 `status: approved` **且** `visibility: public`。預設範例全部為 `demo`，不會自動核准；demo 模式額外選取公開 demo，仍排除私人與未核准候選。先篩選再投影與渲染，私人正文完全不進入 Markdown 渲染器。輸出不包含候選原文、內部來源路徑、review 欄位、`date_source` 或 reports；RSS/sitemap 同用公開投影，沒有候選資料 JSON。

替換一篇示例無需改模板：

1. 編輯 `content/blog/example-reading.md` 的正文與契約欄位。要保留網址就保留 `type`、`slug`；`id` 也應維持穩定。改 slug 時需一併更新相關連結，本骨架沒有自動轉址。
2. 審核正文、標題、摘要、日期、公開來源與引用是否適合公開。未完成時用 `draft`/`review`；示例繼續使用 `demo` 並明確標示所有示例文字與日期。
3. 只有完成核准的真實公開內容才改為 `approved` + `public`，再跑正式建置。若仍引用 demo 項目，須移除該引用或先核准真實目標，否則正式建置會拒絕。私人內容始終設 `private`。狀態是明確的人工作業，本工具不自動核准。

首頁 About 僅為占位，沒有編造個人介紹、Talks 或經歷。首頁保留 About / Blog / Notes / Projects 導覽、錨點與分類區塊／卡片；獨立清單為 `/blog/`、`/notes/`、`/projects/`；詳情固定為 `/<type>/<slug>/`，Blog、Notes、Projects 共用詳情模板，均有返回清單連結。首頁各類顯示最新三筆；獨立「最近文章」區塊（`/#recent`）從已排序的公開項目合併 Blog + Notes，依 `published_at` 實際時間跨類型遞減取最多六筆，排除 Projects。每筆顯示類型、發布日期（demo 保留「示例日期」）與詳情連結；正式模式沒有已核准公開文章時顯示空狀態。

## 渲染與安全邊界

- Eleventy 只處理受控的 `.11ty.js` 模板。候選 Markdown 由專用載入器以 `markdown-it({ html: false })` 渲染，從未交給 Liquid/Nunjucks；`layout`、`permalink`、`eleventyComputed` 等額外 frontmatter 無法控制模板或建置。HTML 與模板語法只顯示為惰性文字。
- `[[slug]]` / `[[slug|顯示文字]]` 只能引用**當前模式已選取的公開項目**；私人、草稿、缺失目標均使建置失敗。`![[slug]]` 使用相同邊界，輸出「參照」連結，不展開其他正文。行內/圍欄程式碼不處理 wikilink；不支援 Obsidian 路徑、任意檔案嵌入或 wiki 標題片段。
- Markdown 連結與圖片只接受既有公開路由/資產/錨點，或公開 HTTP(S) URL。禁止 javascript、data、file、obsidian、協定相對網址與私人檔案路徑；URL 解碼後也驗證。內部連結轉成根路徑，標題錨點依正文順序為 `heading-1`、`heading-2` 等。Markdown 不做 bare URL 自動連結。
- URL 結構檢查拒絕憑證、IP literal、自訂 port、單段主機名與常見本機/保留域名；建置不做 DNS 或網路查核，因此來源是否確實公開仍須由內容核准者確認。候選/資產目錄與檔案均禁止 symlink。

## 網域與訂閱

`SITE_URL` 預設 `https://example.invalid`，**只是占位，不是真實訂閱網域**。所有預設頁面與 RSS 都會標明占位；demo 頁面、RSS channel/items 和 sitemap 也明確標記 demo，示例詳情標示示例日期。設定時使用實際擁有的公開 HTTP(S) origin，不含路徑、查詢或片段。保留域名僅特許 `example.invalid` 及其子域作為明示占位，例如：

```sh
SITE_URL=https://preview.example.invalid npm run build:demo
```

RSS 位於 `/rss.xml`，只含選取項目的公開標題、摘要、連結與確定發布日期，XML 轉義；sitemap 位於 `/sitemap.xml`，無建置時間戳。網域改動不影響相對於站點根目錄的穩定內容路徑。本任務沒有發布。

## 驗證隔離與結果

`tests/fixtures/content/` 中的 approved 記錄都有 **TEST FIXTURE ONLY** 標記，僅複製到忽略的 `.verification/<case>/content/`。只有 `VERIFICATION_MODE=1`、安全 `BUILDER_FIXTURE` 名稱與精確 `.fixture` 標記同時存在才允許此來源，並強制輸出到該 case 的 `dist/`；不能指定任意來源/輸出路徑，也不能改寫正常 `dist/`。私人/草稿仍經相同選取規則，fixture 不繞過安全檢查。沒有把真實示例改為 approved。

`npm test` 實際建置正式/demo/隔離核准內容，檢查兩次乾淨建置逐檔位元組一致、所有內部連結/資產/片段、清單→詳情→返回、最近文章的跨類型實際時間排序（較新的 Notes 先於較舊的 Blog，即使日期文字較早）、六筆上限、日期／類型標示、正式空狀態與私人／草稿排除、替換正文再復原、所有輸出（包含 feed/sitemap）的私人 canary 缺席、欄位/日期/重複 slug/私人 wikilink/危險 URL 錯誤，以及 HTML/模板/程式碼惰性。驗證失敗會讓命令非零退出。

原 `design-check.py`、歷史結果及初始 Git snapshot 保留；因原程式依賴目錄外備份，**不執行其 main**。新 `tests/design-check.py` 僅取用原檔的純解析器，核對本目錄基準 SHA256、原 CSS/JS 逐字一致與兩主題三種寬度的視覺關鍵宣告。實際正文的配色計算記錄在 `tests/contrast-results.txt`，檢查文字、連結/hover、程式碼、淺色提示框及表格均達 4.5:1。

限制：驗證使用 DOM/CSS 的有限離線模型，未啟動瀏覽器，不宣稱已驗證繪製、動畫中間幀或實際操作觀感。未新增截圖；沒有安裝依賴、存取其他工作目錄或實際文件。
