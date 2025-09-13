/**
 * Vue 3 响应式系统 - Ref 实现
 * 
 * 此文件包含了 Vue 3 中 ref 相关的核心实现，包括：
 * - ref() 和 shallowRef() 函数
 * - Ref 类型定义和实现
 * - ref 的追踪和触发机制
 * - 工具函数如 unref、toRef、toRefs 等
 * - 自定义 ref 的实现
 */

import type { ComputedRef } from './computed'
import {
  activeEffect,
  shouldTrack,
  trackEffect,
  triggerEffects,
} from './effect'
import { DirtyLevels, TrackOpTypes, TriggerOpTypes } from './constants'
import {
  type IfAny,
  hasChanged,
  isArray,
  isFunction,
  isObject,
} from '@vue/shared'
import {
  isProxy,
  isReactive,
  isReadonly,
  isShallow,
  toRaw,
  toReactive,
} from './reactive'
import type { ShallowReactiveMarker } from './reactive'
import { type Dep, createDep } from './dep'
import { ComputedRefImpl } from './computed'
import { getDepFromReactive } from './reactiveEffect'
import { warn } from './warning'

// 用于标识 Ref 类型的唯一符号
declare const RefSymbol: unique symbol
// 用于标识原始值的唯一符号
export declare const RawSymbol: unique symbol

/**
 * Ref 接口定义
 * 表示一个响应式引用，包装一个值并使其具有响应式能力
 */
export interface Ref<T = any> {
  value: T
  /**
   * 类型区分器，仅用于类型检查
   * 需要在公共 d.ts 中存在，但不希望在 IDE 自动完成中显示
   * 因此使用私有 Symbol
   */
  [RefSymbol]: true
}

/**
 * Ref 基础类型定义
 * 包含依赖收集器和值
 */
type RefBase<T> = {
  dep?: Dep  // 依赖收集器，用于追踪访问此 ref 的 effect
  value: T   // 存储的值
}

/**
 * 追踪 ref 值的访问
 * 当在 effect 中访问 ref.value 时，建立依赖关系
 * 
 * @param ref - 要追踪的 ref 对象
 */
export function trackRefValue(ref: RefBase<any>) {
  // 只有在应该追踪且有活动 effect 时才进行追踪
  if (shouldTrack && activeEffect) {
    ref = toRaw(ref)  // 获取原始对象，避免代理嵌套
    trackEffect(
      activeEffect,
      // 懒创建依赖收集器，如果不存在则创建
      (ref.dep ??= createDep(
        () => (ref.dep = undefined),  // 清理函数
        ref instanceof ComputedRefImpl ? ref : undefined,  // 如果是计算属性则传入
      )),
      __DEV__
        ? {
            target: ref,
            type: TrackOpTypes.GET,
            key: 'value',
          }
        : void 0,
    )
  }
}

/**
 * 触发 ref 值变更的相关 effect
 * 当 ref.value 被设置时，通知所有依赖此 ref 的 effect
 * 
 * @param ref - 要触发的 ref 对象
 * @param dirtyLevel - 脏检查级别，默认为 Dirty
 * @param newVal - 新值（开发模式下用于调试）
 */
export function triggerRefValue(
  ref: RefBase<any>,
  dirtyLevel: DirtyLevels = DirtyLevels.Dirty,
  newVal?: any,
) {
  ref = toRaw(ref)  // 获取原始对象
  const dep = ref.dep
  if (dep) {
    // 触发所有依赖此 ref 的 effect
    triggerEffects(
      dep,
      dirtyLevel,
      __DEV__
        ? {
            target: ref,
            type: TriggerOpTypes.SET,
            key: 'value',
            newValue: newVal,
          }
        : void 0,
    )
  }
}

/**
 * Checks if a value is a ref object.
 *
 * @param r - The value to inspect.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#isref}
 */
export function isRef<T>(r: Ref<T> | unknown): r is Ref<T>
export function isRef(r: any): r is Ref {
  return !!(r && r.__v_isRef === true)
}

/**
 * Takes an inner value and returns a reactive and mutable ref object, which
 * has a single property `.value` that points to the inner value.
 *
 * @param value - The object to wrap in the ref.
 * @see {@link https://vuejs.org/api/reactivity-core.html#ref}
 */
export function ref<T>(value: T): Ref<UnwrapRef<T>>
export function ref<T = any>(): Ref<T | undefined>
export function ref(value?: unknown) {
  return createRef(value, false)
}

declare const ShallowRefMarker: unique symbol

export type ShallowRef<T = any> = Ref<T> & { [ShallowRefMarker]?: true }

/**
 * Shallow version of {@link ref()}.
 *
 * @example
 * ```js
 * const state = shallowRef({ count: 1 })
 *
 * // does NOT trigger change
 * state.value.count = 2
 *
 * // does trigger change
 * state.value = { count: 2 }
 * ```
 *
 * @param value - The "inner value" for the shallow ref.
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#shallowref}
 */
export function shallowRef<T>(
  value: T,
): Ref extends T
  ? T extends Ref
    ? IfAny<T, ShallowRef<T>, T>
    : ShallowRef<T>
  : ShallowRef<T>
export function shallowRef<T = any>(): ShallowRef<T | undefined>
export function shallowRef(value?: unknown) {
  return createRef(value, true)
}

/**
 * 创建 ref 的内部函数
 * 
 * @param rawValue - 原始值
 * @param shallow - 是否为浅层响应式
 * @returns 新的 ref 对象或已存在的 ref
 */
function createRef(rawValue: unknown, shallow: boolean) {
  // 如果传入的已经是 ref，直接返回
  if (isRef(rawValue)) {
    return rawValue
  }
  // 创建新的 RefImpl 实例
  return new RefImpl(rawValue, shallow)
}

/**
 * Ref 的具体实现类
 * 负责包装值并提供响应式能力
 */
class RefImpl<T> {
  private _value: T      // 存储的响应式值
  private _rawValue: T   // 存储的原始值

  public dep?: Dep = undefined        // 依赖收集器
  public readonly __v_isRef = true    // 标识这是一个 ref

  constructor(
    value: T,
    public readonly __v_isShallow: boolean,  // 是否为浅层响应式
  ) {
    // 根据是否为浅层响应式决定如何存储原始值
    this._rawValue = __v_isShallow ? value : toRaw(value)
    // 根据是否为浅层响应式决定如何存储响应式值
    this._value = __v_isShallow ? value : toReactive(value)
  }

  /**
   * 获取值的 getter
   * 访问时会进行依赖追踪
   */
  get value() {
    trackRefValue(this)  // 建立依赖关系
    return this._value
  }

  /**
   * 设置值的 setter
   * 设置时会触发相关 effect
   */
  set value(newVal) {
    // 判断是否应该直接使用值（浅层、只读或已经是浅层的值）
    const useDirectValue =
      this.__v_isShallow || isShallow(newVal) || isReadonly(newVal)
    newVal = useDirectValue ? newVal : toRaw(newVal)
    // 只有值真正改变时才触发更新
    if (hasChanged(newVal, this._rawValue)) {
      this._rawValue = newVal
      this._value = useDirectValue ? newVal : toReactive(newVal)
      triggerRefValue(this, DirtyLevels.Dirty, newVal)
    }
  }
}

/**
 * Force trigger effects that depends on a shallow ref. This is typically used
 * after making deep mutations to the inner value of a shallow ref.
 *
 * @example
 * ```js
 * const shallow = shallowRef({
 *   greet: 'Hello, world'
 * })
 *
 * // Logs "Hello, world" once for the first run-through
 * watchEffect(() => {
 *   console.log(shallow.value.greet)
 * })
 *
 * // This won't trigger the effect because the ref is shallow
 * shallow.value.greet = 'Hello, universe'
 *
 * // Logs "Hello, universe"
 * triggerRef(shallow)
 * ```
 *
 * @param ref - The ref whose tied effects shall be executed.
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#triggerref}
 */
export function triggerRef(ref: Ref) {
  triggerRefValue(ref, DirtyLevels.Dirty, __DEV__ ? ref.value : void 0)
}

export type MaybeRef<T = any> = T | Ref<T>
export type MaybeRefOrGetter<T = any> = MaybeRef<T> | (() => T)

/**
 * Returns the inner value if the argument is a ref, otherwise return the
 * argument itself. This is a sugar function for
 * `val = isRef(val) ? val.value : val`.
 *
 * @example
 * ```js
 * function useFoo(x: number | Ref<number>) {
 *   const unwrapped = unref(x)
 *   // unwrapped is guaranteed to be number now
 * }
 * ```
 *
 * @param ref - Ref or plain value to be converted into the plain value.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#unref}
 */
export function unref<T>(ref: MaybeRef<T> | ComputedRef<T>): T {
  return isRef(ref) ? ref.value : ref
}

/**
 * Normalizes values / refs / getters to values.
 * This is similar to {@link unref()}, except that it also normalizes getters.
 * If the argument is a getter, it will be invoked and its return value will
 * be returned.
 *
 * @example
 * ```js
 * toValue(1) // 1
 * toValue(ref(1)) // 1
 * toValue(() => 1) // 1
 * ```
 *
 * @param source - A getter, an existing ref, or a non-function value.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#tovalue}
 */
export function toValue<T>(source: MaybeRefOrGetter<T> | ComputedRef<T>): T {
  return isFunction(source) ? source() : unref(source)
}

/**
 * 浅层解包 ref 的代理处理器
 * 用于 proxyRefs 函数，自动解包对象属性中的 ref
 */
const shallowUnwrapHandlers: ProxyHandler<any> = {
  get: (target, key, receiver) => unref(Reflect.get(target, key, receiver)),
  set: (target, key, value, receiver) => {
    const oldValue = target[key]
    // 如果原来是 ref 但新值不是 ref，则设置到 ref.value
    if (isRef(oldValue) && !isRef(value)) {
      oldValue.value = value
      return true
    } else {
      // 否则直接设置属性
      return Reflect.set(target, key, value, receiver)
    }
  },
}

/**
 * Returns a reactive proxy for the given object.
 *
 * If the object already is reactive, it's returned as-is. If not, a new
 * reactive proxy is created. Direct child properties that are refs are properly
 * handled, as well.
 *
 * @param objectWithRefs - Either an already-reactive object or a simple object
 * that contains refs.
 */
export function proxyRefs<T extends object>(
  objectWithRefs: T,
): ShallowUnwrapRef<T> {
  return isReactive(objectWithRefs)
    ? (objectWithRefs as any)
    : new Proxy(objectWithRefs, shallowUnwrapHandlers)
}

/**
 * 自定义 ref 工厂函数类型
 * 接收 track 和 trigger 回调，返回 get 和 set 方法
 */
export type CustomRefFactory<T> = (
  track: () => void,    // 手动触发依赖追踪
  trigger: () => void,  // 手动触发依赖更新
) => {
  get: () => T           // 获取值的方法
  set: (value: T) => void // 设置值的方法
}

/**
 * 自定义 ref 的实现类
 * 允许用户完全控制依赖追踪和触发的时机
 */
class CustomRefImpl<T> {
  public dep?: Dep = undefined  // 依赖收集器

  private readonly _get: ReturnType<CustomRefFactory<T>>['get']  // 用户定义的 get 方法
  private readonly _set: ReturnType<CustomRefFactory<T>>['set']  // 用户定义的 set 方法

  public readonly __v_isRef = true  // 标识这是一个 ref

  constructor(factory: CustomRefFactory<T>) {
    // 调用工厂函数，传入追踪和触发回调
    const { get, set } = factory(
      () => trackRefValue(this),   // 追踪依赖
      () => triggerRefValue(this), // 触发更新
    )
    this._get = get
    this._set = set
  }

  /**
   * 获取值时调用用户定义的 get 方法
   */
  get value() {
    return this._get()
  }

  /**
   * 设置值时调用用户定义的 set 方法
   */
  set value(newVal) {
    this._set(newVal)
  }
}

/**
 * Creates a customized ref with explicit control over its dependency tracking
 * and updates triggering.
 *
 * @param factory - The function that receives the `track` and `trigger` callbacks.
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#customref}
 */
export function customRef<T>(factory: CustomRefFactory<T>): Ref<T> {
  return new CustomRefImpl(factory) as any
}

/**
 * 将响应式对象的所有属性转换为 ref 的类型
 * 每个属性都会变成对应的 ref
 */
export type ToRefs<T = any> = {
  [K in keyof T]: ToRef<T[K]>
}

/**
 * Converts a reactive object to a plain object where each property of the
 * resulting object is a ref pointing to the corresponding property of the
 * original object. Each individual ref is created using {@link toRef()}.
 *
 * @param object - Reactive object to be made into an object of linked refs.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#torefs}
 */
export function toRefs<T extends object>(object: T): ToRefs<T> {
  if (__DEV__ && !isProxy(object)) {
    warn(`toRefs() expects a reactive object but received a plain one.`)
  }
  const ret: any = isArray(object) ? new Array(object.length) : {}
  for (const key in object) {
    ret[key] = propertyToRef(object, key)
  }
  return ret
}

/**
 * 对象属性 ref 的实现类
 * 将响应式对象的某个属性包装成 ref，保持同步
 */
class ObjectRefImpl<T extends object, K extends keyof T> {
  public readonly __v_isRef = true  // 标识这是一个 ref

  constructor(
    private readonly _object: T,      // 源对象
    private readonly _key: K,         // 属性键
    private readonly _defaultValue?: T[K],  // 默认值
  ) {}

  /**
   * 获取值时从源对象获取对应属性
   */
  get value() {
    const val = this._object[this._key]
    return val === undefined ? this._defaultValue! : val
  }

  /**
   * 设置值时直接设置源对象的对应属性
   */
  set value(newVal) {
    this._object[this._key] = newVal
  }

  /**
   * 获取依赖收集器，从响应式对象中获取对应属性的依赖
   */
  get dep(): Dep | undefined {
    return getDepFromReactive(toRaw(this._object), this._key)
  }
}

/**
 * 基于 getter 函数的只读 ref 实现
 * 每次访问 value 时都会调用 getter 函数
 */
class GetterRefImpl<T> {
  public readonly __v_isRef = true       // 标识这是一个 ref
  public readonly __v_isReadonly = true  // 标识这是只读的
  
  constructor(private readonly _getter: () => T) {}  // getter 函数
  
  /**
   * 获取值时调用 getter 函数
   */
  get value() {
    return this._getter()
  }
}

/**
 * 将值转换为 ref 的类型定义
 * - 如果已经是 ref，保持不变
 * - 如果不是 ref，包装成 ref
 */
export type ToRef<T> = IfAny<T, Ref<T>, [T] extends [Ref] ? T : Ref<T>>

/**
 * Used to normalize values / refs / getters into refs.
 *
 * @example
 * ```js
 * // returns existing refs as-is
 * toRef(existingRef)
 *
 * // creates a ref that calls the getter on .value access
 * toRef(() => props.foo)
 *
 * // creates normal refs from non-function values
 * // equivalent to ref(1)
 * toRef(1)
 * ```
 *
 * Can also be used to create a ref for a property on a source reactive object.
 * The created ref is synced with its source property: mutating the source
 * property will update the ref, and vice-versa.
 *
 * @example
 * ```js
 * const state = reactive({
 *   foo: 1,
 *   bar: 2
 * })
 *
 * const fooRef = toRef(state, 'foo')
 *
 * // mutating the ref updates the original
 * fooRef.value++
 * console.log(state.foo) // 2
 *
 * // mutating the original also updates the ref
 * state.foo++
 * console.log(fooRef.value) // 3
 * ```
 *
 * @param source - A getter, an existing ref, a non-function value, or a
 *                 reactive object to create a property ref from.
 * @param [key] - (optional) Name of the property in the reactive object.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#toref}
 */
export function toRef<T>(
  value: T,
): T extends () => infer R
  ? Readonly<Ref<R>>
  : T extends Ref
    ? T
    : Ref<UnwrapRef<T>>
export function toRef<T extends object, K extends keyof T>(
  object: T,
  key: K,
): ToRef<T[K]>
export function toRef<T extends object, K extends keyof T>(
  object: T,
  key: K,
  defaultValue: T[K],
): ToRef<Exclude<T[K], undefined>>
/**
 * 将值转换为 ref 的通用函数
 * 
 * 此函数支持多种输入类型，并返回对应的 ref：
 * 1. 如果输入已经是 ref，直接返回
 * 2. 如果输入是函数，创建基于 getter 的只读 ref
 * 3. 如果输入是对象且有 key 参数，创建对象属性的 ref
 * 4. 其他情况，创建普通的 ref
 * 
 * @param source - 源值，可以是 ref、函数、对象或任意值
 * @param key - 当 source 是对象时，要创建 ref 的属性键
 * @param defaultValue - 当属性不存在时的默认值
 * @returns 对应的 ref 对象
 * 
 * @example
 * ```js
 * // 1. 已经是 ref，直接返回
 * const existingRef = ref(1)
 * const result1 = toRef(existingRef) // 返回 existingRef
 * 
 * // 2. 函数输入，创建只读 ref
 * const getterRef = toRef(() => props.foo) // 每次访问都会调用函数
 * 
 * // 3. 对象属性，创建双向绑定的 ref
 * const state = reactive({ count: 0 })
 * const countRef = toRef(state, 'count') // 与 state.count 双向绑定
 * 
 * // 4. 普通值，创建普通 ref
 * const valueRef = toRef(42) // 等价于 ref(42)
 * ```
 */
export function toRef(
  source: Record<string, any> | MaybeRef,
  key?: string,
  defaultValue?: unknown,
): Ref {
  // 情况1：如果输入已经是 ref，直接返回，避免重复包装
  if (isRef(source)) {
    return source
  } 
  // 情况2：如果输入是函数，创建基于 getter 的只读 ref
  // 每次访问 .value 时都会调用这个函数
  else if (isFunction(source)) {
    return new GetterRefImpl(source) as any
  } 
  // 情况3：如果输入是对象且有 key 参数，创建对象属性的 ref
  // 这个 ref 会与源对象的属性保持双向同步
  else if (isObject(source) && arguments.length > 1) {
    return propertyToRef(source, key!, defaultValue)
  } 
  // 情况4：其他情况，创建普通的 ref
  // 包括基本类型值、null、undefined 等
  else {
    return ref(source)
  }
}

/**
 * 将对象属性转换为 ref 的内部函数
 * 
 * @param source - 源对象
 * @param key - 属性键
 * @param defaultValue - 默认值
 * @returns 属性对应的 ref
 */
function propertyToRef(
  source: Record<string, any>,
  key: string,
  defaultValue?: unknown,
) {
  const val = source[key]
  // 如果属性值已经是 ref，直接返回
  return isRef(val)
    ? val
    : (new ObjectRefImpl(source, key, defaultValue) as any)
}

// 边界情况：当使用缩窄类型时
// 例如：type RelativePath = string & { __brand: unknown }
// RelativePath extends object -> true
// 基础类型定义，这些类型不需要进行 ref 解包
type BaseTypes = string | number | boolean

/**
 * 专用的导出接口，供其他包声明应该跳过 ref 解包的额外类型。
 * 例如 @vue/runtime-dom 可以在其 d.ts 中这样声明：
 *
 * ``` ts
 * declare module '@vue/reactivity' {
 *   export interface RefUnwrapBailTypes {
 *     runtimeDOMBailTypes: Node | Window
 *   }
 * }
 * ```
 * 
 * 这样可以防止 DOM 节点等类型被意外解包
 */
export interface RefUnwrapBailTypes {}

/**
 * 浅层解包 ref 类型
 * 只解包第一层的 ref，不会递归解包嵌套的 ref
 */
export type ShallowUnwrapRef<T> = {
  [K in keyof T]: DistrubuteRef<T[K]>
}

/**
 * 分发 ref 类型的工具类型
 * 如果是 ref 则解包，否则保持原样
 */
type DistrubuteRef<T> = T extends Ref<infer V> ? V : T

/**
 * 深度解包 ref 类型
 * 递归地解包所有嵌套的 ref
 * - 如果是 ShallowRef，只解包一层
 * - 如果是普通 Ref，递归解包
 * - 其他情况直接处理
 */
export type UnwrapRef<T> =
  T extends ShallowRef<infer V>
    ? V
    : T extends Ref<infer V>
      ? UnwrapRefSimple<V>
      : UnwrapRefSimple<T>

/**
 * 简单的 ref 解包类型，处理各种边界情况
 * 
 * 解包规则：
 * 1. Function、BaseTypes、Ref 和 RefUnwrapBailTypes 不解包
 * 2. 带有 RawSymbol 标记的对象不解包
 * 3. Map/WeakMap/Set/WeakSet 特殊处理，解包其元素类型
 * 4. 数组类型解包元素
 * 5. 普通对象递归解包属性（symbol 属性除外）
 * 6. 浅层响应式对象不解包
 */
export type UnwrapRefSimple<T> = T extends
  | Function
  | BaseTypes
  | Ref
  | RefUnwrapBailTypes[keyof RefUnwrapBailTypes]
  | { [RawSymbol]?: true }
  ? T  // 不需要解包的类型
  : T extends Map<infer K, infer V>
    ? Map<K, UnwrapRefSimple<V>> & UnwrapRef<Omit<T, keyof Map<any, any>>>
    : T extends WeakMap<infer K, infer V>
      ? WeakMap<K, UnwrapRefSimple<V>> &
          UnwrapRef<Omit<T, keyof WeakMap<any, any>>>
      : T extends Set<infer V>
        ? Set<UnwrapRefSimple<V>> & UnwrapRef<Omit<T, keyof Set<any>>>
        : T extends WeakSet<infer V>
          ? WeakSet<UnwrapRefSimple<V>> & UnwrapRef<Omit<T, keyof WeakSet<any>>>
          : T extends ReadonlyArray<any>
            ? { [K in keyof T]: UnwrapRefSimple<T[K]> }  // 数组类型解包元素
            : T extends object & { [ShallowReactiveMarker]?: never }
              ? {
                  [P in keyof T]: P extends symbol ? T[P] : UnwrapRef<T[P]>
                }  // 普通对象递归解包属性
              : T  // 其他情况不解包
