/**
 * Vue 单文件组件编译器版本号
 */
export const version = __VERSION__

// ===== 核心 API =====

/**
 * 解析单文件组件(.vue文件)，将其分解为不同的代码块
 * @param source - SFC 源码字符串  
 * @param options - 解析选项
 * @returns 包含模板、脚本、样式等代码块的描述符对象
 */
export { parse } from './parse'

/**
 * 编译 SFC 的模板部分，将其转换为渲染函数代码
 * @param options - 模板编译选项
 * @returns 编译后的代码和相关信息
 */
export { compileTemplate } from './compileTemplate'

/**
 * 编译 SFC 的样式部分，支持预处理器、作用域CSS、CSS模块等
 * compileStyleAsync - 异步版本的样式编译函数
 */
export { compileStyle, compileStyleAsync } from './compileStyle'

/**
 * 编译 SFC 的脚本部分，处理 <script> 和 <script setup> 块
 * 负责宏展开、类型推断、依赖分析等
 */
export { compileScript } from './compileScript'

/**
 * 重写默认导出，用于处理 export default 的转换
 * rewriteDefaultAST - AST 版本的默认导出重写函数
 */
export { rewriteDefault, rewriteDefaultAST } from './rewriteDefault'

/**
 * 类型解析相关工具函数
 * resolveTypeElements - 解析类型元素
 * inferRuntimeType - 推断运行时类型
 */
export { resolveTypeElements, inferRuntimeType } from './script/resolveType'

import { type SFCParseResult, parseCache as _parseCache } from './parse'
/**
 * SFC 解析结果缓存
 * 用于缓存已解析的单文件组件，提高重复解析的性能
 * #9521 导出为简单的 Map 类型以避免暴露 LRU 缓存的内部类型
 */
export const parseCache = _parseCache as Map<string, SFCParseResult>

// ===== 错误消息 =====
import {
  DOMErrorMessages,
  errorMessages as coreErrorMessages,
} from '@vue/compiler-dom'

/**
 * 编译器错误消息集合
 * 包含核心编译器和DOM编译器的所有错误消息
 */
export const errorMessages = {
  ...coreErrorMessages,
  ...DOMErrorMessages,
}

// ===== 实用工具 =====

/**
 * Babel JavaScript/TypeScript 解析器
 * 用于解析和分析 JavaScript/TypeScript 代码
 */
export { parse as babelParse } from '@babel/parser'

/**
 * MagicString - 用于高效字符串操作和源码转换的库
 * 支持源码映射生成，常用于代码转换场景
 */
import MagicString from 'magic-string'
export { MagicString }

/**
 * AST遍历工具
 * 技术上是内部工具，但在 @vue/repl 中需要使用
 * 转换为 any 类型以避免依赖 estree 类型定义
 */
import { walk as _walk } from 'estree-walker'
export const walk = _walk as any

/**
 * 编译器核心工具函数
 * generateCodeFrame - 生成代码框架，用于错误提示
 * walkIdentifiers - 遍历标识符
 * extractIdentifiers - 提取标识符  
 * isInDestructureAssignment - 检查是否在解构赋值中
 * isStaticProperty - 检查是否为静态属性
 */
export {
  generateCodeFrame,
  walkIdentifiers,
  extractIdentifiers,
  isInDestructureAssignment,
  isStaticProperty,
} from '@vue/compiler-core'

// ===== 类型解析内部功能 =====
/**
 * invalidateTypeCache - 清除类型缓存
 * registerTS - 注册TypeScript支持
 */
export { invalidateTypeCache, registerTS } from './script/resolveType'

/**
 * extractRuntimeProps - 从宏中提取运行时属性定义
 */
export { extractRuntimeProps } from './script/defineProps'

/**
 * extractRuntimeEmits - 从宏中提取运行时事件定义  
 */
export { extractRuntimeEmits } from './script/defineEmits'

// ===== 类型定义导出 =====

/**
 * SFC 解析相关类型定义
 */
export type {
  SFCParseOptions,      // SFC解析选项
  SFCParseResult,       // SFC解析结果
  SFCDescriptor,        // SFC描述符，包含所有代码块信息
  SFCBlock,             // SFC基础代码块
  SFCTemplateBlock,     // 模板代码块
  SFCScriptBlock,       // 脚本代码块
  SFCStyleBlock,        // 样式代码块
} from './parse'

/**
 * 模板编译相关类型定义
 */
export type {
  TemplateCompiler,             // 模板编译器接口
  SFCTemplateCompileOptions,    // 模板编译选项
  SFCTemplateCompileResults,    // 模板编译结果
} from './compileTemplate'

/**
 * 样式编译相关类型定义
 */
export type {
  SFCStyleCompileOptions,       // 样式编译选项
  SFCAsyncStyleCompileOptions,  // 异步样式编译选项
  SFCStyleCompileResults,       // 样式编译结果
} from './compileStyle'

/**
 * 脚本编译选项类型定义
 */
export type { SFCScriptCompileOptions } from './compileScript'

/**
 * 脚本编译上下文类型定义
 */
export type { ScriptCompileContext } from './script/context'

/**
 * 类型解析上下文相关类型定义
 */
export type {
  TypeResolveContext,         // 类型解析上下文
  SimpleTypeResolveOptions,   // 简单类型解析选项
  SimpleTypeResolveContext,   // 简单类型解析上下文
} from './script/resolveType'

/**
 * 资源URL转换相关类型定义
 */
export type {
  AssetURLOptions,      // 资源URL选项
  AssetURLTagConfig,    // 资源URL标签配置
} from './template/transformAssetUrl'

/**
 * 从核心编译器导入的通用类型定义
 */
export type {
  CompilerOptions,      // 编译器选项
  CompilerError,        // 编译器错误
  BindingMetadata,      // 绑定元数据
} from '@vue/compiler-core'

/**
 * 废弃的响应式转换标志函数
 * @deprecated 此函数为了避免破坏 vite-plugin-vue < 5.0 版本而保留
 * 当 reactivityTransform: true 时，期望的行为应该是静默忽略该选项而不是报错
 * @returns 始终返回 false，表示不进行响应式转换
 */
export const shouldTransformRef = () => false
