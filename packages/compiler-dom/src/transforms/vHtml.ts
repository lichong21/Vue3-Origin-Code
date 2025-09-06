import {
  type DirectiveTransform,
  createObjectProperty,
  createSimpleExpression,
} from '@vue/compiler-core'
import { DOMErrorCodes, createDOMCompilerError } from '../errors'

/**
 * v-html 指令转换器
 * 将表达式的值作为 innerHTML 插入到元素中
 * 注意：v-html 会覆盖元素的所有子内容，且不会对内容进行 Vue 模板编译
 */
export const transformVHtml: DirectiveTransform = (dir, node, context) => {
  const { exp, loc } = dir
  
  // v-html 必须有表达式
  if (!exp) {
    context.onError(
      createDOMCompilerError(DOMErrorCodes.X_V_HTML_NO_EXPRESSION, loc),
    )
  }
  
  // 如果元素有子节点，会被 v-html 覆盖，发出警告
  if (node.children.length) {
    context.onError(
      createDOMCompilerError(DOMErrorCodes.X_V_HTML_WITH_CHILDREN, loc),
    )
    node.children.length = 0 // 清空子节点
  }
  
  return {
    props: [
      createObjectProperty(
        createSimpleExpression(`innerHTML`, true, loc), // 生成 innerHTML 属性
        exp || createSimpleExpression('', true),         // 使用表达式的值
      ),
    ],
  }
}
