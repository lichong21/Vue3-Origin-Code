import {
  type DirectiveTransform,
  ElementTypes,
  NodeTypes,
  transformModel as baseTransform,
  findDir,
  findProp,
  hasDynamicKeyVBind,
  isStaticArgOf,
} from '@vue/compiler-core'
import { DOMErrorCodes, createDOMCompilerError } from '../errors'
import {
  V_MODEL_CHECKBOX,
  V_MODEL_DYNAMIC,
  V_MODEL_RADIO,
  V_MODEL_SELECT,
  V_MODEL_TEXT,
} from '../runtimeHelpers'

/**
 * v-model 指令转换器 (DOM 版本)
 * 基于 compiler-core 的基础转换器，为 DOM 环境添加了特定的处理逻辑
 * 针对不同类型的表单元素生成相应的运行时辅助函数调用
 */
export const transformModel: DirectiveTransform = (dir, node, context) => {
  const baseResult = baseTransform(dir, node, context)
  
  // 如果基础转换有错误或者是组件上的 v-model（只需要 props），直接返回
  if (!baseResult.props.length || node.tagType === ElementTypes.COMPONENT) {
    return baseResult
  }

  // DOM 元素上的 v-model 不支持参数
  if (dir.arg) {
    context.onError(
      createDOMCompilerError(
        DOMErrorCodes.X_V_MODEL_ARG_ON_ELEMENT,
        dir.arg.loc,
      ),
    )
  }

  /**
   * 检查重复的 value 绑定
   * 如果同时存在 v-model 和 :value，会产生冲突
   */
  function checkDuplicatedValue() {
    const value = findDir(node, 'bind')
    if (value && isStaticArgOf(value.arg, 'value')) {
      context.onError(
        createDOMCompilerError(
          DOMErrorCodes.X_V_MODEL_UNNECESSARY_VALUE,
          value.loc,
        ),
      )
    }
  }

  const { tag } = node
  const isCustomElement = context.isCustomElement(tag)
  
  // 只有表单元素和自定义元素支持 v-model
  if (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    isCustomElement
  ) {
    let directiveToUse = V_MODEL_TEXT  // 默认使用文本输入的处理方式
    let isInvalidType = false
    
    if (tag === 'input' || isCustomElement) {
      const type = findProp(node, `type`)
      if (type) {
        if (type.type === NodeTypes.DIRECTIVE) {
          // 动态 type 绑定：:type="foo"
          directiveToUse = V_MODEL_DYNAMIC
        } else if (type.value) {
          // 静态 type 属性，根据不同类型选择对应的处理方式
          switch (type.value.content) {
            case 'radio':
              directiveToUse = V_MODEL_RADIO
              break
            case 'checkbox':
              directiveToUse = V_MODEL_CHECKBOX
              break
            case 'file':
              // 文件输入不支持 v-model（只读）
              isInvalidType = true
              context.onError(
                createDOMCompilerError(
                  DOMErrorCodes.X_V_MODEL_ON_FILE_INPUT_ELEMENT,
                  dir.loc,
                ),
              )
              break
            default:
              // 文本类型输入，开发模式下检查重复 value 绑定
              __DEV__ && checkDuplicatedValue()
              break
          }
        }
      } else if (hasDynamicKeyVBind(node)) {
        // 元素有动态键绑定，可能包含 "type" 属性
        directiveToUse = V_MODEL_DYNAMIC
      } else {
        // 没有 type 属性，默认为文本类型
        __DEV__ && checkDuplicatedValue()
      }
    } else if (tag === 'select') {
      directiveToUse = V_MODEL_SELECT
    } else {
      // textarea 标签
      __DEV__ && checkDuplicatedValue()
    }
    
    // 注入运行时指令
    // 通过 needRuntime 返回辅助符号，import 会被替换为 resolveDirective 调用
    if (!isInvalidType) {
      baseResult.needRuntime = context.helper(directiveToUse)
    }
  } else {
    // 不支持的元素类型
    context.onError(
      createDOMCompilerError(
        DOMErrorCodes.X_V_MODEL_ON_INVALID_ELEMENT,
        dir.loc,
      ),
    )
  }

  // 原生 v-model 不需要 `modelValue` props，因为它们也会作为 `binding.value`
  // 传递给运行时。移除它可以减少代码大小
  baseResult.props = baseResult.props.filter(
    p =>
      !(
        p.key.type === NodeTypes.SIMPLE_EXPRESSION &&
        p.key.content === 'modelValue'
      ),
  )

  return baseResult
}
