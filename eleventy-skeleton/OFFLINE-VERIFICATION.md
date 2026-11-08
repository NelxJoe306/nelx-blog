# 獨立離線示例驗證

本次只在目前隔離專案內實作，沒有安裝依賴、連網、啟動 HTTP、瀏覽器自動化、改動瀏覽器政策、發布或建立 ZIP。未讀寫外部備份、其他專案、舊 ZIP／預覽或真實文件。工程 Codex skills 未載入。既有 Git snapshot 保留，沒有新增 commit。

## 原始碼變更

| 檔案 | 精確作用 |
| --- | --- |
| `package.json` | 新增 `build:offline` 與 `test:offline`，保留原有命令及依賴版本。 |
| `scripts/build.js` | 明確接受 `--offline`、強制 demo；使用既有 `locations()` 的同層 `offline-dist/`；先清理、沿用公開載入器、執行 Eleventy，再轉換。驗證／轉換失敗同樣清除本次輸出。 |
| `.eleventy.js` | 僅 `--offline` 切換輸出目錄；HTTP 設定及資產複製保持相同。 |
| `lib/offline.js`（新增） | 僅處理已產生的公開輸出。移除 base；將 HTML URL 與內嵌 scene 的 `layers[].file` 轉成相對於各 HTML 的路徑；目錄路由補 `index.html`，保留查詢／片段與公開外部導航。CSS URL 依 CSS 檔位置解析。缺檔、缺錨點、遠端執行資源或不支援的 URL 格式拒絕建置。可執行 script 內容與程式碼示例不改寫。 |
| `tests/offline.js`（新增） | Node-only 實際建置、逐檔 SHA256、URL／錨點檢查、實際腳本 VM stub 行為、隔離 fixture 及失敗清理測試。 |
| `.gitignore` | 忽略 `offline-dist/`。 |
| `README.md`、本文件 | 中文離線使用方式、HTTP 差異、驗證證據與限制。 |

`lib/content.js`、`lib/settings.js`、全部 `src/` 模板與執行腳本、四份候選示例、原根目錄 `index.html`／`styles.css`／assets，以及原 `tests/verify.js` 均未修改。未新增任意 CONTENT_ROOT 或輸出目錄設定。`.verification` 的 mode、名稱及精確 `.fixture` 門檻沿用原規則；fixture 離線輸出固定在該 case 的 `offline-dist/`，不能改寫正常兩份成品。

## 已執行命令與結果

```sh
npm run build:offline
npm run test:offline
npm test
```

- `npm run build:offline` 成功產生 17 檔、8 個 HTML。兩次乾淨建置逐檔位元組一致；輸出只含 HTML、CSS、assets、RSS/sitemap XML。
- `npm run test:offline` 通過 **6 組行為檢查、606 次資源／連結解析、65 個 Node runtime 案例**。逐一檢查首頁、分類、三類詳情與返回連結的實際檔案／錨點，沒有 base 或本地根路徑 URL。全部內嵌 scene 可解析，4 層圖片在每個深度存在。實際 CSS 目前沒有 `url()`；另以單元案例驗證深層 CSS 目錄解析及查詢／片段保留。
- 每頁可執行 script 通過語法檢查，並與 HTTP 同頁內容逐字一致；scene 除 `file` 路徑外完全相同。實際輸出腳本在 Node DOM stub 驗證儲存偏好、系統偏好、localStorage get/set／屬性存取拋錯時的初始主題及反覆切換，以及圖片配置、視差／減少動態、導覽隱藏與首頁 scrollspy。輸出沒有 fetch／XHR／本地 JSON 請求依賴。
- fixture 覆蓋公開 approved 測試內容與 private／draft／review／rejected／private-demo、內部來源／review／date_source／reports 及環境 canary。檢查**每個輸出檔的全部位元組，包括 XML 與資產**，排除資料未洩漏。正常成品另拒絕 TEST FIXTURE ONLY；測試資料僅存於有標記的 `.verification/`。
- 私人 wikilink、危險 Markdown URL、原本禁止的候選查詢 URL、離線遠端圖片、私人記錄缺欄位都以非零退出，並移除預植舊私人檔案及部分輸出；正常離線建置也以無效 SITE_URL 驗證同一清理保證，隨後重建並核對完全相同。未標記／不合法名稱／缺 mode 的 fixture 仍拒絕，正常 `dist/` 與 `offline-dist/` 不受 fixture 影響。可轉換 URL 的查詢保留並未放寬原 Markdown 查詢限制。
- 原 `npm test` 通過 **41 組行為檢查**，涵蓋既有白名單、Markdown 安全、設計宣告、連結與配色模型，最後保留 HTTP demo。沒有修改或核准真實示例。

修改前另以 Node 在本專案 `.verification/offline-baseline/` 記錄原 HTTP 正式／demo 的逐檔 SHA256；修改後以相同預設內容與環境重新執行 `node scripts/build.js`、`node scripts/build.js --demo` 比較。正式 13 檔、demo 17 檔的名稱及每檔 SHA256 **全部相同**。初始 `dist/` 亦等於乾淨 HTTP demo。原根目錄 HTML／CSS／資產 hash 也全部相同。這是本次本地比較；協調者保留的外部 manifest 將另行獨立核對。

最終 `dist/` 為原 HTTP demo，`offline-dist/` 為獨立離線 demo；兩者分開。打包者應只封裝 `offline-dist/` 的完整內容，使解壓後的 `index.html` 與 assets／CSS 位於原相對位置。

## 已知限制

**沒有啟動瀏覽器，沒有測試瀏覽器繪製、實際互動或 file:// 視覺效果。** Node stub 驗證腳本與 URL 契約，不模擬瀏覽器完整 DOM、排版或各瀏覽器檔案政策，亦未新增截圖。未宣稱已雙擊進行視覺驗收。

離線轉換針對目前受控模板與安全 Markdown HTML，採保守格式支援；新增 srcset、CSS import／跳脫 URL 等未支援形式會拒絕，需另擴充並驗證。遠端執行資源拒絕，外部公開連結只有使用者點選才需網路。RSS/sitemap 仍保留明示 `example.invalid` 網域占位，不能作為實際訂閱服務。`assets/scene.json` 是原資產副本，執行時只讀內嵌 JSON，不請求該檔。使用離線成品不需要安裝 Python 或啟動伺服器。
