# Vue 3 SFC编译器(@vue/compiler-sfc)详细学习教程

## 📖 模块概述

SFC(Single File Component)编译器是Vue 3中处理.vue单文件组件的核心模块。它负责解析.vue文件，将其中的`<template>`、`<script>`、`<style>`块分别处理，并生成最终的JavaScript代码。

### 核心特性
- **SFC解析**: 解析.vue文件为独立的块(blocks)
- **模板编译**: 编译template块为渲染函数
- **脚本处理**: 处理script和script setup语法
- **样式处理**: 处理CSS、预处理器、scoped样式
- **热重载**: 支持开发时的热更新
- **TypeScript集成**: 完整的TS支持

## 🎯 学习路径

### 第一步：理解SFC解析

#### 1. SFC解析主函数 - parse
```typescript
// 位置: packages/compiler-sfc/src/parse.ts

export interface SFCDescriptor {
  filename: string
  source: string
  template: SFCTemplateBlock | null
  script: SFCScriptBlock | null
  scriptSetup: SFCScriptBlock | null
  styles: SFCStyleBlock[]
  customBlocks: SFCBlock[]
  cssVars: string[]
  slotted: boolean
  shouldForceReload: (prevImports: Record<string, ImportBinding>) => boolean
}

export function parse(
  source: string,
  {
    sourceMap = true,
    filename = 'anonymous.vue',
    sourceRoot = '',
    pad = false,
    ignoreEmpty = true,
    compiler = CompilerDOM,
    templateParseOptions = {},
  }: SFCParseOptions = {}
): SFCParseResult {
  const sourceKey = genCacheKey(source, { sourceMap, filename, sourceRoot, pad, ignoreEmpty })
  const cache = parseCache.get(sourceKey)
  if (cache) {
    return cache
  }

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
    shouldForceReload: prevImports => hmrShouldReload(prevImports, descriptor)
  }

  const errors: (CompilerError | SyntaxError)[] = []
  const ast = compiler.baseParse(source, {
    // 解析顶层元素，不处理空白
    isNativeTag: () => true,
    getNamespace: () => Namespaces.HTML,
    getTextMode: () => TextModes.DATA,
    onError: e => {
      errors.push(e)
    }
  })

  // 遍历根节点，提取各个块
  ast.children.forEach(node => {
    if (node.type !== NodeTypes.ELEMENT) {
      return
    }

    // 忽略注释和空的元素
    if (
      !node.children.length &&
      !node.props.length &&
      ignoreEmpty
    ) {
      return
    }

    switch (node.tag) {
      case 'template':
        if (!descriptor.template) {
          const templateBlock = createBlock(node, source, false) as SFCTemplateBlock
          templateBlock.ast = compiler.baseParse(templateBlock.content, {
            ...templateParseOptions,
            parseMode: 'sfc'
          })
          
          // 检查src属性
          if (templateBlock.src) {
            templateBlock.content = fs.readFileSync(
              path.resolve(path.dirname(filename), templateBlock.src),
              'utf-8'
            )
          }
          
          descriptor.template = templateBlock
        } else {
          errors.push(createDuplicateBlockError(node))
        }
        break
        
      case 'script':
        const scriptBlock = createBlock(node, source, pad) as SFCScriptBlock
        const isSetup = !!findProp(node, 'setup', false, true)
        
        if (isSetup) {
          if (!descriptor.scriptSetup) {
            descriptor.scriptSetup = scriptBlock
          } else {
            errors.push(createDuplicateBlockError(node, isSetup))
          }
        } else {
          if (!descriptor.script) {
            descriptor.script = scriptBlock
          } else {
            errors.push(createDuplicateBlockError(node))
          }
        }
        break
        
      case 'style':
        const styleBlock = createBlock(node, source, pad) as SFCStyleBlock
        if (styleBlock.attrs.scoped) {
          descriptor.slotted = true
        }
        descriptor.styles.push(styleBlock)
        break
        
      default:
        // 自定义块
        descriptor.customBlocks.push(createBlock(node, source, pad))
        break
    }
  })

  // CSS变量提取
  if (descriptor.cssVars.length) {
    descriptor.cssVars = [...new Set(descriptor.cssVars)]
  }

  const result = { descriptor, errors }
  parseCache.set(sourceKey, result)
  return result
}

function createBlock(
  node: ElementNode,
  source: string,
  pad: boolean | 'line' | 'space'
): SFCBlock {
  const type = node.tag
  let { start, end } = node.loc
  let content = ''

  if (node.children.length) {
    start = node.children[0].loc.start
    end = node.children[node.children.length - 1].loc.end
    content = source.slice(start.offset, end.offset)
  } else {
    const offset = node.loc.start.offset + node.loc.source.indexOf('>')
    if (source[offset] === '>') {
      start = {
        line: node.loc.start.line,
        column: node.loc.start.column + node.loc.source.indexOf('>') + 1,
        offset: offset + 1
      }
    }
  }

  const block: SFCBlock = {
    type,
    content,
    loc: {
      start,
      end,
      source: content
    },
    attrs: {},
    map: generateSourceMap ? ... : undefined
  }

  // 处理属性
  node.props.forEach(p => {
    if (p.type === NodeTypes.ATTRIBUTE) {
      block.attrs[p.name] = p.value ? p.value.content || true : true
      if (p.name === 'lang') {
        block.lang = p.value && p.value.content
      } else if (p.name === 'src') {
        block.src = p.value && p.value.content
      } else if (type === 'style') {
        if (p.name === 'scoped') {
          ;(block as SFCStyleBlock).scoped = true
        } else if (p.name === 'module') {
          ;(block as SFCStyleBlock).module = p.value ? p.value.content || true : true
        }
      }
    }
  })

  return block
}
```

### 第二步：Script块编译

#### 1. Script Setup 编译
```typescript
// 位置: packages/compiler-sfc/src/compileScript.ts

export function compileScript(
  sfc: SFCDescriptor,
  options: SFCScriptCompileOptions
): SFCScriptBlock {
  const { script, scriptSetup, source, filename } = sfc
  
  // 只有普通script，直接返回
  if (!scriptSetup) {
    return script
  }

  // 创建编译上下文
  const ctx = new ScriptCompileContext(sfc, options)
  const { startOffset, endOffset } = scriptSetup.loc

  // 解析script setup的AST
  const scriptSetupAst = parse(
    scriptSetup.content,
    {
      plugins: resolveParserPlugins(
        (scriptSetup.lang || script?.lang),
        options.babelParserPlugins
      ),
      sourceType: 'module'
    }
  )

  // 分析绑定
  for (const node of scriptSetupAst.body) {
    if (node.type === 'ImportDeclaration') {
      // 处理导入
      processImportDeclaration(ctx, node)
    } else if (node.type === 'ExportNamedDeclaration') {
      // 不允许命名导出
      ctx.onError(`<script setup> cannot contain ES module exports`, node)
    } else if (node.type === 'ExportDefaultDeclaration') {
      // 不允许默认导出
      ctx.onError(`<script setup> cannot contain ES module exports`, node)
    } else if (
      (node.type === 'VariableDeclaration' && !node.declare) ||
      node.type === 'FunctionDeclaration' ||
      node.type === 'ClassDeclaration' ||
      node.type === 'TSEnumDeclaration'
    ) {
      // 记录顶级绑定
      walkDeclaration(node, ctx.bindingMetadata, ctx.userImports)
    }
  }

  // 处理宏调用
  for (const node of scriptSetupAst.body) {
    if (node.type === 'ExpressionStatement') {
      const expr = unwrapTSNode(node.expression)
      if (expr.type === 'CallExpression') {
        const callee = unwrapTSNode(expr.callee)
        const name = getCalleeShorthand(callee)
        
        if (name === 'defineProps') {
          processDefineProps(ctx, expr)
        } else if (name === 'defineEmits') {
          processDefineEmits(ctx, expr)
        } else if (name === 'defineExpose') {
          processDefineExpose(ctx, expr)
        } else if (name === 'defineOptions') {
          processDefineOptions(ctx, expr)
        } else if (name === 'defineSlots') {
          processDefineSlots(ctx, expr)
        } else if (name === 'defineModel') {
          processDefineModel(ctx, expr)
        } else if (name === 'withDefaults') {
          processWithDefaults(ctx, expr)
        }
      }
    }
  }

  // 生成返回语句
  let returned = `{\n`
  for (const [key, { isRef, isConst, isReactiveBinding }] of Object.entries(ctx.bindingMetadata)) {
    if (
      !isConst ||
      (!isRef && !isReactiveBinding)
    ) {
      if (isRef) {
        returned += `  get ${key}() { return ${key}.value },\n`
        returned += `  set ${key}(v) { ${key}.value = v },\n`
      } else {
        returned += `  ${key},\n`
      }
    }
  }
  returned = returned.replace(/,$/, '') + `\n}`

  // 构建最终代码
  const imports = ctx.imports.size || ctx.dynamicImports.size
    ? genImports(ctx.imports, ctx.dynamicImports)
    : ''
  
  const content = 
    imports +
    (ctx.hasDefineExposeCall ? '' : `\nconst __returned__ = ${returned}\n`) +
    `Object.defineProperty(__returned__, '__isScriptSetup', { enumerable: false, value: true })\n` +
    `return __returned__`

  return {
    ...scriptSetup,
    content: `${imports}\n${rewriteDefaultAST ? genDefaultAs : ''}export default /*#__PURE__*/${ctx.helper(
      'defineComponent'
    )}({\n  ${ctx.hasDefinePropsCall ? `props: ${ctx.propsRuntimeDecl},\n` : ''}${
      ctx.hasDefineEmitsCall ? `emits: ${ctx.emitsRuntimeDecl},\n` : ''
    }${genSetupFunction(content)}\n})`,
    map: ctx.s.generateMap({
      source: filename,
      hires: true,
      includeContent: true
    }) as RawSourceMap,
    lang: scriptSetup.lang
  }
}

// 处理 defineProps
function processDefineProps(ctx: ScriptCompileContext, node: CallExpression): void {
  ctx.hasDefinePropsCall = true
  
  const arg = node.arguments[0]
  if (t.isTSTypeParameterInstantiation(node.typeParameters)) {
    // 类型参数形式: defineProps<Props>()
    ctx.propsTypeDecl = node.typeParameters.params[0]
  } else if (arg) {
    if (t.isObjectExpression(arg)) {
      // 运行时形式: defineProps({ ... })
      ctx.propsRuntimeDecl = ctx.getString(arg)
    }
  }

  // 移除defineProps调用
  ctx.s.remove(node.start!, node.end!)
}

// 处理 defineEmits  
function processDefineEmits(ctx: ScriptCompileContext, node: CallExpression): void {
  ctx.hasDefineEmitsCall = true
  
  if (t.isTSTypeParameterInstantiation(node.typeParameters)) {
    // 类型参数形式: defineEmits<Emits>()
    ctx.emitsTypeDecl = node.typeParameters.params[0]
  } else if (node.arguments.length) {
    // 运行时形式: defineEmits([...])
    ctx.emitsRuntimeDecl = ctx.getString(node.arguments[0])
  }

  ctx.s.remove(node.start!, node.end!)
}
```

#### 2. Ref语法糖处理
```typescript
// 位置: packages/compiler-sfc/src/script/transformRef.ts

export function transformRef(
  root: Program,
  shouldTransform?: (id: string) => boolean
): RefTransform {
  const importedHelpers = new Set<string>()
  const rootRefs: string[] = []
  const rootScope: Scope = {}

  function transformRefCall(
    callee: Expression,
    args: (Expression | SpreadElement)[]
  ): CallExpression {
    const name = (callee as Identifier).name
    if (name === '$ref') {
      importedHelpers.add('ref')
      return t.callExpression(t.identifier('ref'), args)
    } else if (name === '$shallowRef') {
      importedHelpers.add('shallowRef')  
      return t.callExpression(t.identifier('shallowRef'), args)
    } else if (name === '$computed') {
      importedHelpers.add('computed')
      return t.callExpression(t.identifier('computed'), args)
    }
    return null as any
  }

  function isRefCreation(node: Node): node is CallExpression {
    return (
      t.isCallExpression(node) &&
      t.isIdentifier(node.callee) &&
      /^\$/.test(node.callee.name)
    )
  }

  // 遍历AST，转换ref调用
  walk(root, {
    enter(node: Node, parent: Node) {
      if (t.isFunction(node)) {
        // 进入新的作用域
        this.scope = Object.create(this.scope)
      }

      if (isRefCreation(node)) {
        const replacement = transformRefCall(node.callee, node.arguments)
        if (replacement) {
          this.replace(replacement)
          return
        }
      }

      // 处理解构赋值
      if (t.isVariableDeclarator(node)) {
        if (t.isIdentifier(node.id) && isRefCreation(node.init)) {
          // const count = $ref(0)
          rootRefs.push(node.id.name)
          rootScope[node.id.name] = {}
        } else if (t.isObjectPattern(node.id) && isRefCreation(node.init)) {
          // const { x, y } = $ref({ x: 1, y: 2 })
          for (const prop of node.id.properties) {
            if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
              rootRefs.push(prop.key.name)
              rootScope[prop.key.name] = {}
            }
          }
        }
      }

      // 处理ref访问
      if (t.isIdentifier(node) && shouldTransform?.(node.name)) {
        if (isInAssignmentLHS(node, parent!)) {
          // 赋值左侧: count = 1 -> count.value = 1
          this.replace(
            t.memberExpression(t.identifier(node.name), t.identifier('value'))
          )
        } else {
          // 读取: console.log(count) -> console.log(count.value)
          this.replace(
            t.memberExpression(t.identifier(node.name), t.identifier('value'))
          )
        }
      }
    },

    exit(node: Node) {
      if (t.isFunction(node)) {
        // 退出作用域
        this.scope = Object.getPrototypeOf(this.scope)
      }
    }
  })

  return {
    rootRefs,
    importedHelpers
  }
}
```

### 第三步：Template编译

#### 1. Template编译主函数
```typescript
// 位置: packages/compiler-sfc/src/compileTemplate.ts

export function compileTemplate(
  options: SFCTemplateCompileOptions
): SFCTemplateCompileResult {
  const { source, filename = '', compiler, compilerOptions = {}, preprocessLang } = options
  
  let { code, ast, preamble, map } = compiler.compile(source, {
    mode: 'function',
    ...compilerOptions,
    filename,
    prefixIdentifiers: true,
    hoistStatic: true,
    cacheHandlers: true,
    ssrCssVars: options.ssrCssVars,
    bindingMetadata: options.bindingMetadata,
    inline: options.inline,
    isTS: options.isTS,
    onError: err => {
      if (err.loc) {
        err.loc = mapLoc(err.loc, source, originalSource)
      }
      ;(errors || (errors = [])).push(err)
    }
  })

  // 处理scoped CSS
  if (options.scoped) {
    const scopedResult = compileScopedCSS(
      options.id,
      source,
      options.filename
    )
    if (scopedResult.code) {
      code = injectScopeId(code, options.id)
    }
  }

  // SSR优化
  if (options.ssr) {
    code = ssrTransform(code, ast, options)
  }

  return {
    code,
    ast: ast!,
    preamble,
    source,
    errors: errors || [],
    tips: tips || [],
    map: map as RawSourceMap
  }
}

// 注入scoped ID
function injectScopeId(code: string, scopeId: string): string {
  const scopeIdCode = `\n  _scopeId: "${scopeId}",`
  
  if (code.includes('_scopeId')) {
    return code.replace(/(_scopeId:\s*")([^"]*)(")/, `$1${scopeId}$3`)
  }
  
  return code.replace(
    /(export\s+(function\s+)?render\s*\([^)]*\)\s*{)/,
    `$1${scopeIdCode}`
  )
}
```

### 第四步：样式处理

#### 1. 样式编译主函数
```typescript
// 位置: packages/compiler-sfc/src/compileStyle.ts

export function compileStyle(options: SFCAsyncStyleCompileOptions): SFCStyleCompileResult {
  return doCompileStyle({
    ...options,
    isAsync: false
  }) as SFCStyleCompileResult
}

export function compileStyleAsync(options: SFCAsyncStyleCompileOptions): Promise<SFCStyleCompileResult> {
  return doCompileStyle({
    ...options,
    isAsync: true
  }) as Promise<SFCStyleCompileResult>
}

function doCompileStyle(options: SFCStyleCompileOptions & { isAsync: boolean }): SFCStyleCompileResult | Promise<SFCStyleCompileResult> {
  const {
    filename,
    id,
    scoped = false,
    trim = true,
    modules = false,
    preprocessLang,
    preprocessOptions,
    modulesOptions = {},
    postCSSOptions,
    postcssPlugins
  } = options
  
  const preprocessor = preprocessLang && preprocessors[preprocessLang]
  const preProcessedSource = preprocessor && preprocess(options, preprocessor)
  const source = preProcessedSource ? preProcessedSource.code : options.source
  
  const shortId = id.replace(/^data-v-/, '')
  const longId = `data-v-${shortId}`

  const plugins: AcceptedPlugin[] = []
  
  // scoped CSS处理
  if (scoped) {
    plugins.push(
      scopedPlugin({
        id: longId,
        slotted: options.slotted
      })
    )
  }

  // CSS Modules处理  
  let cssModules: Record<string, string> | undefined
  if (modules) {
    if (!options.isAsync) {
      throw new Error('[@vue/compiler-sfc] CSS modules require async compilation.')
    }
    
    plugins.push(
      cssModulesPlugin({
        ...modulesOptions,
        generateScopedName: modulesOptions.generateScopedName || 
          `[name]_[local]_${shortId}`,
        exportGlobal: true
      })
    )
  }

  // 自定义PostCSS插件
  if (postcssPlugins) {
    plugins.push(...postcssPlugins)
  }

  // 变量注入
  if (options.vars) {
    plugins.push(
      variablesPlugin({
        id: longId,
        isProd: options.isProd,
        variables: options.vars
      })
    )
  }

  // PostCSS处理
  const postCSSConfig = {
    ...postCSSOptions,
    plugins
  }

  let result: LazyResult
  try {
    result = postcss(postCSSConfig).process(source, {
      ...postCSSConfig,
      from: filename,
      map: {
        inline: false,
        annotation: false,
        prev: preProcessedSource ? preProcessedSource.map : false
      }
    })
  } catch (e: any) {
    errors.push(e)
    return {
      code: '',
      map: undefined,
      errors,
      rawResult: result,
      dependencies: new Set()
    }
  }

  if (options.isAsync) {
    return result
      .then(result => ({
        code: result.css || '',
        map: result.map && result.map.toJSON(),
        errors,
        modules: cssModules,
        rawResult: result,
        dependencies: new Set(
          result.messages
            .filter(m => m.type === 'dependency')
            .map(m => m.file)
        )
      }))
      .catch(error => ({
        code: '',
        map: undefined,
        errors: [...errors, error],
        rawResult: result,
        dependencies: new Set()
      }))
  }

  const dependencies = new Set(
    result.messages
      .filter(m => m.type === 'dependency')
      .map(m => m.file)
  )

  return {
    code: result.css,
    map: result.map && result.map.toJSON(),
    errors,
    modules: cssModules,
    rawResult: result,
    dependencies
  }
}
```

#### 2. Scoped CSS处理
```typescript
// 位置: packages/compiler-sfc/src/style/scoped.ts

export default function scopedPlugin(options: { id: string, slotted?: boolean }): Plugin {
  const { id, slotted } = options
  
  return {
    postcssPlugin: 'vue-sfc-scoped',
    Rule(rule) {
      processRule(rule, id, slotted)
    }
  }
}

function processRule(rule: Rule, id: string, slotted?: boolean) {
  const keyframes = Object.create(null)
  
  rule.each(function rewriteSelector(node) {
    if (!node.selector) {
      // 处理keyframes
      if (node.type === 'atrule' && /-?keyframes$/.test(node.name)) {
        keyframes[node.params] = node.params = node.params + '-' + id
      }
      return
    }

    // 重写选择器
    node.selector = selectorParser(selectors => {
      selectors.each(selector => {
        rewriteSelector(selector, id, slotted, keyframes)
      })
    }).processSync(node.selector, { lossless: false })
  })
}

function rewriteSelector(
  selector: selectorParser.Selector,
  id: string,
  slotted?: boolean,
  keyframes?: Record<string, string>
) {
  let node: selectorParser.Node | null = null
  let shouldInject = true

  // 遍历选择器节点
  selector.each(n => {
    // 处理伪元素
    if (n.type === 'pseudo' && n.value === ':slotted') {
      if (slotted) {
        n.value = ':slotted'
        let last: selectorParser.Selector['nodes'][0] = n
        n.each(child => {
          if (child.type === 'selector') {
            child.each(grandChild => {
              if (grandChild.type === 'pseudo' && grandChild.value === ':global') {
                return false
              } else if (grandChild.type !== 'combinator') {
                grandChild.spaces.before = grandChild.spaces.after = ''
                last.parent!.insertAfter(last, grandChild)
                last = grandChild
              }
            })
            child.remove()
          }
        })
        shouldInject = false
      }
      return false
    }

    // 处理:global伪类
    if (n.type === 'pseudo' && n.value === ':global') {
      n.remove()
      shouldInject = false
      return false
    }

    if (n.type !== 'pseudo' && n.type !== 'combinator') {
      node = n
    }
  })

  if (node && shouldInject) {
    const attribute = selectorParser.attribute({
      attribute: id,
      value: undefined,
      raws: {}
    })

    // 插入属性选择器
    if (node.type === 'tag' && node.value === 'body') {
      // body标签特殊处理
      selector.insertAfter(node, attribute)
    } else {
      selector.insertAfter(
        // 如果是伪类，插入到伪类前面
        node.type === 'pseudo' && /^:/.test(node.value)
          ? node.prev() || node
          : node,
        attribute
      )
    }
  }
}
```

### 第五步：CSS变量注入

#### 1. CSS变量处理
```typescript
// 位置: packages/compiler-sfc/src/style/cssVars.ts

export function parseCssVars(sfc: SFCDescriptor): string[] {
  const vars: string[] = []
  const walkCSS = (node: any) => {
    if (node.type === 'decl' && CSS_VARS_HELPER.test(node.value)) {
      const matches = node.value.matchAll(CSS_VARS_HELPER)
      for (const match of matches) {
        const variable = match[1]
        if (!vars.includes(variable)) {
          vars.push(variable)
        }
      }
    }
    if (node.nodes) {
      node.nodes.forEach(walkCSS)
    }
  }
  
  sfc.styles.forEach(style => {
    try {
      const ast = postcss().process(style.content, { from: undefined }).root
      walkCSS(ast)
    } catch (e) {
      // 忽略解析错误
    }
  })
  
  return vars
}

const CSS_VARS_HELPER = /v-bind\s*\(\s*([^)]+)\s*\)/g

export function genCssVarsCode(
  vars: string[],
  id: string,
  isProd: boolean,
  isSSR = false
): string {
  const varsExp = `{${vars.map(key => `"${genVarName(id, key, isProd)}": (${key})`).join(',')}}`
  
  if (isSSR) {
    return `_push(_ssrRenderAttrs(_mergeProps({
      style: ${varsExp}
    }, _attrs)))`
  } else {
    return `_useCssVars(_ctx => (${varsExp}))`
  }
}

function genVarName(id: string, raw: string, isProd: boolean): string {
  if (isProd) {
    return hash(id + raw).slice(0, 8)
  } else {
    return `${id}-${kebabCase(raw)}`
  }
}
```

## 🔍 关键源码文件详解

### 1. parse.ts - SFC解析器
- `parse()` - SFC解析主函数
- `createBlock()` - 创建块结构
- 错误处理和缓存机制

### 2. compileScript.ts - Script编译器
- Script setup语法处理
- 宏函数处理(defineProps等)
- 绑定分析和优化

### 3. compileTemplate.ts - Template编译器
- 模板编译集成
- Scoped样式注入
- SSR优化处理

### 4. compileStyle.ts - 样式编译器
- CSS预处理器集成
- PostCSS插件系统
- CSS Modules支持

### 5. script/ - Script处理模块
- `transformRef.ts` - Ref语法糖
- `normalizePropsDestructure.ts` - Props解构
- `resolveType.ts` - 类型解析

### 6. style/ - 样式处理模块
- `scoped.ts` - Scoped CSS
- `cssVars.ts` - CSS变量
- `preprocessors.ts` - 预处理器

## 🛠️ 实践练习

### 练习1：观察SFC解析过程
```javascript
import { parse } from '@vue/compiler-sfc'

const sfcContent = `
<template>
  <div class="hello">
    <h1>{{ msg }}</h1>
    <button @click="count++">Count: {{ count }}</button>
  </div>
</template>

<script setup>
import { ref } from 'vue'

defineProps({
  msg: String
})

const count = ref(0)
</script>

<style scoped>
.hello {
  color: red;
}
h1 {
  font-size: 2em;
}
</style>
`

const { descriptor, errors } = parse(sfcContent, { filename: 'Hello.vue' })
console.log('解析结果:')
console.log('Template:', descriptor.template?.content)
console.log('Script Setup:', descriptor.scriptSetup?.content)  
console.log('Styles:', descriptor.styles.map(s => ({ content: s.content, scoped: s.scoped })))
console.log('Errors:', errors)
```

### 练习2：Script Setup编译
```javascript
import { compileScript } from '@vue/compiler-sfc'

const sfc = {
  filename: 'Component.vue',
  source: '',
  template: null,
  script: null,
  scriptSetup: {
    type: 'script',
    content: `
import { ref, computed } from 'vue'

const props = defineProps<{
  title: string
  count?: number
}>()

const emit = defineEmits<{
  update: [value: number]
  change: [value: string]
}>()

const localCount = ref(props.count || 0)
const doubleCount = computed(() => localCount.value * 2)

function increment() {
  localCount.value++
  emit('update', localCount.value)
}

defineExpose({
  increment,
  reset: () => localCount.value = 0
})
    `,
    loc: {},
    attrs: {},
    lang: 'ts'
  },
  styles: [],
  customBlocks: [],
  cssVars: [],
  slotted: false
}

const compiledScript = compileScript(sfc, {
  id: 'data-v-12345678',
  isProd: false
})

console.log('编译后的script:')
console.log(compiledScript.content)
```

### 练习3：样式编译和Scoped处理
```javascript
import { compileStyle } from '@vue/compiler-sfc'

const styleContent = `
.container {
  display: flex;
  padding: 20px;
  background: v-bind(bgColor);
}

.title {
  color: blue;
  font-size: v-bind(fontSize + 'px');
}

.button:hover {
  background: #007bff;
  transform: scale(1.1);
}

:slotted(.custom) {
  margin: 10px;
}

:global(.global-class) {
  position: fixed;
}
`

// 编译scoped样式
const scopedResult = compileStyle({
  source: styleContent,
  filename: 'Component.vue',
  id: 'data-v-12345678',
  scoped: true,
  vars: {
    bgColor: 'backgroundColor',
    fontSize: 'fontSize'
  }
})

console.log('Scoped CSS:')
console.log(scopedResult.code)

// 编译CSS模块
const modulesResult = compileStyleAsync({
  source: `.container { color: red; }`,
  filename: 'Component.vue',
  id: 'data-v-12345678',
  modules: true
})

modulesResult.then(result => {
  console.log('CSS Modules:')
  console.log('Code:', result.code)
  console.log('Modules:', result.modules)
})
```

### 练习4：自定义块处理
```javascript
// 处理自定义块
const sfcWithCustomBlock = `
<template>
  <div>{{ $t('hello') }}</div>
</template>

<script setup>
// component logic
</script>

<i18n lang="json">
{
  "en": {
    "hello": "Hello!"
  },
  "zh": {
    "hello": "你好！"
  }
}
</i18n>

<docs>
## Component Documentation
This is a sample component with i18n support.
</docs>
`

const { descriptor } = parse(sfcWithCustomBlock, { filename: 'I18nComponent.vue' })

console.log('自定义块:')
descriptor.customBlocks.forEach(block => {
  console.log(`${block.type}:`, {
    lang: block.lang,
    content: block.content.substring(0, 100) + '...'
  })
})
```

## 🚨 常见问题与陷阱

### 1. Script Setup中的作用域问题
```javascript
// ❌ 错误：在script setup中使用未导入的全局变量
// <script setup>
// console.log(process.env.NODE_ENV) // 可能未定义
// </script>

// ✅ 正确：明确导入或在编译选项中配置
// <script setup>
// import { getCurrentInstance } from 'vue'
// const instance = getCurrentInstance()
// </script>
```

### 2. CSS变量绑定的限制
```css
/* ❌ 错误：复杂表达式不支持 */
.container {
  color: v-bind(theme.colors.primary.main);
}

/* ✅ 正确：使用计算属性 */
.container {
  color: v-bind(primaryColor);
}
```

```javascript
// 在script setup中
const primaryColor = computed(() => theme.colors.primary.main)
```

### 3. Scoped样式的深度选择器
```css
/* Vue 3中使用 :deep() */
.parent :deep(.child) {
  color: red;
}

/* 旧版本的写法(已废弃) */
.parent >>> .child { /* 不推荐 */ }
.parent /deep/ .child { /* 不推荐 */ }
```

### 4. defineProps类型推导
```typescript
// ❌ 可能导致类型丢失
const props = defineProps({
  items: Array // 类型不够具体
})

// ✅ 更好的类型定义
interface Props {
  items: Array<{ id: string, name: string }>
}
const props = defineProps<Props>()

// 或者使用运行时声明
const props = defineProps({
  items: {
    type: Array as PropType<Array<{ id: string, name: string }>>,
    required: true
  }
})
```

## 📝 学习检查清单

- [ ] 理解SFC文件的解析过程和数据结构
- [ ] 掌握Script Setup的编译原理和宏函数处理
- [ ] 理解Template编译与普通模板编译的区别
- [ ] 掌握Scoped CSS的实现机制
- [ ] 理解CSS变量绑定的工作原理
- [ ] 掌握CSS Modules的集成方式
- [ ] 理解预处理器的集成机制
- [ ] 掌握热重载的实现原理

## 🔗 相关资源

- [Vue 3 SFC语法参考](https://vuejs.org/api/sfc-spec.html)
- [SFC编译器测试用例](../packages/compiler-sfc/__tests__)
- [单文件组件](https://vuejs.org/guide/scaling-up/sfc.html)

---

*本教程基于 Vue 3.4.21 版本源码编写，建议结合源码阅读*
