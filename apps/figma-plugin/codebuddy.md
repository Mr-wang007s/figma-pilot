# Figma Plugin - Design Pilot

## 项目概述

**项目名称**: `@vibe-design/figma-plugin`  
**版本**: 0.3.0  
**描述**: AI Agent 驱动的 Figma 设计自动化插件,通过 MCP 协议连接 AI 服务实现自然语言转设计操作

**核心功能**:
- 🤖 AI Agent 驱动的设计操作自动化
- 📡 WebSocket 实时连接云端/本地服务
- 🎨 批量节点创建和修改(支持 DSL 语法)
- 📊 实时活动日志和状态监控
- 🔐 Token 认证和自动重连机制
- 🌓 双模式支持(本地开发/云端生产)

---

## 技术栈

### 核心框架
| 技术 | 版本 | 用途 |
|------|------|------|
| React | 18.3.1 | UI 框架 |
| TypeScript | 5.6.0 | 类型安全 |
| Vite | 6.4.1 | UI 构建工具 |
| esbuild | 0.24.0 | 后端代码编译 |
| Tailwind CSS | 3.4.17 | 样式方案 |

### 关键依赖
- `@figma/plugin-typings` - Figma Plugin API 类型定义
- `lucide-react` - 图标库
- `@vibe-design/shared` - 通信协议和类型定义

---

## 项目架构

### 双进程架构

```
┌─────────────────────────────────────────────────┐
│              Figma Plugin                        │
├─────────────────────────────────────────────────┤
│  UI 进程 (ui.html)                              │
│  ┌──────────────────────────────────────────┐  │
│  │ React App                                 │  │
│  │ - WebSocket 管理                          │  │
│  │ - Token 认证                              │  │
│  │ - 状态展示                                │  │
│  └──────────────────────────────────────────┘  │
│                    ↕ postMessage                 │
│  后端进程 (code.ts - Figma 沙盒)              │
│  ┌──────────────────────────────────────────┐  │
│  │ - 命令分发                                │  │
│  │ - Figma API 调用                          │  │
│  │ - 节点操作                                │  │
│  └──────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
         ↕ WebSocket
┌─────────────────────────────────────────────────┐
│        Relay Server (Cloud/Local)               │
└─────────────────────────────────────────────────┘
         ↕ MCP Protocol
┌─────────────────────────────────────────────────┐
│              AI Agent / MCP Server              │
└─────────────────────────────────────────────────┘
```

---

## 目录结构

```
figma-plugin/
├── src/                          # 插件后端代码(Figma 沙盒)
│   ├── code.ts                   # 主入口,消息处理和命令分发
│   ├── handlers/                 # 命令处理器模块
│   │   ├── index.ts             # Handler 注册中心
│   │   ├── batch-design.ts      # 批量设计操作(DSL 解析)
│   │   ├── batch-get.ts         # 批量获取节点
│   │   ├── canvas.ts            # 画布操作(页面管理)
│   │   ├── editor-state.ts      # 编辑器状态
│   │   ├── export.ts            # 节点导出
│   │   ├── layout.ts            # 布局快照和问题检测
│   │   ├── properties.ts        # 节点属性读写
│   │   ├── screenshot.ts        # 截图功能
│   │   ├── styles.ts            # 样式管理
│   │   ├── variables.ts         # 变量管理
│   │   ├── viewport.ts          # 视口控制
│   │   └── nodes/               # 节点类型特定处理
│   │       ├── base.ts          # 基础节点属性应用器
│   │       ├── frame.ts         # Frame 节点
│   │       ├── text.ts          # 文本节点
│   │       └── shapes.ts        # 形状节点
│   └── utils/                    # 工具函数
│       ├── color.ts             # 颜色转换(hex → RGB)
│       ├── dsl-parser.ts        # DSL 语法解析器
│       ├── serializer.ts        # 节点序列化
│       └── traversal.ts         # 节点树遍历
│
├── ui-src/                       # 插件 UI 代码(React)
│   ├── main.tsx                 # React 入口
│   ├── App.tsx                  # 主应用组件
│   ├── config.ts                # 环境配置(本地/生产)
│   ├── state.ts                 # 全局状态
│   ├── message-bridge.ts        # code.ts ↔ UI 消息桥接
│   ├── ws-manager.ts            # WebSocket 连接管理
│   ├── token-manager.ts         # Token 获取和管理
│   ├── ui-renderer.ts           # UI 渲染工具函数
│   ├── changelog.ts             # Changelog 数据
│   ├── components/              # React 组件
│   │   ├── ConnectionCard.tsx   # 连接状态卡片
│   │   ├── McpConfigCard.tsx    # MCP 配置展示
│   │   ├── ActivityLog.tsx      # 活动日志
│   │   ├── DevToolbar.tsx       # 开发工具栏
│   │   ├── Header.tsx           # 头部组件
│   │   └── StatusChip.tsx       # 状态指示器
│   ├── hooks/
│   │   └── use-plugin-store.ts  # 插件状态管理 Hook
│   └── styles/
│       └── index.css            # 全局样式
│
├── dist/                         # 构建输出
│   ├── code.js                  # 编译后的后端代码
│   ├── ui.html                  # 内联所有资源的 UI
│   └── manifest.json            # 插件清单
│
├── scripts/
│   └── build-code.js            # esbuild 构建脚本
├── plugins/                      # Vite 插件
│   ├── vite-plugin-copy.ts      # 文件复制插件
│   └── vite-plugin-rename-html.ts
├── manifest.json                 # Figma 插件配置
├── vite.config.ts               # Vite 构建配置
├── tailwind.config.js           # Tailwind CSS 配置
├── package.json
└── tsconfig.json
```

---

## 核心功能模块

### 1. 连接管理

#### WebSocket 桥接
- UI ↔ WebSocket ↔ Relay Server ↔ MCP Server
- 支持本地开发模式(`localhost:3000`)和生产模式(Railway)
- 自动重连机制:最多 5 次,延迟递增(1s → 2s → 5s → 10s → 30s)
- 心跳检测:15 秒 ping 间隔,10 秒超时断开

#### Token 认证(云模式)
- 基于 Figma 用户 ID 生成 token(`figma_xxx`)
- Token 持久化到 `localStorage`
- 自动 Token 验证和刷新
- Token 失效时自动重新获取

**Token 生成流程**:
```javascript
// 1. 获取 Figma 用户 ID
figma.currentUser?.id

// 2. 请求服务器生成 Token
POST /api/token
{ platform: "figma", userId: "xxxxx" }

// 3. 保存到 localStorage
localStorage.setItem('vibe-design-token-production', token)

// 4. 使用 Token 建立 WebSocket 连接
ws://server.com/ws/:token
```

---

### 2. 命令处理系统

#### 支持的命令类别

| 模块 | 命令 | 功能 |
|------|------|------|
| **batch-design** | `BATCH_DESIGN` | 批量创建/更新节点(DSL 语法) |
| **batch-get** | `BATCH_GET` | 批量获取节点信息 |
| **canvas** | `ADD_PAGE`, `REMOVE_PAGE`, `SWITCH_PAGE` | 页面管理 |
| **editor-state** | `GET_EDITOR_STATE` | 获取编辑器信息 |
| **export** | `EXPORT_NODE` | 导出节点为图片 |
| **layout** | `SNAPSHOT_LAYOUT` | 布局快照和问题检测 |
| **properties** | `GET_PROPERTIES`, `SET_PROPERTIES` | 节点属性读写 |
| **screenshot** | `TAKE_SCREENSHOT` | 截图 |
| **styles** | `LIST_STYLES`, `CREATE_STYLE` | 样式管理 |
| **variables** | `LIST_VARIABLES`, `CREATE_VARIABLE` | 变量管理 |
| **viewport** | `GET_VIEWPORT`, `SET_VIEWPORT`, `ZOOM_TO_NODE` | 视口控制 |

#### 命令执行流程
```
MCP Tool Call
    ↓
Relay Server → WebSocket → UI (ws-manager.ts)
    ↓
postMessage → code.ts (handleCommand)
    ↓
Handler Registry → 具体 Handler (如 batch-design.ts)
    ↓
Figma API 调用 → 结果返回
    ↓
postMessage → UI → WebSocket → Relay Server → MCP
```

---

### 3. DSL 解析器(核心创新)

支持自定义设计语言(DSL)进行批量操作,极大简化 AI Agent 的设计操作复杂度。

#### DSL 语法示例
```javascript
// 创建容器
frame1=I(FRAME, {name:"Container", fills:"#FFFFFF", width:400, height:300})

// 创建文本并指定父节点
text1=I(TEXT, frame1, {text:"Hello World", fontSize:24, fontFamily:"Inter"})

// 更新属性
U(text1, {fills:"#000000", fontWeight:700})

// 移动节点到指定位置(移动到 frame1 的第 0 个位置)
M(text1, frame1, 0)

// 克隆节点
text2=C(text1, frame1, {text:"Hello Again"})

// 删除节点
D(text1)
```

#### 操作类型

| 操作 | 语法 | 说明 |
|------|------|------|
| `I` (Insert) | `I(TYPE, [parent], {props})` | 创建节点 |
| `U` (Update) | `U(node, {props})` | 更新属性 |
| `R` (Read) | `R(node)` | 读取节点 |
| `M` (Move) | `M(node, parent, index)` | 移动节点 |
| `D` (Delete) | `D(node)` | 删除节点 |
| `C` (Clone) | `C(source, parent, {overrides})` | 克隆节点 |
| `IMG` | `IMG(parent, type, url)` | 插入图片 |

#### 属性简写
- `fills:"#RRGGBB"` → 单色填充
- `fill:"#RRGGBB"` → 填充别名
- `fontSize:24` → 字体大小
- `fontWeight:700` → 字体粗细
- `layoutMode:"HORIZONTAL"` → Auto Layout 模式
- `padding:{top:16, right:16, bottom:16, left:16}` → 内边距

#### 批量执行特性
- 事务性执行:失败时自动回滚所有已创建节点
- 最大批量限制:25 个操作/次
- 变量绑定:支持跨操作引用节点
- 错误定位:准确报告出错行号和上下文

---

### 4. 布局分析与问题检测

`SNAPSHOT_LAYOUT` 命令提供强大的布局分析能力:

#### 检测的布局问题
- ❌ 节点重叠(Overlap Detection)
- ❌ 文本截断(Text Clipping)
- ❌ 容器溢出(Container Overflow)
- ❌ 负坐标(Negative Coordinates)
- ❌ 超出画布边界(Out of Bounds)

#### 布局快照数据
```typescript
{
  id: string;
  name: string;
  type: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  visible: boolean;
  locked: boolean;
  opacity: number;
  rotation: number;
  children?: LayoutNodeInfo[];
  problems: LayoutProblem[];  // 检测到的问题列表
}
```

---

### 5. UI 组件

#### ConnectionCard - 连接状态卡片
- **在线/离线状态指示**(带呼吸灯动画)
- **连接时长**(实时更新)
- **命令统计**(成功/失败计数)
- **版本信息显示**

#### McpConfigCard - MCP 配置卡片
- 一键复制 MCP 配置 URL
- 支持本地/生产环境切换
- 配置格式:
  ```json
  {
    "mcpServers": {
      "design-pilot": {
        "command": "npx",
        "args": ["-y", "@vibe-design/mcp-client", "ws://localhost:3000/ws/:token"]
      }
    }
  }
  ```

#### ActivityLog - 活动日志
- 实时显示命令执行日志
- 最多保留 300 条日志
- 日志级别分类:
  - 🔵 `cmd` - 命令接收
  - ✅ `success` - 执行成功
  - ❌ `error` - 执行失败
  - ➡️ `forward` - 消息转发
  - ℹ️ `relay` - 中继消息

#### DevToolbar - 开发工具栏(仅开发模式)
- 自定义服务器 URL 输入
- 快速应用配置
- 支持切换本地/云端环境

---

## 设计特色

### 暗黑主题
- **自定义色彩系统**:
  - `surface-0` 到 `surface-4`(深度层级)
  - `accent`(蓝色主题)
  - `signal-on/off/warn`(状态指示)
- **渐变边框和光晕效果**
- **Hover 状态交互反馈**

### 动画系统
```javascript
// 卡片淡入动画
animation: slide-up 0.35s ease both

// 呼吸灯效果(连接状态)
animation: glow-breathe 3s ease-in-out infinite

// 点动画(重连状态)
animation: dot-blink 1s ease-in-out infinite
```

---

## 构建流程

### 开发模式
```bash
npm run dev
# → 并行启动:
#   - UI: vite build --watch --mode development
#   - Code: node scripts/build-code.js --watch
```

### 生产构建
```bash
npm run build
# → 依次执行:
#   1. sync:changelog    # 同步版本日志
#   2. build:ui          # Vite 构建 UI
#   3. build:code        # esbuild 构建后端
```

### UI 构建(Vite)
- 编译 React 应用
- 内联所有 CSS/JS 到单个 HTML(Figma 要求)
- 输出 `dist/ui.html`(~188KB)

### 后端构建(esbuild)
- 编译 TypeScript 到 ES2017
- 打包为 IIFE 格式(浏览器环境)
- 输出 `dist/code.js`(~79KB)

---

## 消息通信协议

### postMessage 协议(code.ts ↔ UI)

#### UI → code.ts
```typescript
// 命令执行请求
{
  type: 'ws-message',
  data: {
    id: string;
    command: CommandType;
    params: Record<string, unknown>;
  }
}

// 心跳检测
{ type: 'heartbeat-ping' }

// 获取编辑器信息
{ type: 'get-editor-info' }

// 获取用户 ID
{ type: 'get-user-id' }
```

#### code.ts → UI
```typescript
// 命令响应(发送到 WebSocket)
{
  type: 'ws-send',
  data: {
    type: 'RESPONSE',
    requestId: string;
    success: boolean;
    data?: unknown;
    error?: { code: string; message: string };
  }
}

// 日志消息
{
  type: 'log',
  level: 'info' | 'success' | 'error',
  message: string
}

// 编辑器信息
{
  type: 'editor-info',
  data: {
    editorType: string;
    fileName: string;
    currentPage: string;
  }
}

// 用户 ID
{
  type: 'user-id',
  data: { userId: string | null }
}

// 心跳响应
{ type: 'heartbeat-pong' }
```

### WebSocket 协议(UI ↔ Relay Server)

#### 命令消息
```typescript
{
  id: string;
  type: 'COMMAND';
  channelId: string;
  timestamp: number;
  command: CommandType;
  params: Record<string, unknown>;
}
```

#### 响应消息
```typescript
{
  id: string;
  type: 'RESPONSE';
  channelId: string;
  timestamp: number;
  requestId: string;
  success: boolean;
  data?: unknown;
  error?: { code: string; message: string };
}
```

#### 频道消息
```typescript
{
  type: 'CHANNEL';
  action: 'join' | 'leave' | 'joined';
  channelId: string;
  role: 'plugin' | 'agent';
}
```

#### 心跳消息
```typescript
{
  type: 'HEARTBEAT';
  channelId: string;
  timestamp: number;
}
```

---

## 环境配置

### 环境切换
```typescript
// config.ts
export const ENV_CONFIG = {
  local: {
    baseUrl: 'http://localhost:3000',
    mode: 'local',
    label: 'Local'
  },
  production: {
    baseUrl: 'https://vibe-design.up.railway.app',
    mode: 'cloud',
    label: 'Production'
  }
};
```

### 开发模式检测
- 检测 `localhost:3000` 可达性
- 检测 `__html__` 变量存在(Vite 开发服务器注入)
- 开发模式下显示环境切换选择器

---

## 安全特性

### 网络白名单(manifest.json)
```json
{
  "networkAccess": {
    "allowedDomains": [
      "https://vibe-design.up.railway.app",
      "wss://vibe-design.up.railway.app"
    ],
    "devAllowedDomains": [
      "http://localhost:3000",
      "ws://localhost:3000",
      "https://*.up.railway.app",
      "wss://*.up.railway.app"
    ]
  }
}
```

### 沙盒隔离
- `code.ts` 运行在 Figma 沙盒环境,无法直接访问网络
- 所有网络请求通过 UI 线程代理
- Token 验证在服务器端完成

---

## 性能优化

### 内存优化
- Token 查询 O(1)(localStorage)
- 日志滚动窗口(最多 300 条)
- 心跳检测避免僵尸连接
- WebSocket 复用单个 TCP 连接

### 渲染优化
- React 18 并发特性
- 避免不必要的重渲染(useMemo/useCallback)
- Tailwind CSS JIT 模式减少 CSS 体积
- 内联所有资源减少请求数

---

## 调试与监控

### 日志系统
```javascript
// 日志级别
'separator'  // ━━━ COMMAND #1 ━━━
'cmd'        // ← BATCH_DESIGN [abc12345]
'detail'     // params: operations="..."
'forward'    // → Forwarding to handler…
'success'    // → RESP [abc12345] ✓ (125ms)
'error'      // error: [PARSE_ERROR] Invalid DSL syntax
'relay'      // Channel joined ✓
```

### 性能监控
- 命令执行耗时统计(`startTime` → `endTime`)
- WebSocket 连接稳定性追踪
- 重连尝试次数和延迟监控

---

## 扩展性设计

### 添加新命令处理器
```typescript
// 1. 创建 handler 文件: src/handlers/my-feature.ts
import { registerHandler } from './index.js';

export function registerMyFeatureHandlers(): void {
  registerHandler('MY_COMMAND', async (params) => {
    // 实现命令逻辑
    return { result: 'success' };
  });
}

// 2. 在 src/handlers/index.ts 中注册
import { registerMyFeatureHandlers } from './my-feature.js';
registerMyFeatureHandlers();
```

### 添加新 UI 组件
```typescript
// 1. 创建组件: ui-src/components/MyCard.tsx
export function MyCard() {
  return <div>My Card Content</div>;
}

// 2. 在 App.tsx 中使用
import { MyCard } from './components/MyCard';
<MyCard />
```

---

## 常见问题

### Q: 为什么 UI 和后端要分开构建?
**A**: Figma 插件架构要求:
- UI 在独立的 iframe 中运行,可以访问 DOM 和网络
- 后端在 Figma 沙盒中运行,只能访问 Figma API,无 DOM 访问权限
- 两者通过 `postMessage` 通信

### Q: 为什么所有 CSS/JS 要内联到 ui.html?
**A**: Figma 要求插件 UI 为单个 HTML 文件,不允许外部资源引用。

### Q: Token 丢失如何恢复?
**A**: 
1. 服务器会记录用户的 Token(按 platform + userId)
2. 客户端通过 `GET /api/token/lookup?platform=figma&userId=xxx` 恢复
3. 如果服务器也丢失,会自动生成新 Token

### Q: 如何调试插件?
**A**: 
1. Figma Desktop → Plugins → Development → 打开 console(F12)
2. 查看 `code.ts` 日志:`console.log` 输出到 Figma 控制台
3. 查看 UI 日志:在 UI iframe 中打开开发者工具

---

## 更新日志

### 0.3.0
- 移除 Header 组件,将版本和状态指示器集成到连接卡片
- 改进 UI 布局一致性和视觉层级

### 0.2.0
- 首次发布 Design Pilot
- MCP 服务器连接与自动重连
- 实时活动日志(WebSocket 流式传输)
- 一键 MCP 配置复制
- 暗黑主题 UI 与紧凑卡片布局
- 开发模式工具栏(自定义 base URL)
- 动态版本显示(从 package.json)
- Changelog 查看器

---

## 许可证

MIT

---

## 相关链接

- [Figma Plugin API 文档](https://www.figma.com/plugin-docs/)
- [@vibe-design/shared](../../packages/shared) - 通信协议定义
- [@vibe-design/server](../server) - Relay Server 实现
- [@vibe-design/mcp-server](../../packages/mcp-server) - MCP Server 工具定义
