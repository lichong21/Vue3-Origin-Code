/**
 * Vue 单文件组件解析器
 * 负责解析 .vue 文件，将其分解为模板、脚本、样式等代码块
 */

import {
  type BindingMetadata,
  type CompilerError,
  type ElementNode,
  NodeTypes,
  type ParserOptions,
  type RootNode,
  type SourceLocation,
  createRoot,
} from '@vue/compiler-core'
import * as CompilerDOM from '@vue/compiler-dom'
import { type RawSourceMap, SourceMapGenerator } from 'source-map-js'
import type { TemplateCompiler } from './compileTemplate'
import { parseCssVars } from './style/cssVars'
import { createCache } from './cache'
import type { ImportBinding } from './compileScript'
import { isImportUsed } from './script/importUsageCheck'

/**
 * 默认的 SFC 文件名
 * 当没有指定文件名时使用此默认值
 */
export const DEFAULT_FILENAME = 'anonymous.vue'

/**
 * SFC 解析选项接口
 * 定义解析单文件组件时可用的配置选项
 */
export interface SFCParseOptions {
  /** 文件名，用于错误报告和源码映射 */
  filename?: string
  /** 是否生成源码映射 */
  sourceMap?: boolean
  /** 源码根目录路径 */
  sourceRoot?: string
  /** 填充选项：false=不填充，true=用空行填充，'line'=用换行符填充，'space'=用空格填充 */
  pad?: boolean | 'line' | 'space'
  /** 是否忽略空的代码块 */
  ignoreEmpty?: boolean
  /** 自定义模板编译器 */
  compiler?: TemplateCompiler
  /** 模板解析选项 */
  templateParseOptions?: ParserOptions
  /**
   * TODO 在 3.5 版本中移除
   * @deprecated 使用 `templateParseOptions: { prefixIdentifiers: false }` 替代
   */
  parseExpressions?: boolean
}

/**
 * SFC 基础代码块接口
 * 所有代码块类型(template、script、style)的基础结构
 */
export interface SFCBlock {
  /** 代码块类型 */
  type: string
  /** 代码块内容 */
  content: string
  /** 代码块的属性集合 */
  attrs: Record<string, string | true>
  /** 代码块在源文件中的位置信息 */
  loc: SourceLocation
  /** 源码映射 */
  map?: RawSourceMap
  /** 语言类型(如 ts、scss等) */
  lang?: string
  /** 外部文件路径(src属性) */
  src?: string
}

/**
 * SFC 模板代码块接口
 * 继承自 SFCBlock，包含模板特有的属性
 */
export interface SFCTemplateBlock extends SFCBlock {
  /** 固定为 'template' */
  type: 'template'
  /** 解析后的模板AST */
  ast?: RootNode
}

/**
 * SFC 脚本代码块接口
 * 继承自 SFCBlock，包含脚本特有的属性
 */
export interface SFCScriptBlock extends SFCBlock {
  /** 固定为 'script' */
  type: 'script'
  /** 是否为 setup 脚本 */
  setup?: string | boolean
  /** 绑定元数据，记录变量的绑定类型 */
  bindings?: BindingMetadata
  /** 导入绑定信息 */
  imports?: Record<string, ImportBinding>
  /** 普通脚本的 AST */
  scriptAst?: import('@babel/types').Statement[]
  /** setup脚本的 AST */
  scriptSetupAst?: import('@babel/types').Statement[]
  /** 编译警告信息 */
  warnings?: string[]
  /**
   * 完全解析的依赖文件路径(使用unix斜杠)，包含在宏中使用的导入类型
   * 用于 @vitejs/plugin-vue 和 vue-loader 的 HMR 缓存失效
   */
  deps?: string[]
}

/**
 * SFC 样式代码块接口
 * 继承自 SFCBlock，包含样式特有的属性
 */
export interface SFCStyleBlock extends SFCBlock {
  /** 固定为 'style' */
  type: 'style'
  /** 是否为作用域样式 */
  scoped?: boolean
  /** CSS模块配置 */
  module?: string | boolean
}

/**
 * SFC 描述符接口
 * 包含解析后的单文件组件的完整信息
 */
export interface SFCDescriptor {
  /** 文件名 */
  filename: string
  /** 原始源代码 */
  source: string
  /** 模板代码块 */
  template: SFCTemplateBlock | null
  /** 普通脚本代码块 */
  script: SFCScriptBlock | null
  /** setup脚本代码块 */
  scriptSetup: SFCScriptBlock | null
  /** 样式代码块数组 */
  styles: SFCStyleBlock[]
  /** 自定义代码块数组 */
  customBlocks: SFCBlock[]
  /** CSS变量列表 */
  cssVars: string[]
  /**
   * SFC是否使用 :slotted() 修饰符
   * 这用作编译器优化提示
   */
  slotted: boolean

  /**
   * 与现有描述符比较，确定 HMR 应该执行重新加载还是重新渲染
   *
   * 注意：此比较假设前后脚本已经相同，
   * 只检查 <script setup lang="ts"> 中未使用的导入修剪结果
   * 因模板变化而改变的特殊情况
   */
  shouldForceReload: (prevImports: Record<string, ImportBinding>) => boolean
}

/**
 * SFC 解析结果接口
 * 包含描述符和错误信息
 */
export interface SFCParseResult {
  /** SFC描述符 */
  descriptor: SFCDescriptor
  /** 解析过程中的错误列表 */
  errors: (CompilerError | SyntaxError)[]
}

/**
 * SFC 解析结果缓存
 * 使用LRU策略缓存解析结果以提高性能
 */
export const parseCache = createCache<SFCParseResult>()

/**
 * 生成缓存键
 * 基于源代码和选项生成用于缓存的唯一键
 */
function genCacheKey(source: string, options: SFCParseOptions): string {
  return (
    source +
    JSON.stringify(
      {
        ...options,
        compiler: { parse: options.compiler?.parse },
      },
      (_, val) => (typeof val === 'function' ? val.toString() : val),
    )
  )
}

/**
 * 解析单文件组件
 * 将 .vue 文件内容解析为包含不同代码块的描述符对象
 * 
 * @param source - SFC 源代码字符串
 * @param options - 解析选项
 * @returns 包含描述符和错误信息的解析结果
 */
export function parse(
  source: string,
  options: SFCParseOptions = {},
): SFCParseResult {
  const sourceKey = genCacheKey(source, options)
  const cache = parseCache.get(sourceKey)
  if (cache) {
    return cache
  }

  const {
    sourceMap = true,
    filename = DEFAULT_FILENAME,
    sourceRoot = '',
    pad = false,
    ignoreEmpty = true,
    compiler = CompilerDOM,
    templateParseOptions = {},
    parseExpressions = true,
  } = options

  const descriptor: SFCDescriptor = {
    filename,
    source,
    template: null,
    script: null,
    scriptSetup: null,
    styles: [],
    customBlocks: [],
    cssVars: [],
    slotted: false,
    shouldForceReload: prevImports => hmrShouldReload(prevImports, descriptor),
  }

  const errors: (CompilerError | SyntaxError)[] = []
  const ast = compiler.parse(source, {
    parseMode: 'sfc',
    prefixIdentifiers: parseExpressions,
    ...templateParseOptions,
    onError: e => {
      errors.push(e)
    },
  })
  ast.children.forEach(node => {
    if (node.type !== NodeTypes.ELEMENT) {
      return
    }
    // we only want to keep the nodes that are not empty
    // (when the tag is not a template)
    if (
      ignoreEmpty &&
      node.tag !== 'template' &&
      isEmpty(node) &&
      !hasSrc(node)
    ) {
      return
    }
    switch (node.tag) {
      case 'template':
        if (!descriptor.template) {
          const templateBlock = (descriptor.template = createBlock(
            node,
            source,
            false,
          ) as SFCTemplateBlock)

          if (!templateBlock.attrs.src) {
            templateBlock.ast = createRoot(node.children, source)
          }

          // warn against 2.x <template functional>
          if (templateBlock.attrs.functional) {
            const err = new SyntaxError(
              `<template functional> is no longer supported in Vue 3, since ` +
                `functional components no longer have significant performance ` +
                `difference from stateful ones. Just use a normal <template> ` +
                `instead.`,
            ) as CompilerError
            err.loc = node.props.find(
              p => p.type === NodeTypes.ATTRIBUTE && p.name === 'functional',
            )!.loc
            errors.push(err)
          }
        } else {
          errors.push(createDuplicateBlockError(node))
        }
        break
      case 'script':
        const scriptBlock = createBlock(node, source, pad) as SFCScriptBlock
        const isSetup = !!scriptBlock.attrs.setup
        if (isSetup && !descriptor.scriptSetup) {
          descriptor.scriptSetup = scriptBlock
          break
        }
        if (!isSetup && !descriptor.script) {
          descriptor.script = scriptBlock
          break
        }
        errors.push(createDuplicateBlockError(node, isSetup))
        break
      case 'style':
        const styleBlock = createBlock(node, source, pad) as SFCStyleBlock
        if (styleBlock.attrs.vars) {
          errors.push(
            new SyntaxError(
              `<style vars> has been replaced by a new proposal: ` +
                `https://github.com/vuejs/rfcs/pull/231`,
            ),
          )
        }
        descriptor.styles.push(styleBlock)
        break
      default:
        descriptor.customBlocks.push(createBlock(node, source, pad))
        break
    }
  })
  if (!descriptor.template && !descriptor.script && !descriptor.scriptSetup) {
    errors.push(
      new SyntaxError(
        `At least one <template> or <script> is required in a single file component.`,
      ),
    )
  }
  if (descriptor.scriptSetup) {
    if (descriptor.scriptSetup.src) {
      errors.push(
        new SyntaxError(
          `<script setup> cannot use the "src" attribute because ` +
            `its syntax will be ambiguous outside of the component.`,
        ),
      )
      descriptor.scriptSetup = null
    }
    if (descriptor.script && descriptor.script.src) {
      errors.push(
        new SyntaxError(
          `<script> cannot use the "src" attribute when <script setup> is ` +
            `also present because they must be processed together.`,
        ),
      )
      descriptor.script = null
    }
  }

  // dedent pug/jade templates
  let templateColumnOffset = 0
  if (
    descriptor.template &&
    (descriptor.template.lang === 'pug' || descriptor.template.lang === 'jade')
  ) {
    ;[descriptor.template.content, templateColumnOffset] = dedent(
      descriptor.template.content,
    )
  }

  if (sourceMap) {
    const genMap = (block: SFCBlock | null, columnOffset = 0) => {
      if (block && !block.src) {
        block.map = generateSourceMap(
          filename,
          source,
          block.content,
          sourceRoot,
          !pad || block.type === 'template' ? block.loc.start.line - 1 : 0,
          columnOffset,
        )
      }
    }
    genMap(descriptor.template, templateColumnOffset)
    genMap(descriptor.script)
    descriptor.styles.forEach(s => genMap(s))
    descriptor.customBlocks.forEach(s => genMap(s))
  }

  // parse CSS vars
  descriptor.cssVars = parseCssVars(descriptor)

  // check if the SFC uses :slotted
  const slottedRE = /(?:::v-|:)slotted\(/
  descriptor.slotted = descriptor.styles.some(
    s => s.scoped && slottedRE.test(s.content),
  )

  const result = {
    descriptor,
    errors,
  }
  parseCache.set(sourceKey, result)
  return result
}

/**
 * 创建重复代码块错误
 * 当SFC中存在重复的代码块时创建错误对象
 * 
 * @param node - AST节点
 * @param isScriptSetup - 是否为script setup块
 * @returns 编译器错误对象
 */
function createDuplicateBlockError(
  node: ElementNode,
  isScriptSetup = false,
): CompilerError {
  const err = new SyntaxError(
    `Single file component can contain only one <${node.tag}${
      isScriptSetup ? ` setup` : ``
    }> element`,
  ) as CompilerError
  err.loc = node.loc
  return err
}

/**
 * 创建代码块对象
 * 从AST节点中提取信息创建SFC代码块
 * 
 * @param node - AST元素节点
 * @param source - 源代码字符串  
 * @param pad - 填充选项
 * @returns SFC代码块对象
 */
function createBlock(
  node: ElementNode,
  source: string,
  pad: SFCParseOptions['pad'],
): SFCBlock {
  const type = node.tag
  const loc = node.innerLoc!
  const attrs: Record<string, string | true> = {}
  const block: SFCBlock = {
    type,
    content: source.slice(loc.start.offset, loc.end.offset),
    loc,
    attrs,
  }
  if (pad) {
    block.content = padContent(source, block, pad) + block.content
  }
  node.props.forEach(p => {
    if (p.type === NodeTypes.ATTRIBUTE) {
      const name = p.name
      attrs[name] = p.value ? p.value.content || true : true
      if (name === 'lang') {
        block.lang = p.value && p.value.content
      } else if (name === 'src') {
        block.src = p.value && p.value.content
      } else if (type === 'style') {
        if (name === 'scoped') {
          ;(block as SFCStyleBlock).scoped = true
        } else if (name === 'module') {
          ;(block as SFCStyleBlock).module = attrs[name]
        }
      } else if (type === 'script' && name === 'setup') {
        ;(block as SFCScriptBlock).setup = attrs.setup
      }
    }
  })
  return block
}

const splitRE = /\r?\n/g
const emptyRE = /^(?:\/\/)?\s*$/
const replaceRE = /./g

/**
 * 生成源码映射
 * 为代码块生成源码映射，用于调试时的源码定位
 * 
 * @param filename - 文件名
 * @param source - 原始源码
 * @param generated - 生成的代码
 * @param sourceRoot - 源码根目录
 * @param lineOffset - 行偏移量
 * @param columnOffset - 列偏移量
 * @returns 原始源码映射对象
 */
function generateSourceMap(
  filename: string,
  source: string,
  generated: string,
  sourceRoot: string,
  lineOffset: number,
  columnOffset: number,
): RawSourceMap {
  const map = new SourceMapGenerator({
    file: filename.replace(/\\/g, '/'),
    sourceRoot: sourceRoot.replace(/\\/g, '/'),
  })
  map.setSourceContent(filename, source)
  map._sources.add(filename)
  generated.split(splitRE).forEach((line, index) => {
    if (!emptyRE.test(line)) {
      const originalLine = index + 1 + lineOffset
      const generatedLine = index + 1
      for (let i = 0; i < line.length; i++) {
        if (!/\s/.test(line[i])) {
          map._mappings.add({
            originalLine,
            originalColumn: i + columnOffset,
            generatedLine,
            generatedColumn: i,
            source: filename,
            // @ts-expect-error
            name: null,
          })
        }
      }
    }
  })
  return map.toJSON()
}

/**
 * 填充内容
 * 为代码块内容添加填充，保持原始行号对应关系
 * 
 * @param content - 原始内容
 * @param block - SFC代码块
 * @param pad - 填充选项
 * @returns 填充后的内容
 */
function padContent(
  content: string,
  block: SFCBlock,
  pad: SFCParseOptions['pad'],
): string {
  content = content.slice(0, block.loc.start.offset)
  if (pad === 'space') {
    return content.replace(replaceRE, ' ')
  } else {
    const offset = content.split(splitRE).length
    const padChar = block.type === 'script' && !block.lang ? '//\n' : '\n'
    return Array(offset).join(padChar)
  }
}

/**
 * 检查节点是否有src属性
 * 
 * @param node - AST元素节点
 * @returns 是否包含src属性
 */
function hasSrc(node: ElementNode) {
  return node.props.some(p => {
    if (p.type !== NodeTypes.ATTRIBUTE) {
      return false
    }
    return p.name === 'src'
  })
}

/**
 * 检查节点是否为空
 * 在过滤掉空的文本节点(去除空白后的内容)后，返回该节点是否没有子节点
 * 
 * @param node - AST元素节点
 * @returns 节点是否为空
 */
function isEmpty(node: ElementNode) {
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]
    if (child.type !== NodeTypes.TEXT || child.content.trim() !== '') {
      return false
    }
  }
  return true
}

/**
 * HMR是否应该重新加载
 * 判断热更新时是否需要重新加载而非重新渲染
 * 
 * 注意：此比较假设前后脚本已经相同，
 * 只检查 <script setup lang="ts"> 中未使用的导入修剪结果
 * 因模板变化而改变的特殊情况
 * 
 * @param prevImports - 之前的导入绑定记录
 * @param next - 下一个SFC描述符
 * @returns 是否应该强制重新加载
 */
export function hmrShouldReload(
  prevImports: Record<string, ImportBinding>,
  next: SFCDescriptor,
): boolean {
  if (
    !next.scriptSetup ||
    (next.scriptSetup.lang !== 'ts' && next.scriptSetup.lang !== 'tsx')
  ) {
    return false
  }

  // for each previous import, check if its used status remain the same based on
  // the next descriptor's template
  for (const key in prevImports) {
    // if an import was previous unused, but now is used, we need to force
    // reload so that the script now includes that import.
    if (!prevImports[key].isUsedInTemplate && isImportUsed(key, next)) {
      return true
    }
  }

  return false
}

/**
 * 去除字符串的共同缩进
 * 
 * 移除字符串中所有行都共有的前导空白字符
 * 常用于处理模板字面量中的缩进问题
 * 
 * @param s - 待处理的字符串
 * @returns 元组：[去除缩进后的字符串, 最小缩进长度]
 */
function dedent(s: string): [string, number] {
  const lines = s.split('\n')
  const minIndent = lines.reduce(function (minIndent, line) {
    if (line.trim() === '') {
      return minIndent
    }
    const indent = line.match(/^\s*/)?.[0]?.length || 0
    return Math.min(indent, minIndent)
  }, Infinity)
  if (minIndent === 0) {
    return [s, minIndent]
  }
  return [
    lines
      .map(function (line) {
        return line.slice(minIndent)
      })
      .join('\n'),
    minIndent,
  ]
}
