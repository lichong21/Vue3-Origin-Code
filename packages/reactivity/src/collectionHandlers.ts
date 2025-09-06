/**
 * 集合类型的响应式处理器
 * 
 * 本文件提供了对原生集合类型（Map、Set、WeakMap、WeakSet）的响应式支持。
 * 通过代理这些集合的操作方法，实现依赖追踪和变更通知，使集合在Vue的响应式系统中正确工作。
 * 
 * 主要功能：
 * - 拦截集合的读取操作（get、has、size、迭代等）进行依赖追踪
 * - 拦截集合的修改操作（add、set、delete、clear等）触发响应式更新
 * - 支持不同的响应式模式：普通响应式、只读、浅层响应式、浅层只读
 * - 确保集合中的嵌套对象也具有正确的响应式行为
 */

import { toRaw, toReactive, toReadonly } from './reactive'
import {
  ITERATE_KEY,
  MAP_KEY_ITERATE_KEY,
  track,
  trigger,
} from './reactiveEffect'
import { ReactiveFlags, TrackOpTypes, TriggerOpTypes } from './constants'
import { capitalize, hasChanged, hasOwn, isMap, toRawType } from '@vue/shared'
import { warn } from './warning'

// ===== 类型定义 =====

/** 
 * 所有支持的集合类型的联合类型
 * 包括可迭代集合（Map、Set）和弱引用集合（WeakMap、WeakSet）
 */
type CollectionTypes = IterableCollections | WeakCollections

/** 
 * 可迭代的集合类型（支持 size 属性和迭代操作）
 */
type IterableCollections = Map<any, any> | Set<any>

/** 
 * 弱引用集合类型（不支持迭代，键必须是对象）
 */
type WeakCollections = WeakMap<any, any> | WeakSet<any>

/** 
 * Map 类型（包括 Map 和 WeakMap）
 */
type MapTypes = Map<any, any> | WeakMap<any, any>

/** 
 * Set 类型（包括 Set 和 WeakSet）
 */
type SetTypes = Set<any> | WeakSet<any>

// ===== 工具函数 =====

/** 
 * 浅层包装函数 - 直接返回原值，不进行深度响应式包装
 */
const toShallow = <T extends unknown>(value: T): T => value

/** 
 * 获取集合对象的原型，用于访问原生方法
 */
const getProto = <T extends CollectionTypes>(v: T): any =>
  Reflect.getPrototypeOf(v)

// ===== 核心操作方法 =====

/**
 * Map 的 get 方法代理
 * 
 * 处理 Map/WeakMap 的取值操作，实现依赖追踪和响应式包装
 * 
 * @param target - 目标 Map 对象
 * @param key - 要获取的键
 * @param isReadonly - 是否为只读模式
 * @param isShallow - 是否为浅层响应式
 * @returns 包装后的值
 */
function get(
  target: MapTypes,
  key: unknown,
  isReadonly = false,
  isShallow = false,
) {
  // #1772: readonly(reactive(Map)) 应该返回只读 + 响应式版本的值
  target = (target as any)[ReactiveFlags.RAW]
  const rawTarget = toRaw(target)
  const rawKey = toRaw(key)
  
  // 如果不是只读模式，需要进行依赖追踪
  if (!isReadonly) {
    // 如果 key 和 rawKey 不同，说明 key 可能是响应式对象，需要同时追踪两个键
    if (hasChanged(key, rawKey)) {
      track(rawTarget, TrackOpTypes.GET, key)
    }
    track(rawTarget, TrackOpTypes.GET, rawKey)
  }
  
  const { has } = getProto(rawTarget)
  // 根据模式选择包装函数：浅层、只读或响应式
  const wrap = isShallow ? toShallow : isReadonly ? toReadonly : toReactive
  
  if (has.call(rawTarget, key)) {
    return wrap(target.get(key))
  } else if (has.call(rawTarget, rawKey)) {
    return wrap(target.get(rawKey))
  } else if (target !== rawTarget) {
    // #3602 readonly(reactive(Map))
    // 确保嵌套的响应式 Map 能够自己进行追踪
    target.get(key)
  }
}

/**
 * 集合的 has 方法代理
 * 
 * 检查集合中是否存在指定键，实现依赖追踪
 * 
 * @param key - 要检查的键
 * @param isReadonly - 是否为只读模式
 * @returns 是否存在该键
 */
function has(this: CollectionTypes, key: unknown, isReadonly = false): boolean {
  const target = (this as any)[ReactiveFlags.RAW]
  const rawTarget = toRaw(target)
  const rawKey = toRaw(key)
  
  // 如果不是只读模式，进行依赖追踪
  if (!isReadonly) {
    if (hasChanged(key, rawKey)) {
      track(rawTarget, TrackOpTypes.HAS, key)
    }
    track(rawTarget, TrackOpTypes.HAS, rawKey)
  }
  
  return key === rawKey
    ? target.has(key)
    : target.has(key) || target.has(rawKey)
}

/**
 * 获取集合的 size 属性
 * 
 * 获取可迭代集合的大小，实现依赖追踪
 * 
 * @param target - 目标集合
 * @param isReadonly - 是否为只读模式
 * @returns 集合大小
 */
function size(target: IterableCollections, isReadonly = false) {
  target = (target as any)[ReactiveFlags.RAW]
  // 如果不是只读模式，追踪迭代依赖
  !isReadonly && track(toRaw(target), TrackOpTypes.ITERATE, ITERATE_KEY)
  return Reflect.get(target, 'size', target)
}

/**
 * Set 的 add 方法代理
 * 
 * 向 Set 中添加值，触发响应式更新
 * 
 * @param value - 要添加的值
 * @returns this，支持链式调用
 */
function add(this: SetTypes, value: unknown) {
  value = toRaw(value)
  const target = toRaw(this)
  const proto = getProto(target)
  const hadKey = proto.has.call(target, value)
  
  if (!hadKey) {
    target.add(value)
    // 触发 ADD 类型的响应式更新
    trigger(target, TriggerOpTypes.ADD, value, value)
  }
  return this
}

/**
 * Map 的 set 方法代理
 * 
 * 设置 Map 的键值对，触发响应式更新
 * 
 * @param key - 键
 * @param value - 值
 * @returns this，支持链式调用
 */
function set(this: MapTypes, key: unknown, value: unknown) {
  value = toRaw(value)
  const target = toRaw(this)
  const { has, get } = getProto(target)

  let hadKey = has.call(target, key)
  if (!hadKey) {
    key = toRaw(key)
    hadKey = has.call(target, key)
  } else if (__DEV__) {
    // 开发模式下检查键的身份问题
    checkIdentityKeys(target, has, key)
  }

  const oldValue = get.call(target, key)
  target.set(key, value)
  
  if (!hadKey) {
    // 新增键值对，触发 ADD 更新
    trigger(target, TriggerOpTypes.ADD, key, value)
  } else if (hasChanged(value, oldValue)) {
    // 值发生变化，触发 SET 更新
    trigger(target, TriggerOpTypes.SET, key, value, oldValue)
  }
  return this
}

/**
 * 集合的 delete 方法代理
 * 
 * 删除集合中的指定键，触发响应式更新
 * 
 * @param key - 要删除的键
 * @returns 是否成功删除
 */
function deleteEntry(this: CollectionTypes, key: unknown) {
  const target = toRaw(this)
  const { has, get } = getProto(target)
  let hadKey = has.call(target, key)
  
  if (!hadKey) {
    key = toRaw(key)
    hadKey = has.call(target, key)
  } else if (__DEV__) {
    // 开发模式下检查键的身份问题
    checkIdentityKeys(target, has, key)
  }

  const oldValue = get ? get.call(target, key) : undefined
  // 先执行操作，再触发响应式更新
  const result = target.delete(key)
  if (hadKey) {
    trigger(target, TriggerOpTypes.DELETE, key, undefined, oldValue)
  }
  return result
}

/**
 * 集合的 clear 方法代理
 * 
 * 清空可迭代集合，触发响应式更新
 * 
 * @returns undefined
 */
function clear(this: IterableCollections) {
  const target = toRaw(this)
  const hadItems = target.size !== 0
  // 开发模式下保存旧值用于调试
  const oldTarget = __DEV__
    ? isMap(target)
      ? new Map(target)
      : new Set(target)
    : undefined
  
  // 先执行操作，再触发响应式更新
  const result = target.clear()
  if (hadItems) {
    trigger(target, TriggerOpTypes.CLEAR, undefined, undefined, oldTarget)
  }
  return result
}

// ===== 迭代相关方法 =====

/**
 * 创建 forEach 方法
 * 
 * 为不同模式的集合创建对应的 forEach 方法，确保回调函数接收正确包装的值
 * 
 * @param isReadonly - 是否为只读模式
 * @param isShallow - 是否为浅层响应式
 * @returns forEach 方法实现
 */
function createForEach(isReadonly: boolean, isShallow: boolean) {
  return function forEach(
    this: IterableCollections,
    callback: Function,
    thisArg?: unknown,
  ) {
    const observed = this as any
    const target = observed[ReactiveFlags.RAW]
    const rawTarget = toRaw(target)
    const wrap = isShallow ? toShallow : isReadonly ? toReadonly : toReactive
    
    // 如果不是只读模式，进行迭代依赖追踪
    !isReadonly && track(rawTarget, TrackOpTypes.ITERATE, ITERATE_KEY)
    
    return target.forEach((value: unknown, key: unknown) => {
      // 重要：确保回调函数的正确性
      // 1. 以响应式的集合对象作为 this 和第三个参数调用
      // 2. 接收的值应该是对应的响应式/只读版本
      return callback.call(thisArg, wrap(value), wrap(key), observed)
    })
  }
}

/** 
 * 可迭代对象接口 
 */
interface Iterable {
  [Symbol.iterator](): Iterator
}

/** 
 * 迭代器接口 
 */
interface Iterator {
  next(value?: any): IterationResult
}

/** 
 * 迭代结果接口 
 */
interface IterationResult {
  value: any
  done: boolean
}

/**
 * 创建可迭代方法
 * 
 * 为集合创建迭代器方法（如 keys、values、entries、Symbol.iterator），
 * 确保迭代过程中返回正确包装的值并进行依赖追踪
 * 
 * @param method - 迭代方法名称或符号
 * @param isReadonly - 是否为只读模式
 * @param isShallow - 是否为浅层响应式
 * @returns 包装后的迭代器方法
 */
function createIterableMethod(
  method: string | symbol,
  isReadonly: boolean,
  isShallow: boolean,
) {
  return function (
    this: IterableCollections,
    ...args: unknown[]
  ): Iterable & Iterator {
    const target = (this as any)[ReactiveFlags.RAW]
    const rawTarget = toRaw(target)
    const targetIsMap = isMap(rawTarget)
    
    // 判断是否返回键值对（entries 或 Map 的 Symbol.iterator）
    const isPair =
      method === 'entries' || (method === Symbol.iterator && targetIsMap)
    // 判断是否只返回键（Map 的 keys 方法）
    const isKeyOnly = method === 'keys' && targetIsMap
    
    const innerIterator = target[method](...args)
    const wrap = isShallow ? toShallow : isReadonly ? toReadonly : toReactive
    
    // 如果不是只读模式，进行相应的依赖追踪
    !isReadonly &&
      track(
        rawTarget,
        TrackOpTypes.ITERATE,
        isKeyOnly ? MAP_KEY_ITERATE_KEY : ITERATE_KEY,
      )
    
    // 返回包装的迭代器，该迭代器返回原始迭代器中值的响应式版本
    return {
      // 迭代器协议
      next() {
        const { value, done } = innerIterator.next()
        return done
          ? { value, done }
          : {
              value: isPair ? [wrap(value[0]), wrap(value[1])] : wrap(value),
              done,
            }
      },
      // 可迭代协议
      [Symbol.iterator]() {
        return this
      },
    }
  }
}

/**
 * 创建只读方法
 * 
 * 为只读集合创建修改操作的警告方法，防止在只读模式下进行修改操作
 * 
 * @param type - 触发器操作类型
 * @returns 只读模式下的操作方法（会发出警告但不执行真正的修改）
 */
function createReadonlyMethod(type: TriggerOpTypes): Function {
  return function (this: CollectionTypes, ...args: unknown[]) {
    if (__DEV__) {
      const key = args[0] ? `on key "${args[0]}" ` : ``
      warn(
        `${capitalize(type)} operation ${key}failed: target is readonly.`,
        toRaw(this),
      )
    }
    return type === TriggerOpTypes.DELETE
      ? false
      : type === TriggerOpTypes.CLEAR
        ? undefined
        : this
  }
}

// ===== 方法替换工具（Instrumentation） =====

/**
 * 创建不同模式下的方法替换表
 * 
 * 为四种不同的响应式模式创建对应的方法替换表：
 * - 普通响应式（深度响应式）
 * - 只读模式  
 * - 浅层响应式
 * - 浅层只读模式
 * 
 * @returns 包含四种模式方法替换表的数组
 */
function createInstrumentations() {
  // 普通响应式模式的方法替换表（深度响应式）
  const mutableInstrumentations: Record<string, Function | number> = {
    get(this: MapTypes, key: unknown) {
      return get(this, key)
    },
    get size() {
      return size(this as unknown as IterableCollections)
    },
    has,
    add,
    set,
    delete: deleteEntry,
    clear,
    forEach: createForEach(false, false),
  }

  // 浅层响应式模式的方法替换表
  const shallowInstrumentations: Record<string, Function | number> = {
    get(this: MapTypes, key: unknown) {
      return get(this, key, false, true)
    },
    get size() {
      return size(this as unknown as IterableCollections)
    },
    has,
    add,
    set,
    delete: deleteEntry,
    clear,
    forEach: createForEach(false, true),
  }

  // 只读模式的方法替换表
  const readonlyInstrumentations: Record<string, Function | number> = {
    get(this: MapTypes, key: unknown) {
      return get(this, key, true)
    },
    get size() {
      return size(this as unknown as IterableCollections, true)
    },
    has(this: MapTypes, key: unknown) {
      return has.call(this, key, true)
    },
    add: createReadonlyMethod(TriggerOpTypes.ADD),
    set: createReadonlyMethod(TriggerOpTypes.SET),
    delete: createReadonlyMethod(TriggerOpTypes.DELETE),
    clear: createReadonlyMethod(TriggerOpTypes.CLEAR),
    forEach: createForEach(true, false),
  }

  // 浅层只读模式的方法替换表
  const shallowReadonlyInstrumentations: Record<string, Function | number> = {
    get(this: MapTypes, key: unknown) {
      return get(this, key, true, true)
    },
    get size() {
      return size(this as unknown as IterableCollections, true)
    },
    has(this: MapTypes, key: unknown) {
      return has.call(this, key, true)
    },
    add: createReadonlyMethod(TriggerOpTypes.ADD),
    set: createReadonlyMethod(TriggerOpTypes.SET),
    delete: createReadonlyMethod(TriggerOpTypes.DELETE),
    clear: createReadonlyMethod(TriggerOpTypes.CLEAR),
    forEach: createForEach(true, true),
  }

  // 为每种模式添加迭代器方法
  const iteratorMethods = ['keys', 'values', 'entries', Symbol.iterator]
  iteratorMethods.forEach(method => {
    mutableInstrumentations[method as string] = createIterableMethod(
      method,
      false,
      false,
    )
    readonlyInstrumentations[method as string] = createIterableMethod(
      method,
      true,
      false,
    )
    shallowInstrumentations[method as string] = createIterableMethod(
      method,
      false,
      true,
    )
    shallowReadonlyInstrumentations[method as string] = createIterableMethod(
      method,
      true,
      true,
    )
  })

  return [
    mutableInstrumentations,
    readonlyInstrumentations,
    shallowInstrumentations,
    shallowReadonlyInstrumentations,
  ]
}

// 创建四种不同模式的方法替换表实例
const [
  mutableInstrumentations,
  readonlyInstrumentations,
  shallowInstrumentations,
  shallowReadonlyInstrumentations,
] = /* #__PURE__*/ createInstrumentations()

/**
 * 创建 Proxy get 拦截器
 * 
 * 根据响应式模式创建对应的 get 拦截器，用于拦截对集合属性和方法的访问
 * 
 * @param isReadonly - 是否为只读模式
 * @param shallow - 是否为浅层响应式
 * @returns Proxy get 拦截器函数
 */
function createInstrumentationGetter(isReadonly: boolean, shallow: boolean) {
  // 根据模式选择对应的方法替换表
  const instrumentations = shallow
    ? isReadonly
      ? shallowReadonlyInstrumentations
      : shallowInstrumentations
    : isReadonly
      ? readonlyInstrumentations
      : mutableInstrumentations

  return (
    target: CollectionTypes,
    key: string | symbol,
    receiver: CollectionTypes,
  ) => {
    // 处理响应式标志的访问
    if (key === ReactiveFlags.IS_REACTIVE) {
      return !isReadonly
    } else if (key === ReactiveFlags.IS_READONLY) {
      return isReadonly
    } else if (key === ReactiveFlags.RAW) {
      return target
    }

    // 如果是集合方法且存在替换版本，使用替换版本；否则使用原始版本
    return Reflect.get(
      hasOwn(instrumentations, key) && key in target
        ? instrumentations
        : target,
      key,
      receiver,
    )
  }
}

// ===== 导出的代理处理器 =====

/**
 * 普通响应式集合的代理处理器（深度响应式）
 * 
 * 用于 reactive() 创建的集合代理，支持深度响应式转换
 */
export const mutableCollectionHandlers: ProxyHandler<CollectionTypes> = {
  get: /*#__PURE__*/ createInstrumentationGetter(false, false),
}

/**
 * 浅层响应式集合的代理处理器
 * 
 * 用于 shallowReactive() 创建的集合代理，只对第一层进行响应式处理
 */
export const shallowCollectionHandlers: ProxyHandler<CollectionTypes> = {
  get: /*#__PURE__*/ createInstrumentationGetter(false, true),
}

/**
 * 只读集合的代理处理器（深度只读）
 * 
 * 用于 readonly() 创建的集合代理，禁止修改操作并对嵌套对象也设为只读
 */
export const readonlyCollectionHandlers: ProxyHandler<CollectionTypes> = {
  get: /*#__PURE__*/ createInstrumentationGetter(true, false),
}

/**
 * 浅层只读集合的代理处理器
 * 
 * 用于 shallowReadonly() 创建的集合代理，只对第一层设为只读
 */
export const shallowReadonlyCollectionHandlers: ProxyHandler<CollectionTypes> =
  {
    get: /*#__PURE__*/ createInstrumentationGetter(true, true),
  }

// ===== 辅助函数 =====

/**
 * 检查键的身份一致性
 * 
 * 在开发模式下检查集合是否同时包含同一个对象的原始版本和响应式版本作为键，
 * 这可能导致不一致的行为
 * 
 * @param target - 目标集合
 * @param has - has 方法引用
 * @param key - 要检查的键
 */
function checkIdentityKeys(
  target: CollectionTypes,
  has: (key: unknown) => boolean,
  key: unknown,
) {
  const rawKey = toRaw(key)
  if (rawKey !== key && has.call(target, rawKey)) {
    const type = toRawType(target)
    warn(
      `Reactive ${type} contains both the raw and reactive ` +
        `versions of the same object${type === `Map` ? ` as keys` : ``}, ` +
        `which can lead to inconsistencies. ` +
        `Avoid differentiating between the raw and reactive versions ` +
        `of an object and only use the reactive version if possible.`,
    )
  }
}
