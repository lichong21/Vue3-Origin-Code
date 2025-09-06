// h 函数 - Vue.js 的虚拟节点创建 API
// 这是 createVNode 的更友好版本，允许在可能的情况下省略 props

import {
  type Comment,              // 注释节点类型
  type Fragment,             // 片段节点类型
  type Text,                 // 文本节点类型
  type VNode,                // 虚拟节点类型
  type VNodeArrayChildren,   // 虚拟节点数组子节点类型
  type VNodeProps,           // 虚拟节点属性类型
  createVNode,               // 创建虚拟节点的函数
  isVNode,                   // 判断是否为虚拟节点
} from './vnode'
import type { Teleport, TeleportProps } from './components/Teleport'
import type { Suspense, SuspenseProps } from './components/Suspense'
import { type IfAny, isArray, isObject } from '@vue/shared'
import type { RawSlots } from './componentSlots'  // 原始插槽类型
import type {
  Component,                 // 组件类型
  ComponentOptions,          // 组件选项类型
  ConcreteComponent,         // 具体组件类型
  FunctionalComponent,       // 函数式组件类型
} from './component'
import type { EmitsOptions } from './componentEmits'    // 事件选项类型
import type { DefineComponent } from './apiDefineComponent' // 定义组件类型

// `h` 是 `createVNode` 的更用户友好的版本，允许在可能的情况下省略 props。
// 它主要针对手动编写的渲染函数。
// 编译器生成的代码使用 `createVNode`，因为：
// 1. 它是单态的，避免了额外的调用开销
// 2. 它允许指定 patchFlags 用于优化

/*
// h 函数的使用示例：

// 仅指定类型
h('div')

// 类型 + 属性
h('div', {})

// 类型 + 省略属性 + 子节点
// 注意：省略 props 不支持命名插槽
h('div', [])          // 数组子节点
h('div', 'foo')       // 文本子节点
h('div', h('br'))     // 虚拟节点子节点
h(Component, () => {}) // 组件的默认插槽

// 类型 + 属性 + 子节点
h('div', {}, [])       // 数组子节点
h('div', {}, 'foo')    // 文本子节点
h('div', {}, h('br'))  // 虚拟节点子节点
h(Component, {}, () => {}) // 组件的默认插槽
h(Component, {}, {})   // 组件的命名插槽

// 不带 props 的命名插槽需要显式传入 `null` 以避免歧义
h(Component, null, {})
**/

// 原始属性类型，扩展了 VNodeProps 并排除了一些特殊属性
type RawProps = VNodeProps & {
  // 用于区分与作为子节点的单个 VNode 对象
  __v_isVNode?: never
  // 用于区分与数组子节点
  [Symbol.iterator]?: never
} & Record<string, any>

// 原始子节点类型，支持多种形式
type RawChildren =
  | string                // 文本子节点
  | number                // 数字子节点
  | boolean               // 布尔子节点
  | VNode                 // 虚拟节点
  | VNodeArrayChildren    // 虚拟节点数组
  | (() => any)           // 函数式子节点（通常用于插槽）

// 从 `defineComponent` 返回的虚拟构造器类型
interface Constructor<P = any> {
  __isFragment?: never   // 排除 Fragment 标记
  __isTeleport?: never   // 排除 Teleport 标记
  __isSuspense?: never   // 排除 Suspense 标记
  new (...args: any[]): { $props: P }
}

// HTML 元素事件处理器类型，将事件名转换为 on开头的属性
type HTMLElementEventHandler = {
  [K in keyof HTMLElementEventMap as `on${Capitalize<K>}`]?: (
    ev: HTMLElementEventMap[K],
  ) => any
}

// 以下是一系列重载函数，用于为手动编写的渲染函数提供 props 验证。

// HTML 元素的 h 函数重载
export function h<K extends keyof HTMLElementTagNameMap>(
  type: K,              // HTML 标签名
  children?: RawChildren, // 子节点
): VNode
export function h<K extends keyof HTMLElementTagNameMap>(
  type: K,                                                  // HTML 标签名
  props?: (RawProps & HTMLElementEventHandler) | null,     // 属性（包括事件处理器）
  children?: RawChildren | RawSlots,                       // 子节点或插槽
): VNode

// 自定义元素的 h 函数重载
export function h(type: string, children?: RawChildren): VNode
export function h(
  type: string,                          // 自定义元素标签名
  props?: RawProps | null,              // 属性
  children?: RawChildren | RawSlots,    // 子节点或插槽
): VNode

// 文本节点和注释节点的 h 函数重载
export function h(
  type: typeof Text | typeof Comment,    // 文本或注释节点类型
  children?: string | number | boolean,  // 节点内容
): VNode
export function h(
  type: typeof Text | typeof Comment,    // 文本或注释节点类型
  props?: null,                          // props 必须为 null
  children?: string | number | boolean,  // 节点内容
): VNode

// 片段节点的 h 函数重载
export function h(type: typeof Fragment, children?: VNodeArrayChildren): VNode
export function h(
  type: typeof Fragment,              // 片段节点类型
  props?: RawProps | null,           // 片段属性（通常为 null）
  children?: VNodeArrayChildren,     // 子节点数组
): VNode

// Teleport 组件的 h 函数重载（target 属性是必需的）
export function h(
  type: typeof Teleport,              // Teleport 组件类型
  props: RawProps & TeleportProps,    // 必须包含 TeleportProps（如 target）
  children: RawChildren | RawSlots,   // 要传送的子内容
): VNode

// Suspense 组件的 h 函数重载
export function h(type: typeof Suspense, children?: RawChildren): VNode
export function h(
  type: typeof Suspense,                        // Suspense 组件类型
  props?: (RawProps & SuspenseProps) | null,    // Suspense 属性
  children?: RawChildren | RawSlots,            // 异步内容和后备内容
): VNode

// 函数式组件的 h 函数重载
export function h<
  P,                                    // Props 类型
  E extends EmitsOptions = {},          // 事件选项类型
  S extends Record<string, any> = any,  // 插槽类型
>(
  type: FunctionalComponent<P, any, S, any>,          // 函数式组件类型
  props?: (RawProps & P) | ({} extends P ? null : never), // 组件属性
  children?: RawChildren | IfAny<S, RawSlots, S>,     // 子内容或插槽
): VNode

// 通用组件类型的兜底重载
export function h(type: Component, children?: RawChildren): VNode

// 具体组件类型的 h 函数重载
export function h<P>(
  type: ConcreteComponent | string,  // 具体组件或字符串标签
  children?: RawChildren,            // 子内容
): VNode
export function h<P>(
  type: ConcreteComponent<P> | string,                  // 带类型参数的具体组件
  props?: (RawProps & P) | ({} extends P ? null : never), // 组件属性
  children?: RawChildren,                               // 子内容
): VNode

// 无 props 组件的 h 函数重载
export function h<P>(
  type: Component<P>,                 // 组件类型
  props?: (RawProps & P) | null,     // 组件属性
  children?: RawChildren | RawSlots, // 子内容或插槽
): VNode

// 排除 `defineComponent` 构造器的组件选项重载
export function h<P>(
  type: ComponentOptions<P>,                          // 组件选项对象
  props?: (RawProps & P) | ({} extends P ? null : never), // 组件属性
  children?: RawChildren | RawSlots,                  // 子内容或插槽
): VNode

// 由 `defineComponent` 或类组件返回的虚拟构造器类型重载
export function h(type: Constructor, children?: RawChildren): VNode
export function h<P>(
  type: Constructor<P>,                               // 构造器类型
  props?: (RawProps & P) | ({} extends P ? null : never), // 组件属性
  children?: RawChildren | RawSlots,                  // 子内容或插槽
): VNode

// `defineComponent` 返回的虚拟构造器类型重载
export function h(type: DefineComponent, children?: RawChildren): VNode
export function h<P>(
  type: DefineComponent<P>,                           // DefineComponent 类型
  props?: (RawProps & P) | ({} extends P ? null : never), // 组件属性
  children?: RawChildren | RawSlots,                  // 子内容或插槽
): VNode

// 所有类型的兜底重载
export function h(type: string | Component, children?: RawChildren): VNode
export function h<P>(
  type: string | Component<P>,      // 组件类型或字符串标签
  props?: (RawProps & P) | ({} extends P ? null : never), // 组件属性
  children?: RawChildren | RawSlots, // 子内容或插槽
): VNode

// h 函数的实际实现
// 这是一个灵活的实现，可以处理上面所有的重载情况
export function h(type: any, propsOrChildren?: any, children?: any): VNode {
  const l = arguments.length
  if (l === 2) {
    // 两个参数的情况
    if (isObject(propsOrChildren) && !isArray(propsOrChildren)) {
      // 单个 vnode作为子节点，没有 props
      if (isVNode(propsOrChildren)) {
        return createVNode(type, null, [propsOrChildren])
      }
      // 只有 props，没有子节点
      return createVNode(type, propsOrChildren)
    } else {
      // 省略 props，直接传入子节点
      return createVNode(type, null, propsOrChildren)
    }
  } else {
    // 三个或更多参数的情况
    if (l > 3) {
      // 超过 3 个参数，将第 3 个及以后的参数作为子节点数组
      children = Array.prototype.slice.call(arguments, 2)
    } else if (l === 3 && isVNode(children)) {
      // 刚好 3 个参数且第三个是 vnode，将其包装为数组
      children = [children]
    }
    // 调用 createVNode 创建虚拟节点
    return createVNode(type, propsOrChildren, children)
  }
}
