---
id: tau-agent-session
type: notes
title: 'Tau Agent · 02 会话树与 Compact 压缩机制'
slug: tau-agent-session
summary: '读 session 相关源码：树状会话历史、回滚，以及长对话的 Compact 压缩。'
tags: [Agent, Tau, 源码阅读, Python]
lang: zh-Hans
published_at: '2026-10-09'
updated_at: '2026-10-09'
status: approved
visibility: public
sources:
  - title: 'huggingface/tau'
    url: 'https://github.com/huggingface/tau'
  - title: '阅读时点之前最近的上游提交 c41aacf76b9f'
    url: 'https://github.com/huggingface/tau/tree/c41aacf76b9fe20bc0a373e40f5221682b185d01'
  - title: 'Tau 官方站点 twotimespi.dev'
    url: 'https://twotimespi.dev/'
---
> 源码阅读笔记，对象是 [huggingface/tau](https://github.com/huggingface/tau)（MIT 许可）。阅读时未记下提交号。本批对照了笔记日期之前最近的上游提交 [`c41aacf76b9f`](https://github.com/huggingface/tau/tree/c41aacf76b9fe20bc0a373e40f5221682b185d01)（2026-10-06 22:34，Asia/Taipei），确认 `src/` 下存在笔记提到的这些路径：`tau_agent/loop.py`、`tau_agent/harness.py`、`tau_coding/session.py`、`tau_agent/session/`、`tau_ai/openai_compatible.py`、`tau_ai/stream.py`、`tau_coding/tools.py`。函数名、行数、阈值和具体结构仍待按该提交逐条核对，下文没有把它们写成已经核实的结论。官方把 Tau 分为 `tau_ai`、`tau_agent`、`tau_coding` 三层；若文中出现「五层」，那是按阅读顺序做的划分，不是官方分层。


> **源码归属**：`tau_coding/session.py`、`tau_agent/session/`  
> **前置导航**：[[tau-agent-architecture|架构全景与目录导航]]  
> **相关对比**：Matt 工作流：Compact vs Clear

---

## 一、 为什么抛弃平铺消息列表？Git 式树状分支历史

大多数教学级 Agent 仅用一个一维数组 `messages = []` 存对话。但真实软件开发经常遇到：
- 模型改崩了代码，用户想撤销（Undo）；
- 用户想对比两种不同的重构方案（Fork 出两个并行分支）。

`CodingSession` 实现了**树状分支结构（Session Tree）**：

```text
       [根节点: 初始 System Prompt]
                  │
        [Node 1: 用户需求: "写一个爬虫"]
                  │
        [Node 2: 模型回复 + 调工具写完]
             /         \
            /           \
  (分支 A: 默认优化)    (分支 B: 尝试异步并发重构)
 [Node 3: 增加注释]    [Node 4: 改用 aiohttp 重写]
        │                     │
 [Node 5: 最终通过]    [Node 6: 发生死锁]
```

### 节点机制与磁盘追加持久化
- 每一个事件（消息、工具调用、思考级别调整）都是一个 `SessionEntry`，拥有唯一的 `id`，并通过 `parent_id` 显式指向父节点；
- 存储采用 **JSONL 格式**，所有新事件只在文件末尾追加一行，进程发生意外断电时已写入的数据绝对零损坏；
- **时间旅行与回滚（`branch_to_entry(entry_id)`）**：
  用户在界面上选中任何历史节点，系统便沿 `parent_id` 链条向上逆推组装上下文，无缝切换到那一点开启新分支，旧分支完整留存。

---

## 二、 上下文压缩与智能减重（Compaction 机制）

当任务变得庞大、代码被读写多次后，对话历史会逼近大模型的上下文极限（如 128k Tokens），继续对话不仅巨额耗费资金，还会导致大模型产生严重的“大海捞针”遗忘。

### 1. 触发时机
通过 `auto_compact_token_threshold` 设定预警线。一旦当前会话历史的 Token 估算值突破阈值，系统便自动或手动（`/compact`）触发压缩流程。

### 2. 两段式安全压缩算法（`compact_detailed`）
Tau 并没有粗暴地把所有历史全部抹掉，而是精巧地划分为两部分：

```mermaid
flowchart TD
    All[全部长对话历史: 比如 80,000 Tokens] --> Split{二分切片}
    
    Split -->|最近的一小段| Keep["保留最近 DEFAULT_COMPACTION_KEEP_RECENT_TOKENS<br>(默认最后 2000 Tokens 完整消息)"]
    Split -->|较早的大段历史| Summarize["早期所有对话与巨量工具输出<br>(比如前 78,000 Tokens)"]
    
    Summarize --> LLM["交由后台大模型<br>使用专用 Prompt 进行高浓度提炼"]
    LLM --> Markdown["生成结构化 Markdown 摘要:<br>- 已解决的需求与既有决策<br>- 修改了哪些文件与函数<br>- 遗留的待办与错误信息"]
    
    Markdown --> Entry["封装为一条 CompactionEntry (仅几百 Tokens)"]
    
    Entry & Keep --> NewHistory["新会话上下文 (仅约 2,500 Tokens，暴瘦 95%)"]
```

#### 关键设计权衡：
1. **鲜活记忆保护**：刚发生的几轮对话保留原貌，确保大模型不会在接下来的回答中出现“失忆”或答非所问；
2. **残渣清洗**：早期巨量的 `read` 文件内容、编译日志等无用噪音被清洗掉，仅保留经过提炼的事实结论。

> [!TIP] **与 Matt 工作流的观念呼应**
> 在 compacting-vs-clearing 中提到：Matt 偏爱清空（Clear）因为压缩会带入“历史残渣”；而 Tau 的两段式设计在不得不长程作业时，给出了**保留近期精密切片 + 结构化摘要**的工程最优解。

---

## 三、 运行中干预与动态队列控制

当 Agent 处于自主循环中时，用户拥有两条**最高控制线**：

### 1. 转向消息（`queue_steering_message`）
- **比喻**：给正在自动驾驶的汽车“**紧急打方向盘**”；
- **机制**：如果大模型在连续执行工具途中开始偏离方向，用户输入转向消息后，该消息被赋予最高优先级；内核在执行完当前单步工具后，立即将转向消息插入最新上下文，打断原计划，迫使模型调整方向。

### 2. 跟踪消息（`queue_follow_up_message`）
- **比喻**：给管家留下“**稍后待办清单**”；
- **机制**：排队在当前大任务彻底完成（大模型给出最终答复）之后，自动作为下一轮用户指令触发新一轮思考，无需用户守在屏幕前等待。

---

## 四、 本层设计要点速查

- **承上启下**：`CodingSession` 把纯内存的 `AgentHarness` 打包在物理会话环境中，提供持久化保障；
- **状态不丢失**：即使频繁切换模型、开关思考级别，底层树状节点均完整录入变更事件（`ModelChangeEntry`, `ThinkingLevelChangeEntry`）；
- **向外驱动**：会话对外暴露 `session.prompt()`，驱动：[[tau-agent-loop|01 调度内核与事件循环]]。
