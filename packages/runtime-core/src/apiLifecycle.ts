// Vue.js 生命周期钩子 API 实现
// 提供各种生命周期钩子的注册和管理功能

import {
  type ComponentInternalInstance,  // 组件内部实例类型
  currentInstance,                 // 当前激活的组件实例
  isInSSRComponentSetup,          // 是否在 SSR 组件设置阶段
  setCurrentInstance,             // 设置当前组件实例的函数
} from './component'
import type { ComponentPublicInstance } from './componentPublicInstance'
import { ErrorTypeStrings, callWithAsyncErrorHandling } from './errorHandling'
import { warn } from './warning'
import { toHandlerKey } from '@vue/shared'
import {
  type DebuggerEvent,  // 调试器事件类型
  pauseTracking,       // 暂停依赖追踪
  resetTracking,       // 重置依赖追踪
} from '@vue/reactivity'
import { LifecycleHooks } from './enums'  // 生命周期钩子枚举

// 导出 KeepAlive 组件的生命周期钩子
export { onActivated, onDeactivated } from './components/KeepAlive'

// 注入生命周期钩子的核心函数
export function injectHook(
  type: LifecycleHooks,                                          // 生命周期钩子类型
  hook: Function & { __weh?: Function },                        // 钩子函数（可能包含错误处理包装器）
  target: ComponentInternalInstance | null = currentInstance,   // 目标组件实例
  prepend: boolean = false,                                     // 是否前置插入
): Function | undefined {
  if (target) {
    // 获取或创建目标组件的钩子数组
    const hooks = target[type] || (target[type] = [])
    
    // 为注入的钩子缓存错误处理包装器，以便调度器能正确去重相同的钩子
    // "__weh" 代表 "with error handling"（带错误处理）
    const wrappedHook =
      hook.__weh ||
      (hook.__weh = (...args: unknown[]) => {
        // 如果组件已卸载，直接返回
        if (target.isUnmounted) {
          return
        }
        // 在所有生命周期钩子内禁用依赖追踪
        // 因为它们可能在副作用函数内被调用
        pauseTracking()
        // 在钩子调用期间设置当前实例
        // 假设钩子不会同步触发其他钩子，除非用户做了一些奇怪的操作
        const reset = setCurrentInstance(target)
        // 带异步错误处理地调用钩子
        const res = callWithAsyncErrorHandling(hook, target, type, args)
        reset()          // 重置当前实例
        resetTracking()  // 重置依赖追踪
        return res
      })
    
    // 根据 prepend 参数决定插入位置
    if (prepend) {
      hooks.unshift(wrappedHook)  // 前置插入
    } else {
      hooks.push(wrappedHook)     // 后置插入
    }
    return wrappedHook
  } else if (__DEV__) {
    // 开发环境下的错误提示
    const apiName = toHandlerKey(ErrorTypeStrings[type].replace(/ hook$/, ''))
    warn(
      `${apiName} is called when there is no active component instance to be ` +
        `associated with. ` +
        `Lifecycle injection APIs can only be used during execution of setup().` +
        (__FEATURE_SUSPENSE__
          ? ` If you are using async setup(), make sure to register lifecycle ` +
            `hooks before the first await statement.`
          : ``),
    )
  }
}

// 创建生命周期钩子注册函数的工厂函数
export const createHook =
  <T extends Function = () => any>(lifecycle: LifecycleHooks) =>
  (hook: T, target: ComponentInternalInstance | null = currentInstance) =>
    // 在 SSR 期间，除了 serverPrefetch 之外，其他的生命周期注册都是空操作
    (!isInSSRComponentSetup || lifecycle === LifecycleHooks.SERVER_PREFETCH) &&
    injectHook(lifecycle, (...args: unknown[]) => hook(...args), target)

// 各种生命周期钩子的注册函数
export const onBeforeMount = createHook(LifecycleHooks.BEFORE_MOUNT)     // 组件挂载前
export const onMounted = createHook(LifecycleHooks.MOUNTED)             // 组件挂载后
export const onBeforeUpdate = createHook(LifecycleHooks.BEFORE_UPDATE)  // 组件更新前
export const onUpdated = createHook(LifecycleHooks.UPDATED)             // 组件更新后
export const onBeforeUnmount = createHook(LifecycleHooks.BEFORE_UNMOUNT)// 组件卸载前
export const onUnmounted = createHook(LifecycleHooks.UNMOUNTED)         // 组件卸载后
export const onServerPrefetch = createHook(LifecycleHooks.SERVER_PREFETCH)// 服务端数据预取

// 调试器钩子类型定义
export type DebuggerHook = (e: DebuggerEvent) => void

// 渲染调试相关的生命周期钩子
export const onRenderTriggered = createHook<DebuggerHook>(
  LifecycleHooks.RENDER_TRIGGERED,  // 响应式依赖变更触发重新渲染时调用
)
export const onRenderTracked = createHook<DebuggerHook>(
  LifecycleHooks.RENDER_TRACKED,    // 组件渲染过程中追踪到响应式依赖时调用
)

// 错误捕获钩子类型定义
export type ErrorCapturedHook<TError = unknown> = (
  err: TError,                                    // 捕获到的错误
  instance: ComponentPublicInstance | null,      // 发生错误的组件实例
  info: string,                                  // 错误信息
) => boolean | void  // 返回 false 可以阻止错误继续向上传播

// 错误捕获生命周期钩子注册函数
export function onErrorCaptured<TError = Error>(
  hook: ErrorCapturedHook<TError>,                        // 错误处理钩子函数
  target: ComponentInternalInstance | null = currentInstance, // 目标组件实例
) {
  injectHook(LifecycleHooks.ERROR_CAPTURED, hook, target)
}
