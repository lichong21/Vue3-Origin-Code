// 从共享工具包导入基础工具函数
import { def, isObject, toRawType } from '@vue/shared'
// 导入基础类型（Object、Array等）的代理处理器
import {
  mutableHandlers,          // 可变响应式处理器
  readonlyHandlers,         // 只读处理器
  shallowReactiveHandlers,  // 浅层响应式处理器
  shallowReadonlyHandlers,  // 浅层只读处理器
} from './baseHandlers'
// 导入集合类型（Map、Set、WeakMap、WeakSet）的代理处理器
import {
  mutableCollectionHandlers,         // 可变集合处理器
  readonlyCollectionHandlers,        // 只读集合处理器
  shallowCollectionHandlers,         // 浅层集合处理器
  shallowReadonlyCollectionHandlers, // 浅层只读集合处理器
} from './collectionHandlers'
// 导入 ref 相关的类型定义
import type { RawSymbol, Ref, UnwrapRefSimple } from './ref'
// 导入响应式标志常量
import { ReactiveFlags } from './constants'
// 导入警告函数
import { warn } from './warning'

/**
 * 代理目标对象的接口定义
 * 定义了对象可能具有的响应式相关标志属性
 */
export interface Target {
  [ReactiveFlags.SKIP]?: boolean        // 跳过响应式转换的标志
  [ReactiveFlags.IS_REACTIVE]?: boolean // 是否为响应式对象的标志
  [ReactiveFlags.IS_READONLY]?: boolean // 是否为只读对象的标志
  [ReactiveFlags.IS_SHALLOW]?: boolean  // 是否为浅层响应式的标志
  [ReactiveFlags.RAW]?: any             // 原始对象的引用
}

// 用于缓存已创建的代理对象，避免重复代理同一个对象
export const reactiveMap = new WeakMap<Target, any>()        // 深度响应式对象缓存
export const shallowReactiveMap = new WeakMap<Target, any>() // 浅层响应式对象缓存
export const readonlyMap = new WeakMap<Target, any>()        // 只读对象缓存
export const shallowReadonlyMap = new WeakMap<Target, any>() // 浅层只读对象缓存

/**
 * 目标对象类型枚举
 * 用于区分不同类型的对象，以便使用不同的代理处理策略
 */
enum TargetType {
  INVALID = 0,     // 无效类型，不能被代理
  COMMON = 1,      // 普通对象类型（Object、Array）
  COLLECTION = 2,  // 集合类型（Map、Set、WeakMap、WeakSet）
}

/**
 * 根据对象的原始类型字符串映射到目标类型
 * @param rawType - 通过 Object.prototype.toString.call() 获得的类型字符串
 * @returns 对应的 TargetType 枚举值
 */
function targetTypeMap(rawType: string) {
  switch (rawType) {
    case 'Object':
    case 'Array':
      return TargetType.COMMON      // 普通对象和数组
    case 'Map':
    case 'Set':
    case 'WeakMap':
    case 'WeakSet':
      return TargetType.COLLECTION  // 集合类型
    default:
      return TargetType.INVALID     // 其他类型不支持响应式
  }
}

/**
 * 获取目标对象的类型
 * @param value - 要检测的目标对象
 * @returns 目标类型枚举值
 */
function getTargetType(value: Target) {
  // 如果对象被标记为跳过或者不可扩展，则认为是无效类型
  return value[ReactiveFlags.SKIP] || !Object.isExtensible(value)
    ? TargetType.INVALID
    : targetTypeMap(toRawType(value))
}

/**
 * 解包嵌套的 ref 类型
 * 如果 T 是 Ref 类型，则保持不变；否则使用 UnwrapRefSimple 进行深度解包
 */
export type UnwrapNestedRefs<T> = T extends Ref ? T : UnwrapRefSimple<T>

/**
 * Returns a reactive proxy of the object.
 *
 * The reactive conversion is "deep": it affects all nested properties. A
 * reactive object also deeply unwraps any properties that are refs while
 * maintaining reactivity.
 *
 * @example
 * ```js
 * const obj = reactive({ count: 0 })
 * ```
 *
 * @param target - The source object.
 * @see {@link https://vuejs.org/api/reactivity-core.html#reactive}
 */
export function reactive<T extends object>(target: T): UnwrapNestedRefs<T>
export function reactive(target: object) {
  // if trying to observe a readonly proxy, return the readonly version.
  if (isReadonly(target)) {
    return target
  }
  return createReactiveObject(
    target,
    false,
    mutableHandlers,
    mutableCollectionHandlers,
    reactiveMap,
  )
}

/**
 * 浅层响应式标记符，用于类型标识
 */
export declare const ShallowReactiveMarker: unique symbol

/**
 * 浅层响应式类型定义
 * 在原类型的基础上添加浅层响应式标记
 */
export type ShallowReactive<T> = T & { [ShallowReactiveMarker]?: true }

/**
 * Shallow version of {@link reactive()}.
 *
 * Unlike {@link reactive()}, there is no deep conversion: only root-level
 * properties are reactive for a shallow reactive object. Property values are
 * stored and exposed as-is - this also means properties with ref values will
 * not be automatically unwrapped.
 *
 * @example
 * ```js
 * const state = shallowReactive({
 *   foo: 1,
 *   nested: {
 *     bar: 2
 *   }
 * })
 *
 * // mutating state's own properties is reactive
 * state.foo++
 *
 * // ...but does not convert nested objects
 * isReactive(state.nested) // false
 *
 * // NOT reactive
 * state.nested.bar++
 * ```
 *
 * @param target - The source object.
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#shallowreactive}
 */
export function shallowReactive<T extends object>(
  target: T,
): ShallowReactive<T> {
  return createReactiveObject(
    target,
    false,
    shallowReactiveHandlers,
    shallowCollectionHandlers,
    shallowReactiveMap,
  )
}

// 原始值类型定义（基础数据类型）
type Primitive = string | number | boolean | bigint | symbol | undefined | null
// 内置类型定义（包括原始类型和函数、日期等内置对象）
type Builtin = Primitive | Function | Date | Error | RegExp

/**
 * 深度只读类型定义
 * 递归地将类型 T 的所有属性转换为只读，包括嵌套对象和集合类型
 */
export type DeepReadonly<T> = T extends Builtin
  ? T  // 内置类型保持不变
  : T extends Map<infer K, infer V>
    ? ReadonlyMap<DeepReadonly<K>, DeepReadonly<V>>      // Map 类型转为 ReadonlyMap
    : T extends ReadonlyMap<infer K, infer V>
      ? ReadonlyMap<DeepReadonly<K>, DeepReadonly<V>>    // ReadonlyMap 保持不变
      : T extends WeakMap<infer K, infer V>
        ? WeakMap<DeepReadonly<K>, DeepReadonly<V>>      // WeakMap 的值转为只读
        : T extends Set<infer U>
          ? ReadonlySet<DeepReadonly<U>>                 // Set 类型转为 ReadonlySet
          : T extends ReadonlySet<infer U>
            ? ReadonlySet<DeepReadonly<U>>               // ReadonlySet 保持不变
            : T extends WeakSet<infer U>
              ? WeakSet<DeepReadonly<U>>                 // WeakSet 的值转为只读
              : T extends Promise<infer U>
                ? Promise<DeepReadonly<U>>               // Promise 的值转为只读
                : T extends Ref<infer U>
                  ? Readonly<Ref<DeepReadonly<U>>>       // Ref 的值转为只读
                  : T extends {}
                    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }  // 普通对象的所有属性转为只读
                    : Readonly<T>                        // 其他情况使用 Readonly

/**
 * Takes an object (reactive or plain) or a ref and returns a readonly proxy to
 * the original.
 *
 * A readonly proxy is deep: any nested property accessed will be readonly as
 * well. It also has the same ref-unwrapping behavior as {@link reactive()},
 * except the unwrapped values will also be made readonly.
 *
 * @example
 * ```js
 * const original = reactive({ count: 0 })
 *
 * const copy = readonly(original)
 *
 * watchEffect(() => {
 *   // works for reactivity tracking
 *   console.log(copy.count)
 * })
 *
 * // mutating original will trigger watchers relying on the copy
 * original.count++
 *
 * // mutating the copy will fail and result in a warning
 * copy.count++ // warning!
 * ```
 *
 * @param target - The source object.
 * @see {@link https://vuejs.org/api/reactivity-core.html#readonly}
 */
export function readonly<T extends object>(
  target: T,
): DeepReadonly<UnwrapNestedRefs<T>> {
  return createReactiveObject(
    target,
    true,
    readonlyHandlers,
    readonlyCollectionHandlers,
    readonlyMap,
  )
}

/**
 * Shallow version of {@link readonly()}.
 *
 * Unlike {@link readonly()}, there is no deep conversion: only root-level
 * properties are made readonly. Property values are stored and exposed as-is -
 * this also means properties with ref values will not be automatically
 * unwrapped.
 *
 * @example
 * ```js
 * const state = shallowReadonly({
 *   foo: 1,
 *   nested: {
 *     bar: 2
 *   }
 * })
 *
 * // mutating state's own properties will fail
 * state.foo++
 *
 * // ...but works on nested objects
 * isReadonly(state.nested) // false
 *
 * // works
 * state.nested.bar++
 * ```
 *
 * @param target - The source object.
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#shallowreadonly}
 */
export function shallowReadonly<T extends object>(target: T): Readonly<T> {
  return createReactiveObject(
    target,
    true,
    shallowReadonlyHandlers,
    shallowReadonlyCollectionHandlers,
    shallowReadonlyMap,
  )
}

/**
 * 创建响应式对象的核心函数
 * @param target - 要代理的目标对象
 * @param isReadonly - 是否创建只读代理
 * @param baseHandlers - 普通对象（Object/Array）的代理处理器
 * @param collectionHandlers - 集合类型（Map/Set等）的代理处理器
 * @param proxyMap - 用于缓存代理对象的 WeakMap
 * @returns 响应式代理对象或原对象
 */
function createReactiveObject(
  target: Target,
  isReadonly: boolean,
  baseHandlers: ProxyHandler<any>,
  collectionHandlers: ProxyHandler<any>,
  proxyMap: WeakMap<Target, any>,
) {
  // 只有对象才能被代理，非对象类型直接返回
  if (!isObject(target)) {
    if (__DEV__) {
      warn(`value cannot be made reactive: ${String(target)}`)
    }
    return target
  }
  
  // 如果目标已经是一个代理对象，直接返回
  // 但有一个例外：在响应式对象上调用 readonly()
  if (
    target[ReactiveFlags.RAW] &&
    !(isReadonly && target[ReactiveFlags.IS_REACTIVE])
  ) {
    return target
  }
  
  // 检查是否已经存在对应的代理对象
  const existingProxy = proxyMap.get(target)
  if (existingProxy) {
    return existingProxy
  }
  
  // 只有特定类型的值才能被观察
  const targetType = getTargetType(target)
  if (targetType === TargetType.INVALID) {
    return target
  }
  
  // 根据目标类型选择合适的处理器创建代理
  const proxy = new Proxy(
    target,
    targetType === TargetType.COLLECTION ? collectionHandlers : baseHandlers,
  )
  
  // 缓存代理对象，避免重复创建
  proxyMap.set(target, proxy)
  return proxy
}

/**
 * Checks if an object is a proxy created by {@link reactive()} or
 * {@link shallowReactive()} (or {@link ref()} in some cases).
 *
 * @example
 * ```js
 * isReactive(reactive({}))            // => true
 * isReactive(readonly(reactive({})))  // => true
 * isReactive(ref({}).value)           // => true
 * isReactive(readonly(ref({})).value) // => true
 * isReactive(ref(true))               // => false
 * isReactive(shallowRef({}).value)    // => false
 * isReactive(shallowReactive({}))     // => true
 * ```
 *
 * @param value - The value to check.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#isreactive}
 */
/**
 * 检查一个值是否为响应式对象
 * @param value - 要检查的值
 * @returns 如果是响应式对象则返回 true，否则返回 false
 */
export function isReactive(value: unknown): boolean {
  // 如果是只读对象，则检查其原始对象是否为响应式
  if (isReadonly(value)) {
    return isReactive((value as Target)[ReactiveFlags.RAW])
  }
  // 检查对象是否具有响应式标志
  return !!(value && (value as Target)[ReactiveFlags.IS_REACTIVE])
}

/**
 * Checks whether the passed value is a readonly object. The properties of a
 * readonly object can change, but they can't be assigned directly via the
 * passed object.
 *
 * The proxies created by {@link readonly()} and {@link shallowReadonly()} are
 * both considered readonly, as is a computed ref without a set function.
 *
 * @param value - The value to check.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#isreadonly}
 */
/**
 * 检查一个值是否为只读对象
 * @param value - 要检查的值
 * @returns 如果是只读对象则返回 true，否则返回 false
 */
export function isReadonly(value: unknown): boolean {
  return !!(value && (value as Target)[ReactiveFlags.IS_READONLY])
}

/**
 * 检查一个值是否为浅层响应式/只读对象
 * @param value - 要检查的值
 * @returns 如果是浅层对象则返回 true，否则返回 false
 */
export function isShallow(value: unknown): boolean {
  return !!(value && (value as Target)[ReactiveFlags.IS_SHALLOW])
}

/**
 * Checks if an object is a proxy created by {@link reactive},
 * {@link readonly}, {@link shallowReactive} or {@link shallowReadonly()}.
 *
 * @param value - The value to check.
 * @see {@link https://vuejs.org/api/reactivity-utilities.html#isproxy}
 */
/**
 * 检查一个值是否为 Vue 创建的代理对象（响应式或只读）
 * @param value - 要检查的值
 * @returns 如果是代理对象则返回 true，否则返回 false
 */
export function isProxy(value: unknown): boolean {
  return isReactive(value) || isReadonly(value)
}

/**
 * Returns the raw, original object of a Vue-created proxy.
 *
 * `toRaw()` can return the original object from proxies created by
 * {@link reactive()}, {@link readonly()}, {@link shallowReactive()} or
 * {@link shallowReadonly()}.
 *
 * This is an escape hatch that can be used to temporarily read without
 * incurring proxy access / tracking overhead or write without triggering
 * changes. It is **not** recommended to hold a persistent reference to the
 * original object. Use with caution.
 *
 * @example
 * ```js
 * const foo = {}
 * const reactiveFoo = reactive(foo)
 *
 * console.log(toRaw(reactiveFoo) === foo) // true
 * ```
 *
 * @param observed - The object for which the "raw" value is requested.
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#toraw}
 */
/**
 * 获取 Vue 代理对象的原始对象
 * @param observed - 被代理的对象
 * @returns 原始对象，如果不是代理对象则返回原值
 */
export function toRaw<T>(observed: T): T {
  // 获取对象的原始引用
  const raw = observed && (observed as Target)[ReactiveFlags.RAW]
  // 递归获取，处理多层代理的情况
  return raw ? toRaw(raw) : observed
}

/**
 * 原始对象类型定义，带有原始标记
 */
export type Raw<T> = T & { [RawSymbol]?: true }

/**
 * Marks an object so that it will never be converted to a proxy. Returns the
 * object itself.
 *
 * @example
 * ```js
 * const foo = markRaw({})
 * console.log(isReactive(reactive(foo))) // false
 *
 * // also works when nested inside other reactive objects
 * const bar = reactive({ foo })
 * console.log(isReactive(bar.foo)) // false
 * ```
 *
 * **Warning:** `markRaw()` together with the shallow APIs such as
 * {@link shallowReactive()} allow you to selectively opt-out of the default
 * deep reactive/readonly conversion and embed raw, non-proxied objects in your
 * state graph.
 *
 * @param value - The object to be marked as "raw".
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#markraw}
 */
/**
 * 标记一个对象，使其永远不会被转换为代理对象
 * @param value - 要标记的对象
 * @returns 标记后的原始对象
 */
export function markRaw<T extends object>(value: T): Raw<T> {
  // 只有可扩展的对象才能被标记
  if (Object.isExtensible(value)) {
    def(value, ReactiveFlags.SKIP, true)
  }
  return value
}

/**
 * Returns a reactive proxy of the given value (if possible).
 *
 * If the given value is not an object, the original value itself is returned.
 *
 * @param value - The value for which a reactive proxy shall be created.
 */
/**
 * 将值转换为响应式（如果可能）
 * 如果给定的值不是对象，则返回原值
 * @param value - 要转换的值
 * @returns 响应式代理对象或原值
 */
export const toReactive = <T extends unknown>(value: T): T =>
  isObject(value) ? reactive(value) : value

/**
 * Returns a readonly proxy of the given value (if possible).
 *
 * If the given value is not an object, the original value itself is returned.
 *
 * @param value - The value for which a readonly proxy shall be created.
 */
/**
 * 将值转换为只读（如果可能）
 * 如果给定的值不是对象，则返回原值
 * @param value - 要转换的值
 * @returns 只读代理对象或原值
 */
export const toReadonly = <T extends unknown>(value: T): T =>
  isObject(value) ? readonly(value) : value
