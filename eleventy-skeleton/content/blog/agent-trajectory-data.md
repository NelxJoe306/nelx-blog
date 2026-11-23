---
id: agent-trajectory-data
type: blog
title: 'Agent 的轨迹数据：从本地 JSONL 到可回流的数据底座'
slug: agent-trajectory-data
summary: '从郑州 GDG DevFest 与 Doris 城市行的分享出发，整理 Agent 轨迹数据的采集视角、回流用途、存储需求与落地限制。'
tags: [Agent, 轨迹数据, 可观测性, Apache Doris, OpenTelemetry]
lang: zh-Hans
published_at: '2026-11-15'
updated_at: '2026-11-15'
status: approved
visibility: public
sources:
  - title: 'GDG 郑州 DevFest 2026 活动页'
    url: 'https://gdg.community.dev/events/details/google-gdg-zhengzhou-presents-devfest-2026-exploring-the-future-of-google-technologies/'
  - title: 'Gemini CLI Session management'
    url: 'https://geminicli.com/docs/cli/session-management/'
  - title: 'OpenTelemetry GenAI semantic conventions'
    url: 'https://github.com/open-telemetry/semantic-conventions-genai'
  - title: 'ADK Traces'
    url: 'https://adk.dev/observability/traces/'
  - title: 'Apache Doris VARIANT'
    url: 'https://doris.apache.org/docs/4.x/key-features/variant-data-type/'
  - title: 'Apache Doris Full-text Search'
    url: 'https://doris.apache.org/docs/4.x/key-features/full-text-search/'
  - title: 'Apache Doris Load best practices'
    url: 'https://doris.apache.org/docs/dev/data-operate/import/load-best-practices/'
  - title: 'Litefuse 介绍文章'
    url: 'https://litefuse.ai/en/blog/2026-04-23-introducing-litefuse'
  - title: 'litefuse/litefuse（GitHub）'
    url: 'https://github.com/litefuse/litefuse/'
  - title: 'Litefuse Self-hosting'
    url: 'https://litefuse.ai/en/self-hosting'
---
你让一个编码 Agent 去改一份配置。它没有报错，最后也交出了一个文件。但你还是不放心：它中途是不是读错了路径，是不是试过一次被拒绝的写入，是不是在某一步循环消耗了过多 token。

这类问题，只看最终输出往往不够。真正有用的是它走过的路：用户问了什么，模型怎么想，调用了哪些工具，入参和结果是什么，花了多少时间和 token。2026 年 11 月 15 日，在郑州 GDG DevFest 与 Apache Doris 城市行的联合活动上，Apache Doris Committer、飞轮科技资深技术专家姜凯把这类记录叫做 Agent 轨迹数据，并围绕它讲了采集方式、存储需求和一条可运行的接入路径。公开预告里，这场分享的标题是《基于 Apache Doris 构建统一的 Agent 轨迹数据底座》。

本文由现场会议摘要扩展而来，不是演讲稿复述。文中会区分三种东西：分享中的观点、公开文档里可以核对的机制，以及为了把机制讲清楚而补的假设例子。分享里的性能对比和客户规模，凡是没有公开数字可核对的，都只作为现场说法，不当成已经验证的结论。

## 一次会话里到底留下了什么

轨迹数据首先是一份会话记录，而且很多 Agent 其实已经在本地写下了它。

分享以 [Gemini CLI](https://geminicli.com/docs/cli/session-management/) 为例。按官方文档，会话会自动保存在 `~/.gemini/tmp/<project_hash>/chats/` 下，内容包括用户提示、模型回复、工具的输入输出、token 用量，以及在可获得时的思考摘要。现场展示的是 JSONL 格式，一行一个 JSON。结构大致分成几段：会话头（含会话 ID），用户输入，模型或 Agent 的动作，以及最终输出和总消耗。动作这一段会带上 ID，用来检索、回放和关联；同时记下思考内容、token 与缓存情况、工具调用（命令、读取、编辑等）及其入参与结果。

分享的判断是，Claude Code、Codex 等常见 Agent 的日志结构大同小异，差异主要在字段命名。这一点我没有逐一核对各产品的私有日志格式，但它指向一个更稳妥的观察：你要收集的不是某种独家文件，而是一组反复出现的字段。现场把三者的核心字段概括为：关联 ID、用户输入、模型输出（思考、工具调用、结果）、token 与耗时（含首次响应时间）。

这些记录如果只留在各自身上的目录里，排障、评测和对比都会变成手工翻文件。所以接下来的问题不是“要不要记”，而是怎么采集，以及采到的东西能不能被检索和分析。

## 三种采集视角，看到的不是同一张图

现场把采集分成三种视角。它们记下的核心字段接近，但站位不同，完整程度也不同。

第一种是网关日志。企业内部如果有统一的大模型出口，可以在网关上记录会话 ID、模型、messages、响应和指标。好处是部署一次就能覆盖所有从这里出去的 Agent，不必改业务代码，也不必给每个 Agent 插桩。代价也很明确：你看到的是一次次 API 交互，很难判断哪些请求属于同一会话，关联 ID 和会话 ID 之间的映射会变困难。网关看不见模型在本地做的工具调用，也很难还原“先读了哪个文件、再尝试改了哪一行”这样的步骤顺序。

第二种是 Trace。它来自分布式系统里的链路追踪，采用 [OpenTelemetry GenAI 语义约定](https://github.com/open-telemetry/semantic-conventions-genai) 的 OTLP 等协议，在 Agent 里嵌入 SDK 采集，可以带上更多环境信息。Trace 的基本单位是 span：一次 Agent 调用是根 span，下面再挂模型调用、工具执行，必要时还可以继续嵌套。Google 的 [Agent Development Kit](https://adk.dev/observability/traces/) 已经按 GenAI 语义约定自动打出这类 span，并可用 OTLP 导出到兼容后端。对需要排障和复盘的人来说，Trace 的价值是调用关系，而不只是若干条并排的请求日志。

第三种被现场直接叫做 Trajectory（轨迹）。它关注每一步的执行顺序：用户问了什么、模型做了什么、工具按什么次序被调用。分享认为，这类数据主要用于 SFT 或强化学习训练，并不强调 Trace 里那些额外的环境细节。换句话说，Trace 更像“这次运行在系统里是怎么展开的”，Trajectory 更像“这次任务逐步做了哪些决策，能不能拿去训练或评测”。

一个容易产生的误解是，三种视角互相替代。更实际的情况是互补。只看网关，你会丢掉工具调用和步骤顺序。只看训练用的轨迹，你可能缺少会话级的耗时分解和基础设施关联。只看 Trace，又不一定得到训练框架想要的逐步序列。选择采集方式之前，先要问数据之后要回流到哪里。

## 轨迹要贯穿的是回流，而不只是排障

现场的一张幻灯片把这件事说得很直接：从开发到上线，每个阶段都在读写轨迹数据，线上数据再回流到评测和训练。

可以先用一个贯穿后文的假设例子。假设你让 Agent 更新一份部署配置。它先思考该改哪个键，再读取文件，然后发起一次 update，但这步被拒绝了，于是它改用另一种写法并给出最终文件。后面提到的现场 demo，记录的正是类似结构：3 次模型调用、2 次工具调用，以及一次被拒绝的 update。下面五个阶段，用的都是同一类记录，只是取出的切片不同。

开发调试要回答的是：每一步做了什么，哪一步出了错。你需要调用链和耗时，才能逐步复盘。上面这个例子里，关键往往不是最终文件对不对，而是那次被拒绝的 update 发生在哪一步、当时的入参是什么、为什么被拒绝。分享还提到，出错、循环、token 消耗异常，都要能定位到具体步骤。

效果评测要回答的是：执行过程是否合理，这条轨迹能不能沉淀进评测集。现场的例子是客服 Agent 的订单查询或退款，需要同时给步骤和最终结果打分。一个具体做法是按 reward 排序，取出每个任务得分最低的 5 条轨迹，交给工程师分析，或用来构建评测集。对前面那个配置修改的例子，你要看的就不只是“有没有产出文件”，还包括它是否在不该写的路径上试探，是否把一次失败当成了成功。

Benchmark 要回答的是：不同模型、版本或配置，哪一个更好。分享强调，这种对比要能判断差距来自模型还是框架，而不能只看最终分数。轨迹在这里提供的是结果加上版本批次，便于横向比较。

训练优化要做的是，把执行结果转成强化学习等训练数据，现场提到的字段是奖励和 Token ID。分享还用了一个比喻：自进化 Agent 会从历史轨迹里提炼更精炼的记忆，类似人在睡眠时整理记忆。这是现场的直觉性说法，不是对某一套训练算法的验证。能确定的只有一点：如果线上轨迹不能被筛选和加工，训练侧就只能继续依赖单独准备的样本。

线上观测要做的是定位异常，并控制 token 成本。需要的是实时数据和会话，用来做告警和排障。幻灯片里有一条回指箭头：线上数据回流为评测集与训练数据。没有这条回流，观测就停在“系统是不是还活着”，很难变成下一次迭代的输入。

分享另外单独提到了安全审计：防止 Agent 越权，例如在网络安全 Benchmark 中突破沙箱、连接外部网站。Agent 能力越强，这类审计越重要。审计用的也是轨迹，只是判定标准变成了“有没有跨过不该跨的边界”。

把这几件事放在一起，轨迹数据就不再只是运维日志。它是一条可以在调试、评测、对比、训练和线上观测之间流动的原材料。这也是为什么采集之后，还要考虑它怎么被查询。

## 为什么有人把这些数据放到分析型数据库里

现场的问题设定是这样的：PostgreSQL 生态很广，但在数据规模变大、流量突发时，行存的 IO 压力会成为瓶颈，难以扛住高吞吐写入；分析型数据库常用的存储模型，例如 LSM Tree，被认为更适合这种写入。与此同时，Agent 场景还有几件让行存和普通 JSON 字段更吃力的事。

文本往往很长，既要存，也要搜。JSON 结构会随 Agent、工具和版本变化，现场认为 PostgreSQL 的 JSON 或 JSONB 在查询和写入效率上不够，需要新的数据类型。你还常常既要按 trace ID 做明细回放，又要按耗时和 token 做聚合统计。分享的判断是，PostgreSQL 的分析能力不足以同时把这两类查询做好。再加上要按模型版本或实验组比较成功率、效率和成本，存储层还得能做多维聚合，并且能够随数据量加节点扩展。

这些是现场对存储需求的归纳，不是对 PostgreSQL 的全面评测。具体系统好不好用，仍然取决于数据量、查询形态和运维方式。但它把需求说清楚了：轨迹存储要同时面对半结构化字段、长文本检索、点查回放和高吞吐分析。

对应到 Apache Doris，现场给出的能力大致如下。列存压缩率较高，并可用倒排索引做全文检索。VARIANT 类型会自动识别 JSON 中的嵌套子字段，展开为列存，查询时可以直接访问子列，不必反序列化整个 JSON。按 trace ID 回放明细，按模型或实验组做多维对比，再用物化视图预聚合，以加速指标查询。架构上，数据可以来自网关、Agent 自身，或训练框架的 rollout，实时导入后再建索引，供检索、回放和分析使用。

这些机制在官方文档里可以核对。[VARIANT](https://doris.apache.org/docs/4.x/key-features/variant-data-type/) 会把 JSON 推断成子列，倒排索引可以建在子路径上，过滤时只读相关子列。全文检索用 `MATCH` 一类算子，而不是对整段文本做 `LIKE` 扫描，参见 [Full-text Search](https://doris.apache.org/docs/4.x/key-features/full-text-search/) 文档。现场举过一个检索例子：用一条 SQL，搜索最近一小时失败任务的相关日志。

现场还称，团队曾在 Agent 场景下与 ClickHouse、Elasticsearch、PostgreSQL 等做过评测，认为 Doris 的写入和查询“均有竞争力，不输国内外一线数据库”。摘要里没有给出测试集、数据量和具体数字，因此这一点只能作为现场结论，不能当成可引用的基准结果。

## 一条能跑通的接入路径

存储层之上，现场演示的是一个可观测界面，以及一次基于 Google ADK 的接入。

这里需要先澄清一个容易混的名字。自动生成的会议摘要把产品写成了 Langfuse。现场幻灯片和公开材料用的是 Litefuse。根据 [Litefuse 的介绍](https://litefuse.ai/en/blog/2026-04-23-introducing-litefuse) 和 [代码仓库](https://github.com/litefuse/litefuse/)，它是 Langfuse 的一个开源分支，分析存储改用 Apache Doris，并保持与 Langfuse SDK 以及兼容的 OpenTelemetry exporter 在协议上可用，通常只需改接入的 endpoint。SelectDB 在 [2026 年的 AI 产品发布](https://selectdb.com/blog/1711) 中，也把它作为面向 Agent 的可观测与评估平台公开介绍。现场对界面的描述是：左侧是可深层嵌套的树状调用链，右侧展示元信息。这和 Langfuse 类产品的 Trace 视图是同一类交互，只是背后的分析库换成了 Doris。

分享提到，采集端更看重生态，已经集成 OpenClaw、Claude Code、Codex 等，并可以用 skill 接入。这一点与 Litefuse 公开介绍中“给常见开源 Agent 提供开箱即用集成”的方向一致。现场还说，系统是在开源方案上二次改造，功能分成采集、Trace 查看、分析评估三块。结合公开材料，这里的开源方案应理解为 Langfuse 及其分支，而不是另起一套私有协议。

Demo 的做法是：在 Agent 中嵌入 OpenTelemetry，经 OTLP 或 HTTP 把数据写到 Litefuse，再落盘到 Doris。现场特别说明，ADK 并不是一套完整的 Agent 运行框架（现场称作 Harness），它更灵活，Agent 可以自由编写。演示结果是，界面上能看到 3 次模型调用、2 次工具调用，以及耗时和 token；一次被拒绝的 update 也被记了下来。对排障来说，最后这一点比“成功路径能被展示”更重要。失败如果不会留下记录，调用链就是不完整的。

如果是自研 Agent、没有现成集成，现场在问答里给的建议是：可以从零设计格式，先参考这类传统可观测规范；规模小时先存成日志文件；规模变大后，在 SDK 里把数据组装好，通过 HTTP 等协议发到远端，例如 Litefuse，或自己的系统。这不是唯一架构，但它把路径拆成了两步：先有稳定的结构，再决定是本地文件还是集中存储。

## 公开实践里已经发生的事

幻灯片上的客户案例写的是 MiniMax 和阶跃星辰基于 Doris 或 SelectDB 的实践。下面只使用已经公开的材料，并用这些材料核对现场摘要里比较容易混在一起的细节。

[MiniMax 的公开案例](https://www.selectdb.com/blog/mini-max-gen-ai-select-db-pb) 讲的是 GenAI 日志可观测，而不是专门的 Agent Trace 平台。它的演进顺序是：早期用 Grafana Loki，规模变大后查询要靠正则和扫描，性能不够，于是改到 Doris，再迁移到阿里云 SelectDB。公开数字是：总体数据规模超过数 PB，日均新增日志达数百 TB，P95 查询小于 3 秒，峰值读写吞吐超过 10 GB/s，热数据存储用量降低 50%。会议摘要里出现过“几十 PB、每秒写入十几 GB、目标是再降约 50% 存储成本”的表述。和这篇公开文章相比，数量级接近，但“几十 PB”与“数 PB”并不相同，吞吐口径也不宜直接对换。把摘要里的数字当成 MiniMax 已公布口径，并不稳妥。更稳妥的读法是：这类业务确实会把日志或观测数据推到 PB 级，也确实从 Loki 这类方案迁走；具体数字以公开文章为准。

[阶跃星辰的公开分享](https://www.selectdb.com/blog/select-db-pb-agent) 更接近这场演讲的主题。他们基于 SelectDB 构建了 Agent 可观测平台 StepTrace，协议上兼容 Langfuse、Litefuse 和 OpenTelemetry，写入走 Stream Load，并用物化视图做 token 等成本的预聚合。落地场景包括 SWE-Agent 代码评测，以及智能座舱。座舱一侧，用户输入常常是零散的语音片段，意图要经过多轮才清晰，因此更需要看每一步推理，而不是只看最终答复；同时要服务安全约束是否生效，以及换模型或改架构时能不能量化评估。他们还提到，希望把各环节数据统一，把轨迹对接到训练和评测格式，打通从运行观测到效果评估的闭环。现场摘要里“车载 Agent、座舱语音对话、计划用 Doris 打通从训练到上线的完整链路”，与这篇公开文章是对得上的。

两家案例不宜被收成同一句话。MiniMax 公开的是大规模日志中台，阶跃星辰公开的是 Agent Trace 平台。它们共同说明的是，当记录量变大，而且查询里同时出现检索、回放和聚合时，分析型存储会被认真拿来做底座。它们并不证明，所有团队都应该一上来就上 Doris，或都应该自建一套与 Litefuse 同类的平台。

## 落地时要看清的限制

如果这些听起来像“立刻换掉现有日志系统”，现场和公开文档其实都留下了更窄的适用条件。

先把规模看清楚。一个人调试本地 Agent，Gemini CLI 那样的 JSONL 已经够用，官方默认也只会保留约 30 天。只有当你开始集中采集、做跨版本对比，或把线上失败样本回流到评测集时，存储和查询形态才会成为主问题。问答里的建议仍然有效：规模小就先把格式写稳，再考虑集中发送。

然后要承认，现场没有回答完的那个问题仍然成立。有听众问：有资料称 Doris 不擅长极高频的单行写入，超长的完整大文本通常建议放到对象存储，并提到某个数据库约 10 Gbps 的吞吐，这些是否正确。摘要写明，后面还有第二个问题，但记录中断，未见回答。所以这里不能把任何回答安到演讲者头上。能核对的只有官方做法。[Doris 的导入实践](https://doris.apache.org/docs/dev/data-operate/import/load-best-practices/) 明确把“高频小批量写入”列为需要避免或专门处理的情况，建议在客户端先批量，并使用 Group Commit；小文件过多会加重 compaction 和写放大。也就是说，“不擅长无节制的单行高频写入”并不是空穴来风，但工程上的常见解法是攒批，而不是放弃这种存储。超长原文是否必须放到对象存储，则要看你是要整段归档，还是要在库内做检索和聚合。Doris 可以对文本建倒排索引并检索；生产部署里的 Litefuse，[自行托管文档](https://litefuse.ai/en/self-hosting) 也仍然把对象存储列为摄入载荷的存放位置。两者可以同时存在，并不互相取消。至于 10 Gbps 或 10 GB/s 这类吞吐数字，至少要先分清单位，再看测试条件和公开口径，不宜在现场问答里直接当作对照基准。

采集本身也有成本。Trace 和网关都会把提示词、工具结果、甚至思考过程送出进程。ADK 的文档专门提醒，默认可能把对话内容写入 span，并提供关闭或限制内容采集的配置。轨迹越完整，排障和训练越方便，泄露面也越大。集中采集之前，先要决定哪些字段可以离开本机。

最后，不要把“能写入 Litefuse 或 Doris”当成已经建立了回流。界面上能看见调用链，只说明采集通了。评测集有没有从线上失败轨迹里长出来，训练样本有没有经过筛选，换模型之后能不能用同一套轨迹做对比，这些都不会因为存储换成分析库就自动发生。

## 把轨迹当成可以回流的原材料

这场分享最有用的地方，不一定是某一种数据库一定更合适，而是它把轨迹数据从“出了问题再翻的日志”里拿出来，放到了 Agent 的整条工作链路上。

本地 JSONL 已经说明，记录并不稀缺。稀缺的是同一类记录能不能在调试时被回放，在评测时被打分，在对比时被切片，在训练时被筛选，在线上被用来发现异常，然后再流回去。网关、Trace 和 Trajectory 各看见一层。分析型存储被提出来，是因为这些查询常常同时出现。Litefuse 这类兼容 Langfuse 协议的系统，以及 MiniMax、阶跃星辰已经公开的实践，只是说明这条路有人在走，而且走在很大的数据量上。

如果你现在只跑着少数几个 Agent，先把轨迹写成稳定的结构，并能按一次会话把步骤串起来，已经比选择存储引擎更要紧。等你真的开始从失败轨迹里构造评测集，或要把线上数据送进训练，再让存储和查询方式去匹配那时候的回流，会更合适。

> 本文由同一场活动的现场会议摘要扩展而成，不是演讲稿复述，原摘要也不作为单独一篇发布。文中关于 Litefuse 与 Langfuse 的区分，以现场幻灯片和公开材料为准。

## 补充来源

- 现场会议摘要只在文中作为来源说明，不单独成篇，也不再附私有页面链接。
- 活动预告与演讲信息：Doris 城市行-郑州站，[GDG 郑州 DevFest 2026](https://gdg.community.dev/events/details/google-gdg-zhengzhou-presents-devfest-2026-exploring-the-future-of-google-technologies/)
- Gemini CLI 会话保存：[Session management](https://geminicli.com/docs/cli/session-management/)
- OpenTelemetry 与 ADK 追踪：[GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai)，[ADK Traces](https://adk.dev/observability/traces/)
- Apache Doris：[VARIANT](https://doris.apache.org/docs/4.x/key-features/variant-data-type/)，[Full-text Search](https://doris.apache.org/docs/4.x/key-features/full-text-search/)，[Load best practices](https://doris.apache.org/docs/dev/data-operate/import/load-best-practices/)
- Litefuse：[介绍文章](https://litefuse.ai/en/blog/2026-04-23-introducing-litefuse)，[GitHub 仓库](https://github.com/litefuse/litefuse/)，[Self-hosting](https://litefuse.ai/en/self-hosting)，SelectDB AI 产品发布中的介绍
- 公开案例：MiniMax 基于阿里云 SelectDB 的 PB 级日志系统，阶跃星辰基于 SelectDB 构建 Agent 可观测平台
