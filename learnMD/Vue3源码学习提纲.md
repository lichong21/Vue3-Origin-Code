# Vue 3 源码学习提纲

## 🏗️ 整体架构概览

### 模块划分 (Monorepo结构)
- **@vue/reactivity**: 响应式系统核心
- **@vue/runtime-core**: 平台无关运行时
- **@vue/runtime-dom**: 浏览器运行时
- **@vue/compiler-core**: 编译器核心
- **@vue/compiler-dom**: DOM编译器
- **@vue/compiler-sfc**: 单文件组件编译器
- **@vue/server-renderer**: 服务端渲染
- **@vue/shared**: 共享工具函数
- **vue**: 完整版本(运行时+编译器)

### 核心设计理念
- **模块化**: 各模块职责单一，可独立使用
- **平台无关**: 核心逻辑与平台解耦
- **性能优化**: 编译时优化 + 运行时优化
- **类型友好**: 完整的TypeScript支持

## 🎯 推荐学习路径

### 第一阶段：响应式系统 (@vue/reactivity)
**学习重点**: 理解Vue 3响应式原理的核心实现

#### 核心概念
1. **Proxy-based响应式**
   - `reactive()` - 深度响应式对象
   - `shallowReactive()` - 浅层响应式
   - `readonly()` / `shallowReadonly()` - 只读代理

2. **Ref系统**
   - `ref()` - 基本类型响应式
   - `shallowRef()` - 浅层ref
   - `customRef()` - 自定义ref
   - `toRef()` / `toRefs()` - 对象属性转ref

3. **副作用系统**
   - `ReactiveEffect` - 副作用类核心
   - `track()` / `trigger()` - 依赖追踪与触发
   - `effect()` - 副作用函数
   - `computed()` - 计算属性实现

4. **作用域管理**
   - `EffectScope` - 副作用作用域
   - 依赖清理机制

#### 关键源码文件
```
packages/reactivity/src/
├── reactive.ts      // 响应式对象创建
├── ref.ts          // ref实现
├── effect.ts       // 副作用系统
├── computed.ts     // 计算属性
├── reactiveEffect.ts // 核心依赖追踪
└── effectScope.ts   // 作用域管理
```

### 第二阶段：运行时核心 (@vue/runtime-core)
**学习重点**: 组件系统和虚拟DOM的实现

#### 核心概念
1. **组件系统**
   - `ComponentInternalInstance` - 组件实例结构
   - 组件生命周期管理
   - Props/Emits处理
   - 插槽(Slots)系统

2. **虚拟DOM**
   - `VNode` 数据结构
   - `ShapeFlags` / `PatchFlags` 优化标记
   - Diff算法实现
   - 渲染器(Renderer)架构

3. **调度系统**
   - `nextTick()` 实现
   - 更新队列管理
   - 异步更新机制

4. **内置组件**
   - `Teleport` - 传送门
   - `Suspense` - 异步组件边界
   - `KeepAlive` - 组件缓存
   - `Transition` - 过渡动画

#### 关键源码文件
```
packages/runtime-core/src/
├── component.ts           // 组件实例
├── vnode.ts              // 虚拟DOM
├── renderer.ts           // 渲染器
├── scheduler.ts          // 调度器
├── apiDefineComponent.ts // defineComponent
└── components/           // 内置组件
    ├── Teleport.ts
    ├── Suspense.ts
    └── KeepAlive.ts
```

### 第三阶段：运行时DOM (@vue/runtime-dom)
**学习重点**: 浏览器平台的具体实现

#### 核心概念
1. **DOM操作封装**
   - 节点操作API
   - 属性/事件处理
   - 样式处理

2. **平台特定功能**
   - 事件系统
   - v-model实现
   - 过渡动画

#### 关键源码文件
```
packages/runtime-dom/src/
├── index.ts          // 主入口
├── nodeOps.ts        // DOM操作
├── patchProp.ts      // 属性更新
└── components/       // DOM特定组件
```

### 第四阶段：编译系统
**学习重点**: 模板编译的完整流程

#### 4.1 编译器核心 (@vue/compiler-core)
1. **编译流程**
   - `baseParse()` - 模板解析为AST
   - `transform()` - AST转换优化
   - `generate()` - 代码生成

2. **AST结构**
   - 节点类型定义
   - 节点创建函数
   - 遍历和操作工具

3. **转换器系统**
   - 内置转换器
   - 指令处理
   - 静态提升优化

#### 4.2 DOM编译器 (@vue/compiler-dom)
1. **DOM特定转换**
   - v-model转换
   - v-on事件处理
   - v-show实现

#### 4.3 SFC编译器 (@vue/compiler-sfc)
1. **单文件组件解析**
   - `<template>` 编译
   - `<script>` 处理
   - `<style>` scoped样式
   - `<script setup>` 语法糖

### 第五阶段：高级特性
**学习重点**: 复杂场景和优化机制

#### 关键技术
1. **服务端渲染** (@vue/server-renderer)
   - 同构渲染原理
   - 流式渲染
   - 客户端激活

2. **开发工具集成**
   - HMR热更新
   - DevTools支持
   - 错误处理

3. **Vue 2兼容层**
   - 迁移策略
   - 兼容性处理

## 🛠️ 学习方法建议

### 1. 准备工作
- 克隆源码：`git clone https://github.com/vuejs/core.git`
- 安装依赖：`pnpm install`
- 熟悉构建脚本：`pnpm dev`

### 2. 调试技巧
```bash
# 开发模式运行特定模块
pnpm dev reactivity
pnpm dev runtime-core

# 运行测试了解API行为
pnpm test reactivity
pnpm test runtime-core
```

### 3. 源码阅读策略
- **从测试开始**: 测试用例展示了API的预期行为
- **关注核心流程**: 先理解主流程，再深入细节
- **对比Vue 2**: 理解设计改进的原因
- **实践验证**: 写小Demo验证理解

### 4. 重点关注的设计模式
- **发布订阅模式**: 响应式系统
- **代理模式**: Proxy-based响应式
- **工厂模式**: 组件创建
- **策略模式**: 不同平台的渲染策略
- **观察者模式**: 组件更新机制

### 5. 性能优化亮点
- **编译时优化**: 静态提升、死代码消除
- **运行时优化**: PatchFlag、Block tree
- **内存优化**: WeakMap缓存、作用域清理
- **包体积优化**: Tree-shaking友好的模块设计

## 📚 推荐阅读顺序

1. **入门**: `packages/vue/src/index.ts` - 了解完整版本构成
2. **响应式**: `packages/reactivity/src/reactive.ts` → `effect.ts` → `ref.ts`
3. **运行时**: `packages/runtime-core/src/component.ts` → `vnode.ts` → `renderer.ts`
4. **编译器**: `packages/compiler-core/src/compile.ts` → `parser.ts` → `transform.ts`
5. **整合**: `packages/vue/examples/` - 查看完整示例

## 🔍 深度学习建议

### 响应式系统深入
- 理解Proxy与Object.defineProperty的区别
- 掌握依赖收集的时机和方式
- 学习副作用函数的调度机制
- 理解计算属性的缓存策略

### 组件系统深入
- 掌握组件实例的创建和初始化流程
- 理解Props的响应式处理
- 学习插槽的编译和运行时处理
- 掌握生命周期钩子的执行时机

### 渲染器深入
- 理解虚拟DOM的设计思想
- 掌握Diff算法的具体实现
- 学习patch过程的优化策略
- 理解渲染器的可扩展性设计

### 编译器深入
- 理解AST的结构和遍历方式
- 掌握各种指令的编译处理
- 学习静态分析和优化技术
- 理解SFC的编译流程

通过这个学习路径，你将能够深入理解Vue 3的设计思想和实现细节，为你的Vue开发技能和前端架构能力带来质的提升！

---

*本学习提纲基于Vue 3.4.21版本源码分析整理*
