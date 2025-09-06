import {
  type App,
  type CreateAppFunction,
  DeprecationTypes,
  type ElementNamespace,
  type HydrationRenderer,
  type Renderer,
  type RootHydrateFunction,
  type RootRenderFunction,
  compatUtils,
  createHydrationRenderer,
  createRenderer,
  isRuntimeOnly,
  warn,
} from '@vue/runtime-core'
import { nodeOps } from './nodeOps'
import { patchProp } from './patchProp'
// Importing from the compiler, will be tree-shaken in prod
import {
  NOOP,
  extend,
  isFunction,
  isHTMLTag,
  isMathMLTag,
  isSVGTag,
  isString,
} from '@vue/shared'

// 声明模块扩展，为响应性系统添加DOM相关的类型，防止对DOM节点和Window对象进行unwrap操作
declare module '@vue/reactivity' {
  export interface RefUnwrapBailTypes {
    // 定义不应被unwrap的DOM相关类型，包括Node和Window对象
    runtimeDOMBailTypes: Node | Window
  }
}

// 渲染器选项配置，合并DOM节点操作和属性修补功能
// 这是传递给核心渲染器的平台特定选项
const rendererOptions = /*#__PURE__*/ extend({ patchProp }, nodeOps)

// 延迟创建渲染器 - 这使得核心渲染器逻辑可以被摇树优化
// 如果用户只导入Vue的响应式工具，渲染器不会被打包
let renderer: Renderer<Element | ShadowRoot> | HydrationRenderer

// 是否启用了服务端渲染（SSR）水合功能的标志
let enabledHydration = false

/**
 * 确保渲染器实例存在
 * 如果渲染器尚未创建，则使用配置的选项创建一个新的渲染器
 * @returns 渲染器实例
 */
function ensureRenderer() {
  return (
    renderer ||
    (renderer = createRenderer<Node, Element | ShadowRoot>(rendererOptions))
  )
}

/**
 * 确保水合渲染器实例存在（用于服务端渲染）
 * 如果尚未启用水合功能，则创建支持水合的渲染器
 * @returns 水合渲染器实例
 */
function ensureHydrationRenderer() {
  renderer = enabledHydration
    ? renderer
    : createHydrationRenderer(rendererOptions)
  enabledHydration = true
  return renderer as HydrationRenderer
}

// 使用显式类型转换避免在打包后的d.ts文件中出现import()调用
/**
 * 渲染函数，用于将虚拟节点渲染到DOM容器中
 * 这是一个延迟加载的渲染函数，只有在实际使用时才会创建渲染器
 */
export const render = ((...args) => {
  ensureRenderer().render(...args)
}) as RootRenderFunction<Element | ShadowRoot>

/**
 * 水合函数，用于将服务端渲染的静态HTML转换为可交互的Vue应用
 * 只有在SSR场景下才会使用此函数
 */
export const hydrate = ((...args) => {
  ensureHydrationRenderer().hydrate(...args)
}) as RootHydrateFunction

/**
 * 创建Vue应用实例，这是Vue应用的主要入口点
 * 提供了DOM特定的mount方法和开发时的检查功能
 * @param args 传递给createApp的参数
 * @returns Vue应用实例
 */
export const createApp = ((...args) => {
  // 获取渲染器并创建应用实例
  const app = ensureRenderer().createApp(...args)

  // 开发环境下注入额外的检查功能
  if (__DEV__) {
    injectNativeTagCheck(app)  // 注入原生标签检查
    injectCompilerOptionsCheck(app)  // 注入编译选项检查
  }

  // 保存原始的mount方法
  const { mount } = app
  // 重写mount方法，添加DOM特定的逻辑
  app.mount = (containerOrSelector: Element | ShadowRoot | string): any => {
    // 规范化容器，支持选择器字符串和DOM元素
    const container = normalizeContainer(containerOrSelector)
    if (!container) return

    const component = app._component
    // 如果组件没有render函数或template，则从DOM容器中提取模板
    if (!isFunction(component) && !component.render && !component.template) {
      // __UNSAFE__
      // 原因：可能执行DOM内模板中的JS表达式
      // 用户必须确保DOM内模板是可信的。如果是服务器渲染的，
      // 模板不应包含任何用户数据。
      component.template = container.innerHTML
      // Vue 2.x 兼容性检查
      if (__COMPAT__ && __DEV__) {
        for (let i = 0; i < container.attributes.length; i++) {
          const attr = container.attributes[i]
          if (attr.name !== 'v-cloak' && /^(v-|:|@)/.test(attr.name)) {
            compatUtils.warnDeprecation(
              DeprecationTypes.GLOBAL_MOUNT_CONTAINER,
              null,
            )
            break
          }
        }
      }
    }

    // 挂载前清空容器内容
    container.innerHTML = ''
    // 调用原始mount方法进行实际挂载，传入容器、非水合标志和根命名空间
    const proxy = mount(container, false, resolveRootNamespace(container))
    // 如果容器是Element，移除v-cloak属性并添加应用标识
    if (container instanceof Element) {
      container.removeAttribute('v-cloak')  // 移除加载时隐藏元素的属性
      container.setAttribute('data-v-app', '')  // 添加Vue应用标识属性
    }
    return proxy
  }

  return app
}) as CreateAppFunction<Element>

/**
 * 创建支持服务端渲染(SSR)的Vue应用实例
 * 与普通应用不同，这个应用支持水合功能
 * @param args 传递给createApp的参数
 * @returns 支持SSR的Vue应用实例
 */
export const createSSRApp = ((...args) => {
  // 确保水合渲染器存在并创建应用
  const app = ensureHydrationRenderer().createApp(...args)

  // 开发环境下注入检查功能
  if (__DEV__) {
    injectNativeTagCheck(app)
    injectCompilerOptionsCheck(app)
  }

  // 为SSR应用重写mount方法
  const { mount } = app
  app.mount = (containerOrSelector: Element | ShadowRoot | string): any => {
    const container = normalizeContainer(containerOrSelector)
    if (container) {
      // 第二个参数为true表示启用水合模式
      return mount(container, true, resolveRootNamespace(container))
    }
  }

  return app
}) as CreateAppFunction<Element>

/**
 * 解析根容器的命名空间
 * 根据容器的类型确定应该使用的XML命名空间
 * @param container 根容器元素
 * @returns 元素命名空间类型
 */
function resolveRootNamespace(container: Element): ElementNamespace {
  // 如果是SVG元素，返回svg命名空间
  if (container instanceof SVGElement) {
    return 'svg'
  }
  // 如果是MathML元素，返回mathml命名空间
  if (
    typeof MathMLElement === 'function' &&
    container instanceof MathMLElement
  ) {
    return 'mathml'
  }
  // 默认返回HTML命名空间（undefined）
}

/**
 * 注入原生标签检查功能到应用配置中
 * 用于在开发时验证组件名称是否与原生HTML标签冲突
 * @param app Vue应用实例
 */
function injectNativeTagCheck(app: App) {
  // 注入`isNativeTag`检查函数
  // 这用于组件名称验证（仅在开发环境）
  Object.defineProperty(app.config, 'isNativeTag', {
    value: (tag: string) => isHTMLTag(tag) || isSVGTag(tag) || isMathMLTag(tag),
    writable: false,
  })
}

/**
 * 注入编译器选项检查功能（仅在开发环境）
 * 在运行时版本中提供有用的警告信息
 * @param app Vue应用实例
 */
function injectCompilerOptionsCheck(app: App) {
  if (isRuntimeOnly()) {
    // 处理isCustomElement选项的弃用警告
    const isCustomElement = app.config.isCustomElement
    Object.defineProperty(app.config, 'isCustomElement', {
      get() {
        return isCustomElement
      },
      set() {
        warn(
          `The \`isCustomElement\` config option is deprecated. Use ` +
            `\`compilerOptions.isCustomElement\` instead.`,
        )
      },
    })

    // 处理compilerOptions在运行时版本中的警告
    const compilerOptions = app.config.compilerOptions
    const msg =
      `The \`compilerOptions\` config option is only respected when using ` +
      `a build of Vue.js that includes the runtime compiler (aka "full build"). ` +
      `Since you are using the runtime-only build, \`compilerOptions\` ` +
      `must be passed to \`@vue/compiler-dom\` in the build setup instead.\n` +
      `- For vue-loader: pass it via vue-loader's \`compilerOptions\` loader option.\n` +
      `- For vue-cli: see https://cli.vuejs.org/guide/webpack.html#modifying-options-of-a-loader\n` +
      `- For vite: pass it via @vitejs/plugin-vue options. See https://github.com/vitejs/vite-plugin-vue/tree/main/packages/plugin-vue#example-for-passing-options-to-vuecompiler-sfc`

    Object.defineProperty(app.config, 'compilerOptions', {
      get() {
        warn(msg)
        return compilerOptions
      },
      set() {
        warn(msg)
      },
    })
  }
}

/**
 * 规范化容器参数，支持字符串选择器和DOM元素
 * @param container 容器，可以是选择器字符串、Element或ShadowRoot
 * @returns 规范化后的DOM元素，失败时返回null
 */
function normalizeContainer(
  container: Element | ShadowRoot | string,
): Element | null {
  // 如果是字符串，使用querySelector查找元素
  if (isString(container)) {
    const res = document.querySelector(container)
    if (__DEV__ && !res) {
      warn(
        `Failed to mount app: mount target selector "${container}" returned null.`,
      )
    }
    return res
  }
  // 开发环境下检查ShadowRoot的mode设置
  if (
    __DEV__ &&
    window.ShadowRoot &&
    container instanceof window.ShadowRoot &&
    container.mode === 'closed'
  ) {
    warn(
      `mounting on a ShadowRoot with \`{mode: "closed"}\` may lead to unpredictable bugs`,
    )
  }
  return container as any
}

// 自定义元素支持
// 导出用于创建Vue自定义元素的API
export {
  defineCustomElement,        // 定义自定义元素
  defineSSRCustomElement,     // 定义支持SSR的自定义元素
  VueElement,                 // Vue自定义元素基类
  type VueElementConstructor, // 自定义元素构造器类型
} from './apiCustomElement'

// SFC(单文件组件) CSS 工具函数
export { useCssModule } from './helpers/useCssModule'  // CSS模块支持
export { useCssVars } from './helpers/useCssVars'      // CSS变量响应式绑定

// DOM专用组件
// 这些组件只在DOM环境中可用
export { Transition, type TransitionProps } from './components/Transition'
export {
  TransitionGroup,
  type TransitionGroupProps,
} from './components/TransitionGroup'

// **内部使用** DOM专用运行时指令辅助函数
// 这些是Vue内部使用的指令实现
export {
  vModelText,     // 文本输入框的v-model
  vModelCheckbox, // 复选框的v-model
  vModelRadio,    // 单选框的v-model
  vModelSelect,   // 选择框的v-model
  vModelDynamic,  // 动态元素的v-model
} from './directives/vModel'
export { withModifiers, withKeys } from './directives/vOn'  // 事件修饰符和按键修饰符
export { vShow } from './directives/vShow'  // v-show指令实现

import { initVModelForSSR } from './directives/vModel'
import { initVShowForSSR } from './directives/vShow'

// SSR指令初始化状态标志
let ssrDirectiveInitialized = false

/**
 * 为SSR初始化指令（内部使用）
 * 在服务端渲染环境中初始化v-model和v-show指令
 * @internal
 */
export const initDirectivesForSSR = __SSR__
  ? () => {
      if (!ssrDirectiveInitialized) {
        ssrDirectiveInitialized = true
        initVModelForSSR()  // 初始化SSR环境的v-model指令
        initVShowForSSR()   // 初始化SSR环境的v-show指令
      }
    }
  : NOOP

// 重新导出核心运行时的所有内容
// 包括h函数、组件API、响应式API、nextTick、标志位和类型定义
export * from '@vue/runtime-core'

// 导出JSX相关的类型和工具
export * from './jsx'
