# Design: Refactor Plugin Handlers — Align with Server Tool Domains

## Architecture Decision

**以 Server 分组为准拆分 editor.ts**，采用平铺文件结构（不引入子目录）。

### 理由

- 两端的分组逻辑本质不同：Server 按 "LLM 使用意图" 分组，Plugin 按 "Figma API 实现复杂度" 分组
- 但 `editor.ts` 是唯一一个跨两个 server 域的文件，拆分它可以消除映射歧义
- Plugin 端总共 ~930 行 / 11 个文件，平铺结构足够清晰，不需要子目录

## Handler 域映射（拆分后）

```
 Server tools/              CommandType              Plugin handlers/
╔══════════════════╗                               ╔═══════════════════════╗
║ design-tools.ts  ║─── BATCH_DESIGN ────────────▶║ batch-design.ts       ║
╠══════════════════╣                               ╠═══════════════════════╣
║                  ║─── BATCH_GET ───────────────▶║ batch-get.ts          ║
║ read-tools.ts    ║─── GET_SCREENSHOT ─────────▶║ screenshot.ts         ║
║                  ║─── SNAPSHOT_LAYOUT ────────▶║ layout.ts             ║
║                  ║─── GET_EDITOR_STATE ──────▶║ editor-state.ts 🆕    ║
╠══════════════════╣                               ╠═══════════════════════╣
║                  ║─── GET_VARIABLES ─────────▶║ variables.ts          ║
║ style-tools.ts   ║─── SET_VARIABLES ─────────▶║ variables.ts          ║
║                  ║─── GET_LOCAL_STYLES ──────▶║ styles.ts             ║
║                  ║─── GET_LOCAL_COMPONENTS ──▶║ styles.ts             ║
╠══════════════════╣                               ╠═══════════════════════╣
║                  ║─── FIND_EMPTY_SPACE ─────▶║ canvas.ts             ║
║ canvas-tools.ts  ║─── SEARCH_PROPERTIES ────▶║ properties.ts         ║
║                  ║─── REPLACE_PROPERTIES ───▶║ properties.ts         ║
╠══════════════════╣                               ╠═══════════════════════╣
║ export-tools.ts  ║─── EXPORT_NODES ─────────▶║ export.ts             ║
║                  ║─── SET_VIEWPORT ─────────▶║ viewport.ts 🆕        ║
╚══════════════════╝                               ╚═══════════════════════╝
```

## 文件变更

### 新增: `handlers/editor-state.ts`

从 `editor.ts` 提取 `GET_EDITOR_STATE` handler（L4-L28）。

```typescript
import { registerHandler } from './index.js';

export function registerEditorStateHandlers(): void {
  registerHandler('GET_EDITOR_STATE', async () => {
    // ... 原有逻辑不变
  });
}
```

导出函数命名: `registerEditorStateHandlers`

### 新增: `handlers/viewport.ts`

从 `editor.ts` 提取 `SET_VIEWPORT` handler（L30-L53）。

```typescript
import { registerHandler } from './index.js';

export function registerViewportHandlers(): void {
  registerHandler('SET_VIEWPORT', async (params) => {
    // ... 原有逻辑不变
  });
}
```

导出函数命名: `registerViewportHandlers`

### 修改: `handlers/index.ts`

```diff
- import { registerEditorHandlers } from './editor.js';
+ import { registerEditorStateHandlers } from './editor-state.js';
+ import { registerViewportHandlers } from './viewport.js';

- registerEditorHandlers();
+ registerEditorStateHandlers();
+ registerViewportHandlers();
```

注册总数从 10 个调用变为 11 个调用（拆 1 为 2）。

### 删除: `handlers/editor.ts`

确认 `editor-state.ts` 和 `viewport.ts` 均正确创建并注册后删除。

## 不变的文件

以下 9 个 handler 文件无需任何修改：

| 文件 | 域 | 命令 |
|------|-----|------|
| `batch-design.ts` | design | BATCH_DESIGN |
| `batch-get.ts` | read | BATCH_GET |
| `screenshot.ts` | read | GET_SCREENSHOT |
| `layout.ts` | read | SNAPSHOT_LAYOUT |
| `variables.ts` | style | GET_VARIABLES, SET_VARIABLES |
| `styles.ts` | style | GET_LOCAL_STYLES, GET_LOCAL_COMPONENTS |
| `canvas.ts` | canvas | FIND_EMPTY_SPACE_ON_CANVAS |
| `properties.ts` | canvas | SEARCH_ALL_UNIQUE_PROPERTIES, REPLACE_ALL_MATCHING_PROPERTIES |
| `export.ts` | export | EXPORT_NODES |

## 风险评估

**风险: 极低** — 纯文件拆分，代码逻辑零变更，无新依赖，无接口变更。
