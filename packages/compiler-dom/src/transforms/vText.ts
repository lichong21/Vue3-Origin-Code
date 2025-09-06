import {
  type DirectiveTransform,
  TO_DISPLAY_STRING,
  createCallExpression,
  createObjectProperty,
  createSimpleExpression,
  getConstantType,
} from '@vue/compiler-core'
import { DOMErrorCodes, createDOMCompilerError } from '../errors'

/**
 * v-text 指令转换器
 * 将表达式的值作为 textContent 设置到元素中，会覆盖元素的所有子内容
 * 与插值语法 {{ }} 类似，但 v-text 会完全替换元素内容
 */
export const transformVText: DirectiveTransform = (dir, node, context) => {
  const { exp, loc } = dir
  
  // v-text 必须有表达式
  if (!exp) {
    context.onError(
      createDOMCompilerError(DOMErrorCodes.X_V_TEXT_NO_EXPRESSION, loc),
    )
  }
  
  // 如果元素有子节点，会被 v-text 覆盖，发出警告
  if (node.children.length) {
    context.onError(
      createDOMCompilerError(DOMErrorCodes.X_V_TEXT_WITH_CHILDREN, loc),
    )
    node.children.length = 0 // 清空子节点
  }
  
  return {
    props: [
      createObjectProperty(
        createSimpleExpression(`textContent`, true), // 生成 textContent 属性
        exp
          ? getConstantType(exp, context) > 0
            ? exp  // 如果是常量表达式，直接使用
            : createCallExpression( // 否则需要调用 toDisplayString 进行字符串转换
                context.helperString(TO_DISPLAY_STRING),
                [exp],
                loc,
              )
          : createSimpleExpression('', true), // 没有表达式时使用空字符串
      ),
    ],
  }
}
