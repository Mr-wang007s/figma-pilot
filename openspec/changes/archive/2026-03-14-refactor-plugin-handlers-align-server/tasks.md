# Tasks: Refactor Plugin Handlers — Align with Server Tool Domains

## Task 1: 创建 `handlers/editor-state.ts` ✅

**File**: `src/plugin/handlers/editor-state.ts` (新建)

**Changes**:
- 从 `editor.ts` 提取 `GET_EDITOR_STATE` handler（原 L4-L28）
- 导出函数: `registerEditorStateHandlers()`
- 导入: `registerHandler` from `./index.js`

**Acceptance**:
- 文件包含完整的 `GET_EDITOR_STATE` 实现
- 导出函数签名: `export function registerEditorStateHandlers(): void`

---

## Task 2: 创建 `handlers/viewport.ts` ✅

**File**: `src/plugin/handlers/viewport.ts` (新建)

**Changes**:
- 从 `editor.ts` 提取 `SET_VIEWPORT` handler（原 L30-L53）
- 导出函数: `registerViewportHandlers()`
- 导入: `registerHandler` from `./index.js`

**Acceptance**:
- 文件包含完整的 `SET_VIEWPORT` 实现
- 导出函数签名: `export function registerViewportHandlers(): void`

---

## Task 3: 更新 `handlers/index.ts` 注册中心 ✅

**File**: `src/plugin/handlers/index.ts`

**Changes**:
- 移除: `import { registerEditorHandlers } from './editor.js'`
- 新增: `import { registerEditorStateHandlers } from './editor-state.js'`
- 新增: `import { registerViewportHandlers } from './viewport.js'`
- 移除: `registerEditorHandlers()` 调用
- 新增: `registerEditorStateHandlers()` 调用
- 新增: `registerViewportHandlers()` 调用

**Acceptance**:
- 11 个 register 函数全部调用（原 10 个 - 1 + 2 = 11）
- 14 个 CommandType 全部正确注册

---

## Task 4: 删除 `handlers/editor.ts` + 构建验证 ✅

**File**: `src/plugin/handlers/editor.ts` (删除)

**Changes**:
- 确认 Task 1-3 完成后删除
- 运行 `npm run build` 验证

**Acceptance**:
- `editor.ts` 已删除
- `tsc --noEmit` 通过
- `npm run build` 通过
- 无残留引用

---

## Implementation Order

```
Task 1 (editor-state.ts) ─┐
                           ├──► Task 3 (index.ts) ──► Task 4 (删除 + 验证)
Task 2 (viewport.ts) ─────┘
```

Task 1 和 Task 2 可并行。Task 3 依赖 1+2。Task 4 依赖 3。

## Estimated Effort

| Task | 复杂度 | 预估时间 |
|------|--------|---------|
| Task 1 | 低 | 2 min |
| Task 2 | 低 | 2 min |
| Task 3 | 低 | 2 min |
| Task 4 | 低 | 3 min |
| **Total** | | **~9 min** |
