// 核心 API ------------------------------------------------------------------
// Vue.js 运行时核心模块的主要入口文件，导出所有核心功能

// 导出 Vue 版本号
export const version = __VERSION__
export {
  // 核心响应式 API
  reactive,        // 创建深度响应式对象
  ref,             // 创建响应式引用
  readonly,        // 创建只读代理
  // 响应式工具函数
  unref,           // 获取 ref 的值或返回原始值
  proxyRefs,       // 代理 refs 对象，自动解包 ref
  isRef,           // 检查值是否为 ref
  toRef,           // 基于响应式对象上的一个属性，创建对应的 ref
  toValue,         // 获取值，支持 ref、getter 或原始值
  toRefs,          // 将响应式对象转换为普通对象，每个属性都是 ref
  isProxy,         // 检查对象是否为代理对象
  isReactive,      // 检查对象是否为响应式代理
  isReadonly,      // 检查对象是否为只读代理
  isShallow,       // 检查对象是否为浅层代理
  // 高级响应式 API
  customRef,       // 创建自定义 ref，可控制依赖追踪和触发更新
  triggerRef,      // 手动触发与 shallowRef 关联的副作用
  shallowRef,      // 创建浅层 ref，不对值进行深层响应式转换
  shallowReactive, // 创建浅层响应式对象
  shallowReadonly, // 创建浅层只读代理
  markRaw,         // 标记对象不被转换为代理
  toRaw,           // 返回代理的原始对象
  // 副作用系统
  effect,          // 创建响应式副作用函数
  stop,            // 停止副作用函数
  ReactiveEffect,  // 响应式副作用类
  // 副作用作用域
  effectScope,     // 创建副作用作用域
  EffectScope,     // 副作用作用域类
  getCurrentScope, // 获取当前激活的副作用作用域
  onScopeDispose,  // 在当前作用域被处置时调用回调
} from '@vue/reactivity'
// 计算属性 API
export { computed } from './apiComputed'  // 创建计算属性

// 监听器 API
export {
  watch,            // 侦听数据源变化并执行回调
  watchEffect,      // 立即运行函数，响应式地追踪其依赖
  watchPostEffect,  // 在组件更新后运行的 watchEffect
  watchSyncEffect,  // 同步运行的 watchEffect
} from './apiWatch'

// 生命周期钩子 API
export {
  onBeforeMount,    // 在组件挂载之前调用
  onMounted,        // 在组件挂载之后调用
  onBeforeUpdate,   // 在组件更新之前调用
  onUpdated,        // 在组件更新之后调用
  onBeforeUnmount,  // 在组件卸载之前调用
  onUnmounted,      // 在组件卸载之后调用
  onActivated,      // 在 keep-alive 组件激活时调用
  onDeactivated,    // 在 keep-alive 组件失活时调用
  onRenderTracked,  // 在组件渲染过程中追踪到响应式依赖时调用
  onRenderTriggered,// 在响应式依赖的变更触发组件重新渲染时调用
  onErrorCaptured,  // 在捕获了后代组件传递的错误时调用
  onServerPrefetch, // 在服务端渲染期间预取异步数据
} from './apiLifecycle'

// 依赖注入 API
export { provide, inject, hasInjectionContext } from './apiInject'  // 提供/注入依赖

// 调度器 API
export { nextTick } from './scheduler'  // 等待下一次 DOM 更新刷新的工具方法

// 组件定义 API
export { defineComponent } from './apiDefineComponent'      // 定义组件的工厂函数
export { defineAsyncComponent } from './apiAsyncComponent'  // 定义异步组件

// Setup 助手函数
export { useAttrs, useSlots } from './apiSetupHelpers'  // 访问 attrs 和 slots
export { useModel } from './helpers/useModel'            // 创建双向绑定的模型引用

// <script setup> API ----------------------------------------------------------
// 这些 API 主要用于类型检查和编译时的警告，在运行时基本为空操作

export {
  // 编译时宏，仅用于类型检查和警告
  defineProps,     // 定义组件 props（编译时宏）
  defineEmits,     // 定义组件事件（编译时宏）
  defineExpose,    // 定义组件暴露给父组件的属性和方法（编译时宏）
  defineOptions,   // 定义组件选项（编译时宏）
  defineSlots,     // 定义组件插槽类型（编译时宏）
  defineModel,     // 定义双向绑定的 model（编译时宏）
  withDefaults,    // 为 props 提供默认值（编译时宏）
  type DefineProps, // defineProps 的类型
  type ModelRef,   // 模型引用类型
} from './apiSetupHelpers'

/**
 * @internal 内部 API，不建议在用户代码中直接使用
 */
export {
  mergeDefaults,        // 合并默认值（内部使用）
  mergeModels,          // 合并模型（内部使用）
  createPropsRestProxy, // 创建 props 剩余代理（内部使用）
  withAsyncContext,     // 异步上下文包装器（内部使用）
} from './apiSetupHelpers'

// 高级 API ----------------------------------------------------------------

// 获取当前组件实例 - 对高级插件开发很有用
export { getCurrentInstance } from './component'  // 获取当前组件的内部实例

// 原生渲染函数用户使用
export { h } from './h'  // 创建虚拟节点的函数

// 高级渲染函数工具
export { createVNode, cloneVNode, mergeProps, isVNode } from './vnode'
// createVNode: 创建虚拟节点
// cloneVNode: 克隆虚拟节点
// mergeProps: 合并 props
// isVNode: 检查是否为虚拟节点

// 虚拟节点类型
export { Fragment, Text, Comment, Static, type VNodeRef } from './vnode'
// Fragment: 片段节点
// Text: 文本节点
// Comment: 注释节点
// Static: 静态节点
// VNodeRef: 虚拟节点引用类型

// 内置组件
export { Teleport, type TeleportProps } from './components/Teleport'      // 传送门组件
export { Suspense, type SuspenseProps } from './components/Suspense'      // 悬挂组件
export { KeepAlive, type KeepAliveProps } from './components/KeepAlive'   // 缓存组件
export {
  BaseTransition,                  // 基础过渡组件
  BaseTransitionPropsValidators,   // 基础过渡组件的 props 验证器
  type BaseTransitionProps,        // 基础过渡组件的 props 类型
} from './components/BaseTransition'

// 自定义指令使用
export { withDirectives } from './directives'  // 为虚拟节点添加指令

// SSR 上下文
export { useSSRContext, ssrContextKey } from './helpers/useSsrContext'  // 服务端渲染上下文

// 自定义渲染器 API ---------------------------------------------------------

// 创建自定义渲染器和水化渲染器
export { createRenderer, createHydrationRenderer } from './renderer'
// 调度器工具
export { queuePostFlushCb } from './scheduler'  // 将回调函数排队在下一个刷新周期的末尾执行

// 警告系统
import { warn as _warn } from './warning'
export const warn = (__DEV__ ? _warn : NOOP) as typeof _warn  // 开发环境下的警告函数

/** @internal 内部使用 */
export { assertNumber } from './warning'  // 断言参数为数字类型

// 错误处理系统
export {
  handleError,              // 处理错误，调用错误处理函数
  callWithErrorHandling,    // 带错误处理的函数调用
  callWithAsyncErrorHandling, // 带异步错误处理的函数调用
  ErrorCodes,               // 错误码枚举
} from './errorHandling'

// 资源解析工具
export {
  resolveComponent,         // 解析组件
  resolveDirective,         // 解析指令
  resolveDynamicComponent,  // 解析动态组件
} from './helpers/resolveAssets'

// 与运行时编译器集成
export { registerRuntimeCompiler, isRuntimeOnly } from './component'
// registerRuntimeCompiler: 注册运行时编译器
// isRuntimeOnly: 检查是否为仅运行时版本

// 过渡组件工具
export {
  useTransitionState,       // 使用过渡状态
  resolveTransitionHooks,   // 解析过渡钩子
  setTransitionHooks,       // 设置过渡钩子
  getTransitionRawChildren, // 获取过渡的原始子节点
} from './components/BaseTransition'

// 自定义格式化器（用于开发工具）
export { initCustomFormatter } from './customFormatter'

import { ErrorTypeStrings as _ErrorTypeStrings } from './errorHandling'
/**
 * 运行时错误消息字符串。仅在开发环境或 ESM 构建中暴露。
 * @internal 内部使用
 */
export const ErrorTypeStrings = (
  __ESM_BUNDLER__ || __CJS__ || __DEV__ ? _ErrorTypeStrings : null
) as typeof _ErrorTypeStrings

// 开发工具支持
import {
  type DevtoolsHook,
  devtools as _devtools,
  setDevtoolsHook as _setDevtoolsHook,
} from './devtools'

// Vue 开发工具钩子，仅在开发环境或 ESM 构建中可用
export const devtools = (
  __DEV__ || __ESM_BUNDLER__ ? _devtools : undefined
) as DevtoolsHook

// 设置开发工具钩子的函数
export const setDevtoolsHook = (
  __DEV__ || __ESM_BUNDLER__ ? _setDevtoolsHook : NOOP
) as typeof _setDevtoolsHook

// 类型定义 -----------------------------------------------------------------------

import type { VNode } from './vnode'
import type { ComponentInternalInstance } from './component'

// 扩充 Ref 解包保保类型。
// 这些类型不会被自动解包，以避免递归和性能问题
declare module '@vue/reactivity' {
  export interface RefUnwrapBailTypes {
    runtimeCoreBailTypes:
      | VNode  // 虚拟节点不解包
      | {
          // 直接对 ComponentPublicInstance 解包会导致递归
          // 所以使用这个作为保保提示
          $: ComponentInternalInstance
        }
  }
}

export { TrackOpTypes, TriggerOpTypes } from '@vue/reactivity'
export type {
  Ref,
  MaybeRef,
  MaybeRefOrGetter,
  ToRef,
  ToRefs,
  UnwrapRef,
  ShallowRef,
  ShallowUnwrapRef,
  CustomRefFactory,
  ReactiveFlags,
  DeepReadonly,
  ShallowReactive,
  UnwrapNestedRefs,
  ComputedRef,
  WritableComputedRef,
  WritableComputedOptions,
  ComputedGetter,
  ComputedSetter,
  ReactiveEffectRunner,
  ReactiveEffectOptions,
  EffectScheduler,
  DebuggerOptions,
  DebuggerEvent,
  DebuggerEventExtraInfo,
  Raw,
} from '@vue/reactivity'
export type {
  WatchEffect,
  WatchOptions,
  WatchOptionsBase,
  WatchCallback,
  WatchSource,
  WatchStopHandle,
} from './apiWatch'
export type { InjectionKey } from './apiInject'
export type {
  App,
  AppConfig,
  AppContext,
  Plugin,
  ObjectPlugin,
  FunctionPlugin,
  CreateAppFunction,
  OptionMergeFunction,
} from './apiCreateApp'
export type {
  VNode,
  VNodeChild,
  VNodeTypes,
  VNodeProps,
  VNodeArrayChildren,
  VNodeNormalizedChildren,
} from './vnode'
export type {
  Component,
  ConcreteComponent,
  FunctionalComponent,
  ComponentInternalInstance,
  SetupContext,
  ComponentCustomProps,
  AllowedComponentProps,
  ComponentInstance,
} from './component'
export type {
  DefineComponent,
  DefineSetupFnComponent,
  PublicProps,
} from './apiDefineComponent'
export type {
  ComponentOptions,
  ComponentOptionsMixin,
  ComponentOptionsWithoutProps,
  ComponentOptionsWithObjectProps,
  ComponentOptionsWithArrayProps,
  ComponentCustomOptions,
  ComponentOptionsBase,
  ComponentProvideOptions,
  RenderFunction,
  MethodOptions,
  ComputedOptions,
  RuntimeCompilerOptions,
  ComponentInjectOptions,
} from './componentOptions'
export type { EmitsOptions, ObjectEmitsOptions } from './componentEmits'
export type {
  ComponentPublicInstance,
  ComponentCustomProperties,
  CreateComponentPublicInstance,
} from './componentPublicInstance'
export type {
  Renderer,
  RendererNode,
  RendererElement,
  HydrationRenderer,
  RendererOptions,
  RootRenderFunction,
  ElementNamespace,
} from './renderer'
export type { RootHydrateFunction } from './hydration'
export type { Slot, Slots, SlotsType } from './componentSlots'
export type {
  Prop,
  PropType,
  ComponentPropsOptions,
  ComponentObjectPropsOptions,
  ExtractPropTypes,
  ExtractPublicPropTypes,
  ExtractDefaultPropTypes,
} from './componentProps'
export type {
  Directive,
  DirectiveBinding,
  DirectiveHook,
  ObjectDirective,
  FunctionDirective,
  DirectiveArguments,
} from './directives'
export type { SuspenseBoundary } from './components/Suspense'
export type {
  TransitionState,
  TransitionHooks,
} from './components/BaseTransition'
export type {
  AsyncComponentOptions,
  AsyncComponentLoader,
} from './apiAsyncComponent'
export type { HMRRuntime } from './hmr'

// 内部 API ----------------------------------------------------------------

// **重要** 内部 API 可能在版本间无通知地更改，
// 用户代码应避免依赖它们。

// 供编译器生成的代码使用
// 应与 '@vue/compiler-core/src/runtimeHelpers.ts' 保持同步
export {
  withCtx,      // 为渲染函数添加上下文
  pushScopeId,  // 推入作用域 ID
  popScopeId,   // 弹出作用域 ID
  withScopeId,  // 使用作用域 ID
} from './componentRenderContext'

// 渲染辅助函数
export { renderList } from './helpers/renderList'    // 渲染列表
export { toHandlers } from './helpers/toHandlers'    // 转换为事件处理器对象
export { renderSlot } from './helpers/renderSlot'    // 渲染插槽
export { createSlots } from './helpers/createSlots'  // 创建插槽对象
export { withMemo, isMemoSame } from './helpers/withMemo'  // 内存化相关

// 虚拟节点创建和管理
export {
  openBlock,           // 打开块追踪
  createBlock,         // 创建块节点
  setBlockTracking,    // 设置块追踪状态
  createTextVNode,     // 创建文本节点
  createCommentVNode,  // 创建注释节点
  createStaticVNode,   // 创建静态节点
  createElementVNode,  // 创建元素节点
  createElementBlock,  // 创建元素块
  guardReactiveProps,  // 保护响应式 props
} from './vnode'

// 字符串和对象处理工具（从共享模块导入）
export {
  toDisplayString, // 转换为显示字符串
  camelize,        // 转换为驼峰命名
  capitalize,      // 首字母大写
  toHandlerKey,    // 转换为事件处理器键名
  normalizeProps,  // 标准化 props
  normalizeClass,  // 标准化类名
  normalizeStyle,  // 标准化样式
} from '@vue/shared'

// 供测试工具使用
export { transformVNodeArgs } from './vnode'  // 转换虚拟节点参数

// SSR (服务端渲染) -------------------------------------------------------------------------

// **重要** 这些 API 仅为 @vue/server-renderer 暴露，可能在版本间无通知地更改。
// 用户代码不应依赖它们。

import { createComponentInstance, setupComponent } from './component'
import { renderComponentRoot } from './componentRenderUtils'
import { setCurrentRenderingInstance } from './componentRenderContext'
import { isVNode, normalizeVNode } from './vnode'

// SSR 工具函数集合
const _ssrUtils = {
  createComponentInstance,        // 创建组件实例
  setupComponent,                 // 设置组件
  renderComponentRoot,            // 渲染组件根节点
  setCurrentRenderingInstance,    // 设置当前渲染实例
  isVNode,                        // 检查是否为虚拟节点
  normalizeVNode,                 // 标准化虚拟节点
}

/**
 * 供 @vue/server-renderer 使用的 SSR 工具。仅在支持 SSR 的构建中暴露。
 * @internal 内部使用
 */
export const ssrUtils = (__SSR__ ? _ssrUtils : null) as typeof _ssrUtils

// 2.x 兼容性 ------------------------------------------------------------------
// Vue 2.x 的兼容性支持，仅在兼容构建中可用

import { DeprecationTypes as _DeprecationTypes } from './compat/compatConfig'
export type { CompatVue } from './compat/global'           // 兼容版 Vue 类型
export type { LegacyConfig } from './compat/globalConfig'    // 遗留配置类型

import { warnDeprecation } from './compat/compatConfig'
import { createCompatVue } from './compat/global'
import {
  checkCompatEnabled,     // 检查兼容性是否启用
  isCompatEnabled,        // 判断兼容性是否启用
  softAssertCompatEnabled, // 软断言兼容性启用
} from './compat/compatConfig'
import { resolveFilter as _resolveFilter } from './helpers/resolveAssets'
import { NOOP } from '@vue/shared'

/**
 * @internal 仅在兼容构建中暴露
 */
export const resolveFilter = __COMPAT__ ? _resolveFilter : null  // 解析过滤器（Vue 2.x 特性）

// 兼容性工具函数集合
const _compatUtils = {
  warnDeprecation,         // 警告废弃特性
  createCompatVue,         // 创建兼容版 Vue
  isCompatEnabled,         // 判断兼容性是否启用
  checkCompatEnabled,      // 检查兼容性是否启用
  softAssertCompatEnabled, // 软断言兼容性启用
}

/**
 * @internal 仅在兼容构建中暴露
 */
export const compatUtils = (
  __COMPAT__ ? _compatUtils : null
) as typeof _compatUtils

// 废弃特性类型枚举
export const DeprecationTypes = (
  __COMPAT__ ? _DeprecationTypes : null
) as typeof _DeprecationTypes
