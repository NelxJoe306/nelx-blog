# Eleventy 静态内容骨架

本目录是已接受设计的隔离副本。根目录 `index.html`、`styles.css`、资产与历史设计检查保留；实际模板在 `src/`，HTTP 输出在 `dist/`，独立离线示例在 `offline-dist/`。不含后端/API，不发布、不推送、不合并。构建不连网、不使用浏览器，也不安装依赖。

## 构建与验证

使用已备妥的 Node.js（建议 22+）、Eleventy 3.1.8、markdown-it 15.0.3、gray-matter 4.0.3。离线成品开启不需 Node.js、Python 或服务器；`test:offline` 只用 Node.js。原 `npm test` 另沿用既有 Python 3 / BeautifulSoup，不会自动安装。

```sh
npm run build          # 清空 dist，仅输出 approved + public；目前列表为空
npm run build:demo     # 清空 dist，明确加入 demo + public，所有页面/订阅均有示例提醒
DEMO_MODE=1 npm run build  # 与 build:demo 相同；默认不开启
npm run build:offline  # 只清空 offline-dist，强制 demo；不改写 dist
npm run test:offline   # Node：实际离线输出、链接、重现性、安全及脚本 stub 验证
npm test               # 原有内容、安全、HTTP 输出与配色验证；最后保留 demo dist
```

每次构建均先清理对应输出；内容验证或离线转换失败会移除该次输出，避免残留旧页。只有上述构建命令包含此清理保证。`dist/` 维持原有根路径 HTTP 格式与 `<base href="/">`，供既有 HTTP 预览流程使用。

要交付「解压后双击」示例，取 **`offline-dist/` 内的完整内容**，保留目录结构；解压后双击其中 `index.html`，以 `file://` 开启。不要只复制首页。此成品没有 `<base>`，本地页面路由明确指向 `index.html`，样式与图片依各页深度使用相对路径；同页 `#锚点` 保留供首页 scrollspy 使用。横幅直接读取内嵌 scene JSON，没有 fetch/XHR 或本地 JSON 请求，执行脚本逐字保留，只调整 scene 图片路径。localStorage 不可用时沿用原有系统主题 fallback，切换仍先更新页面。离线构建拒绝依赖远端的图片／CSS／script；公开外部链接仅供点选导航。RSS/sitemap 的 `example.invalid` 绝对网址仍是明示占位。

离线输出仍使用同一公开白名单，强制开启 demo 显示，并不核准内容；既有四份示例均维持 `status: demo`。成品只有 HTML、CSS、公开资产及 XML，没有测试、审计文件或 node_modules。实际检查与限制见 [OFFLINE-VERIFICATION.md](OFFLINE-VERIFICATION.md)。**未以浏览器测试绘制、互动或 file:// 视觉效果。** ZIP 由协调者另行验证与封装。

## 候选内容契约

候选 Markdown 放在 `content/blog/`、`content/notes/`、`content/projects/`（可含子目录）。只接受纯 `---` YAML 围栏，不接受 JavaScript frontmatter。所有记录，包括私人与未核准记录，都需通过下列结构检查；多余 frontmatter 不会传入模板。

| 字段 | 规则 |
| --- | --- |
| `id` | 必填，全域唯一，最长 80 字符，小写英数与单一连字号分段 |
| `type` | 必填，`blog` / `notes` / `projects`，必须符合所在类别目录；类型决定分类，不以来源决定 |
| `title` | 必填，非空且无前后空白，最多 160 字符，不含控制字符 |
| `slug` | 必填，规则同 id；全域唯一，连私人/草稿之间也不得重复 |
| `summary` | 必填，非空且无前后空白，最多 500 字符，不含控制字符 |
| `tags` | 必填，不重复字符串数组，可为 `[]`，最多 20 个；每个非空且最多 40 字符 |
| `lang` | 必填，语言标记，例如 `zh-Hans`、`en` |
| `published_at` | 必填，**加引号的字符串**；有效 `YYYY-MM-DD`，或含时区的 ISO 时间戳，例如 `'2026-10-28T09:00:00+08:00'`（此日期为示例） |
| `updated_at` | 必填，格式同上，不早于 published_at |
| `source_url` | 选填，只能是经本人确认可公开的 HTTP(S) URL；不得放私人分享、文件、Obsidian 路径或含凭证网址 |
| `status` | 必填，`draft` / `review` / `approved` / `rejected` / `demo` |
| `visibility` | 必填，`public` / `private` |

日期检查包含真实日历、闰年、时间范围与时区（最大 ±14:00）；时间戳须有秒，可含 1–3 位小数秒。日期字符串在无时间时按 UTC 午夜比较；排序依发布时间递减，同时刻按 id 排序，无构建时钟。

## 正式内容、示例与核准

正式构建白名单只有 `status: approved` **且** `visibility: public`。默认范例全部为 `demo`，不会自动核准；demo 模式额外选取公开 demo，仍排除私人与未核准候选。先筛选再投影与渲染，私人正文完全不进入 Markdown 渲染器。输出不包含候选原文、内部来源路径、review 字段、`date_source` 或 reports；RSS/sitemap 同用公开投影，没有候选数据 JSON。

替换一篇示例无需改模板：

1. 编辑 `content/blog/example-reading.md` 的正文与契约字段。要保留网址就保留 `type`、`slug`；`id` 也应维持稳定。改 slug 时需一并更新相关链接，本骨架没有自动转址。
2. 审核正文、标题、摘要、日期、公开来源与引用是否适合公开。未完成时用 `draft`/`review`；示例继续使用 `demo` 并明确标示所有示例文字与日期。
3. 只有完成核准的真实公开内容才改为 `approved` + `public`，再跑正式构建。若仍引用 demo 项目，须移除该引用或先核准真实目标，否则正式构建会拒绝。私人内容始终设 `private`。状态是明确的人工作业，本工具不自动核准。

首页 About 仅为占位，没有编造个人介绍、Talks 或经历。首页保留 About / Blog / Notes / Projects 导览、锚点与分类区块／卡片；独立列表为 `/blog/`、`/notes/`、`/projects/`；详情固定为 `/<type>/<slug>/`，Blog、Notes、Projects 共用详情模板，均有返回列表链接。首页各类显示最新三笔；独立「最近文章」区块（`/#recent`）从已排序的公开项目合并 Blog + Notes，依 `published_at` 实际时间跨类型递减取最多六笔，排除 Projects。每笔显示类型、发布日期（demo 保留「示例日期」）与详情链接；正式模式没有已核准公开文章时显示空状态。

## 渲染与安全边界

- Eleventy 只处理受控的 `.11ty.js` 模板。候选 Markdown 由专用加载器以 `markdown-it({ html: false })` 渲染，从未交给 Liquid/Nunjucks；`layout`、`permalink`、`eleventyComputed` 等额外 frontmatter 无法控制模板或构建。HTML 与模板语法只显示为惰性文字。
- `[[slug]]` / `[[slug|显示文字]]` 只能引用**当前模式已选取的公开项目**；私人、草稿、缺失目标均使构建失败。`![[slug]]` 使用相同边界，输出「参照」链接，不展开其他正文。行内/围栏代码不处理 wikilink；不支持 Obsidian 路径、任意文件嵌入或 wiki 标题片段。
- Markdown 链接与图片只接受既有公开路由/资产/锚点，或公开 HTTP(S) URL。禁止 javascript、data、file、obsidian、协定相对网址与私人文件路径；URL 解码后也验证。内部链接转成根路径，标题锚点依正文顺序为 `heading-1`、`heading-2` 等。Markdown 不做 bare URL 自动链接。
- URL 结构检查拒绝凭证、IP literal、自订 port、单段主机名与常见本地/保留域名；构建不做 DNS 或网络查核，因此来源是否确实公开仍须由内容核准者确认。候选/资产目录与文件均禁止 symlink。

## 域名与订阅

`SITE_URL` 默认 `https://example.invalid`，**只是占位，不是真实订阅域名**。所有默认页面与 RSS 都会标明占位；demo 页面、RSS channel/items 和 sitemap 也明确标记 demo，示例详情标示示例日期。设定时使用实际拥有的公开 HTTP(S) origin，不含路径、查询或片段。保留域名仅特许 `example.invalid` 及其子域作为明示占位，例如：

```sh
SITE_URL=https://preview.example.invalid npm run build:demo
```

RSS 位于 `/rss.xml`，只含选取项目的公开标题、摘要、链接与确定发布日期，XML 转义；sitemap 位于 `/sitemap.xml`，无构建时间戳。域名改动不影响相对于站点根目录的稳定内容路径。本任务没有发布。

## 验证隔离与结果

`tests/fixtures/content/` 中的 approved 记录都有 **TEST FIXTURE ONLY** 标记，仅复制到忽略的 `.verification/<case>/content/`。只有 `VERIFICATION_MODE=1`、安全 `BUILDER_FIXTURE` 名称与精确 `.fixture` 标记同时存在才允许此来源，并强制输出到该 case 的 `dist/`；不能指定任意来源/输出路径，也不能改写正常 `dist/`。私人/草稿仍经相同选取规则，fixture 不绕过安全检查。没有把真实示例改为 approved。

`npm test` 实际构建正式/demo/隔离核准内容，检查两次干净构建逐档字节一致、所有内部链接/资产/片段、列表→详情→返回、最近文章的跨类型实际时间排序（较新的 Notes 先于较旧的 Blog，即使日期文字较早）、六笔上限、日期／类型标示、正式空状态与私人／草稿排除、替换正文再复原、所有输出（包含 feed/sitemap）的私人 canary 缺席、字段/日期/重复 slug/私人 wikilink/危险 URL 错误，以及 HTML/模板/代码惰性。验证失败会让命令非零退出。

原 `design-check.py`、历史结果及初始 Git snapshot 保留；因原程式依赖目录外备份，**不执行其 main**。新 `tests/design-check.py` 仅取用原档的纯解析器，核对本目录基准 SHA256、原 CSS/JS 逐字一致与两主题三种宽度的视觉关键宣告。实际正文的配色计算记录在 `tests/contrast-results.txt`，检查文字、链接/hover、代码、浅色提示框及表格均达 4.5:1。

限制：验证使用 DOM/CSS 的有限离线模型，未启动浏览器，不宣称已验证绘制、动画中间帧或实际操作观感。未新增截图；没有安装依赖、访问其他工作目录或实际文件。
