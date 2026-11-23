---
id: tau-agent-safeguards
type: notes
title: 'Tau Agent · 05 中断、重试与 Token 防爆'
slug: tau-agent-safeguards
summary: '横切阅读：中断、重试、token 截断和容错如何贯穿各层。'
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


> **源码归属**：全系统交叉贯穿（`openai_compatible.py`, `tools.py`, `stream.py`, `loop.py`）  
> **前置导航**：[[tau-agent-architecture|架构全景与目录导航]]

---

## 专题一：用户中断与随时取消机制（Cancellation）

大模型胡说八道或者跑了死循环命令时，用户在界面点击“停止”或按下 `Ctrl+C`，系统如何做到**及时停止**？

```mermaid
flowchart TD
    User["用户点击停止 / 触发取消"] --> Token["CancellationToken.is_cancelled() = True"]
    
    Token -.-> Net["网络层 (aiter_lines)<br>每读一行检测一次<br>立即跳出循环断开 HTTP 连接"]
    Token -.-> Sub["子进程 (tools.py::_wait_for_cancel)<br>0.05秒盯梢协程触发<br>立刻 _kill_process_tree 结束整个进程组"]
    Token -.-> Event["状态机收尾保证<br>哪怕瞬间断开，也必须发射<br>AssistantErrorEvent(reason='error')<br>保证前端气泡框正常关闭"]
```

- **全链路感知**：`CancellationToken` 从 `cli.py` 一路透传到 `httpx` 网络层和 `bash` 工具层；
- **双协程赛跑**：在跑长耗时命令时，后台启动 `_wait_for_cancel` 协程与实际命令通过 `asyncio.wait(return_when=FIRST_COMPLETED)` 赛跑，取消信号一旦触发，立即结束进程树。

---

## 二、 网络故障自愈与幂等性重试防护（Retry & Idempotency）

在 `tau_ai/openai_compatible.py` 的 `_stream` 循环中，集成了可用于实际项目的的网络韧性设计：

### 1. 指数退避重试（Exponential Backoff）
- **触发条件**：仅针对“瞬态故障”（`429 Too Many Requests` 限流、`500/502/503/504` 服务端临时宕机）；
- **延迟计算**：`delay = retry_delay_seconds(...)`，随重试次数呈指数递增（1s, 2s, 4s...）并附加 Jitter 随机抖动，防止向瘫痪的服务器发动雪崩式洪峰冲击；
- **状态感知**：重试前发射 `ProviderRetryEvent`，让前端能够展示：“触发限流，2 秒后重试 (1/3)”。

### 2. 值得注意的“幂等性防御”（防重复扣款与副作用）
```python
except httpx.HTTPError as exc:
    # 核心精髓：只有在【模型还没有开始吐出实质内容】时，才允许静默重试！
    if not parser.emitted_content and self._should_retry(attempt):
        continue
    # 一旦大模型已经输出了内容，坚决不重试！直接报错！
    yield ProviderErrorEvent(...)
```
- **为什么？** 如果大模型已经输出了 500 个字、甚至中途已经调用了工具执行了写文件或扣款操作，这时候网线断了，**如果静默从头重试一次，大模型会重新生成并第二次执行工具，造成重复扣款或数据污染！**
- 只要 `emitted_content == True`，宁可报错让用户看到，也坚决不搞有副作用的重试。

---

## 三、 Token 成本风暴与上下文防爆防御

### 1. 输出双重硬截断（2000 行 / 50KB）
- **读文件（`truncate_head`）**：防止读超大日志打爆 Token。截取头部，末尾追加自然语言翻页提示：
  `[Showing lines 1-2000 of 8000. Use offset=2001 to continue.]`，指导模型用分页参数；
- **跑命令（`truncate_tail`）**：报错通常在最后面，故截取尾部；同时将完整几兆的输出存入本地临时日志文件（`tau-bash-*.log`），把路径告知模型，引导模型用 `grep` 去搜日志。

### 2. 极端单行代码防御（`first_line_exceeds_limit`）
面对压缩打包后的单行巨型 JS/JSON（几十万字符挤在第 1 行）：
系统检测到第 1 行直接超标，**立刻拒绝读取**，并指导大模型改用命令行 `sed -n '1p' file | head -c 50000` 分段查看。

### 3. 多模态纯文本模型优雅降级
如果当前模型不支持视觉（如纯文本模型）：
模型尝试用 `read` 去读 PNG 图片时，系统在文件头嗅探出图片后静默拦截，优雅降级为文字占位符：`[Image omitted: current model does not support image input]`，**防止向不支持图片的 API 发送 Base64 导致 400 Bad Request 崩溃**。

### 4. 服务端 KV Cache 粘性注入（Prompt Caching）
在 HTTP 请求头中动态注入会话粘性 ID（`session_id` 或 `x-session-id`），引导反向代理将该会话路由到上一轮服务过的同一台物理 GPU 机器上，**最大化命中显存中的前序上下文缓存，推理速度翻倍且省钱 50% 以上**。

---

## 四、 工具调用失败时的“自我纠错闭环”（Self-Correction）

大模型容易传错参数（比如把路径传成数字、漏掉必填项）。

- **普通框架的做法**：直接在控制台抛出 Python 的 `KeyError`/`TypeError` 崩溃堆栈，大模型看到后一脸茫然，陷入自言自语死循环。
- **Tau 的做法**：
  在各参数提取函数（`_str_arg`, `_path_arg`）中，拦截类型错误，抛出语义清晰的自然语言：
  `ToolInputError: path must be a string`
  内核捕获该异常后，原样封装进 `ToolResultMessage` 喂回给大模型。大模型一眼看懂自己的错误，下一秒立即改正参数重新发起调用，**实现了真正的自主容错闭环**。

---

## 五、 扩展机制与生态对接（MCP / Plugins / Providers）

### 1. 显式组装流（拒绝隐式全局注册）
在 `tau_coding/session.py` 中：
```python
base_tools = create_coding_tools(...) # 基础 4 工具
tools = extension_runtime.compose_tools(base_tools) # 合并外部扩展与 MCP 工具
```
通过列表字面量 `[*base_tools, *mcp_tools]` 显式组装，支持动态挂载符合 Model Context Protocol（MCP）标准的外部工具。

### 2. 动态双协议无缝热切换
自动识别模型名字（`_use_responses_api`）：
- 普通模型走传统的 `/chat/completions`；
- 支持深度思考且带工具的新推理模型（Codex, GPT-5 系列）自动静默路由到 `/v1/responses` 接口。

### 3. 动态凭据刷新（`credential_resolver`）
支持在每次发送 HTTP 请求前，调用异步回调函数动态换取最新未过期的 OAuth 令牌（有效解决 GitHub Copilot、Azure AD 30 分钟即失效的临时 Token 问题）。
