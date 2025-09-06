/**
 * Vue 单文件组件样式编译器
 * 负责编译处理 <style> 块，支持：
 * - 预处理器 (Sass, Less, Stylus等)
 * - 作用域CSS (scoped)
 * - CSS模块 (CSS Modules)
 * - CSS变量注入
 * - PostCSS插件处理
 */

import postcss, {
  type LazyResult,
  type Message,
  type ProcessOptions,
  type Result,
  type SourceMap,
} from 'postcss'
import trimPlugin from './style/pluginTrim'
import scopedPlugin from './style/pluginScoped'
import {
  type PreprocessLang,
  type StylePreprocessor,
  type StylePreprocessorResults,
  processors,
} from './style/preprocessors'
import type { RawSourceMap } from 'source-map-js'
import { cssVarsPlugin } from './style/cssVars'
import postcssModules from 'postcss-modules'

/**
 * SFC 样式编译选项接口
 * 定义编译单文件组件样式时的配置参数
 */
export interface SFCStyleCompileOptions {
  /** 样式源代码 */
  source: string
  /** 文件名，用于错误报告 */
  filename: string
  /** 组件ID，用于作用域CSS */
  id: string
  /** 是否启用作用域CSS */
  scoped?: boolean
  /** 是否移除样式中的空白 */
  trim?: boolean
  /** 是否为生产模式 */
  isProd?: boolean
  /** 输入源码映射 */
  inMap?: RawSourceMap
  /** 预处理器语言类型 */
  preprocessLang?: PreprocessLang
  /** 预处理器选项 */
  preprocessOptions?: any
  /** 自定义预处理器require函数 */
  preprocessCustomRequire?: (id: string) => any
  /** PostCSS选项 */
  postcssOptions?: any
  /** PostCSS插件数组 */
  postcssPlugins?: any[]
  /**
   * @deprecated 使用 `inMap` 替代
   */
  map?: RawSourceMap
}

/**
 * CSS模块选项接口
 * 与 postcss-modules 保持一致
 * 参见 https://github.com/css-modules/postcss-modules
 */
export interface CSSModulesOptions {
  /** 作用域行为：全局或本地 */
  scopeBehaviour?: 'global' | 'local'
  /** 生成作用域名称的方式 */
  generateScopedName?:
    | string
    | ((name: string, filename: string, css: string) => string)
  /** 哈希前缀 */
  hashPrefix?: string
  /** 本地变量命名约定 */
  localsConvention?: 'camelCase' | 'camelCaseOnly' | 'dashes' | 'dashesOnly'
  /** 是否导出全局变量 */
  exportGlobals?: boolean
  /** 全局模块路径的正则表达式数组 */
  globalModulePaths?: RegExp[]
}

/**
 * SFC 异步样式编译选项接口
 * 继承自基础样式编译选项，添加异步和CSS模块支持
 */
export interface SFCAsyncStyleCompileOptions extends SFCStyleCompileOptions {
  /** 是否为异步编译 */
  isAsync?: boolean
  /** CSS模块支持，注意这需要异步以获取结果JSON */
  modules?: boolean
  /** CSS模块选项 */
  modulesOptions?: CSSModulesOptions
}

/**
 * SFC 样式编译结果接口
 * 包含编译后的代码、源码映射、错误等信息
 */
export interface SFCStyleCompileResults {
  /** 编译后的CSS代码 */
  code: string
  /** 源码映射 */
  map: RawSourceMap | undefined
  /** PostCSS原始结果 */
  rawResult: Result | LazyResult | undefined
  /** 编译错误列表 */
  errors: Error[]
  /** CSS模块导出的类名映射 */
  modules?: Record<string, string>
  /** 依赖文件集合 */
  dependencies: Set<string>
}

/**
 * 编译样式（同步版本）
 * 处理SFC中的样式代码块，应用预处理器、作用域CSS等转换
 * 
 * @param options - 样式编译选项
 * @returns 样式编译结果
 */
export function compileStyle(
  options: SFCStyleCompileOptions,
): SFCStyleCompileResults {
  return doCompileStyle({
    ...options,
    isAsync: false,
  }) as SFCStyleCompileResults
}

/**
 * 编译样式（异步版本）
 * 支持CSS模块等需要异步处理的功能
 * 
 * @param options - 异步样式编译选项
 * @returns 样式编译结果的Promise
 */
export function compileStyleAsync(
  options: SFCAsyncStyleCompileOptions,
): Promise<SFCStyleCompileResults> {
  return doCompileStyle({
    ...options,
    isAsync: true,
  }) as Promise<SFCStyleCompileResults>
}

/**
 * 执行样式编译的核心函数
 * 内部实现，支持同步和异步两种模式
 * 
 * @param options - 异步样式编译选项
 * @returns 样式编译结果或其Promise
 */
export function doCompileStyle(
  options: SFCAsyncStyleCompileOptions,
): SFCStyleCompileResults | Promise<SFCStyleCompileResults> {
  const {
    filename,
    id,
    scoped = false,
    trim = true,
    isProd = false,
    modules = false,
    modulesOptions = {},
    preprocessLang,
    postcssOptions,
    postcssPlugins,
  } = options
  const preprocessor = preprocessLang && processors[preprocessLang]
  const preProcessedSource = preprocessor && preprocess(options, preprocessor)
  const map = preProcessedSource
    ? preProcessedSource.map
    : options.inMap || options.map
  const source = preProcessedSource ? preProcessedSource.code : options.source

  const shortId = id.replace(/^data-v-/, '')
  const longId = `data-v-${shortId}`

  const plugins = (postcssPlugins || []).slice()
  plugins.unshift(cssVarsPlugin({ id: shortId, isProd }))
  if (trim) {
    plugins.push(trimPlugin())
  }
  if (scoped) {
    plugins.push(scopedPlugin(longId))
  }
  let cssModules: Record<string, string> | undefined
  if (modules) {
    if (__GLOBAL__ || __ESM_BROWSER__) {
      throw new Error(
        '[@vue/compiler-sfc] `modules` option is not supported in the browser build.',
      )
    }
    if (!options.isAsync) {
      throw new Error(
        '[@vue/compiler-sfc] `modules` option can only be used with compileStyleAsync().',
      )
    }
    plugins.push(
      postcssModules({
        ...modulesOptions,
        getJSON: (_cssFileName: string, json: Record<string, string>) => {
          cssModules = json
        },
      }),
    )
  }

  const postCSSOptions: ProcessOptions = {
    ...postcssOptions,
    to: filename,
    from: filename,
  }
  if (map) {
    postCSSOptions.map = {
      inline: false,
      annotation: false,
      prev: map,
    }
  }

  let result: LazyResult | undefined
  let code: string | undefined
  let outMap: SourceMap | undefined
  // stylus output include plain css. so need remove the repeat item
  const dependencies = new Set(
    preProcessedSource ? preProcessedSource.dependencies : [],
  )
  // sass has filename self when provided filename option
  dependencies.delete(filename)

  const errors: Error[] = []
  if (preProcessedSource && preProcessedSource.errors.length) {
    errors.push(...preProcessedSource.errors)
  }

  const recordPlainCssDependencies = (messages: Message[]) => {
    messages.forEach(msg => {
      if (msg.type === 'dependency') {
        // postcss output path is absolute position path
        dependencies.add(msg.file)
      }
    })
    return dependencies
  }

  try {
    result = postcss(plugins).process(source, postCSSOptions)

    // In async mode, return a promise.
    if (options.isAsync) {
      return result
        .then(result => ({
          code: result.css || '',
          map: result.map && result.map.toJSON(),
          errors,
          modules: cssModules,
          rawResult: result,
          dependencies: recordPlainCssDependencies(result.messages),
        }))
        .catch(error => ({
          code: '',
          map: undefined,
          errors: [...errors, error],
          rawResult: undefined,
          dependencies,
        }))
    }

    recordPlainCssDependencies(result.messages)
    // force synchronous transform (we know we only have sync plugins)
    code = result.css
    outMap = result.map
  } catch (e: any) {
    errors.push(e)
  }

  return {
    code: code || ``,
    map: outMap && outMap.toJSON(),
    errors,
    rawResult: result,
    dependencies,
  }
}

function preprocess(
  options: SFCStyleCompileOptions,
  preprocessor: StylePreprocessor,
): StylePreprocessorResults {
  if ((__ESM_BROWSER__ || __GLOBAL__) && !options.preprocessCustomRequire) {
    throw new Error(
      `[@vue/compiler-sfc] Style preprocessing in the browser build must ` +
        `provide the \`preprocessCustomRequire\` option to return the in-browser ` +
        `version of the preprocessor.`,
    )
  }

  return preprocessor(
    options.source,
    options.inMap || options.map,
    {
      filename: options.filename,
      ...options.preprocessOptions,
    },
    options.preprocessCustomRequire,
  )
}
