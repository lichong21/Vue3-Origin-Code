import { capitalize, hyphenate, isArray, isString } from '@vue/shared'
import { camelize, warn } from '@vue/runtime-core'
import {
  type VShowElement,
  vShowHidden,
  vShowOriginalDisplay,
} from '../directives/vShow'
import { CSS_VAR_TEXT } from '../helpers/useCssVars'

// 内联样式的类型定义：可以是字符串、样式对象或null
type Style = string | Record<string, string | string[]> | null

// 用于检测 CSS 中的 display 属性
const displayRE = /(^|;)\s*display\s*:/

/**
 * 更新元素的内联样式
 * 处理对象样式和字符串样式，并与 v-show 指令协同工作
 * @param el DOM元素
 * @param prev 旧的样式值
 * @param next 新的样式值
 */
export function patchStyle(el: Element, prev: Style, next: Style) {
  const style = (el as HTMLElement).style
  const isCssString = isString(next)
  let hasControlledDisplay = false  // 记录是否控制了 display 属性
  
  if (next && !isCssString) {
    // 如果新样式是对象格式
    if (prev) {
      if (!isString(prev)) {
        // 移除旧样式中在新样式中不存在的属性
        for (const key in prev) {
          if (next[key] == null) {
            setStyle(style, key, '')
          }
        }
      } else {
        // 如果旧样式是字符串，解析并移除不在新样式中的属性
        for (const prevStyle of prev.split(';')) {
          const key = prevStyle.slice(0, prevStyle.indexOf(':')).trim()
          if (next[key] == null) {
            setStyle(style, key, '')
          }
        }
      }
    }
    // 设置新样式的所有属性
    for (const key in next) {
      if (key === 'display') {
        hasControlledDisplay = true
      }
      setStyle(style, key, next[key])
    }
  } else {
    // 处理字符串样式或清空样式
    if (isCssString) {
      if (prev !== next) {
        // #9821 保留 CSS 变量文本（由 useCssVars 设置）
        const cssVarText = (style as any)[CSS_VAR_TEXT]
        if (cssVarText) {
          ;(next as string) += ';' + cssVarText
        }
        style.cssText = next as string
        hasControlledDisplay = displayRE.test(next)
      }
    } else if (prev) {
      // 如果新样式为null且存在旧样式，移除style属性
      el.removeAttribute('style')
    }
  }
  // 表示元素也使用了 `v-show` 指令
  if (vShowOriginalDisplay in el) {
    // 让 v-show 在显示时尊重当前 v-bind:style 的 display 设置
    el[vShowOriginalDisplay] = hasControlledDisplay ? style.display : ''
    // 如果 v-show 处于隐藏状态，v-show 具有更高优先级
    if ((el as VShowElement)[vShowHidden]) {
      style.display = 'none'
    }
  }
}

// 用于检测末尾分号的正则表达式
const semicolonRE = /[^\\];\s*$/
// 用于检测 !important 标记的正则表达式
const importantRE = /\s*!important$/

/**
 * 设置单个CSS样式属性
 * 处理数组值、CSS自定义属性、浏览器前缀和!important标记
 * @param style CSSStyleDeclaration 对象
 * @param name CSS属性名
 * @param val CSS属性值（可以是字符串或字符串数组）
 */
function setStyle(
  style: CSSStyleDeclaration,
  name: string,
  val: string | string[],
) {
  if (isArray(val)) {
    // 如果是数组，递归设置每个值（用于支持fallback值）
    val.forEach(v => setStyle(style, name, v))
  } else {
    if (val == null) val = ''  // null/undefined 转为空字符串
    
    // 开发环境下检查格式错误
    if (__DEV__) {
      if (semicolonRE.test(val)) {
        warn(
          `Unexpected semicolon at the end of '${name}' style value: '${val}'`,
        )
      }
    }
    
    if (name.startsWith('--')) {
      // CSS 自定义属性定义
      style.setProperty(name, val)
    } else {
      // 普通CSS属性，可能需要浏览器前缀
      const prefixed = autoPrefix(style, name)
      if (importantRE.test(val)) {
        // 处理 !important 标记
        style.setProperty(
          hyphenate(prefixed),
          val.replace(importantRE, ''),
          'important',
        )
      } else {
        // 直接设置属性
        style[prefixed as any] = val
      }
    }
  }
}

// 浏览器前缀数组
const prefixes = ['Webkit', 'Moz', 'ms']
// 前缀缓存，避免重复检查
const prefixCache: Record<string, string> = {}

/**
 * 为CSS属性自动添加浏览器前缀
 * 检查属性是否需要前缀，并缓存结果以提高性能
 * @param style CSSStyleDeclaration 对象
 * @param rawName 原始属性名
 * @returns 带有适当前缀的属性名
 */
function autoPrefix(style: CSSStyleDeclaration, rawName: string): string {
  // 先查缓存
  const cached = prefixCache[rawName]
  if (cached) {
    return cached
  }
  
  // 转换为驼峰式命名
  let name = camelize(rawName)
  // 检查原始属性是否支持（filter特殊处理）
  if (name !== 'filter' && name in style) {
    return (prefixCache[rawName] = name)
  }
  
  // 尝试添加浏览器前缀
  name = capitalize(name)
  for (let i = 0; i < prefixes.length; i++) {
    const prefixed = prefixes[i] + name
    if (prefixed in style) {
      return (prefixCache[rawName] = prefixed)
    }
  }
  
  // 都不支持，返回原始名称
  return rawName
}
