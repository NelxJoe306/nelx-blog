---
id: tau-agent-network
type: notes
title: 'Tau Agent · 03 SSE 流式协议与独立通道'
slug: tau-agent-network
summary: '读 tau_ai 的流式接口：为什么用 SSE、通道如何划分，以及流式输出怎样避免撕裂。'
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


> **源码归属**：`tau_ai/openai_compatible.py`、`tau_ai/stream.py`  
> **前置导航**：[[tau-agent-architecture|架构全景与目录导航]]

---

## 一、 为什么大模型通信必须使用 SSE（Server-Sent Events）？

在大模型出现前，网络通信有普通 HTTP 与 WebSocket。但在 LLM 时代，为什么所有主流厂商（OpenAI、Anthropic、DeepSeek）全都统一步调采用了 **SSE（`text/event-stream`）**？

| 通信协议 | 在大模型场景下的硬伤 | 结论 |
| :--- | :--- | :--- |
| **传统 HTTP（Request-Response）** | 大模型生成长内容需 10 秒，用户必须死等 10 秒才能看到文字（首字延迟 TTFT 极高，体验极差）。 | ❌ 淘汰 |
| **WebSocket** | 协议繁重，全双工二进制帧，且**很难穿透很多企业的 HTTP 反向代理、网关和防火墙**。大模型只是单向往外吐字，无需频繁双向对传。 | ❌ 过于繁琐 |
| **SSE (Server-Sent Events)** | **专为单向流式推送而生**。基于标准 HTTP 长连接，生成一个字就立即推送一行纯文本，天然穿透所有防火墙和负载均衡，极其轻量。 |  **行业绝对标准** |

在网络底层，大模型向 Tau 推送的数据本质上是带有 `data:` 前缀的多行纯文本：
```http
data: {"choices":[{"delta":{"content":"我"}}]}

data: {"choices":[{"delta":{"content":"正在检查"}}]}

data: [DONE]
```

---

## 二、 零缓冲流式管道设计（Zero-Buffering Streaming）

Tau 的 SSE 消费链路追求极致的低延迟和零内存积压：

```text
TCP Socket  -->  httpx.aiter_lines()  -->  _parse_sse_line()  -->  parser.feed()  -->  canonicalize
```

### 1. 逐行拉取，绝不缓冲（`aiter_lines`）
在 `tau_ai/openai_compatible.py` 第 325 行：
```python
async with client.stream("POST", request_url, json=payload, headers=headers) as response:
    async for line in response.aiter_lines():
        # 只要网卡收到一行数据，立即解析，绝不在内存中积攒几兆的大数组
        event = _parse_sse_line(line)
        if event is None:
            continue
        events, stop = parser.feed(event)
        for parser_event in events:
            yield parser_event
```

### 2. 协议剥壳与心跳过滤（`_parse_sse_line`）
遵循 W3C SSE 协议标准：
```python
def _parse_sse_line(line: str) -> str | None:
    line = line.strip()
    # 过滤空行，以及冒号开头的保活注释行（: keep-alive ping）
    if not line or not line.startswith("data:"):
        return None
    return line.removeprefix("data:").strip()
```

### 3. 终点判定与坏包防御
- 遇到 `data: [DONE]` 字符串时，解析器立即判定流式正常终结（`stop = True`）；
- 若遇网络丢包截断导致的坏 JSON，使用 `_loads_object` 安全捕获 `JSONDecodeError`，标记 `fatal = True` 退出，**绝不让未捕获的 JSON 报错导致 Python 进程崩溃**。

---

## 三、 多路复用“独立通道”（Independent Channels）设计

这是多模型适配中最考验工程内功的地方：

### 痛点：交替混乱的 Token 碎片
在 OpenAI 兼容格式中，大模型可能在同一个连接里交叉推送不同性质的数据：
- 分块 1：`delta.content = "让我来执行"`（自然语言正文通道）
- 分块 2：`delta.tool_calls[0] = {"name": "read"}`（工具 0 通道）
- 分块 3：`delta.tool_calls[1] = {"name": "edit"}`（工具 1 并发通道）
- 分块 4：`delta.content = "稍等片刻..."`（又切回正文通道）

> [!WARNING] **经典灾难写法**
> 很多初学者只要看到分块 2 来了工具调用，就主观认定“自然语言正文已经说完了”，立刻关闭正文块。结果分块 4 再次到来时，整个消息结构被当场撕裂，导致大模型的话被腰斩丢失。

### Tau 的解决方案：多路复用累加器（Multiplexing Accumulators）
在 `_ChatStreamParser` 内部，为每个通道开辟完全独立的接收缓冲区：

```python
self._content_parts: list[str] = []                # 正文缓冲通道
self._thinking_parts: list[str] = []               # 深度思考缓冲通道
self._tool_call_builders: dict[int, _ToolCallBuilder] = {} # 各工具参数独立拼接通道
```

- **“通道切换绝不代表块结束”**：正文通道和工具通道彼此并存，谁来数据就往谁的缓冲区追加；
- 只有当整个 HTTP 流收到 `[DONE]` 或连接正式结束时，各大通道才一起清点结算。

---

## 四、 规范化层与“波斯塔尔法则”（Postel's Law）

在 `tau_ai/stream.py` 中的 `canonicalize_provider_stream` 方法，贯彻了著名的稳健性原则：
> **“对自己严格，对别人宽容（Be conservative in what you send, be liberal in what you accept）。”**

### 1. 自动补办“出生证明”（未发 Start 的兜底）
- 现实中很多中转站或小模型 API 根本不发送规范的 `ResponseStartEvent`，开门见山直接吐字；
- Tau 绝不直接报错，而是在收到第一个字前，自动补发一条 `AssistantStartEvent`，**确保下游 UI 状态机的生命周期契约绝不破坏**。

### 2. 防半路断流卡死（`if not terminal:` 检查）
- 如果大模型话说了一半，机房断电或网线拔掉，连接突然 EOF 中断（既没发 `DONE` 也没发报错包）；
- 循环退出后检查发现 `terminal` 仍为 `False`，立即主动补发一条 `AssistantErrorEvent("Provider stream ended without a terminal event")`，**彻底防止前端界面无限期悬挂转圈**。

---

## 五、 本层设计要点速查

- **纯物理中继**：本层只负责将 HTTP 报文转换为 Python 事件，完全不包含业务决策；
- **上层接驳**：向下打通各大云端 LLM，向上把标准化事件喂给：[[tau-agent-loop|01 调度内核与事件循环]]。
