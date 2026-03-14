# Proposal: Refactor Plugin Handlers — Align with Server Tool Domains

## Summary

将 plugin 端的 `handlers/editor.ts` 按 server 端 tool 域分组拆分为 `editor-state.ts`（read 域）和 `viewport.ts`（export 域），消除唯一的跨域 handler 文件，使 plugin handlers 与 server tools 的 5 域划分完全对称。

## Motivation

### 现状问题

在上一轮重构中，server 端 `tools/index.ts`（524行）已按功能域拆分为 5 个模块：

| Server 模块 | 包含 Tools |
|-------------|-----------|
| `design-tools.ts` | `batch_design` |
| `read-tools.ts` | `batch_get`, `get_screenshot`, `snapshot_layout`, `get_editor_state` |
| `style-tools.ts` | `get_variables`, `set_variables`, `get_local_styles`, `get_local_components` |
| `canvas-tools.ts` | `find_empty_space_on_canvas`, `search_all_unique_properties`, `replace_all_matching_properties` |
| `export-tools.ts` | `export_nodes`, `set_viewport` |

Plugin 端有 10 个 handler 文件，其中 `editor.ts` 同时处理 `GET_EDITOR_STATE`（read 域）和 `SET_VIEWPORT`（export 域），是唯一一个跨越两个 server 域的 handler 文件。

### 为什么拆分

1. **对称性** — server 端 `read-tools` 对应 plugin 端 `batch-get + screenshot + layout + editor-state`，`export-tools` 对应 `export + viewport`，开发者可以直接从 server tool 文件名导航到对应的 plugin handler
2. **职责单一** — `GET_EDITOR_STATE`（纯读取）和 `SET_VIEWPORT`（写入操作）在语义上属于不同域，拆分后每个文件只关注一个域
3. **改动极小** — 只拆 1 个文件为 2 个文件 + 更新注册中心，零功能变更

## Scope

### In Scope

1. 将 `handlers/editor.ts` 拆分为 `handlers/editor-state.ts` + `handlers/viewport.ts`
2. 更新 `handlers/index.ts` 注册中心
3. 删除 `handlers/editor.ts`

### Out of Scope

- Server 端 tool 定义（已完成重构）
- 其他 plugin handler 文件的变更
- 功能逻辑的修改
- 子目录分组（项目规模暂不需要）

## Success Criteria

- [ ] `editor.ts` 被删除，拆分为 `editor-state.ts` 和 `viewport.ts`
- [ ] `handlers/index.ts` 注册正确更新
- [ ] 所有 14 个 CommandType 仍正确注册
- [ ] `npm run build` 通过
- [ ] Plugin 端 handler 与 server 端 tool 域 1:N 完全对称，无跨域
