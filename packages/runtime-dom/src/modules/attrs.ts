import {
  NOOP,
  includeBooleanAttr,
  isSpecialBooleanAttr,
  makeMap,
} from '@vue/shared'
import {
  type ComponentInternalInstance,
  DeprecationTypes,
  compatUtils,
} from '@vue/runtime-core'

// XLink 命名空间URI，用于SVG中的xlink属性
export const xlinkNS = 'http://www.w3.org/1999/xlink'

/**
 * 更新元素的HTML属性
 * 处理SVG的xlink属性、布尔属性和兼容性属性
 * @param el DOM元素
 * @param key 属性名
 * @param value 属性值
 * @param isSVG 是否为SVG元素
 * @param instance 组件实例（用于兼容性警告）
 */
export function patchAttr(
  el: Element,
  key: string,
  value: any,
  isSVG: boolean,
  instance?: ComponentInternalInstance | null,
) {
  if (isSVG && key.startsWith('xlink:')) {
    // 处理SVG中的xlink属性（如xlink:href）
    if (value == null) {
      el.removeAttributeNS(xlinkNS, key.slice(6, key.length))
    } else {
      el.setAttributeNS(xlinkNS, key, value)
    }
  } else {
    // Vue 2.x 兼容性属性处理
    if (__COMPAT__ && compatCoerceAttr(el, key, value, instance)) {
      return
    }

    // 注意：这里只检查那些没有同名 DOM 属性的布尔属性
    const isBoolean = isSpecialBooleanAttr(key)
    if (value == null || (isBoolean && !includeBooleanAttr(value))) {
      // 移除属性
      el.removeAttribute(key)
    } else {
      // 设置属性，布尔属性设置为空字符串
      el.setAttribute(key, isBoolean ? '' : value)
    }
  }
}

// Vue 2.x 兼容性：枚举属性集合
const isEnumeratedAttr = __COMPAT__
  ? /*#__PURE__*/ makeMap('contenteditable,draggable,spellcheck')
  : NOOP

/**
 * Vue 2.x 兼容性属性值强制转换
 * 处理Vue 2.x中对某些属性值的特殊处理逻辑
 * @param el DOM元素
 * @param key 属性名
 * @param value 属性值
 * @param instance 组件实例
 * @returns 是否已处理该属性
 */
export function compatCoerceAttr(
  el: Element,
  key: string,
  value: unknown,
  instance: ComponentInternalInstance | null = null,
): boolean {
  if (isEnumeratedAttr(key)) {
    // 处理枚举属性（contenteditable, draggable, spellcheck）
    const v2CoercedValue =
      value === null
        ? 'false'  // null -> 'false'
        : typeof value !== 'boolean' && value !== undefined
          ? 'true'  // 非布尔值 -> 'true'
          : null
    if (
      v2CoercedValue &&
      compatUtils.softAssertCompatEnabled(
        DeprecationTypes.ATTR_ENUMERATED_COERCION,
        instance,
        key,
        value,
        v2CoercedValue,
      )
    ) {
      el.setAttribute(key, v2CoercedValue)
      return true
    }
  } else if (
    // 处理false值属性
    value === false &&
    !isSpecialBooleanAttr(key) &&
    compatUtils.softAssertCompatEnabled(
      DeprecationTypes.ATTR_FALSE_VALUE,
      instance,
      key,
    )
  ) {
    el.removeAttribute(key)
    return true
  }
  return false
}
