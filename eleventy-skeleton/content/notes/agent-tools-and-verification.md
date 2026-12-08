---
id: agent-tools-and-verification
type: notes
title: 'Agent 工具与工作法笔记：Resend Inboxes 与 pstack'
slug: agent-tools-and-verification
summary: '并置 Resend Inboxes 与 pstack 的阅读笔记，区分邮件对象和权限边界，并把「完成」写成可以检查的结果。'
tags: [Agent, 工作流, 验证, 邮件, MCP]
lang: zh-Hans
published_at: '2026-10-22'
updated_at: '2026-10-22'
status: approved
visibility: public
sources:
  - title: 'Resend Inboxes 文档'
    url: 'https://resend.com/docs/dashboard/inboxes/introduction'
  - title: 'Resend 内置 Agent 文档'
    url: 'https://resend.com/docs/guides/inboxes/agent'
  - title: 'pstack technical-writing 技能'
    url: 'https://github.com/cursor/plugins/blob/main/pstack/skills/technical-writing/SKILL.md'
  - title: 'pstack unslop 技能'
    url: 'https://github.com/cursor/plugins/blob/main/pstack/skills/unslop/SKILL.md'
---
> 这是阅读 Resend Inboxes 与 pstack 相关材料后的工作法笔记，不是安装记录，也没有做过效率测试。

讨论 agent 工具时，我们很容易从功能开始：能接邮箱，能开多个任务，能读取项目，也能生成代码。

这些能力当然重要。但“能做什么”和“这件事已经做对了”之间，还有一段距离。工具清单越长，这段距离未必越短。

Resend Inboxes 和 pstack 出现在同一份笔记里，恰好能帮助区分两种问题：前者提供邮件对象与处理入口，后者的技能讨论怎样组织工作和检查结果。把它们放进同一条工作流之前，先要分清对象、权限和证据。

## 先分清内置 agent 和接入工具的 agent

[Resend Inboxes](https://resend.com/docs/dashboard/inboxes/introduction) 让邮件可以按收件箱、文件夹和线程组织，并提供不同的访问入口。接入 MCP 或 API，意味着外部程序可以参与处理这些对象；它不自动说明这个程序被允许做哪些动作。

![Resend Inboxes 发布推文截图：按 Urgent、High 分组的收件箱与标签线程界面](/assets/images/agent-tools-and-verification/01-resend-inboxes-tweet.png)

这里有一个容易混淆的边界。根据 [Resend 内置 Agent 文档](https://resend.com/docs/guides/inboxes/agent)，内置 agent 不会发送邮件，回复和转发形成草稿。这是对该内置产品行为的描述。

不能据此推出“任何接入 Resend 的 agent 都不会发送”。自建程序能做什么，仍取决于授予它的工具和权限。一个产品的安全承诺，不能未经检查就套到另一层自动化上。

**作者反思**：我更希望先看到动作清单，而不是一句“有人类在环”。读取、分类、创建草稿、发送邮件是不同的权限。哪些可以自动完成，哪些必须停下来，应当在接入之前就说清楚。

## 把“完成”写成能检查的结果

pstack 的 [technical-writing](https://github.com/cursor/plugins/blob/main/pstack/skills/technical-writing/SKILL.md) 强调先明确文档模式，再检查读者能否照做；[unslop](https://github.com/cursor/plugins/blob/main/pstack/skills/unslop/SKILL.md) 处理空话、重复和抽象表达。这些技能并不等于事实核验，但能帮助我们把模糊任务写得更具体。

例如，“帮我完善教程”仍然太宽。读者是谁？最终应该运行出什么？哪些环境已经支持？哪些地方只有设计，没有实现？这些问题没回答，agent 可能交付一篇顺滑的文章，却补进并不存在的功能。

更明确的目标可以是：

> 检查教程是否给出依赖、完整命令和预期输出。用项目已有来源核对技术断言。不能确认的地方列成待办，不写成已经支持。先输出问题清单，不修改原文。

这里的关键不是提示词更长，而是“完成”的含义可以检查。

## 并行之前，先想清楚怎么合并

多个 agent 同时工作，听起来意味着更多产出。但任务是否独立、上下文是否一致、结果由谁验收，会决定并行究竟是在省时间，还是把冲突推迟到最后。

独立的检索、不同文档的初审，通常比同时改写同一段正文更容易合并。这是我对工作拆分的判断，没有做过效率测试。

**作者反思**：我愿意先把共享状态分开，再增加并发。每份结果至少说明它看了什么、改了什么、没验证什么。否则，多个看似完整的回答可能只是重复了同一个未经确认的前提。

## 验证也需要成本边界

没有必要让每一个小任务都跑完整套流程。改一个错别字，与更新一份部署教程，需要的证据不同。

我会把验证分成两层来想：先确认交付物确实满足要求，再检查高风险的技术断言。前者包括文件是否存在、条目是否覆盖、链接是否有效。后者包括命令能否运行、权限是否过大、描述的能力是否真的存在。

**作者反思**：验证最值得保留的部分，是失败时能指出缺了哪一项证据，而不是只给一句“检查通过”。这也让我更愿意接受一份诚实的待核实清单，而不是一篇没有边界的成功总结。

## 不用产出数字替代判断

第三方自述的 PR 数量、速度提升或并行规模，可以作为了解其工作方式的线索。它们说明的是对方的项目，换一个项目未必有同样的收益。

这份文章因此不保留未经核对的效率倍数，也不写死技能和 playbook 的数量。工具更新很快，文章更值得保留的部分是：任务怎样变得具体，权限怎样被限制，结果怎样被检查。

---

资料：Resend [Inboxes](https://resend.com/docs/dashboard/inboxes/introduction)、[内置 Agent](https://resend.com/docs/guides/inboxes/agent)，以及上述 pstack 技能。Resend 能力说明核对于 2026-11-08（台北时间）。pstack 的安装命令、固定版本、隔离实现和生产率数字仍待核实。
