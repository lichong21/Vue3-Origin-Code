import type { ReactiveEffect } from './effect'
import type { ComputedRefImpl } from './computed'

/**
 * 依赖类型定义
 * 
 * Dep是Vue响应式系统中用于追踪依赖关系的核心数据结构。
 * 它扩展了Map<ReactiveEffect, number>，用于存储副作用(ReactiveEffect)与其追踪ID的映射关系。
 * 
 * @property cleanup - 清理函数，当依赖没有任何副作用时调用，用于释放资源
 * @property computed - 可选的计算属性引用，表示这个依赖可能属于某个计算属性
 */
export type Dep = Map<ReactiveEffect, number> & {
  cleanup: () => void
  computed?: ComputedRefImpl<any>
}

/**
 * 创建依赖对象的工厂函数
 * 
 * @param cleanup - 清理函数，当依赖集合为空时用于清理资源
 * @param computed - 可选参数，关联的计算属性实例
 * @returns 返回一个新的Dep实例，包含指定的清理函数和计算属性引用
 */
export const createDep = (
  cleanup: () => void,
  computed?: ComputedRefImpl<any>,
): Dep => {
  const dep = new Map() as Dep
  dep.cleanup = cleanup
  dep.computed = computed
  return dep
}
