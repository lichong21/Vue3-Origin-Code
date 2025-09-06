import { type ElementWithTransition, vtcKey } from '../components/Transition'

/**
 * 更新元素的 CSS class 属性
 * 处理静态 class 和动态 class 的合并，并考虑过渡状态下的临时 class
 * 编译器应该将同一元素上的 class + :class 绑定规范化为单个绑定 ['staticClass', dynamic]
 * @param el DOM元素
 * @param value 新的 class 值（字符串或null）
 * @param isSVG 是否为SVG元素
 */
export function patchClass(el: Element, value: string | null, isSVG: boolean) {
  // 直接设置 className 在理论上应该比 setAttribute 更快
  // 如果这是一个处于过渡状态的元素，需要考虑临时的过渡 class
  const transitionClasses = (el as ElementWithTransition)[vtcKey]
  if (transitionClasses) {
    // 合并元素的 class 和过渡 class
    value = (
      value ? [value, ...transitionClasses] : [...transitionClasses]
    ).join(' ')
  }
  // 根据元素类型采用不同的设置方式
  if (value == null) {
    el.removeAttribute('class')  // 移除 class 属性
  } else if (isSVG) {
    el.setAttribute('class', value)  // SVG 元素使用 setAttribute
  } else {
    el.className = value  // HTML 元素直接设置 className
  }
}
