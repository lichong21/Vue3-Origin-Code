import {
  ConstantTypes,
  type NodeTransform,
  NodeTypes,
  type SimpleExpressionNode,
  type SourceLocation,
  createSimpleExpression,
} from '@vue/compiler-core'
import { parseStringStyle } from '@vue/shared'

/**
 * 样式属性转换器
 * 将静态的 style 属性解析为内联 CSS 字符串对象
 * 
 * 这是一个节点转换器，它处理静态的 `style` 属性并将其转换为动态等价物：
 * style="color: red" -> :style='{ "color": "red" }'
 * 然后由 `transformElement` 进行处理并包含在生成的 props 中
 */
export const transformStyle: NodeTransform = node => {
  if (node.type === NodeTypes.ELEMENT) {
    node.props.forEach((p, i) => {
      if (p.type === NodeTypes.ATTRIBUTE && p.name === 'style' && p.value) {
        // 将静态 style 属性替换为表达式节点
        node.props[i] = {
          type: NodeTypes.DIRECTIVE,
          name: `bind`,
          arg: createSimpleExpression(`style`, true, p.loc),
          exp: parseInlineCSS(p.value.content, p.loc),
          modifiers: [],
          loc: p.loc,
        }
      }
    })
  }
}

/**
 * 解析内联 CSS 字符串
 * 将 CSS 文本解析为样式对象，并创建对应的表达式节点
 * @param cssText - 要解析的 CSS 字符串
 * @param loc - 源码位置信息
 * @returns 包含解析后样式对象的简单表达式节点
 */
const parseInlineCSS = (
  cssText: string,
  loc: SourceLocation,
): SimpleExpressionNode => {
  const normalized = parseStringStyle(cssText) // 将 CSS 字符串解析为对象
  return createSimpleExpression(
    JSON.stringify(normalized), // 将对象序列化为 JSON 字符串
    false,                      // 不是静态表达式
    loc,                        // 保持源码位置
    ConstantTypes.CAN_STRINGIFY, // 标记为可字符串化常量
  )
}
