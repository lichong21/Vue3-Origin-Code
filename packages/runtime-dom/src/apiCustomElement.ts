import {
  type ComponentInjectOptions,
  type ComponentInternalInstance,
  type ComponentOptions,
  type ComponentOptionsMixin,
  type ComponentOptionsWithArrayProps,
  type ComponentOptionsWithObjectProps,
  type ComponentOptionsWithoutProps,
  type ComponentPropsOptions,
  type ComputedOptions,
  type ConcreteComponent,
  type DefineComponent,
  type EmitsOptions,
  type ExtractPropTypes,
  type MethodOptions,
  type RenderFunction,
  type RootHydrateFunction,
  type SetupContext,
  type SlotsType,
  type VNode,
  createVNode,
  defineComponent,
  nextTick,
  warn,
} from '@vue/runtime-core'
import { camelize, extend, hyphenate, isArray, toNumber } from '@vue/shared'
import { hydrate, render } from '.'

// Vue自定义元素构造器类型
export type VueElementConstructor<P = {}> = {
  new (initialProps?: Record<string, any>): VueElement & P
}

// defineCustomElement 提供与 defineComponent 相同的类型推断
// 所以以下大多数重载应该与 defineComponent 保持同步。

// 重载 1：直接 setup 函数
export function defineCustomElement<Props, RawBindings = object>(
  setup: (
    props: Readonly<Props>,
    ctx: SetupContext,
  ) => RawBindings | RenderFunction,
): VueElementConstructor<Props>

// 重载 2：没有 props 的对象格式
export function defineCustomElement<
  Props = {},
  RawBindings = {},
  D = {},
  C extends ComputedOptions = {},
  M extends MethodOptions = {},
  Mixin extends ComponentOptionsMixin = ComponentOptionsMixin,
  Extends extends ComponentOptionsMixin = ComponentOptionsMixin,
  E extends EmitsOptions = EmitsOptions,
  EE extends string = string,
  I extends ComponentInjectOptions = {},
  II extends string = string,
  S extends SlotsType = {},
>(
  options: ComponentOptionsWithoutProps<
    Props,
    RawBindings,
    D,
    C,
    M,
    Mixin,
    Extends,
    E,
    EE,
    I,
    II,
    S
  > & { styles?: string[] },
): VueElementConstructor<Props>

// 重载 3：数组 props 声明的对象格式
export function defineCustomElement<
  PropNames extends string,
  RawBindings,
  D,
  C extends ComputedOptions = {},
  M extends MethodOptions = {},
  Mixin extends ComponentOptionsMixin = ComponentOptionsMixin,
  Extends extends ComponentOptionsMixin = ComponentOptionsMixin,
  E extends EmitsOptions = Record<string, any>,
  EE extends string = string,
  I extends ComponentInjectOptions = {},
  II extends string = string,
  S extends SlotsType = {},
>(
  options: ComponentOptionsWithArrayProps<
    PropNames,
    RawBindings,
    D,
    C,
    M,
    Mixin,
    Extends,
    E,
    EE,
    I,
    II,
    S
  > & { styles?: string[] },
): VueElementConstructor<{ [K in PropNames]: any }>

// 重载 4：对象 props 声明的对象格式
export function defineCustomElement<
  PropsOptions extends Readonly<ComponentPropsOptions>,
  RawBindings,
  D,
  C extends ComputedOptions = {},
  M extends MethodOptions = {},
  Mixin extends ComponentOptionsMixin = ComponentOptionsMixin,
  Extends extends ComponentOptionsMixin = ComponentOptionsMixin,
  E extends EmitsOptions = Record<string, any>,
  EE extends string = string,
  I extends ComponentInjectOptions = {},
  II extends string = string,
  S extends SlotsType = {},
>(
  options: ComponentOptionsWithObjectProps<
    PropsOptions,
    RawBindings,
    D,
    C,
    M,
    Mixin,
    Extends,
    E,
    EE,
    I,
    II,
    S
  > & { styles?: string[] },
): VueElementConstructor<ExtractPropTypes<PropsOptions>>

// 重载 5：从 `defineComponent` 返回值定义自定义元素
export function defineCustomElement<P>(
  options: DefineComponent<P, any, any, any>,
): VueElementConstructor<ExtractPropTypes<P>>

/*! #__NO_SIDE_EFFECTS__ */
/**
 * 定义Vue自定义元素
 * 将Vue组件转换为可作为原生HTML元素使用的自定义元素
 * @param options Vue组件选项
 * @param hydrate 水合函数（可SSR用）
 * @returns 自定义元素构造器
 */
export function defineCustomElement(
  options: any,
  hydrate?: RootHydrateFunction,
): VueElementConstructor {
  // 将选项转换为Vue组件
  const Comp = defineComponent(options) as any
  
  // 创建继承自VueElement的自定义元素类
  class VueCustomElement extends VueElement {
    static def = Comp  // 存储组件定义
    constructor(initialProps?: Record<string, any>) {
      super(Comp, initialProps, hydrate)
    }
  }

  return VueCustomElement
}

/*! #__NO_SIDE_EFFECTS__ */
/**
 * 定义支持SSR的Vue自定义元素
 * 与defineCustomElement相同，但支持服务端渲染和水合
 * @param options Vue组件选项
 * @returns 支持SSR的自定义元素构造器
 */
export const defineSSRCustomElement = ((options: any) => {
  // @ts-expect-error
  return defineCustomElement(options, hydrate)
}) as typeof defineCustomElement

// 获取基类，在非DOM环境中使用空类
const BaseClass = (
  typeof HTMLElement !== 'undefined' ? HTMLElement : class {}
) as typeof HTMLElement

// 内部组件定义类型，包含可选的样式
type InnerComponentDef = ConcreteComponent & { styles?: string[] }

/**
 * Vue自定义元素基类
 * 实现了Web Components标准的自定义元素，并与Vue组件系统集成
 */
export class VueElement extends BaseClass {
  /**
   * Vue组件实例
   * @internal
   */
  _instance: ComponentInternalInstance | null = null

  private _connected = false    // 是否已连接到DOM
  private _resolved = false     // 是否已解析组件定义
  private _numberProps: Record<string, true> | null = null  // 数字类型props记录
  private _styles?: HTMLStyleElement[]     // 样式元素数组（HMR用）
  private _ob?: MutationObserver | null = null  // 属性观察器
  
  /**
   * 构造Vue自定义元素
   * @param _def 组件定义
   * @param _props 初始属性
   * @param hydrate 水合函数（SSR用）
   */
  constructor(
    private _def: InnerComponentDef,
    private _props: Record<string, any> = {},
    hydrate?: RootHydrateFunction,
  ) {
    super()
    
    if (this.shadowRoot && hydrate) {
      // SSR水合模式：水合现有的shadow DOM
      hydrate(this._createVNode(), this.shadowRoot)
    } else {
      // 开发时检查：如果有预渲染的shadow root但没有定义为水合元素
      if (__DEV__ && this.shadowRoot) {
        warn(
          `Custom element has pre-rendered declarative shadow root but is not ` +
            `defined as hydratable. Use \`defineSSRCustomElement\`.`,
        )
      }
      // 创建shadow DOM
      this.attachShadow({ mode: 'open' })
      if (!(this._def as ComponentOptions).__asyncLoader) {
        // 对于同步组件定义，我们可以立即解析props
        this._resolveProps(this._def)
      }
    }
  }

  /**
   * Web Components生命周期：元素被添加到DOM时调用
   */
  connectedCallback() {
    this._connected = true
    if (!this._instance) {
      if (this._resolved) {
        // 已解析，直接更新
        this._update()
      } else {
        // 未解析，先解析组件定义
        this._resolveDef()
      }
    }
  }

  /**
   * Web Components生命周期：元素从DOM中移除时调用
   */
  disconnectedCallback() {
    this._connected = false
    if (this._ob) {
      // 断开属性观察器
      this._ob.disconnect()
      this._ob = null
    }
    // 延迟清理，防止短暂的重新连接
    nextTick(() => {
      if (!this._connected) {
        render(null, this.shadowRoot!)  // 清理渲染内容
        this._instance = null
      }
    })
  }

  /**
   * 解析内部组件定义（处理可能的异步组件）
   */
  private _resolveDef() {
    this._resolved = true

    // 设置初始属性
    for (let i = 0; i < this.attributes.length; i++) {
      this._setAttr(this.attributes[i].name)
    }

    // 监听未来的属性变化
    this._ob = new MutationObserver(mutations => {
      for (const m of mutations) {
        this._setAttr(m.attributeName!)
      }
    })

    this._ob.observe(this, { attributes: true })

    // 组件定义解析函数
    const resolve = (def: InnerComponentDef, isAsync = false) => {
      const { props, styles } = def

      // 处理在解析前设置的Number类型props
      let numberProps
      if (props && !isArray(props)) {
        for (const key in props) {
          const opt = props[key]
          if (opt === Number || (opt && opt.type === Number)) {
            if (key in this._props) {
              this._props[key] = toNumber(this._props[key])
            }
            ;(numberProps || (numberProps = Object.create(null)))[
              camelize(key)
            ] = true
          }
        }
      }
      this._numberProps = numberProps

      if (isAsync) {
        // 对于异步组件，需要在原型上定义getter/setter
        // 对于同步组件，这已经在构造函数中完成
        this._resolveProps(def)
      }

      // 应用CSS样式
      this._applyStyles(styles)

      // 初始渲染
      this._update()
    }

    // 处理异步组件
    const asyncDef = (this._def as ComponentOptions).__asyncLoader
    if (asyncDef) {
      asyncDef().then(def => resolve(def, true))
    } else {
      resolve(this._def)
    }
  }

  /**
   * 解析组件props并设置属性访问器
   * @param def 组件定义
   */
  private _resolveProps(def: InnerComponentDef) {
    const { props } = def
    const declaredPropKeys = isArray(props) ? props : Object.keys(props || {})

    // 检查是否有在升级或连接之前设置的props
    for (const key of Object.keys(this)) {
      if (key[0] !== '_' && declaredPropKeys.includes(key)) {
        this._setProp(key, this[key as keyof this], true, false)
      }
    }

    // 在原型上定义getter/setter
    for (const key of declaredPropKeys.map(camelize)) {
      Object.defineProperty(this, key, {
        get() {
          return this._getProp(key)
        },
        set(val) {
          this._setProp(key, val)
        },
      })
    }
  }

  /**
   * 设置属性值（从HTML属性转换为Prop）
   * @param key 属性名
   */
  protected _setAttr(key: string) {
    let value = this.getAttribute(key)
    const camelKey = camelize(key)
    // 如果是数字类型，进行转换
    if (this._numberProps && this._numberProps[camelKey]) {
      value = toNumber(value)
    }
    this._setProp(camelKey, value, false)
  }

  /**
   * 获取prop值
   * @internal
   */
  protected _getProp(key: string) {
    return this._props[key]
  }

  /**
   * 设置prop值
   * @param key prop名
   * @param val prop值
   * @param shouldReflect 是否反射到HTML属性
   * @param shouldUpdate 是否触发更新
   * @internal
   */
  protected _setProp(
    key: string,
    val: any,
    shouldReflect = true,
    shouldUpdate = true,
  ) {
    if (val !== this._props[key]) {
      this._props[key] = val
      // 如果需要更新且实例存在，触发重新渲染
      if (shouldUpdate && this._instance) {
        this._update()
      }
      // 反射到HTML属性
      if (shouldReflect) {
        if (val === true) {
          this.setAttribute(hyphenate(key), '')  // 布尔值转为空字符串
        } else if (typeof val === 'string' || typeof val === 'number') {
          this.setAttribute(hyphenate(key), val + '')  // 转为字符串
        } else if (!val) {
          this.removeAttribute(hyphenate(key))  // falsy值移除属性
        }
      }
    }
  }

  /**
   * 更新组件渲染
   */
  private _update() {
    render(this._createVNode(), this.shadowRoot!)
  }

  /**
   * 创建组件的VNode
   * @returns VNode对象
   */
  private _createVNode(): VNode<any, any> {
    const vnode = createVNode(this._def, extend({}, this._props))
    if (!this._instance) {
      // 设置自定义元素回调，在组件实例创建时调用
      vnode.ce = instance => {
        this._instance = instance
        instance.isCE = true  // 标记为自定义元素
        
        // HMR支持
        if (__DEV__) {
          instance.ceReload = newStyles => {
            // 始终重置样式
            if (this._styles) {
              this._styles.forEach(s => this.shadowRoot!.removeChild(s))
              this._styles.length = 0
            }
            this._applyStyles(newStyles)
            this._instance = null
            this._update()
          }
        }

        // 事件分发函数
        const dispatch = (event: string, args: any[]) => {
          this.dispatchEvent(
            new CustomEvent(event, {
              detail: args,
            }),
          )
        }

        // 拦截emit方法，将Vue事件转换为原生自定义事件
        instance.emit = (event: string, ...args: any[]) => {
          // 同时分发原始和短横线版本的事件名
          // 以匹配Vue的行为
          dispatch(event, args)
          if (hyphenate(event) !== event) {
            dispatch(hyphenate(event), args)
          }
        }

        // 查找最近的Vue自定义元素父级，用于provide/inject
        let parent: Node | null = this
        while (
          (parent =
            parent && (parent.parentNode || (parent as ShadowRoot).host))
        ) {
          if (parent instanceof VueElement) {
            instance.parent = parent._instance
            instance.provides = parent._instance!.provides
            break
          }
        }
      }
    }
    return vnode
  }

  /**
   * 应用CSS样式到shadow DOM中
   * @param styles CSS样式数组
   */
  private _applyStyles(styles: string[] | undefined) {
    if (styles) {
      styles.forEach(css => {
        const s = document.createElement('style')
        s.textContent = css
        this.shadowRoot!.appendChild(s)
        // 为HMR记录样式元素
        if (__DEV__) {
          ;(this._styles || (this._styles = [])).push(s)
        }
      })
    }
  }
}
