import {
  type ComponentNode,
  ElementTypes,
  type IfBranchNode,
  type NodeTransform,
  NodeTypes,
} from '@vue/compiler-core'
import { TRANSITION } from '../runtimeHelpers'
import { DOMErrorCodes, createDOMCompilerError } from '../errors'

/**
 * Transition 组件转换器
 * 处理 <Transition> 组件的特殊逻辑，包括子元素数量验证和 v-show 优化
 */
export const transformTransition: NodeTransform = (node, context) => {
  if (
    node.type === NodeTypes.ELEMENT &&
    node.tagType === ElementTypes.COMPONENT
  ) {
    const component = context.isBuiltInComponent(node.tag)
    if (component === TRANSITION) {
      // 返回后处理函数，在所有子节点处理完成后执行
      return () => {
        if (!node.children.length) {
          return
        }

        // 检查并警告多个过渡子元素
        if (hasMultipleChildren(node)) {
          context.onError(
            createDOMCompilerError(
              DOMErrorCodes.X_TRANSITION_INVALID_CHILDREN,
              {
                start: node.children[0].loc.start,
                end: node.children[node.children.length - 1].loc.end,
                source: '',
              },
            ),
          )
        }

        // 检查是否为单个带有 v-show 的子元素
        // 如果是，为过渡组件注入 "persisted: true" 属性
        const child = node.children[0]
        if (child.type === NodeTypes.ELEMENT) {
          for (const p of child.props) {
            if (p.type === NodeTypes.DIRECTIVE && p.name === 'show') {
              node.props.push({
                type: NodeTypes.ATTRIBUTE,
                name: 'persisted',    // v-show 需要持久化过渡状态
                nameLoc: node.loc,
                value: undefined,
                loc: node.loc,
              })
            }
          }
        }
      }
    }
  }
}

/**
 * 检查节点是否有多个子元素
 * Transition 组件只能有一个子元素或组件
 * @param node - 要检查的组件节点或 if 分支节点
 * @returns 是否有多个子元素
 */
function hasMultipleChildren(node: ComponentNode | IfBranchNode): boolean {
  // #1352 过滤掉潜在的注释节点
  const children = (node.children = node.children.filter(
    c =>
      c.type !== NodeTypes.COMMENT &&
      !(c.type === NodeTypes.TEXT && !c.content.trim()),
  ))
  const child = children[0]
  return (
    children.length !== 1 ||                           // 不止一个子元素
    child.type === NodeTypes.FOR ||                    // 或者子元素是 v-for
    (child.type === NodeTypes.IF && child.branches.some(hasMultipleChildren)) // 或者子元素是 v-if 且分支有多个子元素
  )
}
