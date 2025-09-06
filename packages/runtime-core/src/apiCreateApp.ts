import {
  type Component,
  type ComponentInternalInstance,
  type ConcreteComponent,
  type Data,
  getExposeProxy,
  validateComponentName,
} from './component'
import type {
  ComponentOptions,
  MergedComponentOptions,
  RuntimeCompilerOptions,
} from './componentOptions'
import type {
  ComponentCustomProperties,
  ComponentPublicInstance,
} from './componentPublicInstance'
import { type Directive, validateDirectiveName } from './directives'
import type { ElementNamespace, RootRenderFunction } from './renderer'
import type { InjectionKey } from './apiInject'
import { warn } from './warning'
import { type VNode, cloneVNode, createVNode } from './vnode'
import type { RootHydrateFunction } from './hydration'
import { devtoolsInitApp, devtoolsUnmountApp } from './devtools'
import { NO, extend, isFunction, isObject } from '@vue/shared'
import { version } from '.'
import { installAppCompatProperties } from './compat/global'
import type { NormalizedPropsOptions } from './componentProps'
import type { ObjectEmitsOptions } from './componentEmits'
import type { DefineComponent } from './apiDefineComponent'

// Vue 应用实例接口定义
export interface App<HostElement = any> {
  version: string    // Vue 版本号
  config: AppConfig  // 应用配置对象

  // 使用插件的方法重载
  use<Options extends unknown[]>(
    plugin: Plugin<Options>,
    ...options: Options
  ): this
  use<Options>(plugin: Plugin<Options>, options: Options): this

  mixin(mixin: ComponentOptions): this  // 注册全局混入
  
  // 注册/获取全局组件的方法重载
  component(name: string): Component | undefined
  component(name: string, component: Component | DefineComponent): this
  
  // 注册/获取全局指令的方法重载
  directive<T = any, V = any>(name: string): Directive<T, V> | undefined
  directive<T = any, V = any>(name: string, directive: Directive<T, V>): this
  
  // 挂载应用到 DOM 容器
  mount(
    rootContainer: HostElement | string,  // 根容器元素或选择器
    isHydrate?: boolean,                   // 是否为服务端渲染水化
    namespace?: boolean | ElementNamespace, // 命名空间（如 SVG）
  ): ComponentPublicInstance
  
  unmount(): void  // 卸载应用
  provide<T>(key: InjectionKey<T> | string, value: T): this  // 提供依赖注入值

  /**
   * 在应用作为活动实例的上下文中运行函数。
   * 这允许在函数内使用 `inject()` 来访问通过 `app.provide()` 提供的变量。
   *
   * @param fn - 要在应用作为活动实例时运行的函数
   */
  runWithContext<T>(fn: () => T): T

  // 内部属性，但需要为服务端渲染器和开发工具暴露
  _uid: number                                    // 应用唯一标识符
  _component: ConcreteComponent                   // 根组件
  _props: Data | null                            // 根组件 props
  _container: HostElement | null                 // 挂载的容器元素
  _context: AppContext                           // 应用上下文
  _instance: ComponentInternalInstance | null    // 根组件实例

  /**
   * v2 兼容性功能 - 过滤器相关方法
   */
  filter?(name: string): Function | undefined
  filter?(name: string, filter: Function): this

  /**
   * @internal v3 兼容性功能
   */
  _createRoot?(options: ComponentOptions): ComponentPublicInstance
}

// 选项合并函数类型
export type OptionMergeFunction = (to: unknown, from: unknown) => any

// 应用配置接口
export interface AppConfig {
  // @private 私有属性
  readonly isNativeTag: (tag: string) => boolean  // 判断是否为原生标签

  performance: boolean  // 是否启用性能追踪
  optionMergeStrategies: Record<string, OptionMergeFunction>  // 自定义选项合并策略
  globalProperties: ComponentCustomProperties & Record<string, any>  // 全局属性
  
  // 全局错误处理函数
  errorHandler?: (
    err: unknown,                              // 错误对象
    instance: ComponentPublicInstance | null,  // 出错的组件实例
    info: string,                              // 错误信息
  ) => void
  
  // 全局警告处理函数
  warnHandler?: (
    msg: string,                               // 警告消息
    instance: ComponentPublicInstance | null,  // 警告来源组件
    trace: string,                             // 堆栈跟踪信息
  ) => void

  /**
   * 传递给 `@vue/compiler-dom` 的选项。
   * 仅在运行时编译器构建中支持。
   */
  compilerOptions: RuntimeCompilerOptions

  /**
   * @deprecated 废弃，请使用 config.compilerOptions.isCustomElement
   */
  isCustomElement?: (tag: string) => boolean

  /**
   * TODO 为 3.5 版本编写文档
   * 启用对递归触发自身的计算属性 getter 的警告。
   */
  warnRecursiveComputed?: boolean
}

// 应用上下文接口
export interface AppContext {
  app: App                                    // 应用实例（用于开发工具）
  config: AppConfig                           // 应用配置
  mixins: ComponentOptions[]                  // 全局混入数组
  components: Record<string, Component>       // 全局组件注册表
  directives: Record<string, Directive>       // 全局指令注册表
  provides: Record<string | symbol, any>      // 依赖注入提供者

  /**
   * 合并/标准化组件选项的缓存
   * 每个应用实例都有自己的缓存，因为应用级别的全局混入和
   * optionMergeStrategies 可能影响合并行为。
   * @internal 内部使用
   */
  optionsCache: WeakMap<ComponentOptions, MergedComponentOptions>
  
  /**
   * 标准化 props 选项的缓存
   * @internal 内部使用
   */
  propsCache: WeakMap<ConcreteComponent, NormalizedPropsOptions>
  
  /**
   * 标准化 emits 选项的缓存
   * @internal 内部使用
   */
  emitsCache: WeakMap<ConcreteComponent, ObjectEmitsOptions | null>
  
  /**
   * 仅用于 HMR（热模块替换）
   * @internal 内部使用
   */
  reload?: () => void
  
  /**
   * 仅用于 v2 兼容性
   * @internal 内部使用
   */
  filters?: Record<string, Function>
}

// 插件安装函数类型
type PluginInstallFunction<Options = any[]> = Options extends unknown[]
  ? (app: App, ...options: Options) => any  // 支持可变参数
  : (app: App, options: Options) => any      // 固定参数

// 对象形式的插件（包含 install 方法）
export type ObjectPlugin<Options = any[]> = {
  install: PluginInstallFunction<Options>
}

// 函数形式的插件（直接传入 install 函数）
export type FunctionPlugin<Options = any[]> = PluginInstallFunction<Options> &
  Partial<ObjectPlugin<Options>>

// 插件类型联合
export type Plugin<Options = any[]> =
  | FunctionPlugin<Options>   // 函数形式插件
  | ObjectPlugin<Options>     // 对象形式插件

// 创建应用上下文的工厂函数
export function createAppContext(): AppContext {
  return {
    app: null as any,                    // 应用实例（初始为 null）
    config: {
      isNativeTag: NO,                   // 默认所有标签都不是原生标签
      performance: false,                // 默认不启用性能追踪
      globalProperties: {},              // 全局属性对象
      optionMergeStrategies: {},         // 选项合并策略
      errorHandler: undefined,           // 错误处理函数
      warnHandler: undefined,            // 警告处理函数
      compilerOptions: {},               // 编译器选项
    },
    mixins: [],                          // 全局混入数组
    components: {},                      // 全局组件注册表
    directives: {},                      // 全局指令注册表
    provides: Object.create(null),       // 依赖注入提供者（创建一个无原型链的对象）
    optionsCache: new WeakMap(),         // 选项缓存
    propsCache: new WeakMap(),           // Props 缓存
    emitsCache: new WeakMap(),           // Emits 缓存
  }
}

// 创建应用函数类型
export type CreateAppFunction<HostElement> = (
  rootComponent: Component,  // 根组件
  rootProps?: Data | null,   // 根组件的 props
) => App<HostElement>

// 全局唯一标识符计数器
let uid = 0

// 创建应用 API 的工厂函数
export function createAppAPI<HostElement>(
  render: RootRenderFunction<HostElement>,  // 渲染函数
  hydrate?: RootHydrateFunction,            // 水化函数（可选）
): CreateAppFunction<HostElement> {
  // 返回实际的 createApp 函数
  return function createApp(rootComponent, rootProps = null) {
    // 如果根组件不是函数，就复制一份选项对象
    if (!isFunction(rootComponent)) {
      rootComponent = extend({}, rootComponent)
    }

    // 验证根组件的 props 参数
    if (rootProps != null && !isObject(rootProps)) {
      __DEV__ && warn(`root props passed to app.mount() must be an object.`)
      rootProps = null
    }

    // 创建应用上下文
    const context = createAppContext()
    // 记录已安装的插件，防止重复安装
    const installedPlugins = new WeakSet()

    // 标记应用是否已经挂载
    let isMounted = false

    // 创建应用实侎对象
    const app: App = (context.app = {
      _uid: uid++,                                      // 唯一标识符
      _component: rootComponent as ConcreteComponent,   // 根组件
      _props: rootProps,                                // 根组件 props
      _container: null,                                 // 挂载容器
      _context: context,                                // 应用上下文
      _instance: null,                                  // 根组件实例

      version,  // Vue 版本号

      // 配置对象的 getter，返回上下文中的配置
      get config() {
        return context.config
      },

      // 配置对象的 setter，防止直接替换配置对象
      set config(v) {
        if (__DEV__) {
          warn(
            `app.config cannot be replaced. Modify individual options instead.`,
          )
        }
      },

      // 安装插件的方法
      use(plugin: Plugin, ...options: any[]) {
        // 检查插件是否已经安装
        if (installedPlugins.has(plugin)) {
          __DEV__ && warn(`Plugin has already been applied to target app.`)
        } else if (plugin && isFunction(plugin.install)) {
          // 对象形式的插件，调用 install 方法
          installedPlugins.add(plugin)
          plugin.install(app, ...options)
        } else if (isFunction(plugin)) {
          // 函数形式的插件，直接调用
          installedPlugins.add(plugin)
          plugin(app, ...options)
        } else if (__DEV__) {
          warn(
            `A plugin must either be a function or an object with an "install" ` +
              `function.`,
          )
        }
        return app
      },

      // 注册全局混入的方法
      mixin(mixin: ComponentOptions) {
        if (__FEATURE_OPTIONS_API__) {
          // 检查混入是否已经注册
          if (!context.mixins.includes(mixin)) {
            context.mixins.push(mixin)
          } else if (__DEV__) {
            warn(
              'Mixin has already been applied to target app' +
                (mixin.name ? `: ${mixin.name}` : ''),
            )
          }
        } else if (__DEV__) {
          warn('Mixins are only available in builds supporting Options API')
        }
        return app
      },

      // 注册/获取全局组件的方法
      component(name: string, component?: Component): any {
        if (__DEV__) {
          // 验证组件名称的合法性
          validateComponentName(name, context.config)
        }
        if (!component) {
          // 如果没有提供组件，则返回已注册的组件
          return context.components[name]
        }
        if (__DEV__ && context.components[name]) {
          warn(`Component "${name}" has already been registered in target app.`)
        }
        // 注册组件
        context.components[name] = component
        return app
      },

      // 注册/获取全局指令的方法
      directive(name: string, directive?: Directive) {
        if (__DEV__) {
          // 验证指令名称的合法性
          validateDirectiveName(name)
        }

        if (!directive) {
          // 如果没有提供指令，则返回已注册的指令
          return context.directives[name] as any
        }
        if (__DEV__ && context.directives[name]) {
          warn(`Directive "${name}" has already been registered in target app.`)
        }
        // 注册指令
        context.directives[name] = directive
        return app
      },

      // 将应用挂载到 DOM 容器的方法
      mount(
        rootContainer: HostElement,                   // 根容器元素
        isHydrate?: boolean,                           // 是否为服务端水化
        namespace?: boolean | ElementNamespace,        // 命名空间（如 SVG）
      ): any {
        if (!isMounted) {
          // #5571 检查容器是否已经有其他应用挂载
          if (__DEV__ && (rootContainer as any).__vue_app__) {
            warn(
              `There is already an app instance mounted on the host container.\n` +
                ` If you want to mount another app on the same host container,` +
                ` you need to unmount the previous app by calling \`app.unmount()\` first.`,
            )
          }
          // 为根组件创建虚拟节点
          const vnode = createVNode(rootComponent, rootProps)
          // 在根虚拟节点上存储应用上下文
          // 这将在初始挂载时设置在根实例上
          vnode.appContext = context

          // 处理命名空间参数
          if (namespace === true) {
            namespace = 'svg'
          } else if (namespace === false) {
            namespace = undefined
          }

          // HMR（热模块替换）根组件重载
          if (__DEV__) {
            context.reload = () => {
              // 强制转换为 ElementNamespace 类型，因为 TS 不保证
              // 跨函数边界的类型缩小
              render(
                cloneVNode(vnode),
                rootContainer,
                namespace as ElementNamespace,
              )
            }
          }

          // 根据是否是水化模式选择不同的渲染方式
          if (isHydrate && hydrate) {
            hydrate(vnode as VNode<Node, Element>, rootContainer as any)
          } else {
            render(vnode, rootContainer, namespace)
          }
          
          isMounted = true                              // 标记为已挂载
          app._container = rootContainer                // 保存容器引用
          // 供开发工具和遅测使用
          ;(rootContainer as any).__vue_app__ = app

          // 在开发环境或生产开发工具构建中初始化开发工具
          if (__DEV__ || __FEATURE_PROD_DEVTOOLS__) {
            app._instance = vnode.component
            devtoolsInitApp(app, version)
          }

          // 返回组件的暴露代理或公共代理
          return getExposeProxy(vnode.component!) || vnode.component!.proxy
        } else if (__DEV__) {
          warn(
            `App has already been mounted.\n` +
              `If you want to remount the same app, move your app creation logic ` +
              `into a factory function and create fresh app instances for each ` +
              `mount - e.g. \`const createMyApp = () => createApp(App)\``,
          )
        }
      },

      // 卸载应用的方法
      unmount() {
        if (isMounted) {
          // 渲染 null 来清空容器
          render(null, app._container)
          // 在开发环境或生产开发工具构建中清理开发工具
          if (__DEV__ || __FEATURE_PROD_DEVTOOLS__) {
            app._instance = null
            devtoolsUnmountApp(app)
          }
          // 从容器中删除应用标记
          delete app._container.__vue_app__
        } else if (__DEV__) {
          warn(`Cannot unmount an app that is not mounted.`)
        }
      },

      // 提供依赖注入值的方法
      provide(key, value) {
        // 在开发环境下检查是否重复提供
        if (__DEV__ && (key as string | symbol) in context.provides) {
          warn(
            `App already provides property with key "${String(key)}". ` +
              `It will be overwritten with the new value.`,
          )
        }

        // 将值存储到上下文的 provides 中
        context.provides[key as string | symbol] = value

        return app
      },

      // 在当前应用上下文中运行函数的方法
      runWithContext(fn) {
        // 保存当前活动的应用
        const lastApp = currentApp
        // 设置当前应用为活动应用
        currentApp = app
        try {
          // 执行传入的函数
          return fn()
        } finally {
          // 恢复之前的活动应用
          currentApp = lastApp
        }
      },
    })

    // Vue 2.x 兼容性支持
    if (__COMPAT__) {
      installAppCompatProperties(app, context, render)
    }

    // 返回创建的应用实例
    return app
  }
}

/**
 * @internal 用于在 `app.runWithContext()` 中使用 `inject()` 时标识当前应用。
 */
export let currentApp: App<unknown> | null = null
