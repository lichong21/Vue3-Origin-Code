import { Namespaces, NodeTypes, type ParserOptions } from '@vue/compiler-core'
import { isHTMLTag, isMathMLTag, isSVGTag, isVoidTag } from '@vue/shared'
import { TRANSITION, TRANSITION_GROUP } from './runtimeHelpers'
import { decodeHtmlBrowser } from './decodeHtmlBrowser'

/**
 * DOM 解析器配置选项
 * 定义了在 DOM 环境下解析 Vue 模板的具体行为和规则
 */
export const parserOptions: ParserOptions = {
  parseMode: 'html',  // 使用 HTML 解析模式
  isVoidTag,          // 判断是否为自闭合标签（如 <img>, <br> 等）
  // 判断是否为原生 HTML/SVG/MathML 标签
  isNativeTag: tag => isHTMLTag(tag) || isSVGTag(tag) || isMathMLTag(tag),
  // 判断是否为 <pre> 标签（保留空白字符）
  isPreTag: tag => tag === 'pre',
  // HTML 实体解码函数（仅在浏览器环境使用）
  decodeEntities: __BROWSER__ ? decodeHtmlBrowser : undefined,

  /**
   * 检查是否为内置组件
   * 识别 Vue 内置的过渡组件
   */
  isBuiltInComponent: tag => {
    if (tag === 'Transition' || tag === 'transition') {
      return TRANSITION
    } else if (tag === 'TransitionGroup' || tag === 'transition-group') {
      return TRANSITION_GROUP
    }
  },

  /**
   * 获取标签的命名空间
   * 根据 HTML 规范中的树构建调度器规则来确定标签的命名空间
   * 参考：https://html.spec.whatwg.org/multipage/parsing.html#tree-construction-dispatcher
   */
  getNamespace(tag, parent, rootNamespace) {
    // 从父节点或根命名空间继承命名空间
    let ns = parent ? parent.ns : rootNamespace
    
    // MathML 命名空间的特殊处理
    if (parent && ns === Namespaces.MATH_ML) {
      if (parent.tag === 'annotation-xml') {
        // 在 annotation-xml 中，svg 标签切换到 SVG 命名空间
        if (tag === 'svg') {
          return Namespaces.SVG
        }
        // 具有特定 encoding 属性的 annotation-xml 切换到 HTML 命名空间
        if (
          parent.props.some(
            a =>
              a.type === NodeTypes.ATTRIBUTE &&
              a.name === 'encoding' &&
              a.value != null &&
              (a.value.content === 'text/html' ||
                a.value.content === 'application/xhtml+xml'),
          )
        ) {
          ns = Namespaces.HTML
        }
      } else if (
        // MathML 中某些特定标签下的子元素切换到 HTML 命名空间
        /^m(?:[ions]|text)$/.test(parent.tag) &&
        tag !== 'mglyph' &&
        tag !== 'malignmark'
      ) {
        ns = Namespaces.HTML
      }
    } else if (parent && ns === Namespaces.SVG) {
      // SVG 中某些标签内部切换到 HTML 命名空间
      if (
        parent.tag === 'foreignObject' ||
        parent.tag === 'desc' ||
        parent.tag === 'title'
      ) {
        ns = Namespaces.HTML
      }
    }

    // HTML 命名空间中 svg 和 math 标签的特殊处理
    if (ns === Namespaces.HTML) {
      if (tag === 'svg') {
        return Namespaces.SVG
      }
      if (tag === 'math') {
        return Namespaces.MATH_ML
      }
    }
    return ns
  },
}
