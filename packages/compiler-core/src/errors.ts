/**
 * 编译器错误处理模块
 * 
 * 定义了 Vue 编译器中的错误类型、错误代码、错误消息和错误处理函数。
 * 包含了解析错误、转换错误和通用错误的完整定义。
 */

import type { SourceLocation } from './ast'

/**
 * 编译器错误接口
 * 
 * 继承自 SyntaxError，包含错误代码和位置信息
 */
export interface CompilerError extends SyntaxError {
  code: number | string          // 错误代码
  loc?: SourceLocation           // 源码位置信息
}

/**
 * 核心编译器错误接口
 * 
 * 使用预定义的错误代码枚举
 */
export interface CoreCompilerError extends CompilerError {
  code: ErrorCodes               // 错误代码（来自 ErrorCodes 枚举）
}

/**
 * 默认错误处理函数
 * 
 * 直接抛出编译器错误
 * 
 * @param error 编译器错误对象
 */
export function defaultOnError(error: CompilerError) {
  throw error
}

/**
 * 默认警告处理函数
 * 
 * 在开发模式下将警告消息输出到控制台
 * 
 * @param msg 编译器错误对象（作为警告使用）
 */
export function defaultOnWarn(msg: CompilerError) {
  __DEV__ && console.warn(`[Vue warn] ${msg.message}`)
}

/**
 * 根据错误代码类型推断错误接口类型
 */
type InferCompilerError<T> = T extends ErrorCodes
  ? CoreCompilerError
  : CompilerError

/**
 * 创建编译器错误对象
 * 
 * 根据错误代码创建对应的错误对象，在开发/非浏览器环境中显示详细错误消息，
 * 在生产环境中显示错误参考链接。
 * 
 * @param code 错误代码
 * @param loc 源码位置信息（可选）
 * @param messages 自定义错误消息映射（可选）
 * @param additionalMessage 附加错误消息（可选）
 * @returns 编译器错误对象
 */
export function createCompilerError<T extends number>(
  code: T,
  loc?: SourceLocation,
  messages?: { [code: number]: string },
  additionalMessage?: string,
): InferCompilerError<T> {
  // 在开发模式或非浏览器环境中显示详细错误消息
  // 在生产环境中显示错误参考链接
  const msg =
    __DEV__ || !__BROWSER__
      ? (messages || errorMessages)[code] + (additionalMessage || ``)
      : `https://vuejs.org/error-reference/#compiler-${code}`
  
  const error = new SyntaxError(String(msg)) as InferCompilerError<T>
  error.code = code
  error.loc = loc
  return error
}

/**
 * 编译器错误代码枚举
 * 
 * 定义了 Vue 编译器中所有可能出现的错误类型，包括：
 * - 解析错误：HTML/模板解析过程中的错误
 * - Vue 特有的解析错误：Vue 模板语法相关错误
 * - 转换错误：AST 转换过程中的错误
 * - 通用错误：编译器配置和功能相关错误
 */
export enum ErrorCodes {
  // 解析错误（HTML 标准错误）
  ABRUPT_CLOSING_OF_EMPTY_COMMENT,                    // 空注释的异常闭合
  CDATA_IN_HTML_CONTENT,                              // HTML 内容中的 CDATA 段
  DUPLICATE_ATTRIBUTE,                                // 重复属性
  END_TAG_WITH_ATTRIBUTES,                            // 结束标签带有属性
  END_TAG_WITH_TRAILING_SOLIDUS,                      // 结束标签末尾的斜杠
  EOF_BEFORE_TAG_NAME,                                // 标签名前的意外文件结尾
  EOF_IN_CDATA,                                       // CDATA 段中的意外文件结尾
  EOF_IN_COMMENT,                                     // 注释中的意外文件结尾
  EOF_IN_SCRIPT_HTML_COMMENT_LIKE_TEXT,               // 脚本 HTML 注释样式文本中的意外文件结尾
  EOF_IN_TAG,                                         // 标签中的意外文件结尾
  INCORRECTLY_CLOSED_COMMENT,                         // 错误闭合的注释
  INCORRECTLY_OPENED_COMMENT,                         // 错误开启的注释
  INVALID_FIRST_CHARACTER_OF_TAG_NAME,                // 标签名首字符无效
  MISSING_ATTRIBUTE_VALUE,                            // 缺少属性值
  MISSING_END_TAG_NAME,                               // 缺少结束标签名
  MISSING_WHITESPACE_BETWEEN_ATTRIBUTES,              // 属性间缺少空白字符
  NESTED_COMMENT,                                     // 嵌套注释
  UNEXPECTED_CHARACTER_IN_ATTRIBUTE_NAME,             // 属性名中的意外字符
  UNEXPECTED_CHARACTER_IN_UNQUOTED_ATTRIBUTE_VALUE,   // 无引号属性值中的意外字符
  UNEXPECTED_EQUALS_SIGN_BEFORE_ATTRIBUTE_NAME,       // 属性名前的意外等号
  UNEXPECTED_NULL_CHARACTER,                          // 意外的空字符
  UNEXPECTED_QUESTION_MARK_INSTEAD_OF_TAG_NAME,       // 用问号替代标签名
  UNEXPECTED_SOLIDUS_IN_TAG,                          // 标签中的意外斜杠

  // Vue 特有的解析错误
  X_INVALID_END_TAG,                                  // 无效的结束标签
  X_MISSING_END_TAG,                                  // 缺少结束标签
  X_MISSING_INTERPOLATION_END,                        // 缺少插值表达式结尾
  X_MISSING_DIRECTIVE_NAME,                           // 缺少指令名称
  X_MISSING_DYNAMIC_DIRECTIVE_ARGUMENT_END,           // 缺少动态指令参数结尾

  // 转换错误
  X_V_IF_NO_EXPRESSION,                               // v-if 缺少表达式
  X_V_IF_SAME_KEY,                                    // v-if 分支使用相同键值
  X_V_ELSE_NO_ADJACENT_IF,                            // v-else 没有相邻的 v-if
  X_V_FOR_NO_EXPRESSION,                              // v-for 缺少表达式
  X_V_FOR_MALFORMED_EXPRESSION,                       // v-for 表达式格式错误
  X_V_FOR_TEMPLATE_KEY_PLACEMENT,                     // v-for template 的 key 位置错误
  X_V_BIND_NO_EXPRESSION,                             // v-bind 缺少表达式
  X_V_ON_NO_EXPRESSION,                               // v-on 缺少表达式
  X_V_SLOT_UNEXPECTED_DIRECTIVE_ON_SLOT_OUTLET,       // slot 出口上的意外指令
  X_V_SLOT_MIXED_SLOT_USAGE,                          // 混合使用插槽语法
  X_V_SLOT_DUPLICATE_SLOT_NAMES,                      // 重复的插槽名称
  X_V_SLOT_EXTRANEOUS_DEFAULT_SLOT_CHILDREN,          // 多余的默认插槽子内容
  X_V_SLOT_MISPLACED,                                 // v-slot 位置错误
  X_V_MODEL_NO_EXPRESSION,                            // v-model 缺少表达式
  X_V_MODEL_MALFORMED_EXPRESSION,                     // v-model 表达式格式错误
  X_V_MODEL_ON_SCOPE_VARIABLE,                        // v-model 用于作用域变量
  X_V_MODEL_ON_PROPS,                                 // v-model 用于 props
  X_INVALID_EXPRESSION,                               // 无效表达式
  X_KEEP_ALIVE_INVALID_CHILDREN,                      // KeepAlive 的子组件无效

  // 通用错误
  X_PREFIX_ID_NOT_SUPPORTED,                          // 不支持标识符前缀
  X_MODULE_MODE_NOT_SUPPORTED,                        // 不支持模块模式
  X_CACHE_HANDLER_NOT_SUPPORTED,                      // 不支持缓存处理器
  X_SCOPE_ID_NOT_SUPPORTED,                           // 不支持作用域 ID
  X_VNODE_HOOKS,                                      // vnode 钩子相关错误

  // 为了保持当前小版本的顺序而放在这里
  // TODO: 在 3.5 版本中调整顺序
  X_V_BIND_INVALID_SAME_NAME_ARGUMENT,                // v-bind 同名参数无效

  // 特殊值，供更高级编译器获取最后的代码以避免错误代码冲突
  // 这应该始终作为最后一项保留
  __EXTEND_POINT__,
}

/**
 * 错误消息映射表
 * 
 * 将错误代码映射为对应的错误消息，用于在开发模式下显示详细的错误信息
 */
export const errorMessages: Record<ErrorCodes, string> = {
  // parse errors
  [ErrorCodes.ABRUPT_CLOSING_OF_EMPTY_COMMENT]: 'Illegal comment.',
  [ErrorCodes.CDATA_IN_HTML_CONTENT]:
    'CDATA section is allowed only in XML context.',
  [ErrorCodes.DUPLICATE_ATTRIBUTE]: 'Duplicate attribute.',
  [ErrorCodes.END_TAG_WITH_ATTRIBUTES]: 'End tag cannot have attributes.',
  [ErrorCodes.END_TAG_WITH_TRAILING_SOLIDUS]: "Illegal '/' in tags.",
  [ErrorCodes.EOF_BEFORE_TAG_NAME]: 'Unexpected EOF in tag.',
  [ErrorCodes.EOF_IN_CDATA]: 'Unexpected EOF in CDATA section.',
  [ErrorCodes.EOF_IN_COMMENT]: 'Unexpected EOF in comment.',
  [ErrorCodes.EOF_IN_SCRIPT_HTML_COMMENT_LIKE_TEXT]:
    'Unexpected EOF in script.',
  [ErrorCodes.EOF_IN_TAG]: 'Unexpected EOF in tag.',
  [ErrorCodes.INCORRECTLY_CLOSED_COMMENT]: 'Incorrectly closed comment.',
  [ErrorCodes.INCORRECTLY_OPENED_COMMENT]: 'Incorrectly opened comment.',
  [ErrorCodes.INVALID_FIRST_CHARACTER_OF_TAG_NAME]:
    "Illegal tag name. Use '&lt;' to print '<'.",
  [ErrorCodes.MISSING_ATTRIBUTE_VALUE]: 'Attribute value was expected.',
  [ErrorCodes.MISSING_END_TAG_NAME]: 'End tag name was expected.',
  [ErrorCodes.MISSING_WHITESPACE_BETWEEN_ATTRIBUTES]:
    'Whitespace was expected.',
  [ErrorCodes.NESTED_COMMENT]: "Unexpected '<!--' in comment.",
  [ErrorCodes.UNEXPECTED_CHARACTER_IN_ATTRIBUTE_NAME]:
    'Attribute name cannot contain U+0022 ("), U+0027 (\'), and U+003C (<).',
  [ErrorCodes.UNEXPECTED_CHARACTER_IN_UNQUOTED_ATTRIBUTE_VALUE]:
    'Unquoted attribute value cannot contain U+0022 ("), U+0027 (\'), U+003C (<), U+003D (=), and U+0060 (`).',
  [ErrorCodes.UNEXPECTED_EQUALS_SIGN_BEFORE_ATTRIBUTE_NAME]:
    "Attribute name cannot start with '='.",
  [ErrorCodes.UNEXPECTED_QUESTION_MARK_INSTEAD_OF_TAG_NAME]:
    "'<?' is allowed only in XML context.",
  [ErrorCodes.UNEXPECTED_NULL_CHARACTER]: `Unexpected null character.`,
  [ErrorCodes.UNEXPECTED_SOLIDUS_IN_TAG]: "Illegal '/' in tags.",

  // Vue-specific parse errors
  [ErrorCodes.X_INVALID_END_TAG]: 'Invalid end tag.',
  [ErrorCodes.X_MISSING_END_TAG]: 'Element is missing end tag.',
  [ErrorCodes.X_MISSING_INTERPOLATION_END]:
    'Interpolation end sign was not found.',
  [ErrorCodes.X_MISSING_DYNAMIC_DIRECTIVE_ARGUMENT_END]:
    'End bracket for dynamic directive argument was not found. ' +
    'Note that dynamic directive argument cannot contain spaces.',
  [ErrorCodes.X_MISSING_DIRECTIVE_NAME]: 'Legal directive name was expected.',

  // transform errors
  [ErrorCodes.X_V_IF_NO_EXPRESSION]: `v-if/v-else-if is missing expression.`,
  [ErrorCodes.X_V_IF_SAME_KEY]: `v-if/else branches must use unique keys.`,
  [ErrorCodes.X_V_ELSE_NO_ADJACENT_IF]: `v-else/v-else-if has no adjacent v-if or v-else-if.`,
  [ErrorCodes.X_V_FOR_NO_EXPRESSION]: `v-for is missing expression.`,
  [ErrorCodes.X_V_FOR_MALFORMED_EXPRESSION]: `v-for has invalid expression.`,
  [ErrorCodes.X_V_FOR_TEMPLATE_KEY_PLACEMENT]: `<template v-for> key should be placed on the <template> tag.`,
  [ErrorCodes.X_V_BIND_NO_EXPRESSION]: `v-bind is missing expression.`,
  [ErrorCodes.X_V_BIND_INVALID_SAME_NAME_ARGUMENT]: `v-bind with same-name shorthand only allows static argument.`,
  [ErrorCodes.X_V_ON_NO_EXPRESSION]: `v-on is missing expression.`,
  [ErrorCodes.X_V_SLOT_UNEXPECTED_DIRECTIVE_ON_SLOT_OUTLET]: `Unexpected custom directive on <slot> outlet.`,
  [ErrorCodes.X_V_SLOT_MIXED_SLOT_USAGE]:
    `Mixed v-slot usage on both the component and nested <template>. ` +
    `When there are multiple named slots, all slots should use <template> ` +
    `syntax to avoid scope ambiguity.`,
  [ErrorCodes.X_V_SLOT_DUPLICATE_SLOT_NAMES]: `Duplicate slot names found. `,
  [ErrorCodes.X_V_SLOT_EXTRANEOUS_DEFAULT_SLOT_CHILDREN]:
    `Extraneous children found when component already has explicitly named ` +
    `default slot. These children will be ignored.`,
  [ErrorCodes.X_V_SLOT_MISPLACED]: `v-slot can only be used on components or <template> tags.`,
  [ErrorCodes.X_V_MODEL_NO_EXPRESSION]: `v-model is missing expression.`,
  [ErrorCodes.X_V_MODEL_MALFORMED_EXPRESSION]: `v-model value must be a valid JavaScript member expression.`,
  [ErrorCodes.X_V_MODEL_ON_SCOPE_VARIABLE]: `v-model cannot be used on v-for or v-slot scope variables because they are not writable.`,
  [ErrorCodes.X_V_MODEL_ON_PROPS]: `v-model cannot be used on a prop, because local prop bindings are not writable.\nUse a v-bind binding combined with a v-on listener that emits update:x event instead.`,
  [ErrorCodes.X_INVALID_EXPRESSION]: `Error parsing JavaScript expression: `,
  [ErrorCodes.X_KEEP_ALIVE_INVALID_CHILDREN]: `<KeepAlive> expects exactly one child component.`,
  [ErrorCodes.X_VNODE_HOOKS]: `@vnode-* hooks in templates are no longer supported. Use the vue: prefix instead. For example, @vnode-mounted should be changed to @vue:mounted. @vnode-* hooks support has been removed in 3.4.`,

  // generic errors
  [ErrorCodes.X_PREFIX_ID_NOT_SUPPORTED]: `"prefixIdentifiers" option is not supported in this build of compiler.`,
  [ErrorCodes.X_MODULE_MODE_NOT_SUPPORTED]: `ES module mode is not supported in this build of compiler.`,
  [ErrorCodes.X_CACHE_HANDLER_NOT_SUPPORTED]: `"cacheHandlers" option is only supported when the "prefixIdentifiers" option is enabled.`,
  [ErrorCodes.X_SCOPE_ID_NOT_SUPPORTED]: `"scopeId" option is only supported in module mode.`,

  // just to fulfill types
  [ErrorCodes.__EXTEND_POINT__]: ``,
}
