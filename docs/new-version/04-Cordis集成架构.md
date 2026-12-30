# 集成 Cordis 的可落地架构

| 项 | 值 |
| --- | --- |
| 来源 | DeepSeek 分享对话 · 第二轮回答 · 第三部分（集成 Cordis 的可落地架构） |
| 整理日期 | 2026-12-30 |
| 说明 | 原文整理。原文引用标记 `[reference:N]` 无法从分享数据还原为可访问 URL，已去除；术语与格式按本仓文档习惯统一 |

---

## 3.1 架构总览

架构按「Cordis 内核 → 垂类能力插件层 → 治理插件层 → 外部服务边界」四层组织。**内核不承载业务逻辑**；垂类能力以插件注册到 Cordis 服务槽位；治理逻辑同样以插件形式存在，但被配置为**不可被业务 bundle 覆盖**的核心集合。

```mermaid
flowchart TB
    subgraph L1["L1 · Cordis 内核（vendored，不可变）"]
        CTX["Context 树<br/>Service 注册 / Fiber 生命周期 / Effect"]
        LOADER["Loader<br/>Profile → Bundle → patch 叠加"]
    end

    subgraph L2["L2 · 垂类能力插件（可组合、可替换）"]
        LOOP["Agent Loop 插件<br/>ctx.agents.setFactory()"]
        TOOLS["工具注册插件<br/>ctx.tools.register()"]
        SKILL["Skill 加载插件<br/>版本化内容包"]
        SUB["SubAgent 插件<br/>SubAgent-as-Tool"]
        MEM["记忆适配插件<br/>pre-step 召回 + compaction 提取"]
    end

    subgraph L3["L3 · 治理插件（core，不被业务 bundle 覆盖）"]
        TERM["终止验证器<br/>Loop 停止条件检查"]
        PERM["权限/审批<br/>工具执行前拦截"]
        COMPACT["上下文压缩<br/>四区模型 + 保护项"]
        AUDIT["审计/可观测<br/>事件 → append-only 日志"]
    end

    subgraph L4["L4 · 外部服务边界"]
        MEMENT["记忆 Server<br/>独立进程 / HTTP 契约"]
        AUDITST["审计存储<br/>append-only"]
        SANDBOX["沙箱服务<br/>shell / code / fs / web"]
        LLM["LLM 适配器<br/>ctx.llm"]
    end

    LOADER --> CTX
    CTX --> LOOP
    CTX --> TOOLS
    CTX --> SKILL
    CTX --> SUB
    CTX --> MEM

    LOOP --> TERM
    LOOP --> COMPACT
    LOOP --> AUDIT
    TOOLS --> PERM
    PERM --> AUDIT

    MEM --> MEMENT
    AUDIT --> AUDITST
    TOOLS --> SANDBOX
    LOOP --> LLM

    COMPACT -.->|"compaction_starting<br/>compaction_complete"| MEM
    TERM -.->|"验证信号"| LOOP
    PERM -.->|"批准/拒绝"| TOOLS
```

## 3.2 Cordis 集成要点

### Profile 与 Bundle 的组织

垂类应用以 bundle 形式交付，每个 bundle 声明自身依赖的插件和服务：

```yaml
# 垂类 bundle 的 cordis.patch.yml 示例
- insert:
    - id: vertical-loop
      name: '@vertical/harness-loop'        # 替换默认 Loop
    - id: vertical-tools
      name: '@vertical/tools-package'        # 领域工具集
    - id: vertical-memory
      name: '@vertical/memory-adapter'       # 记忆适配层
      config:
        serverUrl: ${MEMORY_SERVER_URL}
    - id: vertical-audit
      name: '@vertical/audit-sink'
```

部署方通过 `cordis.patch.yml` 按 id 覆盖配置（后写覆盖先写），不修改 bundle 源码。这保证了垂类定制的可审计性和可回滚性。

### Agent Loop 的替换机制

默认 Loop（`@deepseek-ai/dsh-agent-loop`）通过 `ctx.agents.setFactory()` 注册。垂类 Loop 插件以同样方式注册自定义 factory，在标准循环中插入：

- `agent/pre-step` 钩子：工具暴露裁剪、记忆召回；
- 每轮结束后的**终止验证调用**；
- 工具执行前的**权限拦截**（通过 `tools` 服务的受保护执行管道）。

### 记忆插件的两进程边界

记忆适配插件运行在 Harness 进程内，负责：

- 注册 `ctx.memory` 服务，暴露检索和写入方法；
- 在 `agent/pre-step` 中调用外部记忆 Server 的召回接口；
- 在 `compaction_starting` 时提取事实、`compaction_complete` 时注入恢复上下文；
- 以 `defineTool` 注册少量高频记忆工具（如 `memory_search`、`memory_remember`），低频操作走命令或通用调用路径，避免工具表被淹没。

外部记忆 Server 独立部署，插件不嵌入其运行时，只依赖公开 HTTP 契约。这使记忆引擎可以独立演进，也便于在 Server 故障时降级放行。

### 治理插件的不可覆盖性

Cordis 的「一切皆插件」带来灵活性，但垂类场景需要**治理不随业务插件替换而失效**。实现方式：

- 治理插件（终止验证、权限、压缩、审计）作为**核心 bundle** 在 Profile 中先于业务 bundle 加载；
- 配置装配规则约定：业务 bundle 不得覆盖治理插件所依赖的服务键（如 `tools` 的受保护执行管道、`agents` 的 factory 注册点）；
- 通过 `cordis_inspect` 类的运行时巡检能力，在启动时校验治理插件处于激活状态，校验失败则拒绝启动。

## 3.3 关键运行时数据流

以一次垂类任务执行为例，各层的协作顺序：

1. **Profile 加载**：Cordis Loader 按顺序应用治理 bundle → 垂类能力 bundle，服务注册表就绪。
2. **`agent/pre-step`**：记忆适配插件调用外部 Server 召回相关上下文，治理插件裁剪工具暴露范围，压缩插件检查 Token 预算。
3. **模型调用**：Loop 通过 `ctx.llm` 调用模型，工具 Schema 仅包含当前可见集合。
4. **工具调用**：`ctx.tools.execute()` 进入受保护执行管道，权限插件拦截并判定；通过后交由沙箱或外部服务执行。
5. **`tools/result` 事件**：审计插件记录调用和结果，记忆插件可观察特定工具输出以提取事实。
6. **终止检查**：每轮结束后，终止验证器调用外部验证逻辑；若满足停止条件，Loop 迁移到 `COMPLETED`，否则继续。
7. **压缩触发**：Token 预算触发 `compaction_starting`，记忆插件提取事实；压缩完成后 `compaction_complete`，恢复上下文注入后续轮次。

这条数据流的核心特征是：**治理动作发生在能力动作之前或并行，而不是事后补救**。终止验证在模型「认为完成」之后独立判定，权限拦截在工具执行之前生效，受保护内容的压缩豁免在压缩发生之前已由注册表决定。

---

**落地建议**：如果从零起步，优先实现 **终止验证器 + 权限拦截 + 四区压缩 + 审计 sink** 这四个治理插件，再逐步接入垂类工具和记忆服务。Cordis 的插件组合能力使得每一步都可以独立交付和验证，不需要等到全部模块就绪才产生可运行的系统。
