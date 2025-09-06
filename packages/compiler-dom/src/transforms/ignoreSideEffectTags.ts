import { ElementTypes, type NodeTransform, NodeTypes } from '@vue/compiler-core'
import { DOMErrorCodes, createDOMCompilerError } from '../errors'

/**
 * 忽略副作用标签转换器
 * 在客户端组件模板中忽略 <script> 和 <style> 标签
 * 这些标签在客户端组件中会产生副作用，应该被过滤掉
 */
export const ignoreSideEffectTags: NodeTransform = (node, context) => {
  if (
    node.type === NodeTypes.ELEMENT &&
    node.tagType === ElementTypes.ELEMENT &&
    (node.tag === 'script' || node.tag === 'style')
  ) {
    // 在开发模式下发出警告，告知开发者这些标签被忽略了
    __DEV__ &&
      context.onError(
        createDOMCompilerError(
          DOMErrorCodes.X_IGNORED_SIDE_EFFECT_TAG,
          node.loc,
        ),
      )
    // 从 AST 中移除该节点
    context.removeNode()
  }
}
