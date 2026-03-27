# Skills System — Tasks

## Phase 1: SkillRegistry + MCP 工具

### 1. packages/mcp-server 新增 Skills 模块

- [x] 1.1 新增 `src/skills/types.ts`：定义 `Skill`、`SkillSummary`、`ActivatedSkill`、`ContextType` 接口
- [x] 1.2 新增 `src/skills/skill-registry.ts`：实现 `SkillRegistry` 类——`loadFromDirectory(dirPath)` 读取 .md 文件并解析 YAML frontmatter + Markdown body；`list()` 返回 SkillSummary 列表；`get(id)` 按 ID 查找；`getAlwaysOnSkills()` 返回 alwaysOn=true 的 Skills；`activate(id, sender?)` 返回 Skill 指令 + 通过 CommandSender 预加载 context 声明的设计系统数据（components → GET_LOCAL_COMPONENTS、variables → GET_VARIABLES、styles → GET_LOCAL_STYLES）
- [x] 1.3 安装依赖：`yaml` 或 `gray-matter`（frontmatter 解析）到 packages/mcp-server（改为内置轻量解析器，无需额外依赖）
- [x] 1.4 新增 `src/skills/index.ts`：导出模块
- [x] 1.5 在 `src/index.ts` 中导出 skills 模块（SkillRegistry, types）

### 2. packages/mcp-server 新增 Skill MCP 工具

- [x] 2.1 新增 `src/tools/skill-tools.ts`：定义 `list_skills` 工具——无参数，调用 SkillRegistry.list()，返回 skills 列表
- [x] 2.2 在 `skill-tools.ts` 中定义 `activate_skill` 工具——参数 `{ id: string }`，调用 SkillRegistry.activate(id, sender)，返回 `{ instructions, designContext }`
- [x] 2.3 修改 `src/tools/index.ts`：导入 skillTools，合并到 allTools 导出
- [x] 2.4 修改 `src/create-server.ts`：`CreateServerOptions` 新增可选 `skillRegistry` 参数；创建 server 时如有 skillRegistry 则注入到 skill tools 闭包中
- [x] 2.5 `turbo build --filter=@vibe-design/mcp-server` 验证构建通过

### 3. packages/shared 扩展类型

- [x] 3.1 在 `src/types.ts` 的 CommandType 中新增 `LIST_SKILLS`、`ACTIVATE_SKILL`（如果 skill tools 走 CommandSender 路径）；或者确认 skill tools 直接在 server 端处理不经过插件（更合理——Skills 数据在 server 本地）（确认：skill tools 直接在 server 处理，不经过插件，无需新增 CommandType）
- [x] 3.2 `turbo build --filter=@vibe-design/shared` 验证构建通过

## Phase 2: 内置 Skill 文件

### 4. 编写 Core Skill

- [x] 4.1 新增 `apps/server/skills/core/base.md`：从 `agent-instructions.ts` 的 `AGENT_INSTRUCTIONS` 迁移核心内容——角色定义（精简版）、方法论（Observe→Plan→Execute→Verify）、核心 Rules（max 25 ops、verify after changes、prefer components、8px grid、use variables）、Available Skills 列表摘要模板
- [x] 4.2 确保 base.md frontmatter：`id: base, type: core, alwaysOn: true, context: []`

### 5. 编写 Task Skills

- [x] 5.1 新增 `apps/server/skills/task/generate-design.md`：使用组件创建新设计的工作流——了解设计系统 → 规划结构 → 逐层构建（用 type:ref 引用组件）→ 验证迭代；frontmatter context: [components, variables]
- [x] 5.2 新增 `apps/server/skills/task/audit-design-system.md`：审计设计一致性——收集基准（variables+styles+components）→ 扫描实际使用（search_all_unique_properties）→ 对比生成报告；frontmatter context: [components, variables, styles]
- [x] 5.3 新增 `apps/server/skills/task/sync-tokens.md`：同步设计令牌——解析用户提供的代码 tokens → 读取 Figma variables → 双向对比 → 用 set_variables 同步；frontmatter context: [variables]
- [x] 5.4 新增 `apps/server/skills/task/apply-design-system.md`：将现有设计连接到系统组件——分析当前设计结构 → 识别可替换为组件实例的节点 → 用 R() 替换 → 绑定变量；frontmatter context: [components, variables, styles]

## Phase 3: Server 端集成

### 6. AgentService 集成 SkillRegistry

- [x] 6.1 修改 `apps/server/src/agent/agent.service.ts`：构造函数中注入 SkillRegistry，在 `onModuleInit` 中调用 `registry.loadFromDirectory(path.join(process.cwd(), 'skills'))` 加载 Skill 文件
- [x] 6.2 在 `executeTurn()` 中解析用户消息：检测 `/command` 前缀（如 `/generate-design 帮我创建Dashboard`）→ 提取 skill id + 实际消息
- [x] 6.3 如果有显式 skill → 调用 `registry.activate(skillId, sender)` → 将 Skill 指令注入 System Prompt Layer 2

### 7. AgentLoop 重构 System Prompt 构建

- [x] 7.1 修改 `apps/server/src/agent/agent-loop.ts` 的 `buildInitialMessages()`：用 3 层组合替代 `AGENT_INSTRUCTIONS` 常量
- [x] 7.2 Layer 1：从 SkillRegistry.getAlwaysOnSkills() 获取 base skill 内容，拼接 list_skills 摘要（让 Agent 知道可用 Skills）
- [x] 7.3 Layer 2：如果 AgentContext 包含 activatedSkill → 注入 Skill 指令 + designContext
- [x] 7.4 Layer 3：保持现有的 editorState + memory 注入逻辑
- [x] 7.5 AgentContext 接口扩展：新增可选 `activatedSkill?: ActivatedSkill` 字段

### 8. ContextInjector 扩展

- [x] 8.1 修改 `apps/server/src/agent/context-injector.ts`：在 `buildContext()` 中增加设计系统摘要——调用 GET_LOCAL_COMPONENTS（仅计数）、GET_VARIABLES（仅计数/集合名）、GET_LOCAL_STYLES（仅计数），生成一行摘要文本
- [x] 8.2 摘要格式：`"Design system: 14 components, 3 variable collections (38 vars), 12 paint styles, 4 text styles"` — 注入 Base Skill 层
- [x] 8.3 错误容忍：任何一个查询失败不影响其他，降级为 "Design system: unknown"

### 9. MCP Service 集成

- [x] 9.1 修改 `apps/server/src/mcp/mcp.service.ts`：在 `getOrCreateServer()` 中将 SkillRegistry 传入 `createVibeDesignServer()`
- [x] 9.2 确保外部 MCP Agent 调用 `list_skills` 和 `activate_skill` 能正常工作

### 10. 删除旧文件 + 构建验证

- [x] 10.1 删除 `apps/server/src/agent/agent-instructions.ts`（内容已迁移到 skills/core/base.md）
- [x] 10.2 清理所有 import `AGENT_INSTRUCTIONS` 的引用
- [x] 10.3 `npm run build` 全量构建验证
- [x] 10.4 `npm run typecheck` 类型检查通过

## Phase 4: 验证与测试

### 11. 端到端验证

- [x] 11.1 启动 server + 连接 Figma 插件 → Chat 中发送 "/generate-design 帮我创建一个 Dashboard" → 验证 Agent 使用 generate-design Skill 的工作流
- [x] 11.2 Chat 中发送 "帮我检查设计一致性" → 验证 Agent 自行调用 activate_skill("audit-design-system")
- [x] 11.3 Chat 中发送 "改一下这个按钮颜色" → 验证 Agent 在 base 模式下直接执行（不激活 Skill）
- [x] 11.4 通过 MCP Client（Claude Desktop / Cursor）调用 list_skills → activate_skill → 验证返回内容正确
- [x] 11.5 验证设计系统上下文预加载：在有组件/变量的文件中激活 generate-design Skill → 检查返回的 designContext 包含正确的组件和变量信息
