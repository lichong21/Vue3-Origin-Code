import type { DirectiveTransform } from '@vue/compiler-core'
import { DOMErrorCodes, createDOMCompilerError } from '../errors'
import { V_SHOW } from '../runtimeHelpers'

/**
 * v-show 指令转换器
 * v-show 通过控制元素的 display CSS 属性来显示/隐藏元素
 * 与 v-if 不同，v-show 的元素始终被渲染并保留在 DOM 中
 */
export const transformShow: DirectiveTransform = (dir, node, context) => {
  const { exp, loc } = dir
  
  // v-show 必须有表达式
  if (!exp) {
    context.onError(
      createDOMCompilerError(DOMErrorCodes.X_V_SHOW_NO_EXPRESSION, loc),
    )
  }

  return {
    props: [], // v-show 不生成 props，而是在运行时处理
    needRuntime: context.helper(V_SHOW), // 需要运行时 v-show 辅助函数
  }
}
