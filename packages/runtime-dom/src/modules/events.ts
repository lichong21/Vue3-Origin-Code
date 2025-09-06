import { hyphenate, isArray } from '@vue/shared'
import {
  type ComponentInternalInstance,
  ErrorCodes,
  callWithAsyncErrorHandling,
} from '@vue/runtime-core'

// 事件调用器接口，扩展了EventListener
interface Invoker extends EventListener {
  value: EventValue      // 实际的事件处理函数
  attached: number       // 附加时间戳，用于防止事件冲突
}

// 事件处理函数类型，可以是单个函数或函数数组
type EventValue = Function | Function[]

/**
 * 添加事件监听器
 * @param el DOM元素
 * @param event 事件名称
 * @param handler 事件处理函数
 * @param options 事件监听选项
 */
export function addEventListener(
  el: Element,
  event: string,
  handler: EventListener,
  options?: EventListenerOptions,
) {
  el.addEventListener(event, handler, options)
}

/**
 * 移除事件监听器
 * @param el DOM元素
 * @param event 事件名称
 * @param handler 事件处理函数
 * @param options 事件监听选项
 */
export function removeEventListener(
  el: Element,
  event: string,
  handler: EventListener,
  options?: EventListenerOptions,
) {
  el.removeEventListener(event, handler, options)
}

// Vue事件调用器缓存键
const veiKey = Symbol('_vei')

/**
 * 更新元素的事件监听器
 * 使用事件调用器模式来优化事件更新性能
 * @param el DOM元素
 * @param rawName 原始事件名（包含修饰符）
 * @param prevValue 旧的事件处理函数
 * @param nextValue 新的事件处理函数
 * @param instance 组件实例
 */
export function patchEvent(
  el: Element & { [veiKey]?: Record<string, Invoker | undefined> },
  rawName: string,
  prevValue: EventValue | null,
  nextValue: EventValue | null,
  instance: ComponentInternalInstance | null = null,
) {
  // vei = vue event invokers
  // 获取或创建元素的事件调用器缓存
  const invokers = el[veiKey] || (el[veiKey] = {})
  const existingInvoker = invokers[rawName]
  
  if (nextValue && existingInvoker) {
    // 更新现有调用器的处理函数
    existingInvoker.value = nextValue
  } else {
    // 解析事件名和选项
    const [name, options] = parseName(rawName)
    if (nextValue) {
      // 添加新的事件监听器
      const invoker = (invokers[rawName] = createInvoker(nextValue, instance))
      addEventListener(el, name, invoker, options)
    } else if (existingInvoker) {
      // 移除现有的事件监听器
      removeEventListener(el, name, existingInvoker, options)
      invokers[rawName] = undefined
    }
  }
}

// 事件选项修饰符正则表达式
const optionsModifierRE = /(?:Once|Passive|Capture)$/

/**
 * 解析事件名称，提取事件名和选项修饰符
 * 例如：onClickOnceCapture -> ['click', { once: true, capture: true }]
 * @param name 原始事件名
 * @returns [实际事件名, 事件选项]
 */
function parseName(name: string): [string, EventListenerOptions | undefined] {
  let options: EventListenerOptions | undefined
  
  // 检查是否有选项修饰符
  if (optionsModifierRE.test(name)) {
    options = {}
    let m
    // 循环提取所有修饰符
    while ((m = name.match(optionsModifierRE))) {
      name = name.slice(0, name.length - m[0].length)
      ;(options as any)[m[0].toLowerCase()] = true
    }
  }
  
  // 提取实际的事件名（去掉'on'前缀）
  const event = name[2] === ':' ? name.slice(3) : hyphenate(name.slice(2))
  return [event, options]
}

// 为了避免重复调用Date.now()的开销，我们在同一个tick中
// 为所有附加的事件监听器缓存并使用相同的时间戳
let cachedNow: number = 0
const p = /*#__PURE__*/ Promise.resolve()
const getNow = () =>
  cachedNow || (p.then(() => (cachedNow = 0)), (cachedNow = Date.now()))

/**
 * 创建事件调用器
 * 解决事件更新时的性能问题和异步边界情况
 * @param initialValue 初始事件处理函数
 * @param instance 组件实例
 * @returns 事件调用器
 */
function createInvoker(
  initialValue: EventValue,
  instance: ComponentInternalInstance | null,
) {
  const invoker: Invoker = (e: Event & { _vts?: number }) => {
    // 异步边界情况 vuejs/vue#6566
    // 内层click事件触发patch，事件处理函数
    // 在patch过程中附加到外层元素，然后再次触发。
    // 这发生在浏览器在事件传播间触发微任务tick时。
    // Vue 3中的模板不再发生这种情况，但对于手写render函数
    // 仍然在理论上可能发生。
    // 解决方案：我们在处理函数附加时保存时间戳，
    // 并为Vue第一次处理的任何事件附加时间戳
    // （避免不一致的事件时间戳实现或iframe中触发的事件，例如 #2513）
    // 处理函数只有在传递给它的事件在它附加之后触发时才会执行。
    if (!e._vts) {
      e._vts = Date.now()
    } else if (e._vts <= invoker.attached) {
      return
    }
    // 使用异步错误处理调用事件处理函数
    callWithAsyncErrorHandling(
      patchStopImmediatePropagation(e, invoker.value),
      instance,
      ErrorCodes.NATIVE_EVENT_HANDLER,
      [e],
    )
  }
  invoker.value = initialValue
  invoker.attached = getNow()  // 记录附加时间
  return invoker
}

/**
 * 修补stopImmediatePropagation方法
 * 对于事件处理函数数组，确保在调用stopImmediatePropagation后
 * 停止执行数组中的后续处理函数
 * @param e 事件对象
 * @param value 事件处理函数（单个或数组）
 * @returns 修补后的事件处理函数
 */
function patchStopImmediatePropagation(
  e: Event,
  value: EventValue,
): EventValue {
  if (isArray(value)) {
    // 对于事件处理函数数组，需要特殊处理
    const originalStop = e.stopImmediatePropagation
    e.stopImmediatePropagation = () => {
      originalStop.call(e)
      ;(e as any)._stopped = true  // 标记事件已停止
    }
    // 返回包装后的处理函数数组，检查停止状态
    return value.map(fn => (e: Event) => !(e as any)._stopped && fn && fn(e))
  } else {
    // 单个处理函数直接返回
    return value
  }
}
