/**
 * Vue 3 响应式系统基础处理器
 * 
 * 这个文件实现了响应式代理的核心处理逻辑，包括：
 * - 可变响应式对象的代理处理器
 * - 只读响应式对象的代理处理器
 * - 浅层响应式对象的处理器
 * - 数组方法的特殊处理
 */

import {
  type Target,
  isReadonly,       // 检查是否为只读对象
  isShallow,        // 检查是否为浅层响应式
  reactive,         // 创建响应式对象
  reactiveMap,      // 响应式对象的WeakMap缓存
  readonly,         // 创建只读对象
  readonlyMap,      // 只读对象的WeakMap缓存
  shallowReactiveMap,     // 浅层响应式对象的WeakMap缓存
  shallowReadonlyMap,     // 浅层只读对象的WeakMap缓存
  toRaw,            // 获取原始对象
} from './reactive'
import { ReactiveFlags, TrackOpTypes, TriggerOpTypes } from './constants'
import {
  pauseScheduling,    // 暂停调度
  pauseTracking,      // 暂停依赖追踪
  resetScheduling,    // 重置调度
  resetTracking,      // 重置依赖追踪
} from './effect'
import { ITERATE_KEY, track, trigger } from './reactiveEffect'
import {
  hasChanged,       // 检查值是否发生变化
  hasOwn,          // 检查对象是否拥有某个属性
  isArray,         // 检查是否为数组
  isIntegerKey,    // 检查是否为整数键
  isObject,        // 检查是否为对象
  isSymbol,        // 检查是否为Symbol
  makeMap,         // 创建映射表
} from '@vue/shared'
import { isRef } from './ref'
import { warn } from './warning'

/**
 * 不可追踪的键名映射表
 * 这些键名在响应式代理中不会被追踪，包括：
 * - __proto__: 原型链相关
 * - __v_isRef: Vue内部ref标识
 * - __isVue: Vue实例标识
 */
const isNonTrackableKeys = /*#__PURE__*/ makeMap(`__proto__,__v_isRef,__isVue`)

/**
 * 内置Symbol集合
 * 收集所有内置的Symbol，这些Symbol在响应式代理中不会被追踪
 * 注意：在iOS 10.x中，Object.getOwnPropertyNames(Symbol)可能会枚举出'arguments'和'caller'
 * 但访问Symbol上的这些属性会导致TypeError，因为Symbol是严格模式函数
 */
const builtInSymbols = new Set(
  /*#__PURE__*/
  Object.getOwnPropertyNames(Symbol)
    // 过滤掉可能导致错误的属性
    .filter(key => key !== 'arguments' && key !== 'caller')
    .map(key => (Symbol as any)[key])
    .filter(isSymbol),
)

/**
 * 数组方法代理工具集合
 * 对数组的特定方法进行代理，以确保响应式系统正常工作
 */
const arrayInstrumentations = /*#__PURE__*/ createArrayInstrumentations()

/**
 * 创建数组方法的代理工具
 * 
 * 为数组的特定方法创建代理版本，主要处理两类方法：
 * 1. 身份敏感的查找方法（includes, indexOf, lastIndexOf）
 * 2. 修改数组长度的变更方法（push, pop, shift, unshift, splice）
 */
function createArrayInstrumentations() {
  const instrumentations: Record<string, Function> = {}
  
  // 代理身份敏感的数组方法，以处理可能存在的响应式值
  ;(['includes', 'indexOf', 'lastIndexOf'] as const).forEach(key => {
    instrumentations[key] = function (this: unknown[], ...args: unknown[]) {
      // 获取原始数组对象
      const arr = toRaw(this) as any
      // 追踪数组的每个索引访问，确保依赖收集正确
      for (let i = 0, l = this.length; i < l; i++) {
        track(arr, TrackOpTypes.GET, i + '')
      }
      // 首先使用原始参数运行方法（参数可能是响应式的）
      const res = arr[key](...args)
      if (res === -1 || res === false) {
        // 如果没有找到，则使用原始值再次尝试查找
        return arr[key](...args.map(toRaw))
      } else {
        return res
      }
    }
  })
  
  // 代理会修改数组长度的变更方法，避免长度被追踪导致的无限循环 (#2137)
  ;(['push', 'pop', 'shift', 'unshift', 'splice'] as const).forEach(key => {
    instrumentations[key] = function (this: unknown[], ...args: unknown[]) {
      // 暂停追踪和调度，避免在数组变更过程中触发副作用
      pauseTracking()
      pauseScheduling()
      const res = (toRaw(this) as any)[key].apply(this, args)
      // 恢复调度和追踪
      resetScheduling()
      resetTracking()
      return res
    }
  })
  return instrumentations
}

/**
 * 自定义的hasOwnProperty函数
 * 在检查属性是否存在的同时进行依赖追踪
 */
function hasOwnProperty(this: object, key: string) {
  const obj = toRaw(this)
  // 追踪HAS操作，确保当属性存在性发生变化时能触发更新
  track(obj, TrackOpTypes.HAS, key)
  return obj.hasOwnProperty(key)
}

/**
 * 基础响应式处理器
 * 
 * 实现了Proxy的基础处理逻辑，是所有响应式处理器的基类。
 * 主要负责处理属性访问（get）操作，包括：
 * - 响应式标识符的处理
 * - 数组方法的特殊处理
 * - 依赖追踪
 * - ref自动解包
 * - 嵌套对象的响应式转换
 */
class BaseReactiveHandler implements ProxyHandler<Target> {
  constructor(
    protected readonly _isReadonly = false,  // 是否为只读模式
    protected readonly _isShallow = false,   // 是否为浅层响应式
  ) {}

  get(target: Target, key: string | symbol, receiver: object) {
    const isReadonly = this._isReadonly,
      isShallow = this._isShallow
      
    // 处理响应式标识符的访问
    if (key === ReactiveFlags.IS_REACTIVE) {
      return !isReadonly
    } else if (key === ReactiveFlags.IS_READONLY) {
      return isReadonly
    } else if (key === ReactiveFlags.IS_SHALLOW) {
      return isShallow
    } else if (key === ReactiveFlags.RAW) {
      // 检查receiver是否为对应的响应式代理
      if (
        receiver ===
          (isReadonly
            ? isShallow
              ? shallowReadonlyMap
              : readonlyMap
            : isShallow
              ? shallowReactiveMap
              : reactiveMap
          ).get(target) ||
        // receiver不是响应式代理，但具有相同的原型链
        // 这意味着receiver是响应式代理的用户代理
        Object.getPrototypeOf(target) === Object.getPrototypeOf(receiver)
      ) {
        return target
      }
      // 提前返回undefined
      return
    }

    const targetIsArray = isArray(target)

    // 非只读模式下的特殊处理
    if (!isReadonly) {
      // 对数组的特殊方法使用代理版本
      if (targetIsArray && hasOwn(arrayInstrumentations, key)) {
        return Reflect.get(arrayInstrumentations, key, receiver)
      }
      // 使用自定义的hasOwnProperty方法
      if (key === 'hasOwnProperty') {
        return hasOwnProperty
      }
    }

    // 获取属性值
    const res = Reflect.get(target, key, receiver)

    // 跳过内置Symbol和不可追踪的键
    if (isSymbol(key) ? builtInSymbols.has(key) : isNonTrackableKeys(key)) {
      return res
    }

    // 非只读模式下进行依赖追踪
    if (!isReadonly) {
      track(target, TrackOpTypes.GET, key)
    }

    // 浅层响应式直接返回值，不进行深度处理
    if (isShallow) {
      return res
    }

    // ref自动解包 - 对于数组的整数索引跳过解包
    if (isRef(res)) {
      return targetIsArray && isIntegerKey(key) ? res : res.value
    }

    // 将返回的对象也转换为代理
    // 在这里进行isObject检查以避免无效值警告
    // 需要延迟访问readonly和reactive以避免循环依赖
    if (isObject(res)) {
      return isReadonly ? readonly(res) : reactive(res)
    }

    return res
  }
}

/**
 * 可变响应式处理器
 * 
 * 继承自BaseReactiveHandler，实现了可变响应式对象的完整代理行为。
 * 支持属性的设置、删除等操作，并在这些操作发生时触发相应的副作用。
 */
class MutableReactiveHandler extends BaseReactiveHandler {
  constructor(isShallow = false) {
    super(false, isShallow)  // isReadonly = false，表示这是可变的
  }

  /**
   * 设置属性值的处理器
   * 
   * @param target 目标对象
   * @param key 属性键
   * @param value 新值
   * @param receiver 代理对象
   * @returns 是否设置成功
   */
  set(
    target: object,
    key: string | symbol,
    value: unknown,
    receiver: object,
  ): boolean {
    let oldValue = (target as any)[key]
    if (!this._isShallow) {
      const isOldValueReadonly = isReadonly(oldValue)
      // 如果新值和旧值都不是浅层的且不是只读的，转换为原始值
      if (!isShallow(value) && !isReadonly(value)) {
        oldValue = toRaw(oldValue)
        value = toRaw(value)
      }
      // 特殊处理：非数组对象中ref的赋值
      if (!isArray(target) && isRef(oldValue) && !isRef(value)) {
        if (isOldValueReadonly) {
          return false  // 只读ref不能修改
        } else {
          oldValue.value = value  // 直接修改ref的value
          return true
        }
      }
    } else {
      // 浅层模式下，对象按原样设置，无论是否响应式
    }

    // 检查键是否已存在
    const hadKey =
      isArray(target) && isIntegerKey(key)
        ? Number(key) < target.length  // 数组：检查索引是否在现有长度内
        : hasOwn(target, key)          // 对象：检查是否拥有该属性
        
    const result = Reflect.set(target, key, value, receiver)
    
    // 只有当target是receiver的原始对象时才触发更新
    // 避免在原型链上的target触发更新
    if (target === toRaw(receiver)) {
      if (!hadKey) {
        // 新增属性
        trigger(target, TriggerOpTypes.ADD, key, value)
      } else if (hasChanged(value, oldValue)) {
        // 修改现有属性（值发生了变化）
        trigger(target, TriggerOpTypes.SET, key, value, oldValue)
      }
    }
    return result
  }

  /**
   * 删除属性的处理器
   * 
   * @param target 目标对象
   * @param key 要删除的属性键
   * @returns 是否删除成功
   */
  deleteProperty(target: object, key: string | symbol): boolean {
    const hadKey = hasOwn(target, key)
    const oldValue = (target as any)[key]
    const result = Reflect.deleteProperty(target, key)
    // 只有删除成功且属性确实存在时才触发DELETE事件
    if (result && hadKey) {
      trigger(target, TriggerOpTypes.DELETE, key, undefined, oldValue)
    }
    return result
  }

  /**
   * 检查属性是否存在的处理器
   * 
   * @param target 目标对象
   * @param key 属性键
   * @returns 属性是否存在
   */
  has(target: object, key: string | symbol): boolean {
    const result = Reflect.has(target, key)
    // 非Symbol键或非内置Symbol才进行追踪
    if (!isSymbol(key) || !builtInSymbols.has(key)) {
      track(target, TrackOpTypes.HAS, key)
    }
    return result
  }
  
  /**
   * 获取对象所有自有属性键的处理器
   * 
   * @param target 目标对象
   * @returns 属性键数组
   */
  ownKeys(target: object): (string | symbol)[] {
    // 追踪迭代操作，对数组追踪length，对对象追踪ITERATE_KEY
    track(
      target,
      TrackOpTypes.ITERATE,
      isArray(target) ? 'length' : ITERATE_KEY,
    )
    return Reflect.ownKeys(target)
  }
}

/**
 * 只读响应式处理器
 * 
 * 继承自BaseReactiveHandler，实现只读响应式对象的代理行为。
 * 禁止所有的修改操作（set、deleteProperty），并在开发模式下给出警告。
 */
class ReadonlyReactiveHandler extends BaseReactiveHandler {
  constructor(isShallow = false) {
    super(true, isShallow)  // isReadonly = true，表示这是只读的
  }

  /**
   * 禁止设置属性值
   * 在开发模式下会发出警告
   */
  set(target: object, key: string | symbol) {
    if (__DEV__) {
      warn(
        `Set operation on key "${String(key)}" failed: target is readonly.`,
        target,
      )
    }
    return true  // 返回true以符合Proxy规范，但实际上没有执行设置操作
  }

  /**
   * 禁止删除属性
   * 在开发模式下会发出警告
   */
  deleteProperty(target: object, key: string | symbol) {
    if (__DEV__) {
      warn(
        `Delete operation on key "${String(key)}" failed: target is readonly.`,
        target,
      )
    }
    return true  // 返回true以符合Proxy规范，但实际上没有执行删除操作
  }
}

// ========== 导出的处理器实例 ==========

/**
 * 可变响应式对象的代理处理器
 * 用于创建完全响应式的代理对象，支持深度响应式
 */
export const mutableHandlers: ProxyHandler<object> =
  /*#__PURE__*/ new MutableReactiveHandler()

/**
 * 只读响应式对象的代理处理器
 * 用于创建只读的响应式代理对象，禁止修改操作
 */
export const readonlyHandlers: ProxyHandler<object> =
  /*#__PURE__*/ new ReadonlyReactiveHandler()

/**
 * 浅层响应式对象的代理处理器
 * 只对对象的第一层属性进行响应式处理，嵌套对象保持原样
 */
export const shallowReactiveHandlers = /*#__PURE__*/ new MutableReactiveHandler(
  true,
)

/**
 * 浅层只读响应式对象的代理处理器
 * 
 * Props处理器有特殊用途：不应该解包顶层的refs（为了允许显式传递refs），
 * 但应该保持普通只读对象的响应式特性。
 */
export const shallowReadonlyHandlers =
  /*#__PURE__*/ new ReadonlyReactiveHandler(true)
