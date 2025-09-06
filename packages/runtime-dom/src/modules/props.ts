// __UNSAFE__
// 原因：可能设置 innerHTML。
// 这可能来自显式使用 v-html 或在 render 函数中将 innerHTML 作为 prop。
// 用户有责任仅在可信内容中使用这些函数。

import { DeprecationTypes, compatUtils, warn } from '@vue/runtime-core'
import { includeBooleanAttr } from '@vue/shared'

/**
 * 更新DOM元素的属性（区别于HTML属性）
 * 处理innerHTML、textContent、value等DOM属性的设置
 * @param el DOM元素
 * @param key 属性名
 * @param value 新属性值
 * @param prevChildren 旧的子节点（用于innerHTML/textContent更新时卸载）
 * @param parentComponent 父组件实例
 * @param parentSuspense 父Suspense实例
 * @param unmountChildren 卸载子节点的函数
 */
export function patchDOMProp(
  el: any,
  key: string,
  value: any,
  // 以下参数仅在可能的 innerHTML/textContent 覆盖现有 VNode 时传递，
  // 在这种情况下旧树必须正确卸载。
  prevChildren: any,
  parentComponent: any,
  parentSuspense: any,
  unmountChildren: any,
) {
  // 处理 innerHTML 和 textContent 特殊情况
  if (key === 'innerHTML' || key === 'textContent') {
    if (prevChildren) {
      // 如果存在旧的子节点，需要先卸载它们
      unmountChildren(prevChildren, parentComponent, parentSuspense)
    }
    // 设置DOM属性
    el[key] = value == null ? '' : value
    return
  }

  const tag = el.tagName

  // 处理 value 属性的特殊情况
  if (
    key === 'value' &&
    tag !== 'PROGRESS' &&  // PROGRESS 元素不适用
    // 自定义元素可能在内部使用 _value
    !tag.includes('-')
  ) {
    // #4956: <option> value 会回退到其文本内容，所以我们需要
    // 与其属性值进行比较。
    const oldValue =
      tag === 'OPTION' ? el.getAttribute('value') || '' : el.value
    const newValue = value == null ? '' : value
    // 只有在值变化或不存在 _value 时才更新
    if (oldValue !== newValue || !('_value' in el)) {
      el.value = newValue
    }
    if (value == null) {
      el.removeAttribute(key)
    }
    // 同时将值存储为 _value，因为非字符串值会被字符串化
    el._value = value
    return
  }

  // 处理空值和null值的情况
  let needRemove = false
  if (value === '' || value == null) {
    const type = typeof el[key]
    if (type === 'boolean') {
      // 例如：<select multiple> 编译为 { multiple: '' }
      value = includeBooleanAttr(value)
    } else if (value == null && type === 'string') {
      // 例如：<div :id="null">
      value = ''
      needRemove = true
    } else if (type === 'number') {
      // 例如：<img :width="null">
      value = 0
      needRemove = true
    }
  } else {
    // Vue 2.x 兼容性：处理 false 值
    if (
      __COMPAT__ &&
      value === false &&
      compatUtils.isCompatEnabled(
        DeprecationTypes.ATTR_FALSE_VALUE,
        parentComponent,
      )
    ) {
      const type = typeof el[key]
      if (type === 'string' || type === 'number') {
        __DEV__ &&
          compatUtils.warnDeprecation(
            DeprecationTypes.ATTR_FALSE_VALUE,
            parentComponent,
            key,
          )
        value = type === 'number' ? 0 : ''
        needRemove = true
      }
    }
  }

  // 某些属性会执行值验证并抛出错误，
  // 某些属性只有getter没有setter，在严格模式下会出错
  // 例如：<select :type="null"></select> <select :willValidate="null"></select>
  try {
    el[key] = value
  } catch (e: any) {
    // 如果值是从 nullish 值自动强制转换的，则不警告
    if (__DEV__ && !needRemove) {
      warn(
        `Failed setting prop "${key}" on <${tag.toLowerCase()}>: ` +
          `value ${value} is invalid.`,
        e,
      )
    }
  }
  // 如果需要，移除对应的HTML属性
  needRemove && el.removeAttribute(key)
}
