# Vibe Design 本地使用指南

## 架构概览

```
┌─────────────┐      stdio/MCP      ┌──────────────┐     WebSocket      ┌───────────────┐
│  AI Editor   │ ◄─────────────────► │  MCP Server   │ ◄───────────────► │    Relay       │
│  (Cursor等)  │                     │  (index.js)   │                   │  (relay.js)    │
└─────────────┘                      └──────────────┘     ws://          │  :3055         │
                                                          localhost:3055 └───────┬───────┘
                                                                                 │ WebSocket
                                                                         ┌───────▼───────┐
                                                                         │ Figma Plugin   │
                                                                         │ (design-pilot) │
                                                                         └───────────────┘
```

**三个组件独立运行，启动顺序：Relay → Figma Plugin 连接 → AI 编辑器启动 MCP**

---

## 前置准备

```bash
# 1. 安装依赖（项目根目录）
cd d:\codespace\figma-pilot
npm install

# 2. 构建所有包
npm run build
```

---

## 第 1 步：启动 Relay（长驻进程）

Relay 是 WebSocket 中继服务器，**必须先启动**，它负责桥接 Figma Plugin 和 MCP Server。

```bash
# 在项目根目录执行
node apps/local/dist/relay.js
```

看到以下输出说明启动成功：

```
[vibe-design] v0.1.0 — starting relay on port 3055...
[Relay] WebSocket relay server running on port 3055
[Relay] Health check: http://localhost:3055/health
[vibe-design] Relay ready on ws://localhost:3055
[vibe-design] Waiting for Figma Plugin and MCP server to connect...
```

> **验证**：浏览器访问 http://localhost:3055/health 应返回 `{"status":"ok",...}`

> **注意**：保持该终端窗口运行，不要关闭。

### 自定义端口

如需修改默认端口（3055），设置环境变量：

```bash
# Windows PowerShell
$env:VIBE_DESIGN_PORT=9090; node apps/local/dist/relay.js

# macOS / Linux
VIBE_DESIGN_PORT=9090 node apps/local/dist/relay.js
```

⚠️ 修改端口后 Figma Plugin 中也需要对应修改连接地址，Plugin 默认硬编码为 `ws://localhost:3055`。

---

## 第 2 步：安装并连接 Figma Plugin

### 安装 Plugin

1. 打开 Figma Desktop（必须是桌面版，网页版不支持 localhost 连接）
2. 进入任意设计文件
3. 菜单 → **Plugins** → **Development** → **Import plugin from manifest…**
4. 选择项目中的 manifest 文件：
   ```
   d:\codespace\figma-pilot\packages\plugin\manifest.json
   ```

### 使用 Plugin

1. 在 Figma 中运行 Plugin：**Plugins** → **Development** → **design-pilot**
2. Plugin UI 出现后，切换到 **Local** 模式（如果默认是 Cloud 模式）
3. Plugin 会自动连接到 `ws://localhost:3055`
4. 连接成功后状态指示会变为已连接

> **连接失败？** 检查 Relay 是否正在运行（第 1 步）。Plugin 有自动重连机制，如果 Relay 后启动也会自动连上。

---

## 第 3 步：配置 AI 编辑器 MCP

MCP Server 通过 stdio 协议与 AI 编辑器通信。以下是各编辑器的配置方法：

### Cursor

编辑 Cursor MCP 配置文件（`~/.cursor/mcp.json` 或项目下 `.cursor/mcp.json`）：

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["d:\\codespace\\figma-pilot\\apps\\local\\dist\\index.js"]
    }
  }
}
```

### Claude Desktop

编辑 `claude_desktop_config.json`：

- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["d:\\codespace\\figma-pilot\\apps\\local\\dist\\index.js"]
    }
  }
}
```

### Windsurf

编辑 `~/.codeium/windsurf/mcp_config.json`：

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["d:\\codespace\\figma-pilot\\apps\\local\\dist\\index.js"]
    }
  }
}
```

### CodeBuddy / VS Code 类编辑器

在 `.vscode/mcp.json` 或编辑器对应的 MCP 配置中添加：

```json
{
  "servers": {
    "vibe-design": {
      "type": "stdio",
      "command": "node",
      "args": ["d:\\codespace\\figma-pilot\\apps\\local\\dist\\index.js"]
    }
  }
}
```

### 自定义端口 / Channel

如果修改了 Relay 端口，MCP 启动时需要传入对应环境变量：

```json
{
  "mcpServers": {
    "vibe-design": {
      "command": "node",
      "args": ["d:\\codespace\\figma-pilot\\apps\\local\\dist\\index.js"],
      "env": {
        "VIBE_DESIGN_PORT": "9090",
        "VIBE_DESIGN_CHANNEL": "my-channel"
      }
    }
  }
}
```

---

## 完整启动流程 Checklist

```
☐ 1. npm run build                               # 构建（首次或代码变更后）
☐ 2. node apps/local/dist/relay.js                # 启动 Relay (保持运行)
☐ 3. Figma → Plugin → design-pilot → Local 模式    # 连接 Plugin
☐ 4. 打开 AI 编辑器，MCP 自动启动                     # AI 开始工作
```

---

## 常见问题

### Q: MCP 工具调用报 DISCONNECTED 错误

**原因**：Relay 未启动，或 Figma Plugin 未连接。

**解决**：
1. 确认 Relay 正在运行：`curl http://localhost:3055/health`
2. 确认 Figma Plugin 已连接到 Local 模式
3. MCP Server 有自动重连机制，Relay 恢复后会自动重连

### Q: Figma Plugin 连不上 Relay

**排查**：
1. 确认使用的是 **Figma Desktop**（不是网页版）
2. 确认 Relay 端口（默认 3055）没被其他进程占用
3. 确认 Plugin 处于 **Local** 模式（不是 Cloud 模式）

### Q: 端口被占用

```bash
# Windows - 查看 3055 端口占用
netstat -ano | findstr :3055

# 杀掉占用进程或改用其他端口
$env:VIBE_DESIGN_PORT=3056; node apps/local/dist/relay.js
```

### Q: 重新构建后需要重启什么？

- 修改了 `packages/plugin` → 需要在 Figma 中重新加载 Plugin
- 修改了 `apps/local` → 需要重启 Relay 和重新触发 MCP
- 修改了 `packages/relay` 或 `packages/mcp-server` → `npm run build` 后重启 Relay

---

## 环境变量参考

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VIBE_DESIGN_PORT` | `3055` | Relay 监听端口（Relay 和 MCP Server 共用） |
| `VIBE_DESIGN_CHANNEL` | `default` | 通信频道 ID |
