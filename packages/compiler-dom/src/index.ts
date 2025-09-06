// 从编译器核心导入类型定义和基础编译功能
import {
  type CodegenResult,
  type CompilerOptions,
  type DirectiveTransform,
  type NodeTransform,
  type ParserOptions,
  type RootNode,
  baseCompile,
  baseParse,
  noopDirectiveTransform,
} from '@vue/compiler-core'
// 导入 DOM 解析选项配置
import { parserOptions } from './parserOptions'
// 导入各种 DOM 相关的转换器
import { transformStyle } from './transforms/transformStyle'     // 样式转换
import { transformVHtml } from './transforms/vHtml'            // v-html 指令转换
import { transformVText } from './transforms/vText'            // v-text 指令转换
import { transformModel } from './transforms/vModel'           // v-model 指令转换
import { transformOn } from './transforms/vOn'                 // v-on 指令转换
import { transformShow } from './transforms/vShow'             // v-show 指令转换
import { transformTransition } from './transforms/Transition'  // Transition 组件转换
import { stringifyStatic } from './transforms/stringifyStatic' // 静态内容字符串化
import { ignoreSideEffectTags } from './transforms/ignoreSideEffectTags' // 忽略有副作用的标签
import { extend } from '@vue/shared'

export { parserOptions }

/**
 * DOM 节点转换器数组
 * 用于处理 DOM 特有的节点转换逻辑
 */
export const DOMNodeTransforms: NodeTransform[] = [
  transformStyle, // 样式转换器，处理 style 属性的转换
  ...(__DEV__ ? [transformTransition] : []), // 开发模式下包含 Transition 转换器
]

/**
 * DOM 指令转换器映射表
 * 定义了各种 DOM 指令的转换器函数
 */
export const DOMDirectiveTransforms: Record<string, DirectiveTransform> = {
  cloak: noopDirectiveTransform,  // v-cloak 指令（无操作转换）
  html: transformVHtml,           // v-html 指令转换器
  text: transformVText,           // v-text 指令转换器
  model: transformModel,          // v-model 指令转换器（覆盖 compiler-core 的默认实现）
  on: transformOn,                // v-on 指令转换器（覆盖 compiler-core 的默认实现）
  show: transformShow,            // v-show 指令转换器
}

/**
 * 编译 Vue 模板为渲染函数
 * 这是 DOM 环境下的主要编译函数，基于 compiler-core 的 baseCompile 进行扩展
 * @param src - 要编译的模板字符串或已解析的根节点
 * @param options - 编译选项，可覆盖默认配置
 * @returns 编译结果，包含生成的代码和相关信息
 */
export function compile(
  src: string | RootNode,
  options: CompilerOptions = {},
): CodegenResult {
  return baseCompile(
    src,
    extend({}, parserOptions, options, {
      nodeTransforms: [
        // 忽略 <script> 和 <style> 标签
        // 这里没有放在 DOMNodeTransforms 中，是因为 compiler-ssr 会使用该列表
        // 来生成 vnode 降级分支
        ignoreSideEffectTags,
        ...DOMNodeTransforms,           // DOM 节点转换器
        ...(options.nodeTransforms || []), // 用户自定义的节点转换器
      ],
      directiveTransforms: extend(
        {},
        DOMDirectiveTransforms,              // DOM 指令转换器
        options.directiveTransforms || {},   // 用户自定义的指令转换器
      ),
      // 在浏览器环境下禁用提升转换，在服务端使用静态字符串化
      transformHoist: __BROWSER__ ? null : stringifyStatic,
    }),
  )
}

/**
 * 解析 Vue 模板为抽象语法树（AST）
 * 基于 compiler-core 的 baseParse 进行扩展，使用 DOM 特有的解析配置
 * @param template - 要解析的模板字符串
 * @param options - 解析选项，可覆盖默认的 DOM 解析配置
 * @returns 解析后的根节点 AST
 */
export function parse(template: string, options: ParserOptions = {}): RootNode {
  return baseParse(template, extend({}, parserOptions, options))
}

// 导出运行时辅助符号
export * from './runtimeHelpers'
// 导出样式转换器（可能在其他地方需要单独使用）
export { transformStyle } from './transforms/transformStyle'
// 导出 DOM 编译错误相关工具
export {
  createDOMCompilerError,  // 创建 DOM 编译错误的函数
  DOMErrorCodes,          // DOM 错误码枚举
  DOMErrorMessages,       // DOM 错误信息映射
} from './errors'
// 重新导出 compiler-core 的所有功能
export * from '@vue/compiler-core'
