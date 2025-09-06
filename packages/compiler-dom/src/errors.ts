import {
  type CompilerError,
  ErrorCodes,
  type SourceLocation,
  createCompilerError,
} from '@vue/compiler-core'

/**
 * DOM 编译错误接口
 * 扩展了基础编译错误，使用 DOM 特定的错误码
 */
export interface DOMCompilerError extends CompilerError {
  code: DOMErrorCodes
}

/**
 * 创建 DOM 编译错误
 * @param code - DOM 错误码
 * @param loc - 错误发生的源码位置信息
 * @returns DOM 编译错误对象
 */
export function createDOMCompilerError(
  code: DOMErrorCodes,
  loc?: SourceLocation,
) {
  return createCompilerError(
    code,
    loc,
    // 在开发模式或非浏览器环境下包含详细错误消息
    __DEV__ || !__BROWSER__ ? DOMErrorMessages : undefined,
  ) as DOMCompilerError
}

/**
 * DOM 编译错误码枚举
 * 定义了 DOM 环境下可能出现的各种编译错误类型
 */
export enum DOMErrorCodes {
  X_V_HTML_NO_EXPRESSION = 53,        // v-html 指令缺少表达式
  X_V_HTML_WITH_CHILDREN,             // v-html 指令会覆盖子元素
  X_V_TEXT_NO_EXPRESSION,             // v-text 指令缺少表达式
  X_V_TEXT_WITH_CHILDREN,             // v-text 指令会覆盖子元素
  X_V_MODEL_ON_INVALID_ELEMENT,       // v-model 用于了无效元素
  X_V_MODEL_ARG_ON_ELEMENT,           // 普通元素上使用了 v-model 参数
  X_V_MODEL_ON_FILE_INPUT_ELEMENT,    // 文件输入元素上使用了 v-model
  X_V_MODEL_UNNECESSARY_VALUE,        // v-model 和 value 绑定冲突
  X_V_SHOW_NO_EXPRESSION,             // v-show 指令缺少表达式
  X_TRANSITION_INVALID_CHILDREN,      // Transition 组件子元素数量不正确
  X_IGNORED_SIDE_EFFECT_TAG,          // 忽略了有副作用的标签
  __EXTEND_POINT__,                   // 扩展点标记
}

// 测试环境下的错误码同步检查
if (__TEST__) {
  // esbuild 无法推断来自其他文件的枚举值递增，因此需要手动保持同步
  // 这个检查确保如果发生冲突会抛出错误
  if (DOMErrorCodes.X_V_HTML_NO_EXPRESSION < ErrorCodes.__EXTEND_POINT__) {
    throw new Error(
      `DOMErrorCodes need to be updated to ${
        ErrorCodes.__EXTEND_POINT__ + 1
      } to match extension point from core ErrorCodes.`,
    )
  }
}

/**
 * DOM 错误信息映射表
 * 为每个错误码提供对应的描述性错误信息
 */
export const DOMErrorMessages: { [code: number]: string } = {
  [DOMErrorCodes.X_V_HTML_NO_EXPRESSION]: `v-html is missing expression.`,
  [DOMErrorCodes.X_V_HTML_WITH_CHILDREN]: `v-html will override element children.`,
  [DOMErrorCodes.X_V_TEXT_NO_EXPRESSION]: `v-text is missing expression.`,
  [DOMErrorCodes.X_V_TEXT_WITH_CHILDREN]: `v-text will override element children.`,
  [DOMErrorCodes.X_V_MODEL_ON_INVALID_ELEMENT]: `v-model can only be used on <input>, <textarea> and <select> elements.`,
  [DOMErrorCodes.X_V_MODEL_ARG_ON_ELEMENT]: `v-model argument is not supported on plain elements.`,
  [DOMErrorCodes.X_V_MODEL_ON_FILE_INPUT_ELEMENT]: `v-model cannot be used on file inputs since they are read-only. Use a v-on:change listener instead.`,
  [DOMErrorCodes.X_V_MODEL_UNNECESSARY_VALUE]: `Unnecessary value binding used alongside v-model. It will interfere with v-model's behavior.`,
  [DOMErrorCodes.X_V_SHOW_NO_EXPRESSION]: `v-show is missing expression.`,
  [DOMErrorCodes.X_TRANSITION_INVALID_CHILDREN]: `<Transition> expects exactly one child element or component.`,
  [DOMErrorCodes.X_IGNORED_SIDE_EFFECT_TAG]: `Tags with side effect (<script> and <style>) are ignored in client component templates.`,
}
