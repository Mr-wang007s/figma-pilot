---
name: token-persistence
overview: 将 Token 从纯内存 Map 迁移为持久化存储，确保服务重启/重新部署后已有 Token 不会丢失。采用 SQLite 文件存储方案，零外部依赖，适合当前项目规模。
todos:
  - id: add-deps
    content: 安装 better-sqlite3 和 @types/better-sqlite3 依赖到 apps/server
    status: completed
  - id: create-token-store
    content: 创建 apps/server/src/token/token.store.ts，实现 SQLite 持久化层（建表、save、delete、deleteByUser、updateLastSeen、loadAll、cleanExpired、close）
    status: completed
    dependencies:
      - add-deps
  - id: modify-token-service
    content: 修改 token.service.ts 和 token.module.ts，注入 TokenStore，启动时加载 token，写操作同步落盘，模块销毁时关闭数据库
    status: completed
    dependencies:
      - create-token-store
  - id: update-dockerfile-env
    content: 修改 Dockerfile 创建 data 目录，更新 .env.example 添加 TOKEN_DB_PATH，更新 railway.json 配置 Volume 挂载说明
    status: completed
    dependencies:
      - modify-token-service
  - id: verify-and-test
    content: 使用 [subagent:code-explorer] 验证所有依赖方兼容性，本地启动测试 token 持久化的创建、重启恢复、删除功能
    status: completed
    dependencies:
      - update-dockerfile-env
---

## 用户需求

当前 `TokenService` 使用纯内存 `Map<string, TokenInfo>` 存储 token，每次服务重启或重新部署后所有 token 丢失，用户需要在 Figma 插件中重新连接并生成新 token。用户希望将 token 持久化存储，使其在服务重启/重新部署后仍然有效。

## 产品概述

为 figma-pilot 服务端的 Token 存储层引入持久化机制，确保用户的 token 在服务重启、重新部署后依然有效，无需用户手动重连。

## 核心功能

1. **Token 持久化存储** — 将 token 数据持久化到磁盘，服务重启后自动恢复
2. **启动时自动加载** — 服务启动时从持久化存储加载所有 token 到内存，保持现有读写性能
3. **写操作同步落盘** — token 的增删改操作同步写入持久化存储
4. **零停机兼容** — 保持 `TokenService` 现有的公开接口完全不变，所有依赖方（RelayGateway、McpService、HealthController、TokenController）无需修改
5. **过期 token 清理** — 清理长时间未活跃的 token，避免存储无限膨胀

## 技术栈选择

### 存储方案：SQLite（better-sqlite3）

**选择理由**：

| 方案 | 优点 | 缺点 | 适用性 |
| --- | --- | --- | --- |
| **SQLite (better-sqlite3)** | 零外部依赖、嵌入式、同步 API 性能优秀、Railway Volume 持久化 | 不适合高并发写（本场景不存在） | 最优 |
| Redis (Railway 插件) | 高性能、TTL 原生支持 | 额外费用、网络延迟、外部依赖 | 过重 |
| JSON 文件 | 最简单 | 并发写不安全、大文件性能差、无查询能力 | 过于简陋 |
| PostgreSQL (Railway 插件) | 功能强大 | 对几十到几百条 token 来说过重 | 过重 |


**关键决策**：

- 使用 `better-sqlite3`（同步 API），无需 async/await 包装，性能极高（微秒级读写）
- 数据库文件存储在 Railway Volume 挂载目录，确保部署间持久化
- 通过环境变量 `TOKEN_DB_PATH` 配置数据库路径，默认 `./data/tokens.db`
- 保持内存 Map 作为热缓存，SQLite 作为持久化后端 — **内存 + 磁盘双层架构**

### 依赖引入

- `better-sqlite3`：SQLite3 绑定，同步 API，生产级稳定
- `@types/better-sqlite3`：类型定义（devDependencies）

## 实现方案

### 架构设计：内存缓存 + SQLite 持久化双层存储

**核心策略**：提取一个 `TokenStore` 持久化层，`TokenService` 在启动时从 SQLite 加载全部 token 到内存 Map，所有读操作走内存（零延迟），写操作同时更新内存 Map 和 SQLite。

**优势**：

- 读操作完全不变（`validateToken`、`findByUser` 仍然走内存 Map），性能零损失
- 写操作增加微秒级 SQLite 写入，对 token 生成/删除这种低频操作可忽略
- `TokenService` 的公开接口完全不变，所有依赖方无需任何修改

```mermaid
flowchart TB
    subgraph TokenService["TokenService（现有接口不变）"]
        MEM["内存 Map&lt;string, TokenInfo&gt;<br/>热缓存 - 所有读操作"]
    end
    
    subgraph TokenStore["TokenStore（新增持久化层）"]
        DB["SQLite - better-sqlite3<br/>data/tokens.db"]
    end
    
    TokenService -->|"启动时 loadAll()"| TokenStore
    TokenStore -->|"返回所有 TokenInfo"| TokenService
    
    TokenService -->|"写操作: save/delete"| TokenStore
    TokenStore -->|"同步写入磁盘"| DB
    
    API["TokenController / RelayGateway / McpService"] -->|"调用现有接口"| TokenService
```

### 数据流

1. **服务启动**：`TokenService.onModuleInit()` 调用 `TokenStore.loadAll()` 从 SQLite 加载全部 token 到内存 Map
2. **generateToken / registerToken**：写入内存 Map + 调用 `TokenStore.save(tokenInfo)`
3. **revokeToken / revokeByUser**：从内存 Map 删除 + 调用 `TokenStore.delete(token)` / `TokenStore.deleteByUser(platform, userId)`
4. **refreshLastSeen**：更新内存 Map + 调用 `TokenStore.updateLastSeen(token, timestamp)`
5. **validateToken / findByUser / getTokenInfo**：仅走内存 Map，不变

## 实现注意事项

### 性能

- Token 数据量极小（预计几十到几百条），SQLite 全量加载到内存毫秒级完成
- 读操作完全走内存 Map，性能与当前一致
- 写操作使用 `better-sqlite3` 同步 API，单次写入微秒级
- `refreshLastSeen` 是最频繁的写操作（每次 WebSocket 消息/MCP 调用），使用 prepared statement 优化

### 兼容性

- `TokenService` 的所有公开方法签名不变
- `TokenModule` 导出不变
- 所有依赖方（5 个模块）无需任何修改
- 新增的 `TokenStore` 是内部实现细节，不导出到模块外

### Railway 部署

- 需要在 Railway 项目中配置 Volume 挂载到 `/app/data`
- `TOKEN_DB_PATH` 环境变量指向 Volume 路径，如 `/app/data/tokens.db`
- Dockerfile 中创建 `data` 目录并设置权限
- 首次部署会自动创建 SQLite 数据库和表结构

### 过期清理

- 在 `TokenStore` 中实现 `cleanExpired(maxAge)` 方法
- `TokenService` 启动时清理超过 30 天未活跃的 token
- 避免长期积累无用 token

## 目录结构

```
apps/server/
├── src/
│   └── token/
│       ├── token.service.ts     # [MODIFY] 注入 TokenStore，启动时加载，写操作同步落盘
│       ├── token.store.ts       # [NEW] SQLite 持久化层。实现 TokenStore 类，负责 SQLite 数据库的初始化、表创建、CRUD 操作。使用 better-sqlite3 同步 API，提供 save/delete/deleteByUser/updateLastSeen/loadAll/cleanExpired 方法。使用 prepared statements 优化性能。
│       ├── token.module.ts      # [MODIFY] 注册 TokenStore 为 provider
│       ├── token.controller.ts  # 不修改
│       └── token-codec.ts       # 不修改
├── Dockerfile                   # [MODIFY] 添加 data 目录创建，确保 SQLite 文件可写
├── package.json                 # [MODIFY] 添加 better-sqlite3 依赖
└── .env.example                 # [MODIFY] 添加 TOKEN_DB_PATH 环境变量说明
```

## 关键代码结构

### TokenStore 接口定义

```typescript
interface ITokenStore {
  /** 初始化数据库（建表） */
  initialize: () => void;
  /** 保存或更新 token */
  save: (info: TokenInfo) => void;
  /** 删除单个 token */
  delete: (token: string) => boolean;
  /** 按用户删除所有 token */
  deleteByUser: (platform: string, userId: string) => number;
  /** 更新 lastSeenAt */
  updateLastSeen: (token: string, timestamp: number) => void;
  /** 加载全部 token */
  loadAll: () => TokenInfo[];
  /** 清理过期 token */
  cleanExpired: (maxAgeMs: number) => number;
  /** 关闭数据库连接 */
  close: () => void;
}
```

## Agent Extensions

### SubAgent

- **code-explorer**
- Purpose: 在实现过程中验证依赖方是否完全兼容、确认 Railway Volume 配置需求
- Expected outcome: 确保所有调用 TokenService 的模块在接口不变的情况下无需修改