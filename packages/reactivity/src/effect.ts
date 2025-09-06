import { NOOP, extend } from '@vue/shared'
import type { ComputedRefImpl } from './computed'
import {
  DirtyLevels,
  type TrackOpTypes,
  type TriggerOpTypes,
} from './constants'
import type { Dep } from './dep'
import { type EffectScope, recordEffectScope } from './effectScope'

/**
 * 副作用调度器类型
 * 用于定义副作用的调度逻辑
 */
export type EffectScheduler = (...args: any[]) => any

/**
 * 调试器事件类型
 * 包含副作用实例和额外调试信息
 */
export type DebuggerEvent = {
  effect: ReactiveEffect
} & DebuggerEventExtraInfo

/**
 * 调试器事件额外信息类型
 * 用于调试时提供详细的操作信息
 */
export type DebuggerEventExtraInfo = {
  target: object                              // 目标对象
  type: TrackOpTypes | TriggerOpTypes         // 操作类型（追踪或触发）
  key: any                                    // 属性键
  newValue?: any                              // 新值
  oldValue?: any                              // 旧值
  oldTarget?: Map<any, any> | Set<any>        // 旧目标对象（用于集合类型）
}

/**
 * 当前活跃的副作用实例
 * 在副作用执行期间，这个变量会指向正在执行的副作用
 */
export let activeEffect: ReactiveEffect | undefined

/**
 * 响应式副作用类
 * 管理副作用函数的执行、依赖追踪和触发逻辑
 */
export class ReactiveEffect<T = any> {
  /** 副作用是否处于活跃状态 */
  active = true
  /** 该副作用依赖的所有响应式依赖项 */
  deps: Dep[] = []

  /**
   * 关联的计算属性实例（可在创建后附加）
   * @internal
   */
  computed?: ComputedRefImpl<T>
  /**
   * 是否允许递归执行
   * @internal
   */
  allowRecurse?: boolean

  /** 停止副作用时的回调函数 */
  onStop?: () => void
  /** 开发模式下的追踪回调函数 */
  onTrack?: (event: DebuggerEvent) => void
  /** 开发模式下的触发回调函数 */
  onTrigger?: (event: DebuggerEvent) => void

  /**
   * 脏检查级别，用于优化计算属性的重新计算
   * @internal
   */
  _dirtyLevel = DirtyLevels.Dirty
  /**
   * 追踪ID，用于标识当前追踪轮次
   * @internal
   */
  _trackId = 0
  /**
   * 当前运行次数，用于防止无限递归
   * @internal
   */
  _runnings = 0
  /**
   * 是否应该调度执行
   * @internal
   */
  _shouldSchedule = false
  /**
   * 当前有效依赖的数量
   * @internal
   */
  _depsLength = 0

  /**
   * 构造函数
   * @param fn - 副作用函数
   * @param trigger - 触发函数
   * @param scheduler - 可选的调度器
   * @param scope - 可选的副作用作用域
   */
  constructor(
    public fn: () => T,
    public trigger: () => void,
    public scheduler?: EffectScheduler,
    scope?: EffectScope,
  ) {
    recordEffectScope(this, scope)
  }

  /**
   * 获取副作用的脏状态
   * 如果副作用可能是脏的，会检查所有依赖的计算属性来确定实际状态
   */
  public get dirty() {
    if (
      this._dirtyLevel === DirtyLevels.MaybeDirty_ComputedSideEffect ||
      this._dirtyLevel === DirtyLevels.MaybeDirty
    ) {
      this._dirtyLevel = DirtyLevels.QueryingDirty
      pauseTracking()
      for (let i = 0; i < this._depsLength; i++) {
        const dep = this.deps[i]
        if (dep.computed) {
          triggerComputed(dep.computed)
          if (this._dirtyLevel >= DirtyLevels.Dirty) {
            break
          }
        }
      }
      if (this._dirtyLevel === DirtyLevels.QueryingDirty) {
        this._dirtyLevel = DirtyLevels.NotDirty
      }
      resetTracking()
    }
    return this._dirtyLevel >= DirtyLevels.Dirty
  }

  /**
   * 设置副作用的脏状态
   * @param v - 是否为脏状态
   */
  public set dirty(v) {
    this._dirtyLevel = v ? DirtyLevels.Dirty : DirtyLevels.NotDirty
  }

  /**
   * 执行副作用函数
   * 在执行期间会建立依赖追踪，并在执行完成后清理无用的依赖
   * @returns 副作用函数的返回值
   */
  run() {
    this._dirtyLevel = DirtyLevels.NotDirty
    if (!this.active) {
      return this.fn()
    }
    let lastShouldTrack = shouldTrack
    let lastEffect = activeEffect
    try {
      shouldTrack = true
      activeEffect = this
      this._runnings++
      preCleanupEffect(this)
      return this.fn()
    } finally {
      postCleanupEffect(this)
      this._runnings--
      activeEffect = lastEffect
      shouldTrack = lastShouldTrack
    }
  }

  /**
   * 停止副作用
   * 清理所有依赖关系并调用停止回调
   */
  stop() {
    if (this.active) {
      preCleanupEffect(this)
      postCleanupEffect(this)
      this.onStop?.()
      this.active = false
    }
  }
}

/**
 * 触发计算属性的重新计算
 * 通过访问计算属性的 value 来触发其重新计算
 * @param computed - 要触发的计算属性实例
 * @returns 计算属性的值
 */
function triggerComputed(computed: ComputedRefImpl<any>) {
  return computed.value
}

/**
 * 副作用执行前的清理工作
 * 递增追踪ID并重置依赖长度，为新一轮依赖收集做准备
 * @param effect - 要清理的副作用实例
 */
function preCleanupEffect(effect: ReactiveEffect) {
  effect._trackId++
  effect._depsLength = 0
}

/**
 * 副作用执行后的清理工作
 * 清理不再需要的依赖项，保持依赖列表的准确性
 * @param effect - 要清理的副作用实例
 */
function postCleanupEffect(effect: ReactiveEffect) {
  if (effect.deps.length > effect._depsLength) {
    for (let i = effect._depsLength; i < effect.deps.length; i++) {
      cleanupDepEffect(effect.deps[i], effect)
    }
    effect.deps.length = effect._depsLength
  }
}

/**
 * 清理依赖项与副作用的关联
 * 如果副作用的追踪ID与依赖项中存储的不匹配，则移除关联
 * @param dep - 要清理的依赖项
 * @param effect - 相关的副作用实例
 */
function cleanupDepEffect(dep: Dep, effect: ReactiveEffect) {
  const trackId = dep.get(effect)
  if (trackId !== undefined && effect._trackId !== trackId) {
    dep.delete(effect)
    if (dep.size === 0) {
      dep.cleanup()
    }
  }
}

/**
 * 调试器选项接口
 * 提供用于调试的回调函数
 */
export interface DebuggerOptions {
  /** 依赖追踪时的回调函数 */
  onTrack?: (event: DebuggerEvent) => void
  /** 副作用触发时的回调函数 */
  onTrigger?: (event: DebuggerEvent) => void
}

/**
 * 响应式副作用选项接口
 * 扩展调试器选项，提供副作用的配置参数
 */
export interface ReactiveEffectOptions extends DebuggerOptions {
  /** 是否延迟执行副作用 */
  lazy?: boolean
  /** 自定义调度器 */
  scheduler?: EffectScheduler
  /** 副作用作用域 */
  scope?: EffectScope
  /** 是否允许递归执行 */
  allowRecurse?: boolean
  /** 停止副作用时的回调函数 */
  onStop?: () => void
}

/**
 * 响应式副作用运行器接口
 * 可以直接调用执行副作用，同时提供对底层副作用实例的访问
 */
export interface ReactiveEffectRunner<T = any> {
  (): T
  effect: ReactiveEffect
}

/**
 * 注册给定函数以追踪响应式更新
 *
 * 给定的函数将立即执行一次。每当其中访问的任何响应式属性发生更新时，
 * 该函数将再次运行。
 *
 * @param fn - 将要追踪响应式更新的函数
 * @param options - 用于控制副作用行为的选项
 * @returns 可用于在创建后控制副作用的运行器
 */
export function effect<T = any>(
  fn: () => T,
  options?: ReactiveEffectOptions,
): ReactiveEffectRunner {
  // 如果传入的函数已经是一个副作用运行器，则提取原始函数
  if ((fn as ReactiveEffectRunner).effect instanceof ReactiveEffect) {
    fn = (fn as ReactiveEffectRunner).effect.fn
  }

  // 创建新的响应式副作用实例
  const _effect = new ReactiveEffect(fn, NOOP, () => {
    if (_effect.dirty) {
      _effect.run()
    }
  })
  
  // 应用选项配置
  if (options) {
    extend(_effect, options)
    if (options.scope) recordEffectScope(_effect, options.scope)
  }
  
  // 如果不是延迟执行，立即运行副作用
  if (!options || !options.lazy) {
    _effect.run()
  }
  
  // 创建运行器并返回
  const runner = _effect.run.bind(_effect) as ReactiveEffectRunner
  runner.effect = _effect
  return runner
}

/**
 * 停止与给定运行器关联的副作用
 *
 * @param runner - 要停止追踪的副作用运行器
 */
export function stop(runner: ReactiveEffectRunner) {
  runner.effect.stop()
}

/** 是否应该进行依赖追踪 */
export let shouldTrack = true
/** 暂停调度的计数器，用于控制嵌套的调度暂停 */
export let pauseScheduleStack = 0

/** 追踪状态栈，用于保存和恢复追踪状态 */
const trackStack: boolean[] = []

/**
 * 临时暂停依赖追踪
 * 将当前追踪状态保存到栈中，并禁用追踪
 */
export function pauseTracking() {
  trackStack.push(shouldTrack)
  shouldTrack = false
}

/**
 * 重新启用副作用追踪（如果之前被暂停）
 * 将当前追踪状态保存到栈中，并启用追踪
 */
export function enableTracking() {
  trackStack.push(shouldTrack)
  shouldTrack = true
}

/**
 * 重置为之前的全局副作用追踪状态
 * 从栈中恢复之前保存的追踪状态
 */
export function resetTracking() {
  const last = trackStack.pop()
  shouldTrack = last === undefined ? true : last
}

/**
 * 暂停副作用调度
 * 递增暂停计数器，阻止副作用的立即执行
 */
export function pauseScheduling() {
  pauseScheduleStack++
}

/**
 * 重置副作用调度
 * 递减暂停计数器，如果计数器为0则执行队列中的调度器
 */
export function resetScheduling() {
  pauseScheduleStack--
  while (!pauseScheduleStack && queueEffectSchedulers.length) {
    queueEffectSchedulers.shift()!()
  }
}

/**
 * 追踪副作用与依赖项的关系
 * 建立副作用与依赖项之间的关联，用于后续的响应式更新
 * @param effect - 要追踪的副作用实例
 * @param dep - 依赖项
 * @param debuggerEventExtraInfo - 调试信息（仅开发模式）
 */
export function trackEffect(
  effect: ReactiveEffect,
  dep: Dep,
  debuggerEventExtraInfo?: DebuggerEventExtraInfo,
) {
  if (dep.get(effect) !== effect._trackId) {
    dep.set(effect, effect._trackId)
    const oldDep = effect.deps[effect._depsLength]
    if (oldDep !== dep) {
      if (oldDep) {
        cleanupDepEffect(oldDep, effect)
      }
      effect.deps[effect._depsLength++] = dep
    } else {
      effect._depsLength++
    }
    if (__DEV__) {
      effect.onTrack?.(extend({ effect }, debuggerEventExtraInfo!))
    }
  }
}

/** 副作用调度器队列，用于延迟执行副作用 */
const queueEffectSchedulers: EffectScheduler[] = []

/**
 * 触发依赖项相关的所有副作用
 * 遍历依赖项的所有副作用，根据脏检查级别决定是否需要重新执行
 * @param dep - 要触发的依赖项
 * @param dirtyLevel - 脏检查级别
 * @param debuggerEventExtraInfo - 调试信息（仅开发模式）
 */
export function triggerEffects(
  dep: Dep,
  dirtyLevel: DirtyLevels,
  debuggerEventExtraInfo?: DebuggerEventExtraInfo,
) {
  pauseScheduling()
  for (const effect of dep.keys()) {
    // dep.get(effect) 的计算成本很高，需要延迟计算并重用结果
    let tracking: boolean | undefined
    if (
      effect._dirtyLevel < dirtyLevel &&
      (tracking ??= dep.get(effect) === effect._trackId)
    ) {
      effect._shouldSchedule ||= effect._dirtyLevel === DirtyLevels.NotDirty
      effect._dirtyLevel = dirtyLevel
    }
    if (
      effect._shouldSchedule &&
      (tracking ??= dep.get(effect) === effect._trackId)
    ) {
      if (__DEV__) {
        effect.onTrigger?.(extend({ effect }, debuggerEventExtraInfo))
      }
      effect.trigger()
      if (
        (!effect._runnings || effect.allowRecurse) &&
        effect._dirtyLevel !== DirtyLevels.MaybeDirty_ComputedSideEffect
      ) {
        effect._shouldSchedule = false
        if (effect.scheduler) {
          queueEffectSchedulers.push(effect.scheduler)
        }
      }
    }
  }
  resetScheduling()
}
