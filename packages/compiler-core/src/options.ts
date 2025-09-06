/**
 * 编译器选项配置模块
 * 
 * 定义了 Vue 编译器的各种配置选项，包括：
 * - 解析器选项 (ParserOptions)
 * - 转换器选项 (TransformOptions) 
 * - 代码生成选项 (CodegenOptions)
 * - 完整编译选项 (CompilerOptions)
 * 
 * 这些选项控制编译过程的各个阶段的行为
 */

import type {
  ElementNode,
  Namespace,
  Namespaces,
  ParentNode,
  TemplateChildNode,
} from './ast'
import type { CompilerError } from './errors'
import type {
  DirectiveTransform,
  NodeTransform,
  TransformContext,
} from './transform'
import type { CompilerCompatOptions } from './compat/compatConfig'
import type { ParserPlugin } from '@babel/parser'

/**
 * 错误处理选项接口
 * 
 * 定义了编译过程中错误和警告的处理方式
 */
export interface ErrorHandlingOptions {
  onWarn?: (warning: CompilerError) => void    // 警告处理函数
  onError?: (error: CompilerError) => void     // 错误处理函数
}

/**
 * 解析器选项接口
 * 
 * 控制模板解析阶段的行为，继承错误处理选项和兼容性选项
 */
export interface ParserOptions
  extends ErrorHandlingOptions,
    CompilerCompatOptions {
  /**
   * 解析模式配置
   * 
   * - base 模式：平台无关，仅解析 HTML 类似的模板语法，所有标签处理相同。
   *   具体的标签解析行为可以由更高级的编译器配置。
   * 
   * - html 模式：为 `<script>`、`<style>`、`<title>` 和 `<textarea>` 
   *   添加特殊解析行为的额外逻辑。为了效率，逻辑在 compiler-core 内处理。
   * 
   * - sfc 模式：将除 `<template>` 外的所有根级标签内容视为纯文本。
   */
  parseMode?: 'base' | 'html' | 'sfc'
  /**
   * 指定解析模板时使用的根命名空间
   * 默认为 `Namespaces.HTML` (0)
   */
  ns?: Namespaces
  
  /**
   * 平台原生元素检测函数
   * 例如浏览器平台的 `<div>` 等原生元素
   */
  isNativeTag?: (tag: string) => boolean
  
  /**
   * 自闭合元素检测函数
   * 例如 `<img>`、`<br>`、`<hr>` 等可以自闭合的原生元素
   */
  isVoidTag?: (tag: string) => boolean
  
  /**
   * 预格式化元素检测函数
   * 例如 `<pre>` 等应该保留内部空白字符的元素
   */
  isPreTag?: (tag: string) => boolean
  
  /**
   * 平台特定的内置组件检测函数
   * 例如 `<Transition>` 等内置组件
   */
  isBuiltInComponent?: (tag: string) => symbol | void
  
  /**
   * 自定义元素检测函数
   * 为最终用户提供的扩展原生元素列表的选项
   */
  isCustomElement?: (tag: string) => boolean | void
  
  /**
   * 获取标签命名空间的函数
   * 用于确定元素应该使用哪个 XML 命名空间
   */
  getNamespace?: (
    tag: string,
    parent: ElementNode | undefined,
    rootNamespace: Namespace,
  ) => Namespace
  
  /**
   * 插值表达式分隔符配置
   * @default ['{{', '}}']
   */
  delimiters?: [string, string]
  
  /**
   * 空白字符处理策略
   * - preserve: 保留所有空白字符
   * - condense: 压缩空白字符
   */
  whitespace?: 'preserve' | 'condense'
  
  /**
   * HTML 实体解码函数
   * 仅用于在浏览器中运行的 DOM 编译器
   * 在非浏览器构建中，此选项被忽略
   */
  decodeEntities?: (rawText: string, asAttr: boolean) => string
  
  /**
   * 是否在模板 AST 中保留注释
   * 在开发模式下默认为 `true`，在生产构建中默认为 `false`
   */
  comments?: boolean
  
  /**
   * 使用 Babel 解析 JavaScript 表达式
   * @default false
   */
  prefixIdentifiers?: boolean
  
  /**
   * 要为 `@babel/parser` 启用的解析器插件列表
   * 用于解析绑定和插值中的表达式
   * https://babeljs.io/docs/en/next/babel-parser#plugins
   */
  expressionPlugins?: ParserPlugin[]
}

export type HoistTransform = (
  children: TemplateChildNode[],
  context: TransformContext,
  parent: ParentNode,
) => void

export enum BindingTypes {
  /**
   * returned from data()
   */
  DATA = 'data',
  /**
   * declared as a prop
   */
  PROPS = 'props',
  /**
   * a local alias of a `<script setup>` destructured prop.
   * the original is stored in __propsAliases of the bindingMetadata object.
   */
  PROPS_ALIASED = 'props-aliased',
  /**
   * a let binding (may or may not be a ref)
   */
  SETUP_LET = 'setup-let',
  /**
   * a const binding that can never be a ref.
   * these bindings don't need `unref()` calls when processed in inlined
   * template expressions.
   */
  SETUP_CONST = 'setup-const',
  /**
   * a const binding that does not need `unref()`, but may be mutated.
   */
  SETUP_REACTIVE_CONST = 'setup-reactive-const',
  /**
   * a const binding that may be a ref.
   */
  SETUP_MAYBE_REF = 'setup-maybe-ref',
  /**
   * bindings that are guaranteed to be refs
   */
  SETUP_REF = 'setup-ref',
  /**
   * declared by other options, e.g. computed, inject
   */
  OPTIONS = 'options',
  /**
   * a literal constant, e.g. 'foo', 1, true
   */
  LITERAL_CONST = 'literal-const',
}

export type BindingMetadata = {
  [key: string]: BindingTypes | undefined
} & {
  __isScriptSetup?: boolean
  __propsAliases?: Record<string, string>
}

interface SharedTransformCodegenOptions {
  /**
   * Transform expressions like {{ foo }} to `_ctx.foo`.
   * If this option is false, the generated code will be wrapped in a
   * `with (this) { ... }` block.
   * - This is force-enabled in module mode, since modules are by default strict
   * and cannot use `with`
   * @default mode === 'module'
   */
  prefixIdentifiers?: boolean
  /**
   * Control whether generate SSR-optimized render functions instead.
   * The resulting function must be attached to the component via the
   * `ssrRender` option instead of `render`.
   *
   * When compiler generates code for SSR's fallback branch, we need to set it to false:
   *  - context.ssr = false
   *
   * see `subTransform` in `ssrTransformComponent.ts`
   */
  ssr?: boolean
  /**
   * Indicates whether the compiler generates code for SSR,
   * it is always true when generating code for SSR,
   * regardless of whether we are generating code for SSR's fallback branch,
   * this means that when the compiler generates code for SSR's fallback branch:
   *  - context.ssr = false
   *  - context.inSSR = true
   */
  inSSR?: boolean
  /**
   * Optional binding metadata analyzed from script - used to optimize
   * binding access when `prefixIdentifiers` is enabled.
   */
  bindingMetadata?: BindingMetadata
  /**
   * Compile the function for inlining inside setup().
   * This allows the function to directly access setup() local bindings.
   */
  inline?: boolean
  /**
   * Indicates that transforms and codegen should try to output valid TS code
   */
  isTS?: boolean
  /**
   * Filename for source map generation.
   * Also used for self-recursive reference in templates
   * @default 'template.vue.html'
   */
  filename?: string
}

export interface TransformOptions
  extends SharedTransformCodegenOptions,
    ErrorHandlingOptions,
    CompilerCompatOptions {
  /**
   * An array of node transforms to be applied to every AST node.
   */
  nodeTransforms?: NodeTransform[]
  /**
   * An object of { name: transform } to be applied to every directive attribute
   * node found on element nodes.
   */
  directiveTransforms?: Record<string, DirectiveTransform | undefined>
  /**
   * An optional hook to transform a node being hoisted.
   * used by compiler-dom to turn hoisted nodes into stringified HTML vnodes.
   * @default null
   */
  transformHoist?: HoistTransform | null
  /**
   * If the pairing runtime provides additional built-in elements, use this to
   * mark them as built-in so the compiler will generate component vnodes
   * for them.
   */
  isBuiltInComponent?: (tag: string) => symbol | void
  /**
   * Used by some transforms that expects only native elements
   */
  isCustomElement?: (tag: string) => boolean | void
  /**
   * Transform expressions like {{ foo }} to `_ctx.foo`.
   * If this option is false, the generated code will be wrapped in a
   * `with (this) { ... }` block.
   * - This is force-enabled in module mode, since modules are by default strict
   * and cannot use `with`
   * @default mode === 'module'
   */
  prefixIdentifiers?: boolean
  /**
   * Hoist static VNodes and props objects to `_hoisted_x` constants
   * @default false
   */
  hoistStatic?: boolean
  /**
   * Cache v-on handlers to avoid creating new inline functions on each render,
   * also avoids the need for dynamically patching the handlers by wrapping it.
   * e.g `@click="foo"` by default is compiled to `{ onClick: foo }`. With this
   * option it's compiled to:
   * ```js
   * { onClick: _cache[0] || (_cache[0] = e => _ctx.foo(e)) }
   * ```
   * - Requires "prefixIdentifiers" to be enabled because it relies on scope
   * analysis to determine if a handler is safe to cache.
   * @default false
   */
  cacheHandlers?: boolean
  /**
   * A list of parser plugins to enable for `@babel/parser`, which is used to
   * parse expressions in bindings and interpolations.
   * https://babeljs.io/docs/en/next/babel-parser#plugins
   */
  expressionPlugins?: ParserPlugin[]
  /**
   * SFC scoped styles ID
   */
  scopeId?: string | null
  /**
   * Indicates this SFC template has used :slotted in its styles
   * Defaults to `true` for backwards compatibility - SFC tooling should set it
   * to `false` if no `:slotted` usage is detected in `<style>`
   */
  slotted?: boolean
  /**
   * SFC `<style vars>` injection string
   * Should already be an object expression, e.g. `{ 'xxxx-color': color }`
   * needed to render inline CSS variables on component root
   */
  ssrCssVars?: string
  /**
   * Whether to compile the template assuming it needs to handle HMR.
   * Some edge cases may need to generate different code for HMR to work
   * correctly, e.g. #6938, #7138
   */
  hmr?: boolean
}

export interface CodegenOptions extends SharedTransformCodegenOptions {
  /**
   * - `module` mode will generate ES module import statements for helpers
   * and export the render function as the default export.
   * - `function` mode will generate a single `const { helpers... } = Vue`
   * statement and return the render function. It expects `Vue` to be globally
   * available (or passed by wrapping the code with an IIFE). It is meant to be
   * used with `new Function(code)()` to generate a render function at runtime.
   * @default 'function'
   */
  mode?: 'module' | 'function'
  /**
   * Generate source map?
   * @default false
   */
  sourceMap?: boolean
  /**
   * SFC scoped styles ID
   */
  scopeId?: string | null
  /**
   * Option to optimize helper import bindings via variable assignment
   * (only used for webpack code-split)
   * @default false
   */
  optimizeImports?: boolean
  /**
   * Customize where to import runtime helpers from.
   * @default 'vue'
   */
  runtimeModuleName?: string
  /**
   * Customize where to import ssr runtime helpers from/**
   * @default 'vue/server-renderer'
   */
  ssrRuntimeModuleName?: string
  /**
   * Customize the global variable name of `Vue` to get helpers from
   * in function mode
   * @default 'Vue'
   */
  runtimeGlobalName?: string
}

export type CompilerOptions = ParserOptions & TransformOptions & CodegenOptions
