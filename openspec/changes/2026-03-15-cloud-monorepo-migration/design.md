# Cloud Monorepo Migration �?Design

## Context

vibe-design 是一个开源的 MCP Server，通过 WebSocket Relay �?AI 工具操控 Figma 设计。当前架构需要用户在本地分别启动 MCP Server（stdio transport）和 Relay Server，再安装 Figma Plugin，步骤复杂�?

现有代码:
- `src/server/` �?MCP Server，stdio transport + WsTransport 客户端连�?Relay
- `src/relay/` �?WebSocket Relay Server，channel-based 消息路由
- `src/plugin/` �?Figma Plugin（ui.html WS 连接 + code.ts Figma API 执行�?
- `src/shared/` �?共享协议、类型、错误码、常�?

**本次变更**: �?MCP Server �?Relay 合并�?NestJS 云端服务，项目重组为 Turborepo monorepo，引入无注册连接码机制�?

## Goals / Non-Goals

**Goals:**
- �?MCP Server + Relay 合并为单一 NestJS 服务，使�?Streamable HTTP transport
- 项目结构迁移�?Turborepo monorepo，共享代码独立包�?
- 实现 UUID 连接码（token）机制，无需注册即可使用
- Plugin UI 新增 MCP 配置展示和一键复制功�?
- 提供 Docker �?Railway 部署配置
- 保留本地模式向后兼容

**Non-Goals:**
- 用户注册/登录/OAuth 账户体系（V1 不需要）
- 数据持久化（Redis/数据库，V1 用内�?Map�?
- 多区域部署和全球�?
- Figma Plugin 发布�?Community（后续单独处理）
- 端到端加密（TLS 由平�?反向代理提供�?
- Rate limiting / 限流（V2 再加�?

## Decisions

### Decision 1: Turborepo Monorepo 组织

**Choice**: 使用 Turborepo 管理 monorepo�? �?workspace 包�?

```
packages/
├── shared/     @vibe-design/shared     (协议、类型、常�?
├── cloud/      @vibe-design/cloud      (NestJS 云端服务)
├── local/      @vibe-design/local      (本地 stdio MCP Server)
├── relay/      @vibe-design/relay      (独立 Relay Server)
└── plugin/     @vibe-design/plugin     (Figma Plugin)
```

**Rationale**:
- `shared` 独立包化，所有其他包通过 workspace 依赖引用，避免路径别名和相对路径混乱
- `cloud` �?`local` 分离：两者的 transport 机制完全不同（Streamable HTTP vs stdio），合在一起会增加不必要的复杂�?
- 保留 `relay` 独立包：本地开发时仍可单独启动，且 `cloud` 可以直接复用其核心逻辑
- Turborepo 提供增量构建缓存和任务编排，�?npm workspaces 裸跑高效

**Alternatives considered**:
- Nx: 功能更强但学习曲线陡，对小团队过�?
- npm workspaces only: 缺少构建缓存和任务图能力
- 独立仓库: 共享代码同步成本�?

### Decision 2: NestJS 框架 + 合并部署

**Choice**: MCP Server �?Relay 合并为一�?NestJS 应用，单进程单端口�?

```
NestJS App (:3000)
├── McpModule        �?POST/GET/DELETE /mcp/:token  (Streamable HTTP)
├── RelayModule      �?WS /ws/:token               (WebSocket Gateway)
├── TokenModule      �?POST /api/token              (连接码管�?
├── BridgeModule     �?MCP �?Relay 内存桥接
└── HealthModule     �?GET /health
```

**Rationale**:
- 合并�?MCP �?Relay 通信�?WebSocket 跳转变为进程内函数调用，零网络延�?
- 单端口简化部署（Railway/Docker 只需暴露一个端口）
- NestJS 的模块化设计�?MCP �?Relay 逻辑仍然解耦，易于维护
- NestJS �?`@WebSocketGateway` 原生支持 `ws` 库，与现�?Plugin 连接兼容

**Alternatives considered**:
- Express + 手动组合: 可行但缺�?DI/模块化，后续扩展困难
- Fastify: 性能更好�?WebSocket 集成不如 NestJS 原生
- 保持分离部署: 运维复杂度高，多进程协调困难

### Decision 3: Streamable HTTP Transport for MCP

**Choice**: 使用 MCP SDK �?`StreamableHTTPServerTransport`，通过 NestJS Controller 暴露�?

```
AI Tool ────── HTTP ──────�?NestJS McpController
                             �?
                             ├─ POST /mcp/:token   �?处理 MCP 请求
                             ├─ GET  /mcp/:token   �?SSE 事件�?
                             └─ DELETE /mcp/:token �?关闭会话
```

**Rationale**:
- Streamable HTTP �?MCP 2025 新规范，支持 Claude Desktop、Cursor 等主流客户端
- �?SSE transport 更简洁（单一 endpoint 同时支持请求和通知�?
- 天然适合 HTTP 基础设施（负载均衡、CDN、CORS�?
- MCP SDK 已内�?`StreamableHTTPServerTransport`，集成成本低

**Implementation detail**:
- 每个 token 对应一个独立的 `McpServer` 实例�?`StreamableHTTPServerTransport`
- McpController 拦截 HTTP 请求，根�?URL 中的 `:token` 路由到对应实�?
- Session 管理�?`StreamableHTTPServerTransport` 内部处理（基�?`Mcp-Session-Id` header�?

### Decision 4: UUID Token 连接码机�?

**Choice**: 无注册制，Plugin 自动生成 `fp_` + 12 �?nanoid 作为连接码�?

```
生成: POST /api/token �?{ token: "fp_a3x9k2m8z7p4" }

Plugin 连接:  wss://host/ws/fp_a3x9k2m8z7p4
AI 工具配置:  https://host/mcp/fp_a3x9k2m8z7p4

         �?同一�?token，两端各用各的协�?
```

**Rationale**:
- 极简 UX：Plugin 打开即用，无需注册/登录
- 安全性足够：12 �?nanoid（~62^12 �?3.2×10^21 种组合），暴力猜测不可行
- `fp_` 前缀方便人类识别和日志过�?
- Token 既是 channel ID 也是认证凭据，一码两�?

**Storage**: V1 使用内存 Map，服务重启后 token 失效，用户重新在 Plugin 生成即可。这对于当前阶段完全可接受�?

**Alternatives considered**:
- JWT token: 过度设计，无状�?token 对这个场景没有额外价�?
- OAuth / Figma 登录: 增加巨大复杂度，用户体验变差
- 用户自定�?channel ID: 安全风险，容易猜�?碰撞

### Decision 5: BridgeService 内部通信

**Choice**: BridgeService 替代原有�?WsTransport，通过进程内调用实�?MCP �?Plugin 通信�?

```
之前（两�?WebSocket�?
  McpServer ──ws──�?Relay ──ws──�?Plugin

之后（直接内存调用）:
  McpService ──调用──�?BridgeService ──查找──�?RelayGateway ──ws──�?Plugin
```

**Rationale**:
- 消除一�?WebSocket 延迟（原�?~2ms，现�?~0ms�?
- BridgeService 复用 WsTransport 的请�?响应关联逻辑（pending Map、timeout、chunk 重组�?
- 通过 NestJS DI 注入 RelayGateway/ChannelService，直接访�?WebSocket 连接

```typescript
// 概念设计
@Injectable()
class BridgeService {
  constructor(
    private channelService: ChannelService,  // 管理 channel 中的 WS 连接
  ) {}

  async sendCommand(token: string, command: CommandType, params: object): Promise<unknown> {
    const pluginWs = this.channelService.getPluginByToken(token);
    if (!pluginWs) throw new Error('No Figma plugin connected for this token');

    const requestId = nanoid();
    return new Promise((resolve, reject) => {
      this.pendingRequests.set(requestId, { resolve, reject, timer: ... });
      pluginWs.send(JSON.stringify(createCommand(token, command, params, requestId)));
    });
  }

  // �?RelayGateway 调用，当 Plugin 返回响应�?
  handlePluginResponse(message: ResponseMessage | ChunkMessage): void {
    // 复用 WsTransport �?handleResponse/handleChunk 逻辑
  }
}
```

### Decision 6: Plugin UI 改进方案

**Choice**: Plugin UI 新增连接码展示区�?MCP 配置一键复制�?

```
┌─────────────────────────────────────────────�?
�? Design Pilot                    Connected  �?
├─────────────────────────────────────────────�?
�? Editor: figma · File: My Design            �?
�?                                            �?
�? ── 你的连接�?────────────────────────────  �?
�?  fp_a3x9k2m8z7p4            [🔄 重新生成]  �?
�?                                            �?
�? ── AI 工具配置 ───────────────────────────  �?
�? Claude Desktop / Cline:                    �?
�? ┌────────────────────────────────────────�?�?
�? �?{                                      �?�?
�? �?  "mcpServers": {                      �?�?
�? �?    "vibe-design": {                   �?�?
�? �?      "url": "https://fp.example.com/  �?�?
�? �?             mcp/fp_a3x9k2m8z7p4"      �?�?
�? �?    }                                  �?�?
�? �?  }                                    �?�?
�? �?}                                      �?�?
�? └────────────────────────────────────────�?�?
�? [📋 复制配置]                               �?
�?                                            �?
�? ── 高级 ─────────────────────────────────  �?
�? Relay URL: [wss://fp.example.com/ws   ▾]  �?
�? [📋 Clear Log]                              �?
�? [日志区域...]                               �?
└─────────────────────────────────────────────�?
```

**流程**:
1. Plugin 启动 �?�?`POST /api/token` 请求�?token
2. 拿到 token �?�?自动连接 `wss://host/ws/{token}`
3. UI 展示 token 和对应的 MCP 配置 JSON
4. 用户�?复制配置" �?粘贴�?AI 工具配置文件 �?完成

### Decision 7: 保留本地模式

**Choice**: 本地 stdio MCP Server 和独�?Relay 完整保留�?`packages/local/` �?`packages/relay/`�?

**Rationale**:
- 向后兼容，已有用户不受影�?
- 本地模式适合网络受限或对隐私敏感的场�?
- 开发调试时本地模式更方�?

## Architecture: NestJS Module 关系

```
AppModule
  �?
  ├── HealthModule
  �?    └── HealthController        GET /health
  �?
  ├── TokenModule
  �?    ├── TokenService            nanoid 生成, 内存 Map 存储
  �?    └── TokenController         POST /api/token �?生成 token
  �?                                GET /api/token/:token �?查询 token 状�?
  �?
  ├── McpModule
  �?    ├── McpController           POST/GET/DELETE /mcp/:token
  �?    ├── McpService              per-token McpServer 实例�?
  �?    �?                          懒创�? 首次请求时实例化
  �?    �?                          注册 14 �?Figma tools
  �?    �?                          tool handler 通过 BridgeService 发命�?
  �?    └── imports: [TokenModule, BridgeModule]
  �?
  ├── RelayModule
  �?    ├── RelayGateway            @WebSocketGateway({ path: '/ws' })
  �?    �?                          handleConnection: token 验证 + channel join
  �?    �?                          handleMessage: Plugin 响应 �?BridgeService
  �?    ├── ChannelService          复用 channel.ts 核心逻辑
  �?    └── imports: [TokenModule]
  �?
  └── BridgeModule
        ├── BridgeService           sendCommand(token, cmd, params) �?Plugin WS
        �?                          handlePluginResponse(msg) �?resolve pending
        �?                          pending Map + timeout + chunk 重组
        └── imports: [RelayModule]
```

## Data Flow

```
                         Cloud Service (NestJS, port 3000)
                    ┌──────────────────────────────────────────────�?
                    �?                                             �?
   AI Tool          �? McpController                               �?
  (Claude/Cursor)   �?   POST /mcp/fp_xxx �?StreamableHTTPTransport�?
       �? HTTP      �?   �?                                        �?
       └───────────►│  McpService                                  �?
                    �?   McpServer 实例 �?tool handler              �?
                    �?   �?                                        �?
                    �? BridgeService                               �?
                    �?   token→channel 查找 �?Plugin WS 发�?       �?
                    �?   pending Map 等待响应                       �?
                    �?   �?                                        �?
                    �? RelayGateway                                �?
   Figma Plugin     �?   WSS /ws/fp_xxx                            �?
       �? WSS       �?   收到 Plugin 消息 �?BridgeService 回调      �?
       └───────────►│                                              �?
                    └──────────────────────────────────────────────�?
```

## Risks / Trade-offs

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Streamable HTTP 客户端支持度不够 | Medium | High | 同时保留 SSE fallback endpoint；主�?AI 工具已支�?|
| WebSocket 长连接在云平台断开 | Medium | Medium | Railway 无超时限制；心跳 15s；Plugin 自动重连 |
| 内存 Map token 存储在服务重启后丢失 | High | Low | 可接受——Plugin 重新生成即可；V2 �?Redis |
| NestJS 引入较大依赖体积 | Low | Low | Docker 镜像优化（multi-stage build）；运行时性能不受影响 |
| 云端服务单点故障 | Medium | High | Railway 自动重启；健康检查；后续加冗�?|
| Monorepo 迁移期间构建链路断裂 | Medium | Medium | 分步迁移：先 monorepo 结构，再添加 cloud �?|
| Plugin 连接远程 WS 延迟增加�?0-200ms�?| High | Low | �?AI 场景延迟敏感度低（AI 思考时�?>> 网络延迟）|
| CORS 问题（Plugin iframe �?云端 API�?| Medium | Medium | NestJS CORS 模块配置；WebSocket �?CORS 限制 |

## Migration Plan

�?3 个阶段推进，每个阶段可独立验证：

### Phase 1: Monorepo 重组
1. 初始�?Turborepo + workspace 配置
2. 将现有代码迁移到 `packages/` 目录�?
3. 验证所有包可独立构建，本地模式不受影响

### Phase 2: NestJS 云端服务
1. 创建 `packages/cloud/` NestJS 项目骨架
2. 实现 TokenModule �?RelayModule �?BridgeModule �?McpModule
3. 本地启动 NestJS，Plugin 连接本地 `ws://localhost:3000/ws/:token` 验证

### Phase 3: Plugin UI + 部署
1. 改进 Plugin UI（连接码 + MCP 配置复制�?
2. 创建 Dockerfile + railway.json
3. 部署�?Railway 端到端验�?

## Open Questions

1. **Token 过期策略**: V1 不过期，后续是否需�?TTL？（�?7 天未使用则回收）
2. **最大同时在�?token �?*: 单实例能撑多少？需要压测确认内存占用�?
3. **云端服务域名**: 需要选择并配置自定义域名（如 `fp.example.com`�?
4. **Plugin manifest networkAccess**: 发布�?Figma Community 时，`allowedDomains` 需要写死云端域�?
