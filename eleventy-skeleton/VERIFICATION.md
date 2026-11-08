# 完成與驗證記錄

僅在目前隔離工作目錄實作。初始 Git snapshot `1ba77c6` 保留，沒有提交、發布、push、merge、對外訊息、網路或瀏覽器操作，也沒有安裝依賴。

## 結果與命令

| 命令 | 實際結果 |
| --- | --- |
| `npm run build` | exit 0；4 個 HTML 頁，3 個分類清單與 RSS 為空，不選取任何 demo |
| `npm run build:demo` | exit 0；8 個 HTML 頁，4 個示例詳情，全站與 feed 有 demo 提醒 |
| `DEMO_MODE=1 npm run build` | exit 0；與 build:demo 逐檔位元組相同 |
| `npm test` | exit 0；41 組行為驗證通過，含最近文章跨 Blog/Notes 排序，最後保留 demo dist |
| `git diff --check` | exit 0 |
| `node --check src/index.11ty.js` / `lib/content.js` / `lib/settings.js` / `scripts/build.js` / `tests/verify.js` | 均 exit 0；所有原內嵌 JS 另由測試做語法檢查 |

本次延續修正新增首頁「最近文章」（`/#recent`），從已依 `published_at` 全域排序的公開項目篩選 Blog + Notes，再取最多六筆；保留原 About / Blog / Notes / Projects 導覽、分類區塊與卡片。每筆有類型、發布日期、詳情連結，demo 日期仍標示「示例日期」，正式無內容時顯示空狀態；`recent` / `recent-heading` 已加入公開錨點白名單，CSS 與腳本未修改，示例仍全為 demo。

新增 `recent-order` 隔離測例：Notes 的 `2025-12-31T23:30:00-10:00`（實際為 2026-01-01 09:30Z）排在 Blog 的 `2026-01-01T00:30:00-08:00`（08:30Z）之前，證明跨類型依實際時間排序。八筆公開 Blog/Notes 只顯示前六筆；日期更新的 Projects、私人 Notes 與草稿 Notes 不占名額，所有輸出均無排除項目的路由、正文或內部 canary。該測例的 13 頁、229 個內部連結／資產引用（含新增錨點與最近文章詳情）全部通過。

正式與 demo 各兩次乾淨建置的逐檔 SHA256 均相同。測試包含清單→Blog/Notes/Projects 詳情→返回、替換 Markdown 正文再復原、XML 轉義、HTML/Liquid/Nunjucks 惰性、程式碼中的 wikilink 不解析、私人/草稿正文與內部欄位在所有輸出中缺席、跨模式引用、日期/型別/重複 id/slug/缺欄位/危險 URL/私人 wikilink 與 embed 錯誤、symlink 拒絕、失敗建置清除舊輸出，以及 fixture 的標記/目錄/輸出隔離。每次 fixture 建置後均斷言正常 demo dist 未變動。

最終 demo 的離線檢查：8 頁、140 個內部連結/資產引用全部通過，102 個視覺關鍵宣告比對通過（兩主題，1440/375/320px）。原 CSS、所有內嵌 JS 與場景 JSON 逐字一致；原始根檔與資產保留。

正文 94 個 AA 對比度樣本全部 ≥4.5:1：淺色最低 **5.244:1**，深色最低 **7.462:1**。另在隔離核准 fixture 驗證 62 個樣本。計算逐項記錄於 `tests/contrast-results.txt`。

## 新增與修改的精確來源路徑

`package.json` 是原有未追蹤檔案，本次更新腳本與描述；其餘下列檔案為本次新增（不含可忽略的生成物）。

- `.eleventy.js`
- `.gitignore`
- `README.md`
- `VERIFICATION.md`
- `content/blog/example-reading.md`
- `content/blog/example-workflow.md`
- `content/notes/example-note.md`
- `content/projects/example-project.md`
- `lib/content.js`
- `lib/settings.js`
- `package.json`
- `scripts/build.js`
- `src/_data/site.js`
- `src/_includes/header.html`
- `src/_includes/hero.html`
- `src/_includes/render.js`
- `src/_includes/scripts.html`
- `src/body.css`
- `src/detail.11ty.js`
- `src/index.11ty.js`
- `src/listing.11ty.js`
- `src/rss.11ty.js`
- `src/sitemap.11ty.js`
- `tests/contrast-results.txt`
- `tests/design-baseline.json`
- `tests/design-check.py`
- `tests/fixtures/README.md`
- `tests/fixtures/content/blog/fixture-newer.md`
- `tests/fixtures/content/blog/fixture-older.md`
- `tests/fixtures/content/notes/fixture-note.md`
- `tests/fixtures/content/notes/private-canary.md`
- `tests/fixtures/content/projects/draft-canary.md`
- `tests/fixtures/content/projects/fixture-project.md`
- `tests/verify.js`


`package-lock.json` 與 `node_modules/` 在開始時已存在；未重裝或更新依賴。原 `index.html`、`styles.css`、`assets/`、歷史 `design-check.py` 與其結果未修改。根檔 SHA256 基準存於 `tests/design-baseline.json`。

## 最終生成物

`dist/` 與 `.verification/` 均已加入 `.gitignore`。`.verification/` 僅為本機測試複本、隔離輸出與程序記錄，沒有任何檔案經此來源流入正常 dist。最終 dist 為明示 demo，共 17 個檔案：

- `dist/assets/meadow.png`
- `dist/assets/moon.png`
- `dist/assets/scene.json`
- `dist/assets/sky.png`
- `dist/assets/traveler.png`
- `dist/blog/example-reading/index.html`
- `dist/blog/example-workflow/index.html`
- `dist/blog/index.html`
- `dist/body.css`
- `dist/index.html`
- `dist/notes/example-note/index.html`
- `dist/notes/index.html`
- `dist/projects/example-project/index.html`
- `dist/projects/index.html`
- `dist/rss.xml`
- `dist/sitemap.xml`
- `dist/styles.css`

最終 dist 路徑/檔案 SHA256 清單摘要（UTF-8，排序後 `路徑\0hash` 以換行連接）：`457d053e42be45020b03fc3158d6314a58e207c3dc4cf91615958f74eb8c5a23`。

## 剩餘問題與限制

沒有已知尚未通過的需求檢查。依限制未使用瀏覽器，因此未驗證實際繪製、動畫中間幀或操作觀感；離線 CSS 模型的限制已記錄。原導覽與橫幅保持接受版本，正文 AA 結果不代表重新審核所有原設計的玻璃/hover 視覺狀態。

URL 僅作離線結構/協定/主機名驗證，不作 DNS 或公開可達性查核；內容核准者仍須確認 `source_url` 確實公開。`SITE_URL` 預設 `https://example.invalid`，只是明示占位。所有真正發布與網域設定均未執行。
