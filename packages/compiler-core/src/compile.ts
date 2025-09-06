/**
 * compiler-core 的核心编译文件
 * 
 * 这个文件包含了 Vue 模板编译的完整流程：
 * 1. 解析 (Parse): 将模板字符串解析为 AST
 * 2. 转换 (Transform): 对 AST 进行各种转换和优化
 * 3. 生成 (Generate): 从转换后的 AST 生成渲染函数代码
 * 
 * baseCompile 函数是整个编译过程的入口点
 */

import type { CompilerOptions } from './options'
import { baseParse } from './parser'
import {
  type DirectiveTransform,
  type NodeTransform,
  transform,
} from './transform'
import { type CodegenResult, generate } from './codegen'
import type { RootNode } from './ast'
import { extend, isString } from '@vue/shared'
import { transformIf } from './transforms/vIf'
import { transformFor } from './transforms/vFor'
import { transformExpression } from './transforms/transformExpression'
import { transformSlotOutlet } from './transforms/transformSlotOutlet'
import { transformElement } from './transforms/transformElement'
import { transformOn } from './transforms/vOn'
import { transformBind } from './transforms/vBind'
import { trackSlotScopes, trackVForSlotScopes } from './transforms/vSlot'
import { transformText } from './transforms/transformText'
import { transformOnce } from './transforms/vOnce'
import { transformModel } from './transforms/vModel'
import { transformFilter } from './compat/transformFilter'
import { ErrorCodes, createCompilerError, defaultOnError } from './errors'
import { transformMemo } from './transforms/vMemo'

/**
 * 转换预设类型定义
 * 
 * 转换预设是一个元组，包含：
 * - 第一个元素：节点转换器数组，按顺序对每个 AST 节点应用
 * - 第二个元素：指令转换器映射，根据指令名称应用相应的转换器
 */
export type TransformPreset = [
  NodeTransform[],                        // 节点转换器数组
  Record<string, DirectiveTransform>,     // 指令转换器映射
]

/**
 * 获取基础转换预设
 * 
 * 这个函数返回 Vue 编译器的默认转换预设，包括所有内置的转换器。
 * 转换器的执行顺序很重要，因为后面的转换器可能依赖前面转换器的结果。
 * 
 * @param prefixIdentifiers 是否为标识符添加前缀（用于作用域处理）
 * @returns 转换预设数组
 */
export function getBaseTransformPreset(
  prefixIdentifiers?: boolean,
): TransformPreset {
  return [
    [
      // 结构化指令转换器（按优先级排序）
      transformOnce,                      // v-once：缓存指令
      transformIf,                        // v-if：条件渲染
      transformMemo,                      // v-memo：记忆化缓存
      transformFor,                       // v-for：列表渲染
      ...(__COMPAT__ ? [transformFilter] : []), // Vue 2 兼容：过滤器支持
      
      // 表达式转换器（仅在特定条件下启用）
      ...(!__BROWSER__ && prefixIdentifiers
        ? [
            // 注意：顺序很重要
            trackVForSlotScopes,          // 追踪 v-for 插槽作用域
            transformExpression,          // 转换表达式
          ]
        : __BROWSER__ && __DEV__
          ? [transformExpression]         // 开发模式下的表达式转换
          : []),
      
      // 元素和插槽转换器
      transformSlotOutlet,                // 转换插槽出口 <slot>
      transformElement,                   // 转换元素节点
      trackSlotScopes,                    // 追踪插槽作用域
      transformText,                      // 转换文本节点
    ],
    {
      // 指令转换器映射
      on: transformOn,                    // v-on 事件绑定
      bind: transformBind,                // v-bind 属性绑定
      model: transformModel,              // v-model 双向绑定
    },
  ]
}

/**
 * 基础编译函数
 * 
 * 这是 Vue 模板编译的核心函数，执行完整的编译流程：
 * 1. 解析模板为 AST（如果输入是字符串）
 * 2. 应用转换器对 AST 进行处理和优化
 * 3. 生成最终的渲染函数代码
 * 
 * 命名为 `baseCompile` 是为了让更高层的编译器（如 @vue/compiler-dom）
 * 可以导出名为 `compile` 的函数，同时重新导出其他所有内容。
 * 
 * @param source 模板源码字符串或已解析的 AST 根节点
 * @param options 编译选项
 * @returns 编译结果，包含生成的代码和相关信息
 */
export function baseCompile(
  source: string | RootNode,
  options: CompilerOptions = {},
): CodegenResult {
  // 获取错误处理函数，如果未提供则使用默认处理函数
  const onError = options.onError || defaultOnError
  
  // 检查是否为模块模式（ES 模块导入/导出）
  const isModuleMode = options.mode === 'module'
  
  // 浏览器环境的功能限制检查
  /* istanbul ignore if */
  if (__BROWSER__) {
    // 浏览器环境不支持标识符前缀功能
    if (options.prefixIdentifiers === true) {
      onError(createCompilerError(ErrorCodes.X_PREFIX_ID_NOT_SUPPORTED))
    } 
    // 浏览器环境不支持模块模式
    else if (isModuleMode) {
      onError(createCompilerError(ErrorCodes.X_MODULE_MODE_NOT_SUPPORTED))
    }
  }

  // 确定是否启用标识符前缀功能
  // 非浏览器环境下，当显式启用或使用模块模式时启用
  const prefixIdentifiers =
    !__BROWSER__ && (options.prefixIdentifiers === true || isModuleMode)
  
  // 缓存处理器需要标识符前缀功能的支持
  if (!prefixIdentifiers && options.cacheHandlers) {
    onError(createCompilerError(ErrorCodes.X_CACHE_HANDLER_NOT_SUPPORTED))
  }
  
  // scoped CSS ID 只在模块模式下支持
  if (options.scopeId && !isModuleMode) {
    onError(createCompilerError(ErrorCodes.X_SCOPE_ID_NOT_SUPPORTED))
  }

  // 合并解析后的选项
  const resolvedOptions = extend({}, options, {
    prefixIdentifiers,
  })
  
  // 解析模板为 AST（如果输入是字符串的话）
  const ast = isString(source) ? baseParse(source, resolvedOptions) : source
  
  // 获取基础转换预设
  const [nodeTransforms, directiveTransforms] =
    getBaseTransformPreset(prefixIdentifiers)

  // 在非浏览器环境中，如果是 TypeScript 模式，确保包含 TypeScript 解析器插件
  if (!__BROWSER__ && options.isTS) {
    const { expressionPlugins } = options
    if (!expressionPlugins || !expressionPlugins.includes('typescript')) {
      options.expressionPlugins = [...(expressionPlugins || []), 'typescript']
    }
  }

  // 应用转换器对 AST 进行转换和优化
  transform(
    ast,
    extend({}, resolvedOptions, {
      // 合并内置节点转换器和用户提供的转换器
      nodeTransforms: [
        ...nodeTransforms,                    // 内置节点转换器
        ...(options.nodeTransforms || []),    // 用户提供的节点转换器
      ],
      // 合并内置指令转换器和用户提供的转换器
      directiveTransforms: extend(
        {},
        directiveTransforms,                  // 内置指令转换器
        options.directiveTransforms || {},    // 用户提供的指令转换器
      ),
    }),
  )

  // 从转换后的 AST 生成最终的渲染函数代码
  return generate(ast, resolvedOptions)
}
