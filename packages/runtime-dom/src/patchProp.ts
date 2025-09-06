// 导入各种属性和事件处理模块
import { patchClass } from './modules/class'      // CSS class 属性处理
import { patchStyle } from './modules/style'      // 内联样式处理
import { patchAttr } from './modules/attrs'        // HTML 属性处理
import { patchDOMProp } from './modules/props'     // DOM 属性处理
import { patchEvent } from './modules/events'      // 事件监听器处理
import { isFunction, isModelListener, isOn, isString } from '@vue/shared'
import type { RendererOptions } from '@vue/runtime-core'

/**
 * 检查是否为原生事件属性（以"on"开头的小写字母）
 * 例如：onclick, onmouseover 等
 * @param key 属性名
 * @returns 是否为原生事件属性
 */
const isNativeOn = (key: string) =>
  key.charCodeAt(0) === 111 /* o */ &&
  key.charCodeAt(1) === 110 /* n */ &&
  // 小写字母
  key.charCodeAt(2) > 96 &&
  key.charCodeAt(2) < 123

type DOMRendererOptions = RendererOptions<Node, Element>

/**
 * DOM属性补丁函数，负责更新DOM元素的所有类型属性
 * 这是渲染器用于更新元素属性的主要入口点
 * @param el 要更新的DOM元素
 * @param key 属性名
 * @param prevValue 旧属性值
 * @param nextValue 新属性值
 * @param namespace 元素命名空间（svg/mathml/undefined）
 * @param prevChildren 之前的子节点（用于 innerHTML/textContent 更新时卸载）
 * @param parentComponent 父组件实例
 * @param parentSuspense 父Suspense实例
 * @param unmountChildren 卸载子节点的函数
 */
export const patchProp: DOMRendererOptions['patchProp'] = (
  el,
  key,
  prevValue,
  nextValue,
  namespace,
  prevChildren,
  parentComponent,
  parentSuspense,
  unmountChildren,
) => {
  const isSVG = namespace === 'svg'
  // 根据属性类型选择对应的处理策略
  if (key === 'class') {
    // 处理 CSS class 属性
    patchClass(el, nextValue, isSVG)
  } else if (key === 'style') {
    // 处理内联样式
    patchStyle(el, prevValue, nextValue)
  } else if (isOn(key)) {
    // 处理事件监听器，忽略 v-model 的监听器
    if (!isModelListener(key)) {
      patchEvent(el, key, prevValue, nextValue, parentComponent)
    }
  } else if (
    // 属性类型判断：
    // .前缀 - 强制作为DOP属性设置
    // ^前缀 - 强制作为 HTML 属性设置
    // 否则根据启发式判断
    key[0] === '.'
      ? ((key = key.slice(1)), true)   // 移除前缀，标记为DOM属性
      : key[0] === '^'
        ? ((key = key.slice(1)), false)  // 移除前缀，标记为HTML属性
        : shouldSetAsProp(el, key, nextValue, isSVG)  // 智能判断
  ) {
    // 作为 DOM 属性设置
    patchDOMProp(
      el,
      key,
      nextValue,
      prevChildren,
      parentComponent,
      parentSuspense,
      unmountChildren,
    )
  } else {
    // 特殊情况：<input v-model type="checkbox"> 的
    // :true-value 和 :false-value 属性
    // 将值存储为 DOM 属性，因为非字符串值会被字符串化
    if (key === 'true-value') {
      ;(el as any)._trueValue = nextValue
    } else if (key === 'false-value') {
      ;(el as any)._falseValue = nextValue
    }
    // 作为 HTML 属性设置
    patchAttr(el, key, nextValue, isSVG, parentComponent)
  }
}

/**
 * 判断属性是否应该作为 DOM 属性设置（而不是 HTML 属性）
 * @param el DOM元素
 * @param key 属性名
 * @param value 属性值
 * @param isSVG 是否为SVG元素
 * @returns true 表示应该作为 DOM 属性设置
 */
function shouldSetAsProp(
  el: Element,
  key: string,
  value: unknown,
  isSVG: boolean,
) {
  if (isSVG) {
    // 对于 SVG 元素，大多数键必须作为属性设置才能正常工作
    // 但 innerHTML 和 textContent 除外
    if (key === 'innerHTML' || key === 'textContent') {
      return true
    }
    // 或者是带有函数值的原生 onclick 事件
    if (key in el && isNativeOn(key) && isFunction(value)) {
      return true
    }
    return false
  }

  // 这些是枚举属性，但它们对应的 DOM 属性实际上是布尔值
  // 这会导致用字符串 "false" 设置时被强制转换为 `true`，
  // 所以我们需要始终将它们作为属性处理。
  // 注意 `contentEditable` 没有这个问题：它的 DOM 属性也是枚举字符串值。
  if (key === 'spellcheck' || key === 'draggable' || key === 'translate') {
    return false
  }

  // #1787, #2840 表单元素上的 form 属性是只读的，必须作为属性设置
  if (key === 'form') {
    return false
  }

  // #1526 <input list> 必须作为属性设置
  if (key === 'list' && el.tagName === 'INPUT') {
    return false
  }

  // #2766 <textarea type> 必须作为属性设置
  if (key === 'type' && el.tagName === 'TEXTAREA') {
    return false
  }

  // #8780 内嵌标签的 width 或 height 必须作为属性设置
  if (key === 'width' || key === 'height') {
    const tag = el.tagName
    if (
      tag === 'IMG' ||
      tag === 'VIDEO' ||
      tag === 'CANVAS' ||
      tag === 'SOURCE'
    ) {
      return false
    }
  }

  // 带有字符串值的原生 onclick，必须作为属性设置
  if (isNativeOn(key) && isString(value)) {
    return false
  }

  // 如果键存在于元素中，则作为 DOM 属性设置
  return key in el
}
