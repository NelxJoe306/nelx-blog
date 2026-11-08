# 协调者亲自复核离线交付

备份：`/workspace/blog-brief/eleventy-skeleton-backup-before-offline-20261108-235859/`。75个备份文件SHA256再次核对一致。排除了node_modules、.git、.verification和__pycache__，保留源文件、锁文件及当时dist。

## 本轮变更

修改：`.eleventy.js`, `README.md`, `package.json`, `.gitignore`, `scripts/build.js`。
新增：`lib/offline.js`、`tests/offline.js`、`OFFLINE-VERIFICATION.md`、本复核记录。
原内容加载器、白名单、settings、src模板及运行脚本、候选示例、原HTML/CSS、资源、锁文件保持不变。

## 亲自执行结果

- `npm test`：41组回归通过。
- `npm run test:offline`：6组、606次引用解析、65个Node脚本运行案例通过；覆盖两次干净构建位元组一致、多层路径/返回/锚点/CSS url、所有场景图片、主题存储异常与切换、视差/减少动态、导航与scrollspy、私有候选和内部数据全输出排除、失败清理。
- 独立脚本：8个HTML、172个本地引用/片段（含32张场景图片引用）、3份不同的可执行脚本语法通过；无base、根相对本地引用或本地fetch/XHR。
- 修改前由协调者在工程外保存的基线与修改后构建比较：正式13个文件、HTTP demo17个文件的名称和每文件SHA256完全一致。最终dist为原HTTP demo；offline-dist为独立离线demo，互不覆盖。
- 原75个备份文件全部仍匹配备份清单；工程原根文件和资源无回退。未改服务、网络、策略；未进行任何浏览器自动化、用户电脑访问或发布。
- 日志：`/workspace/blog-brief/offline-independent-regression-20261108-235859.log`、`offline-independent-tests-20261108-235859.log`、`offline-independent-audit-20261108-235859.log`。

## ZIP

`/workspace/blog-brief/public-example-offline-20261109-001300.zip`

ZIP根目录首页：`index.html`。17个offline输出文件与`双击说明.txt`，共18项。CRC检查通过，解压后17个文件逐字节匹配，并在解压目录重新通过独立资源/链接检查。没有node_modules、审计、测试或真实内容。

SHA256：`556f80ea8be11e0ac3cc7ccab4fd42ff945322e8a9d42e7d23f3453d7791c146`

解压核验首页：`/workspace/blog-brief/offline-zip-check-3z212046/index.html`

## Codex与限制

日志 `/workspace/blog-brief/offline-codex-run-20261108-235859.log` 头已核对 `model: gpt-6.1-sol`、`reasoning effort: xhigh`。显式使用sandbox workspace-write；没有适用工程skill可加载，盒子tdd/code-review为断链，prompt如实说明并列出原则。

没有浏览器绘制、真实file协议双击、真实交互或跨浏览器实测。Node DOM stub不是浏览器，不将其描述成视觉验收。离线转化采用受控保守格式；不支持的srcset/CSS import等会拒绝。RSS/sitemap保持example.invalid占位，不是上线订阅。
