import { isArray, isIntegerKey, isMap, isSymbol } from '@vue/shared'
import { DirtyLevels, type TrackOpTypes, TriggerOpTypes } from './constants'
import { type Dep, createDep } from './dep'
import {
  activeEffect,
  pauseScheduling,
  resetScheduling,
  shouldTrack,
  trackEffect,
  triggerEffects,
} from './effect'

/**
 * 主要的 WeakMap，用于存储 {target -> key -> dep} 的连接关系
 * 从概念上讲，将依赖视为维护订阅者集合的 Dep 类更容易理解，
 * 但为了减少内存开销，我们将它们简单地存储为原始的 Maps
 * 
 * 数据结构：
 * targetMap: WeakMap {
 *   object1: Map {
 *     'key1': Dep { subscribers: Set<ReactiveEffect>, cleanup: Function },
 *     'key2': Dep { subscribers: Set<ReactiveEffect>, cleanup: Function }
 *   },
 *   object2: Map { ... }
 * }
 */
type KeyToDepMap = Map<any, Dep>
const targetMap = new WeakMap<object, KeyToDepMap>()

/**
 * 特殊的迭代键，用于跟踪对对象的迭代操作（如 for...in、Object.keys() 等）
 * 当对象发生结构变化（添加、删除属性）时，需要触发依赖此键的所有效果
 */
export const ITERATE_KEY = Symbol(__DEV__ ? 'iterate' : '')

/**
 * 特殊的 Map 键迭代键，专门用于跟踪对 Map 对象键的迭代操作
 * 当 Map 的键发生变化时，需要触发依赖此键的所有效果
 */
export const MAP_KEY_ITERATE_KEY = Symbol(__DEV__ ? 'Map key iterate' : '')

/**
 * 跟踪对响应式属性的访问
 *
 * 该函数会检查当前正在运行的 effect，并将其记录为依赖项，
 * 依赖项记录了所有依赖于该响应式属性的 effects。
 *
 * 工作流程：
 * 1. 检查是否应该跟踪且存在活跃的 effect
 * 2. 从 targetMap 中获取目标对象的依赖映射
 * 3. 如果不存在则创建新的依赖映射
 * 4. 获取特定键的依赖集合，如果不存在则创建
 * 5. 将当前活跃的 effect 添加到该依赖集合中
 *
 * @param target - 持有响应式属性的对象
 * @param type - 定义对响应式属性的访问类型（GET, HAS, ITERATE）
 * @param key - 要跟踪的响应式属性的标识符
 */
export function track(target: object, type: TrackOpTypes, key: unknown) {
  if (shouldTrack && activeEffect) {
    // 获取或创建目标对象的依赖映射
    let depsMap = targetMap.get(target)
    if (!depsMap) {
      targetMap.set(target, (depsMap = new Map()))
    }
    
    // 获取或创建特定键的依赖集合
    let dep = depsMap.get(key)
    if (!dep) {
      // 创建依赖时提供清理函数，当依赖为空时从映射中删除
      depsMap.set(key, (dep = createDep(() => depsMap!.delete(key))))
    }
    
    // 将当前活跃的 effect 跟踪到这个依赖中
    trackEffect(
      activeEffect,
      dep,
      __DEV__
        ? {
            target,
            type,
            key,
          }
        : void 0,
    )
  }
}

/**
 * 查找与目标对象（或特定属性）相关的所有依赖并触发其中存储的 effects
 *
 * 该函数是响应式系统的核心触发器，根据不同的操作类型智能地决定
 * 需要触发哪些依赖的 effects，以确保响应式数据变化时相关计算和副作用能够更新。
 *
 * 触发策略：
 * - CLEAR：清空集合时，触发所有相关的 effects
 * - 数组长度变化：触发 length 依赖以及索引大于新长度的所有依赖
 * - ADD：添加新属性时，触发迭代依赖和（对于 Map）键迭代依赖
 * - DELETE：删除属性时，触发迭代依赖
 * - SET：设置属性时，对于 Map 还需触发迭代依赖
 *
 * @param target - 发生变化的响应式对象
 * @param type - 操作类型（SET, ADD, DELETE, CLEAR）
 * @param key - 发生变化的属性键（可选）
 * @param newValue - 新值（可选，用于调试）
 * @param oldValue - 旧值（可选，用于调试）
 * @param oldTarget - 操作前的目标对象（可选，用于 Map/Set）
 */
export function trigger(
  target: object,
  type: TriggerOpTypes,
  key?: unknown,
  newValue?: unknown,
  oldValue?: unknown,
  oldTarget?: Map<unknown, unknown> | Set<unknown>,
) {
  const depsMap = targetMap.get(target)
  if (!depsMap) {
    // 从未被跟踪过，直接返回
    return
  }

  let deps: (Dep | undefined)[] = []
  
  if (type === TriggerOpTypes.CLEAR) {
    // 集合被清空，触发目标对象的所有 effects
    deps = [...depsMap.values()]
  } else if (key === 'length' && isArray(target)) {
    // 数组长度变化的特殊处理
    const newLength = Number(newValue)
    depsMap.forEach((dep, key) => {
      // 触发 length 依赖以及索引大于等于新长度的所有依赖
      if (key === 'length' || (!isSymbol(key) && key >= newLength)) {
        deps.push(dep)
      }
    })
  } else {
    // 处理 SET | ADD | DELETE 操作
    if (key !== void 0) {
      // 添加特定键的依赖
      deps.push(depsMap.get(key))
    }

    // 根据操作类型添加迭代相关的依赖
    switch (type) {
      case TriggerOpTypes.ADD:
        if (!isArray(target)) {
          // 非数组对象添加属性，触发迭代依赖
          deps.push(depsMap.get(ITERATE_KEY))
          if (isMap(target)) {
            // Map 对象还需触发键迭代依赖
            deps.push(depsMap.get(MAP_KEY_ITERATE_KEY))
          }
        } else if (isIntegerKey(key)) {
          // 数组添加新索引，长度会变化，触发 length 依赖
          deps.push(depsMap.get('length'))
        }
        break
      case TriggerOpTypes.DELETE:
        if (!isArray(target)) {
          // 非数组对象删除属性，触发迭代依赖
          deps.push(depsMap.get(ITERATE_KEY))
          if (isMap(target)) {
            // Map 对象还需触发键迭代依赖
            deps.push(depsMap.get(MAP_KEY_ITERATE_KEY))
          }
        }
        break
      case TriggerOpTypes.SET:
        if (isMap(target)) {
          // Map 对象设置键值，触发迭代依赖
          deps.push(depsMap.get(ITERATE_KEY))
        }
        break
    }
  }

  // 暂停调度以批量执行 effects
  pauseScheduling()
  for (const dep of deps) {
    if (dep) {
      triggerEffects(
        dep,
        DirtyLevels.Dirty,
        __DEV__
          ? {
              target,
              type,
              key,
              newValue,
              oldValue,
              oldTarget,
            }
          : void 0,
      )
    }
  }
  // 恢复调度，执行所有排队的 effects
  resetScheduling()
}

/**
 * 从响应式对象中获取指定键的依赖集合
 *
 * 这是一个工具函数，用于获取特定响应式对象的特定属性的依赖集合。
 * 主要用于调试和内部工具，可以查看某个响应式属性被哪些 effects 依赖。
 *
 * @param object - 响应式对象
 * @param key - 属性键
 * @returns 该属性的依赖集合，如果不存在则返回 undefined
 */
export function getDepFromReactive(object: any, key: string | number | symbol) {
  return targetMap.get(object)?.get(key)
}
