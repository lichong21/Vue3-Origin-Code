import type { ReactiveEffect } from './effect'
import { warn } from './warning'

// 当前活跃的效果作用域，用于追踪正在执行的作用域上下文
let activeEffectScope: EffectScope | undefined

/**
 * 效果作用域类，用于管理和组织响应式效果的生命周期
 * 可以批量创建、停止和清理响应式效果（如computed和watchers）
 */
export class EffectScope {
  /**
   * 标识作用域是否处于活跃状态
   * @internal
   */
  private _active = true
  /**
   * 存储该作用域下所有的响应式效果
   * @internal
   */
  effects: ReactiveEffect[] = []
  /**
   * 存储该作用域的清理函数，在作用域停止时会依次执行
   * @internal
   */
  cleanups: (() => void)[] = []

  /**
   * 父作用域引用，仅在非分离作用域中设置
   * @internal
   */
  parent: EffectScope | undefined
  /**
   * 子作用域数组，记录所有非分离的子作用域
   * @internal
   */
  scopes: EffectScope[] | undefined
  /**
   * 记录该作用域在父作用域数组中的索引位置，用于优化移除操作
   * @internal
   */
  private index: number | undefined

  /**
   * 构造函数，创建一个新的效果作用域
   * @param detached 是否创建分离的作用域，分离的作用域不会自动添加到父作用域中
   */
  constructor(public detached = false) {
    // 设置父作用域为当前活跃的作用域
    this.parent = activeEffectScope
    // 如果不是分离作用域且存在父作用域，则将自己添加到父作用域的子作用域列表中
    if (!detached && activeEffectScope) {
      this.index =
        (activeEffectScope.scopes || (activeEffectScope.scopes = [])).push(
          this,
        ) - 1
    }
  }

  /**
   * 获取作用域的活跃状态
   * @returns 返回作用域是否处于活跃状态
   */
  get active() {
    return this._active
  }

  /**
   * 在当前作用域的上下文中运行函数
   * 在函数执行期间，该作用域会成为活跃作用域
   * @param fn 要执行的函数
   * @returns 函数的返回值，如果作用域不活跃则返回 undefined
   */
  run<T>(fn: () => T): T | undefined {
    if (this._active) {
      // 保存当前活跃作用域
      const currentEffectScope = activeEffectScope
      try {
        // 设置当前作用域为活跃作用域
        activeEffectScope = this
        return fn()
      } finally {
        // 恢复之前的活跃作用域
        activeEffectScope = currentEffectScope
      }
    } else if (__DEV__) {
      warn(`cannot run an inactive effect scope.`)
    }
  }

  /**
   * 激活当前作用域，设置为全局活跃作用域
   * 仅应在非分离作用域上调用
   * @internal
   */
  on() {
    activeEffectScope = this
  }

  /**
   * 停用当前作用域，恢复父作用域为活跃作用域
   * 仅应在非分离作用域上调用
   * @internal
   */
  off() {
    activeEffectScope = this.parent
  }

  /**
   * 停止作用域及其所有相关的响应式效果
   * 会递归停止所有子作用域，并执行所有清理函数
   * @param fromParent 是否从父作用域调用的停止操作
   */
  stop(fromParent?: boolean) {
    if (this._active) {
      let i, l
      // 停止所有关联的响应式效果
      for (i = 0, l = this.effects.length; i < l; i++) {
        this.effects[i].stop()
      }
      // 执行所有清理函数
      for (i = 0, l = this.cleanups.length; i < l; i++) {
        this.cleanups[i]()
      }
      // 递归停止所有子作用域
      if (this.scopes) {
        for (i = 0, l = this.scopes.length; i < l; i++) {
          this.scopes[i].stop(true)
        }
      }
      // 从父作用域中移除引用，避免内存泄漏
      if (!this.detached && this.parent && !fromParent) {
        // 优化的 O(1) 移除操作
        const last = this.parent.scopes!.pop()
        if (last && last !== this) {
          this.parent.scopes![this.index!] = last
          last.index = this.index!
        }
      }
      this.parent = undefined
      this._active = false
    }
  }
}

/**
 * 创建一个效果作用域对象，用于捕获在其内部创建的响应式效果（如计算属性和侦听器）
 * 这样这些效果可以一起被销毁。详细用法请参考对应的 RFC 文档。
 * 
 * @param detached 是否创建"分离"的效果作用域，分离的作用域不会自动添加到父作用域中
 * @returns 新创建的效果作用域实例
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#effectscope}
 */
export function effectScope(detached?: boolean) {
  return new EffectScope(detached)
}

/**
 * 将响应式效果记录到指定的作用域中
 * 如果作用域存在且处于活跃状态，会将效果添加到作用域的效果列表中
 * @param effect 要记录的响应式效果
 * @param scope 目标作用域，默认使用当前活跃的作用域
 */
export function recordEffectScope(
  effect: ReactiveEffect,
  scope: EffectScope | undefined = activeEffectScope,
) {
  if (scope && scope.active) {
    scope.effects.push(effect)
  }
}

/**
 * 返回当前活跃的效果作用域（如果存在的话）
 * @returns 当前活跃的效果作用域，如果没有则返回 undefined
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#getcurrentscope}
 */
export function getCurrentScope() {
  return activeEffectScope
}

/**
 * 在当前活跃的效果作用域上注册一个清理回调函数
 * 当相关的效果作用域停止时，该回调函数将被调用
 * 
 * @param fn 要添加到作用域清理列表的回调函数
 * @see {@link https://vuejs.org/api/reactivity-advanced.html#onscopedispose}
 */
export function onScopeDispose(fn: () => void) {
  if (activeEffectScope) {
    activeEffectScope.cleanups.push(fn)
  } else if (__DEV__) {
    warn(
      `onScopeDispose() is called when there is no active effect scope` +
        ` to be associated with.`,
    )
  }
}
