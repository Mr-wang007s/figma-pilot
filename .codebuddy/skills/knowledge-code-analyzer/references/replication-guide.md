# 代码复刻与扩展指南

## 复刻策略选择

### 策略 A：全量复制（Clone & Modify）
**适用场景**: 
- 需要快速启动独立项目
- 原代码量较小（< 20 文件）
- 修改范围较大

**步骤**:
1. 完整复制源代码
2. 修改 package.json 等配置
3. 逐文件定制修改
4. 删除不需要的部分

### 策略 B：骨架复刻（Skeleton Replication）
**适用场景**:
- 学习目的，需要深度理解
- 只需要核心架构，不需要所有功能
- 需要重写大部分业务逻辑

**步骤**:
1. 复制类型定义文件
2. 复制接口和抽象层
3. 重写业务逻辑实现
4. 逐步补充功能

### 策略 C：接口兼容（Interface-Compatible）
**适用场景**:
- 需要替换现有模块
- 必须保持 API 兼容
- 内部实现需要完全重写

**步骤**:
1. 提取所有公开接口/类型
2. 编写接口测试
3. 全新实现
4. 通过接口测试验证兼容性

## 复刻优先级规则

按以下顺序创建文件：

1. **P0 - 类型和接口** (`types.ts`, `interfaces/`)
   - 所有 interface/type 定义
   - 枚举/常量映射

2. **P0 - 配置文件** (`package.json`, `tsconfig.json`)
   - 依赖声明
   - 构建配置

3. **P1 - 工具函数** (`utils.ts`, `helpers/`)
   - 纯函数优先
   - 无副作用的工具

4. **P1 - 常量和定义** (`define.ts`, `constants/`)
   - 全局常量
   - 配置映射

5. **P2 - 核心业务逻辑** (按依赖顺序)
   - 从无依赖模块开始
   - 逐步到高依赖模块

6. **P2 - 入口和胶水代码** (`index.ts`)
   - 统一导出
   - 模块编排

7. **P3 - 测试** (`*.test.ts`, `*.spec.ts`)
   - 单元测试
   - 集成测试

## 扩展模式

### 新增事件处理器（Handler Pattern）

当现有代码使用 switch/case 或 handler map 模式时：

```typescript
// 1. 在类型定义中新增事件类型
type NewEventType = {
  // ...新字段
};

// 2. 在 handler 文件中添加处理函数
function handleNewEvent(notification: SessionEvents['sessionUpdate'], store: StoreAccessor) {
  // 实现逻辑
}

// 3. 在 switch/case 中注册
case 'new_event':
  handleNewEvent(notification, store);
  break;
```

### 新增状态字段（Store Extension）

```typescript
// 1. 在 types.ts 中扩展 State 接口
interface ExtendedState extends BaseState {
  newField: NewType;
}

// 2. 在 store 初始化中添加默认值
const initialState = {
  ...baseInitialState,
  newField: defaultValue,
};

// 3. 在相关 handler 中使用
store.setState((draft) => {
  draft.newField = newValue;
});
```

### 新增回调钩子（Callback Hook）

```typescript
// 1. 在回调接口中添加
interface Callbacks {
  onNewEvent?: (data: EventData) => void;
}

// 2. 在适当位置触发
store.getState()._callbacks.onNewEvent?.(eventData);
```

## 复刻质量检查清单

完成复刻后，逐项检查：

- [ ] 所有类型定义是否完整复制
- [ ] 导出接口是否与原始一致
- [ ] 依赖包版本是否匹配
- [ ] 构建配置是否正确
- [ ] 无 TypeScript 编译错误
- [ ] 无运行时错误
- [ ] 核心功能是否可用
- [ ] 扩展点是否正确暴露
- [ ] 错误处理是否完整
- [ ] 日志/调试信息是否适当
