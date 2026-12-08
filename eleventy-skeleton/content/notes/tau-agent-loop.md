---
id: tau-agent-loop
type: notes
title: 'Tau Agent · 01 调度内核与事件循环'
slug: tau-agent-loop
summary: '读 loop.py 与 harness.py：事件驱动的思考-行动循环，以及工具异常如何被留在循环之外。'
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


> **源码归属**：`tau_agent/loop.py`、`tau_agent/harness.py`  
> **前置导航**：[[tau-agent-architecture|架构全景与目录导航]]

---

## 一、 为什么叫 Loop？Agent 自主循环的本质

传统的单轮对话（Chatbot）是简单的 `User -> LLM -> Assistant` 一问一答。  
而 **Coding Agent 的本质是一个带有终止条件的“思考-行动-感知”死循环（While Loop）**：

```mermaid
flowchart TD
    Start([接收用户目标 / 新消息]) --> BuildMessages[1. 组装当前会话上下文 messages]
    BuildMessages --> AskLLM[2. 请求大模型推理 stream_response]
    AskLLM --> ParseReply[3. 接收并聚合 AssistantMessage]
    
    ParseReply --> HasTools{大模型是否要求调用工具?}
    HasTools -->|否: 给出纯文本答复| Finish([回合结束 stop_reason='stop'])
    
    HasTools -->|是: 包含一个或多个 ToolCall| DispatchTools[4. 查表分发并执行工具 execute]
    DispatchTools --> WrapResult[5. 构造 ToolResultMessage 塞入 messages]
    WrapResult -->|自主进入下一轮迭代| BuildMessages
```

大模型可能在一次任务中连续调用 10 次工具（读文件 $\rightarrow$ 搜符号 $\rightarrow$ 修改文件 $\rightarrow$ 运行测试 $\rightarrow$ 查看报错 $\rightarrow$ 二次修改），直到测试通过、给出最终答复。**这个不断驱动模型和工具交替转动的飞轮，就是 `run_agent_loop`。**

---

## 二、 纯事件驱动生成器设计（Event-Driven Generator）

在 `tau_agent/loop.py` 中，核心函数定义如下：

```python
async def run_agent_loop(
    config: AgentHarnessConfig,
    messages: list[AgentMessage],
    signal: CancellationToken | None = None,
) -> AsyncIterator[AgentEvent]:
```

### 为什么必须写成异步生成器（`AsyncIterator`）？
如果写成普通的 `async def run(...) -> AssistantMessage`，调用者必须等待整个任务（可能耗时数分钟）彻底结束才能拿到最终对象，期间界面完全卡死。

Tau 将每一次状态跃迁解构成细颗粒度的**领域事件（Domain Events）** 向外 `yield`：
- `AssistantStartEvent`：大模型开始思考；
- `TextDeltaEvent`：大模型吐出一个字符碎片（驱动打字机屏幕实时打印）；
- `ToolCallStartEvent`：大模型决定发起工具调用；
- `ToolExecutionStartEvent`：操作系统工具开始运行；
- `ToolExecutionEndEvent`：操作系统工具运行结束，带回执行输出；
- `AgentEndEvent`：本轮回合正式终结。

**架构收益**：内核与 UI 展示层彻底解耦。前端不管是字符终端（Textual TUI）、Web 网页、还是后台 CI/CD 流水线，只需一行 `async for event in loop:` 就能无缝呈现高响应性的交互界面。

---

## 三、 工具调用的受控派发与隔离边界

当大模型吐出 `ToolCall(id="call_1", name="read", arguments={...})` 时，调度内核如何执行它？

```python
async def _run_tool(
    tool: AgentTool,
    call: ToolCall,
    signal: CancellationToken | None,
) -> tuple[AgentToolResult, bool, list[AgentToolResult]]:
    updates: list[AgentToolResult] = []
    accepting = True

    def on_update(partial: AgentToolResult) -> None:
        if accepting:
            updates.append(partial.model_copy(deep=True))

    try:
        # 核心：调用具体工具的异步执行体
        result = await tool.execute(call.id, call.arguments, signal, on_update)
        return result, False, updates
    except asyncio.CancelledError:
        raise
    except Exception as exc:  # noqa: BLE001 - 工具是绝对的隔离边界！
        return _error_result(str(exc)), True, updates
    finally:
        accepting = False
```

### 这里的关键防御设计：
1. **工具是隔离边界（Isolation Boundary）**：
   工具内部无论抛出什么异常（文件找不到、目录不存在、权限不足、参数格式错误），**绝不允许异常向上穿透把整个 Agent 循环干翻**！
   内核使用宽泛捕获，将其包装为标准的错误结果文本（`_error_result`），作为 `ToolResultMessage` 重新喂回大模型，驱动大模型自我反省、自我修正。
2. **中间流式更新支持（`on_update` 回调）**：
   对于运行时间极长的工具（比如跑测试、或者大文件处理），工具可以通过 `on_update` 推送部分进度，内核实时向上广播给界面。

---

## 四、 本层设计要点速查

- **纯内存大脑**：`loop.py` 只管理内存中的 `messages` 列表和 `tool_by_name` 字典，完全不直接碰硬盘读写；
- **状态单向流转**：严守 `Start -> Delta -> End` 事件闭环，任何中途取消或报错均保证终态事件完备；
- **下一层接驳**：
  - 向上由会话管家驱动：[[tau-agent-session|02 会话树与 Compact 压缩机制]]
  - 向下由物理沙盒承接工具：[[tau-agent-tools|04 物理沙盒与防御体系]]
