# 代码分析模式参考

## 常见前端/TypeScript 设计模式识别清单

### 1. 状态管理模式

#### Store 模式（Zustand/Redux-like）
**特征**:
- `create()` 或 `createStore()` 调用
- `getState()` / `setState()` 方法对
- `subscribe()` 订阅机制
- immer 的 `WritableDraft` 类型使用

**分析要点**:
- Store 的状态结构（扁平 vs 嵌套）
- 状态更新方式（直接赋值 vs immer 不可变更新）
- 派生状态 / selector 使用
- 中间件链

#### 发布-订阅模式（Event Emitter）
**特征**:
- `.on()` / `.off()` / `.emit()` 方法
- `addEventListener` / `removeEventListener`
- 事件名称字符串常量
- 回调函数注册

**分析要点**:
- 事件类型枚举
- 事件数据结构
- 监听器生命周期管理
- 内存泄漏风险

#### 响应式模式（Reactive）
**特征**:
- Observable / Subject / BehaviorSubject
- `.pipe()` / `.subscribe()`
- `useEffect` + 依赖数组
- Signal / Ref / Computed

### 2. 数据流模式

#### 流式处理（Streaming）
**特征**:
- SSE (Server-Sent Events) 处理
- WebSocket 消息处理
- chunk 拼接逻辑
- 增量更新 vs 全量替换

**分析要点**:
- 数据分片策略
- 重连机制
- 背压处理
- 错误恢复

#### 消息队列模式
**特征**:
- 消息入队/出队
- FIFO/优先级处理
- 消息确认机制

### 3. 组件模式

#### 高阶组件（HOC）
**特征**:
- 函数接收组件返回新组件
- `with` 前缀命名
- Props 透传

#### Hooks 组合模式
**特征**:
- `use` 前缀的自定义 Hook
- 状态 + 副作用封装
- 返回值解构

#### 复合组件模式
**特征**:
- Parent + Child 组件组合
- Context 共享状态
- `children` prop 渲染

### 4. 架构模式

#### 分层架构
**识别方法**:
```
types.ts     → 类型定义层
utils.ts     → 工具函数层  
store.ts     → 状态管理层
handlers.ts  → 业务逻辑层
hooks.ts     → 视图连接层
components/  → UI 表现层
```

#### 事件驱动架构
**识别方法**:
- 核心事件总线
- Handler 注册/分发
- 事件类型 switch/case

#### 插件架构
**识别方法**:
- 插件注册接口
- 生命周期钩子
- 配置注入

### 5. 错误处理模式

#### 守卫模式（Guard Clauses）
```typescript
if (!data) return;
if (isNil(value)) return;
```

#### Result 模式
```typescript
type Result<T> = { success: true; data: T } | { success: false; error: string };
```

#### 错误边界
```typescript
try { ... } catch (err) { logger.warn(...); }
```

## TypeScript 特有模式

### 类型守卫（Type Guards）
```typescript
function isUser(obj: unknown): obj is User { ... }
```

### 映射类型（Mapped Types）
```typescript
type StatusMap = Record<string, string>;
const TOOL_STATUS_MAP: StatusMap = { ... };
```

### 条件类型 + Extract
```typescript
type ToolCallBlock = Extract<AssistantMessageContent, { type: 'tool-call' }>;
```

### 类型断言辅助
```typescript
as SessionUpdateChunk['agent_message_chunk']
```

## 分析检查清单

对每个源文件，检查以下项目：

- [ ] 文件职责（单一职责原则）
- [ ] 导出接口完整性
- [ ] 依赖方向（是否有反向依赖）
- [ ] 状态管理方式
- [ ] 副作用处理
- [ ] 错误处理策略
- [ ] 类型安全程度
- [ ] 可测试性评估
- [ ] 代码复用度
- [ ] 注释和文档完整性
