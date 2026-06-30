---
name: figma-plugin-custom-baseurl
overview: 为 Figma 插件添加开发者可手动编辑 baseUrl 的功能，默认 production 模式，dev mode 下可自由输入任意 URL（支持 localhost、PR 临时环境等），同时更新 manifest.json 的 devAllowedDomains 以支持 PR 环境域名通配。
todos:
  - id: update-config-manifest
    content: 更新 config.ts 移除 development 环境，更新 manifest.json 的 devAllowedDomains 添加 *.up.railway.app 通配符
    status: completed
  - id: extend-hook-custom-url
    content: 在 use-plugin-store.ts 中新增 setCustomUrl 方法，支持任意 URL 切换与持久化，导出 cloudBaseUrl 给 UI 使用
    status: completed
    dependencies:
      - update-config-manifest
  - id: create-dev-toolbar
    content: 创建 DevToolbar.tsx 组件（URL 输入框 + Production/Local 快捷按钮 + Apply），删除 EnvSelector.tsx，更新 App.tsx 集成
    status: completed
    dependencies:
      - extend-hook-custom-url
  - id: sync-legacy-ui
    content: 同步更新 src/ui.html 中的 ENV_CONFIG 和环境切换逻辑，移除 development 环境，添加自定义 URL 输入能力
    status: completed
    dependencies:
      - update-config-manifest
  - id: build-verify
    content: 执行构建验证（build:shared + build:server + build:figma-plugin），确保无编译错误
    status: completed
    dependencies:
      - create-dev-toolbar
      - sync-legacy-ui
---

## 用户需求

Figma 插件当前只有在 dev mode 下才能切换环境（Local / Prod / Dev），且无法连接 Railway PR 临时环境（如 `figma-pilot-figma-pilot-pr-6.up.railway.app`）。用户希望改造环境切换机制。

## 产品概述

将 Figma 插件的环境管理改为：默认以 Production 模式运行，仅开发者（dev mode）可见一个可手动编辑的 BaseURL 输入框，通过它灵活连接任意环境（localhost、PR 临时环境等），替代原来硬编码的三按钮环境选择器。

## 核心功能

1. **默认 Production 模式** -- 普通用户打开插件直接连接 production 环境，不显示任何环境切换 UI
2. **Dev Mode 自定义 URL 输入** -- dev mode 下显示一个可编辑的 BaseURL 输入框，预填 production 地址，支持手动修改为任意 URL（localhost:3000、PR 环境域名等）
3. **快捷预设切换** -- 在输入框旁保留 Production / Local 两个快捷按钮，点击可快速填充对应预设地址
4. **Apply 触发重连** -- 修改 URL 后点击 Apply 按钮（或回车），触发断开当前连接 -> 更新 baseUrl -> 获取 token -> 自动连接的完整流程
5. **URL 持久化** -- 自定义 URL 保存到 localStorage，下次打开插件自动恢复
6. **manifest.json 通配符白名单** -- devAllowedDomains 添加 `*.up.railway.app` 通配符，允许 dev mode 下访问所有 Railway PR 临时环境域名

## 技术栈

- 前端框架：React 18 + TypeScript + Tailwind CSS（沿用现有）
- 构建工具：Vite 6 + vite-plugin-singlefile（沿用现有）
- 状态管理：useReducer + useRef（沿用现有 `use-plugin-store.ts` 模式）

## 实现方案

### 核心策略

用一个可编辑的 BaseURL 输入框替代原有的三按钮环境选择器（EnvSelector），同时在 hook 层增加 `setCustomUrl` 方法支持任意 URL 切换。

### 关键技术决策

1. **EnvSelector 改造为 DevToolbar 组件**：删除原有的三按钮环境选择器，新建 `DevToolbar` 组件，包含一个可编辑的 URL 输入框 + Production / Local 两个快捷预设按钮 + Apply 按钮。只在 `isDevMode` 时渲染。

2. **状态管理扩展**：在 reducer 中复用现有的 `SET_CLOUD_URL` action，新增 `setCustomUrl(url)` 方法封装完整的切换流程（disconnect -> SET_CLOUD_URL -> SET_ENV='custom' -> SET_TOKEN=null -> fetchToken -> connect）。currentEnv 新增 `'custom'` 值表示用户输入了非预设地址。

3. **manifest.json 通配符域名**：在 `devAllowedDomains` 中使用 `https://*.up.railway.app` 和 `wss://*.up.railway.app`，覆盖所有 Railway PR 环境。Figma 的 devAllowedDomains 支持 `*` 通配符。

4. **URL 持久化**：自定义 URL 保存到 `localStorage('vibe-design-custom-url')`，初始化时如果处于 dev mode 则恢复。

5. **旧版 ui.html 同步更新**：`src/ui.html` 中的内联 JS 也需要同步修改 ENV_CONFIG 和环境切换逻辑，保持一致性。

### 实现备注

- **性能**：DevToolbar 组件通过 props 传入 currentUrl 和 onApply，避免不必要的 re-render。输入框使用本地 state 管理输入中的值，仅在 Apply 时触发全局状态更新。
- **向后兼容**：保留 `ENV_CONFIG` 中的 production/local 条目作为预设，`switchEnv` 方法仍然可用。新增的 `setCustomUrl` 是扩展而非替换。
- **错误处理**：Apply 前验证 URL 格式（以 http:// 或 https:// 开头），无效 URL 不触发切换。
- **简化 ENV_CONFIG**：移除 `development` 环境条目（已删除该 Railway 环境），只保留 `local` 和 `production`。

## 架构设计

```mermaid
graph TD
    A[App.tsx] --> B{isDevMode?}
    B -- Yes --> C[DevToolbar]
    B -- No --> D[直接连 Production]
    C --> E[URL 输入框]
    C --> F[Production 快捷按钮]
    C --> G[Local 快捷按钮]
    C --> H[Apply 按钮]
    E --> I[setCustomUrl]
    F --> I
    G --> I
    I --> J[disconnect -> SET_CLOUD_URL -> fetchToken -> connect]
```

## 目录结构

```
apps/figma-plugin/
├── manifest.json                              # [MODIFY] devAllowedDomains 添加 *.up.railway.app 通配符
├── ui-src/
│   ├── config.ts                              # [MODIFY] 移除 development 环境，保留 local + production 两个预设
│   ├── components/
│   │   ├── EnvSelector.tsx                    # [DELETE] 删除旧的三按钮环境选择器
│   │   └── DevToolbar.tsx                     # [NEW] Dev mode 下的 URL 编辑工具栏，包含输入框、预设快捷按钮、Apply 按钮
│   ├── hooks/
│   │   └── use-plugin-store.ts                # [MODIFY] 新增 setCustomUrl 方法；初始化时恢复自定义 URL；移除对 development 环境的引用
│   └── App.tsx                                # [MODIFY] 用 DevToolbar 替换 EnvSelector，传入 cloudBaseUrl 和 setCustomUrl
├── src/
│   └── ui.html                                # [MODIFY] 同步更新旧版 UI 的环境配置和切换逻辑
```