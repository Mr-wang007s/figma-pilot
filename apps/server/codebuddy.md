# Server - Design Pilot Cloud Service

## 项目概述

**项目名称**: `@vibe-design/server`  
**版本**: 0.2.0  
**描述**: 基于 NestJS 的云服务,提供 HTTP SSE MCP 接口和 WebSocket 中继服务,支持多用户通过 Token 隔离同时使用

**核心功能**:
- 🔐 HMAC 签名的 Token 管理系统(双层存储)
- 🌐 MCP Server 多实例管理(每个 Token 独立 Server)
- 🔌 WebSocket 网关(Figma Plugin 实时连接)
- 🌉 命令桥接服务(MCP 工具调用 → Plugin 命令转发)
- 💓 健康检查端点

---

## 技术栈

### 核心框架
| 技术 | 版本 | 用途 |
|------|------|------|
| NestJS | 11.0.0 | Web 框架 |
| Node.js | 20+ | 运行时(ESM 模式) |
| TypeScript | 5.6.0 | 类型安全 |
| better-sqlite3 | 12.8.0 | SQLite 数据库(同步 API) |

### 关键依赖
| 依赖 | 版本 | 用途 |
|------|------|------|
| `@modelcontextprotocol/sdk` | ^1.27.1 | MCP 协议实现(Streamable HTTP + SSE) |
| `@nestjs/websockets` | ^11.0.0 | WebSocket 支持 |
| `ws` | ^8.18.0 | 底层 WebSocket 库 |
| `zod` | ^3.25.0 | 数据验证 |
| `nanoid` | ^5.0.0 | ID 生成 |

### 内部依赖
- `@vibe-design/shared` - 通信协议、类型定义、常量
- `@vibe-design/mcp-server` - MCP Server 工厂和工具定义

---

## 系统架构

```
┌────────────────────────────────────────────────────┐
│              NestJS Application                     │
├────────────────────────────────────────────────────┤
│                                                     │
│  ┌──────────────┐  ┌──────────────┐               │
│  │ TokenModule  │  │ HealthModule │               │
│  │ (独立)       │  │ (独立)       │               │
│  └──────────────┘  └──────────────┘               │
│          ↓                                          │
│  ┌──────────────────────────────────────────┐     │
│  │         RelayModule                      │     │
│  │  (WebSocket 连接管理 + Channel 映射)    │     │
│  └──────────────────────────────────────────┘     │
│          ↓                                          │
│  ┌──────────────────────────────────────────┐     │
│  │        BridgeModule                      │     │
│  │  (MCP ↔ Plugin 命令桥接 + 异步请求管理) │     │
│  └──────────────────────────────────────────┘     │
│          ↓                                          │
│  ┌──────────────────────────────────────────┐     │
│  │         McpModule                        │     │
│  │  (MCP Server 实例管理 + Transport 生命周期)│   │
│  └──────────────────────────────────────────┘     │
│                                                     │
└────────────────────────────────────────────────────┘
         ↕ HTTP/WebSocket
┌────────────────────────────────────────────────────┐
│         Figma Plugin / AI Client                   │
└────────────────────────────────────────────────────┘
```

---

## 目录结构

```
apps/server/
├── src/                          # 源代码
│   ├── main.ts                   # NestJS 启动入口 + CORS + WS 配置
│   ├── app.module.ts             # 根模块(组装所有子模块)
│   ├── bridge/                   # 桥接模块
│   │   ├── bridge.module.ts
│   │   └── bridge.service.ts     # MCP ↔ Plugin 命令转发 + 请求管理
│   ├── health/                   # 健康检查模块
│   │   ├── health.module.ts
│   │   └── health.controller.ts  # GET /health 端点
│   ├── mcp/                      # MCP Server 管理模块
│   │   ├── mcp.module.ts
│   │   ├── mcp.controller.ts     # POST/GET/DELETE /mcp/:token
│   │   └── mcp.service.ts        # MCP Server 实例生命周期管理
│   ├── relay/                    # WebSocket 中继模块
│   │   ├── relay.module.ts
│   │   ├── relay.gateway.ts      # WS 连接管理 + 心跳检测
│   │   ├── channel.service.ts    # Token-Plugin 映射
│   │   └── ws-setup.ts           # HTTP 升级处理
│   └── token/                    # Token 管理模块
│       ├── token.module.ts
│       ├── token.controller.ts   # POST/GET/DELETE /api/token/:token
│       ├── token.service.ts      # Token 生命周期管理(内存 + SQLite)
│       ├── token.store.ts        # SQLite 持久化层
│       └── token-codec.ts        # HMAC-SHA256 编解码
├── data/                         # SQLite 数据库目录
│   └── tokens.db                 # Token 持久化存储
├── dist/                         # 编译输出
├── Dockerfile                    # 多阶段构建
├── .env.example                  # 环境变量示例
└── package.json
```

---

## 核心模块详解

### 1. TokenModule - Token 管理系统

#### 职责
生成、验证、吊销、持久化 HMAC 签名的 Token

#### 双层存储架构
```
┌─────────────────────────────────────────┐
│          TokenService                    │
├─────────────────────────────────────────┤
│  内存 Map (tokens: Map<string, TokenInfo>) │
│  ↓ 同步更新                              │
│  SQLite (TokenStore)                     │
│  - WAL 模式(并发读优化)                  │
│  - 预编译语句(性能优化)                  │
└─────────────────────────────────────────┘
```

#### Token 格式(token-codec.ts)
```
figma_<base64url(binary_payload)>.<base64url(HMAC-SHA256)>

Binary Payload (12 bytes):
  [0..7]:  userId (BigUInt64BE) — 支持最大 2^64-1
  [8..11]: timestamp (UInt32BE)  — 自 2024-01-01 的秒数

示例: figma_DinYEP6X4BoAAqGQ.kJf8x2Qw...
长度: ~66 字符 (vs 旧 JSON 格式 ~126 字符)
```

#### Token 生命周期

**生成新 Token**:
```typescript
generateToken(platform: string, userId: string): TokenInfo
// 1. 自动吊销同一用户的旧 Token
// 2. 使用 HMAC-SHA256 签名生成新 Token
// 3. 同时写入内存 Map 和 SQLite
```

**重新注册已有 Token**(服务器重启恢复):
```typescript
registerToken(existingToken: string): TokenInfo | null
// 1. 验证 HMAC 签名(防止伪造)
// 2. 如果已注册,刷新 lastSeenAt
// 3. 如果未注册,吊销旧 Token 后注册
```

**查找用户 Token**(localStorage 清除恢复):
```typescript
findByUser(platform: string, userId: string): TokenInfo | null
// 遍历内存 Map 查找匹配的 Token
```

**吊销 Token**:
```typescript
revokeByUser(platform: string, userId: string): number
// 删除内存 + SQLite 中的所有用户 Token
```

**清理过期 Token**:
```typescript
cleanExpired(maxAgeMs: number): number
// 启动时自动清理 30 天未活跃的 Token
```

#### API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/token` | 生成新 Token 或重注册已有 Token |
| GET | `/api/token/lookup?platform=xxx&userId=xxx` | 查找用户 Token |
| GET | `/api/token/:token` | 查询 Token 状态 |
| DELETE | `/api/token/:token` | 吊销 Token |

#### 安全特性

**✅ 已实现**:
- HMAC-SHA256 签名防伪造
- Timing-safe 比较防止时序攻击
- 自动清理过期 Token(30 天未活跃)

**⚠️ 安全风险**:
- `TOKEN_SECRET` 默认值为硬编码字符串
- 生产环境必须通过 `process.env.TOKEN_SECRET` 覆盖
- Token 无固定过期时间,仅依赖活跃度清理

---

### 2. RelayModule - WebSocket 中继

#### 职责
管理 Figma Plugin 的 WebSocket 连接,实现实时双向通信

#### 核心组件

**RelayGateway** (`relay.gateway.ts`):
- WebSocket 连接管理(手动处理 HTTP upgrade)
- 心跳检测(15 秒 ping,10 秒超时自动断开)
- Token 验证(连接时检查有效性)
- 消息路由(Plugin → BridgeService)

**ChannelService** (`channel.service.ts`):
- Token → WebSocket 映射
- 连接替换逻辑(新连接关闭旧连接)
- 活跃状态跟踪

**WS Setup** (`ws-setup.ts`):
- HTTP 升级拦截(`/ws/:token` 路由)
- Token 格式验证(正则匹配 `figma_[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+`)

#### 连接流程
```
Plugin connects → ws://localhost:3000/ws/:token
    ↓
1. Token 验证 (TokenService.validateToken)
2. 注册到 ChannelService
3. 发送 CHANNEL.joined 消息
4. 启动心跳检测
```

#### 心跳机制
```typescript
// 每 15 秒发送 ping
setInterval(() => {
  for (const [ws, alive] of aliveSockets.entries()) {
    if (!alive) {
      ws.terminate();  // 10 秒未响应,断开连接
    }
    aliveSockets.set(ws, false);
    ws.ping();
  }
}, 15_000);

// 收到 pong 时标记为活跃
ws.on('pong', () => {
  aliveSockets.set(ws, true);
});
```

#### 为什么不使用 @WebSocketGateway 装饰器?

**原因**: 需要在路由参数中提取 Token(`/ws/:token`)

**解决方案**: 手动处理 `httpServer.on('upgrade')` 事件
```typescript
httpServer.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const match = url.pathname.match(/^\/ws\/(figma_[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+)$/);
  if (match) {
    const token = match[1];
    wss.handleUpgrade(request, socket, head, (ws) => {
      relayGateway.handleConnection(ws, token);
    });
  }
});
```

---

### 3. BridgeModule - 命令桥接

#### 职责
将 MCP 工具调用转发到 Figma Plugin,管理异步请求响应

#### 核心特性

**CommandSender 工厂**:
```typescript
createSenderForToken(token: string): CommandSender {
  return {
    sendCommand: (command, params, timeout) =>
      this.sendCommand(token, command, params ?? {}, timeout)
  };
}
```

**异步请求管理**:
- 使用 `PendingRequestManager`(来自 `@vibe-design/mcp-server`)
- 超时控制:
  - 默认命令: 30 秒
  - 导出操作: 60 秒
- 进度回调支持

**错误处理**:
- Plugin 未连接 → `ErrorCode.DISCONNECTED`
- 超时 → Promise reject

#### 数据流
```
MCP Tool Call
    ↓
BridgeService.sendCommand()
    ↓
RelayGateway.sendToPlugin() → WebSocket.send()
    ↓
Plugin 处理 → 返回结果
    ↓
RelayGateway.handlePluginMessage() → BridgeService
    ↓
PendingRequestManager.resolve() → Promise 返回
```

#### 循环依赖处理
```typescript
// BridgeService 和 RelayGateway 循环依赖

// bridge.service.ts
constructor(
  @Inject(forwardRef(() => RelayGateway))
  private readonly relayGateway: RelayGateway
) {}

onModuleInit() {
  // 注册回调而非直接调用
  this.relayGateway.setPluginMessageHandler((token, data) => {
    this.handlePluginMessage(token, data);
  });
}
```

---

### 4. McpModule - MCP Server 实例管理

#### 职责
为每个 Token 创建和管理独立的 MCP Server 实例

#### 实例隔离
```
Token A → McpServer A → Transport A1, A2...
Token B → McpServer B → Transport B1, B2...
Token C → McpServer C → Transport C1, C2...
```

**为什么需要隔离?**
- 避免不同用户的工具调用冲突
- 每个 Token 独立的 CommandSender(指向不同的 Plugin)
- 每个用户的会话状态独立管理

#### 双协议支持

**新协议: Streamable HTTP** (推荐):
- 使用 `StreamableHTTPServerTransport`
- 支持会话恢复(`Mcp-Session-Id` header)
- 多个 Transport 可以共享一个 Server
- 更高效的连接管理

**旧协议: SSE** (兼容):
- 使用 `SSEServerTransport`
- 每个 SSE 连接需要独立的 Server
- 通过 `?sessionId` 查询参数标识
- 向后兼容旧客户端

#### 协议检测逻辑

**POST 请求**:
```typescript
if (req.query.sessionId) {
  // Legacy SSE POST
  const transport = this.mcpService.getLegacyTransport(token, sessionId);
  await transport.handlePostMessage(req, res, req.body);
} else if (req.headers['mcp-session-id']) {
  // Streamable HTTP
  const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);
  await transport.handleRequest(req, res, req.body);
}
```

**GET 请求**:
```typescript
if (req.headers['mcp-session-id']) {
  // Streamable HTTP SSE (恢复已有 Transport)
  const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);
  await transport.handleRequest(req, res);
} else {
  // Legacy SSE (创建新 SSEServerTransport + 独立 Server)
  const { transport, server } = await this.mcpService.createLegacyTransport(token, res);
  await server.connect(transport);
}
```

#### Transport 生命周期
- **懒加载创建**(第一次调用时)
- **按 sessionId 存储和复用**
- **自动清理**(连接关闭时)

---

### 5. HealthModule - 健康检查

#### 端点
```
GET /health
```

#### 返回数据
```json
{
  "status": "ok",
  "version": "0.2.0",
  "uptime": 3600,
  "activeTokens": 5,
  "activeConnections": 3
}
```

---

## API 端点总览

### Token 管理
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/token` | 生成或重注册 Token |
| GET | `/api/token/lookup?platform=xxx&userId=xxx` | 查找用户 Token |
| GET | `/api/token/:token` | 查询 Token 状态 |
| DELETE | `/api/token/:token` | 吊销 Token |

### MCP 接口
| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/mcp/:token` | MCP 请求(双协议支持) |
| GET | `/mcp/:token` | 建立 SSE 流 |
| DELETE | `/mcp/:token` | 关闭会话 |

### WebSocket
| 协议 | 路径 | 说明 |
|------|------|------|
| WS | `/ws/:token` | Plugin 连接端点 |

### 健康检查
| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/health` | 服务状态 + 版本 + 活跃数 |

---

## 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3000` | HTTP 服务端口 |
| `NODE_ENV` | `production` | 运行环境 |
| `CORS_ORIGINS` | `*` | CORS 允许的域名(逗号分隔) |
| `TOKEN_SECRET` | ⚠️ 硬编码默认值 | HMAC 签名密钥(生产环境必须设置) |
| `TOKEN_DB_PATH` | `./data/tokens.db` | SQLite 数据库路径 |

---

## Docker 部署

### 多阶段构建

**Builder 阶段**:
```dockerfile
FROM node:20-slim AS builder
# 安装构建工具(python3, make, g++)用于 better-sqlite3 原生模块
# 按依赖顺序构建: shared → mcp-server → server
```

**Runner 阶段**:
```dockerfile
FROM node:20-slim AS runner
# 仅安装生产依赖(--omit=dev)
# 创建持久化数据目录(/app/data)
# 健康检查(30s 间隔)
```

### 构建与运行
```bash
# 构建镜像
docker build -f apps/server/Dockerfile -t vibe-design-server .

# 运行容器(挂载数据卷)
docker run -p 3000:3000 -v $(pwd)/data:/app/data vibe-design-server

# 生产环境(设置 TOKEN_SECRET)
docker run -p 3000:3000 \
  -e TOKEN_SECRET=your_secret_key \
  -v /path/to/data:/app/data \
  vibe-design-server
```

---

## 性能特点

### 内存优化
- **Token 查询 O(1)**(内存 Map)
- **心跳检测避免僵尸连接**
- **Transport 复用减少创建开销**

### I/O 优化
- **SQLite WAL 模式**(并发读)
- **预编译语句缓存**(prepared statements)
- **同步 API 避免 async/await 开销**

### 网络优化
- **WebSocket 复用单个 TCP 连接**
- **SSE 流式响应减少延迟**
- **CORS 预检缓存**

---

## 安全审查

### ✅ 已实现的安全措施
1. Token HMAC 签名验证
2. Timing-safe 比较防止时序攻击
3. CORS 配置(可自定义白名单)
4. WebSocket Token 验证(连接时)
5. MCP 请求 Token 验证(调用前)
6. SQLite 预编译语句(防止 SQL 注入)
7. 过期 Token 自动清理(30 天)

### ⚠️ 安全风险
1. **默认 TOKEN_SECRET 硬编码**,生产环境必须通过环境变量覆盖
2. **Token 无过期时间**,仅依赖 30 天未活跃清理
3. **无速率限制**,可能被滥用(建议添加 `@nestjs/throttler`)
4. **CORS_ORIGINS=*** 允许所有域(生产环境应限制)

### 建议改进

**1. 强制 TOKEN_SECRET 设置**:
```typescript
if (process.env.TOKEN_SECRET === 'vibe-design-default-secret-change-in-production') {
  throw new Error('TOKEN_SECRET must be set in production');
}
```

**2. 添加速率限制**:
```typescript
import { ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      ttl: 60,
      limit: 10,  // 每 60 秒最多 10 次请求
    }),
  ],
})
```

**3. 添加 Token 过期时间**:
```typescript
interface TokenInfo {
  expiresAt: number;  // 添加过期时间戳
}
```

**4. 限制 CORS 域名**:
```typescript
// .env
CORS_ORIGINS=https://figma.com,https://www.figma.com
```

---

## 常见问题

### Q: 为什么使用 SQLite 而不是 PostgreSQL/MySQL?
**A**: 
- 零配置(不需要单独的数据库服务器)
- WAL 模式支持高并发读
- 数据持久化到单个文件,易于备份和迁移
- Token 数据量小,SQLite 性能足够

### Q: 如何扩展到多实例部署?
**A**: 
1. 共享 SQLite 数据库(NFS/EFS)
2. 或切换到 PostgreSQL/Redis(需修改 `TokenStore`)
3. WebSocket 连接带有亲和性,建议使用 sticky session

### Q: MCP 协议为什么要支持两种 Transport?
**A**: 
- **新协议(Streamable HTTP)**: 更高效,支持会话恢复
- **旧协议(SSE)**: 向后兼容旧版本 MCP 客户端

### Q: 如何监控服务状态?
**A**: 
- `/health` 端点(返回版本、活跃连接数、运行时间)
- 日志输出到 console(可接入日志收集系统)
- 建议接入 Prometheus + Grafana 监控

---

## 开发指南

### 启动开发服务器
```bash
npm run start:dev --workspace=apps/server
# → tsx watch src/main.ts
```

### 生产构建
```bash
npm run build --workspace=apps/server
# → tsc (编译到 dist/)
```

### 运行生产版本
```bash
npm run start --workspace=apps/server
# → node dist/main.js
```

---

## 扩展性设计

### 添加新 API 端点
```typescript
// 1. 创建 controller: src/my-feature/my-feature.controller.ts
@Controller('my-feature')
export class MyFeatureController {
  @Get()
  getFeature() {
    return { feature: 'data' };
  }
}

// 2. 创建 module: src/my-feature/my-feature.module.ts
@Module({
  controllers: [MyFeatureController],
})
export class MyFeatureModule {}

// 3. 在 app.module.ts 中导入
@Module({
  imports: [MyFeatureModule],
})
export class AppModule {}
```

### 添加新 MCP 工具
```typescript
// 在 @vibe-design/mcp-server 中添加工具定义
// 服务器会自动加载新工具
```

---

## 更新日志

### 0.2.0
- 首次发布 Design Pilot
- MCP 服务器连接与自动重连
- 实时活动日志(WebSocket 流式传输)
- Token 管理系统(HMAC 签名 + SQLite 持久化)
- 双协议支持(Streamable HTTP + Legacy SSE)
- 健康检查端点

---

## 许可证

MIT

---

## 相关链接

- [NestJS 文档](https://docs.nestjs.com/)
- [MCP 协议规范](https://modelcontextprotocol.io/)
- [@vibe-design/shared](../../packages/shared) - 通信协议定义
- [@vibe-design/mcp-server](../../packages/mcp-server) - MCP Server 工具定义
- [@vibe-design/figma-plugin](../figma-plugin) - Figma Plugin 实现
