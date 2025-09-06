/**
 * compiler-core 模块的主入口文件
 * 
 * 这个文件导出了 Vue 编译器核心的所有公共 API，包括：
 * - 基础编译函数 baseCompile
 * - AST 相关类型和函数
 * - 解析器、转换器、代码生成器的 API
 * - 各种内置转换器和指令处理器
 * 
 * 这些 API 可以被更高层的编译器（如 @vue/compiler-dom）使用来构建完整的编译功能
 */

// 导出主要的编译函数
export { baseCompile } from './compile'

// 导出底层 API 和类型定义
// 导出编译选项相关类型
export {
  type CompilerOptions,  // 完整的编译器选项类型
  type ParserOptions,    // 解析器选项类型
  type TransformOptions, // 转换器选项类型
  type CodegenOptions,   // 代码生成器选项类型
  type HoistTransform,   // 提升转换函数类型
  type BindingMetadata,  // 绑定元数据类型
  BindingTypes,          // 绑定类型枚举
} from './options'
// 导出模板解析器
export { baseParse } from './parser'  // 基础解析函数，将模板字符串解析为 AST
// 导出 AST 转换相关 API
export {
  transform,                             // 主要的 AST 转换函数
  type TransformContext,                 // 转换上下文类型
  createTransformContext,                // 创建转换上下文的函数
  traverseNode,                         // 遍历 AST 节点的函数
  createStructuralDirectiveTransform,    // 创建结构化指令转换器的函数
  type NodeTransform,                    // 节点转换器函数类型
  type StructuralDirectiveTransform,     // 结构化指令转换器类型
  type DirectiveTransform,               // 指令转换器类型
} from './transform'
// 导出代码生成器
export { generate, type CodegenContext, type CodegenResult } from './codegen'  // 从 AST 生成渲染函数代码
// 导出错误处理相关
export {
  ErrorCodes,           // 错误代码枚举
  errorMessages,        // 错误消息映射
  createCompilerError,  // 创建编译器错误的函数
  type CoreCompilerError, // 核心编译器错误类型
  type CompilerError,   // 编译器错误类型
} from './errors'

// 导出所有 AST 相关定义
export * from './ast'          // AST 节点类型、创建函数等
export * from './utils'        // 工具函数
export * from './babelUtils'   // Babel 相关工具
export * from './runtimeHelpers' // 运行时助手符号

// 导出转换预设
export { getBaseTransformPreset, type TransformPreset } from './compile'  // 获取基础转换预设
// 导出各种内置转换器
export { transformModel } from './transforms/vModel'                    // v-model 指令转换器
export { transformOn } from './transforms/vOn'                          // v-on 指令转换器
export { transformBind } from './transforms/vBind'                      // v-bind 指令转换器
export { noopDirectiveTransform } from './transforms/noopDirectiveTransform' // 空操作指令转换器
export { processIf } from './transforms/vIf'                           // v-if 指令处理函数
export { processFor, createForLoopParams } from './transforms/vFor'     // v-for 指令处理函数和参数创建
export {
  transformExpression,   // 表达式转换器
  processExpression,     // 表达式处理函数
  stringifyExpression,   // 表达式字符串化函数
} from './transforms/transformExpression'
export {
  buildSlots,           // 构建插槽对象
  type SlotFnBuilder,   // 插槽函数构建器类型
  trackVForSlotScopes,  // 追踪 v-for 插槽作用域
  trackSlotScopes,      // 追踪插槽作用域
} from './transforms/vSlot'
export {
  transformElement,      // 元素转换器
  resolveComponentType,  // 解析组件类型
  buildProps,           // 构建 props
  buildDirectiveArgs,   // 构建指令参数
  type PropsExpression, // props 表达式类型
} from './transforms/transformElement'
export { processSlotOutlet } from './transforms/transformSlotOutlet'   // 处理插槽出口
export { getConstantType } from './transforms/hoistStatic'              // 获取常量类型（用于静态提升）
// 导出代码框架生成函数（用于错误提示）
export { generateCodeFrame } from '@vue/shared'

// Vue 2 兼容性相关（仅用于兼容模式）
export {
  checkCompatEnabled,        // 检查兼容性是否启用
  warnDeprecation,          // 发出废弃警告
  CompilerDeprecationTypes, // 编译器废弃类型枚举
} from './compat/compatConfig'
