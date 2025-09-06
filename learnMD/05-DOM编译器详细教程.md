# Vue 3 DOM编译器(@vue/compiler-dom)详细学习教程

## 📖 模块概述

DOM编译器是基于compiler-core构建的，专门针对DOM环境的编译器。它在核心编译器的基础上添加了DOM特定的功能，包括DOM属性处理、事件处理、内置指令转换等。

### 核心特性
- **DOM特定转换**: v-model、v-on、v-show等指令的DOM实现
- **属性处理**: HTML属性和DOM属性的智能处理
- **事件系统**: DOM事件的编译时优化
- **HTML解析**: 支持HTML标签、属性、实体等的解析
- **浏览器兼容**: 处理不同浏览器的差异

## 🎯 学习路径

### 第一步：理解DOM编译器架构

#### 1. DOM编译主函数 - compile
```typescript
// 位置: packages/compiler-dom/src/index.ts

import { baseCompile, baseParse } from '@vue/compiler-core'

export function compile(
  source: string | RootNode,
  options: CompilerOptions = {}
): CodegenResult {
  return baseCompile(
    source,
    extend({}, parserOptions, options, {
      nodeTransforms: [
        // 忽略<script>和<style>标签
        ignoreSideEffectTags,
        ...DOMNodeTransforms,
        ...(options.nodeTransforms || [])
      ],
      directiveTransforms: extend(
        {},
        DOMDirectiveTransforms,
        options.directiveTransforms || {}
      ),
      transformHoist: __BROWSER__ ? null : stringifyStatic
    })
  )
}

export function parse(source: string, options: ParserOptions = {}): RootNode {
  return baseParse(source, extend({}, parserOptions, options))
}

// DOM特定的解析选项
export const parserOptions: ParserOptions = {
  // HTML命名空间
  isNativeTag: tag => isHTMLTag(tag) || isSVGTag(tag),
  
  // 自闭合标签检测
  isVoidTag,
  
  // 原生元素检测
  isPreTag: tag => tag === 'pre',
  
  // 自定义元素检测
  isCustomElement: NO,
  
  // 解码HTML实体
  decodeEntities: __BROWSER__ ? decodeHtmlBrowser : decodeHtml,
  
  // 获取命名空间
  getNamespace(tag, parent) {
    let ns = parent ? parent.ns : Namespaces.HTML
    
    if (parent && ns === Namespaces.MATH_ML) {
      if (parent.tag === 'annotation-xml') {
        if (tag === 'svg') {
          return Namespaces.SVG
        }
        if (
          parent.props.some(
            a =>
              a.type === NodeTypes.ATTRIBUTE &&
              a.name === 'encoding' &&
              a.value != null &&
              (a.value.content === 'text/html' || a.value.content === 'application/xhtml+xml')
          )
        ) {
          ns = Namespaces.HTML
        }
      } else if (
        /^m(?:[ions]|text)$/.test(parent.tag) &&
        tag !== 'mglyph' &&
        tag !== 'malignmark'
      ) {
        ns = Namespaces.HTML
      }
    } else if (parent && ns === Namespaces.SVG) {
      if (
        parent.tag === 'foreignObject' ||
        parent.tag === 'desc' ||
        parent.tag === 'title'
      ) {
        ns = Namespaces.HTML
      }
    }
    
    if (ns === Namespaces.HTML) {
      if (tag === 'svg') {
        return Namespaces.SVG
      }
      if (tag === 'math') {
        return Namespages.MATH_ML
      }
    }
    
    return ns
  },
  
  // 获取文本模式
  getTextMode({ tag, ns }) {
    if (ns === Namespaces.HTML) {
      if (tag === 'textarea' || tag === 'title') {
        return TextModes.RCDATA
      }
      if (isRawTextContainer(tag)) {
        return TextModes.RAWTEXT
      }
    }
    return TextModes.DATA
  }
}
```

### 第二步：深入DOM特定转换器

#### 1. DOM节点转换器
```typescript
// 位置: packages/compiler-dom/src/transforms/index.ts

// DOM特定的节点转换器
export const DOMNodeTransforms: NodeTransform[] = [
  transformStyle,
  ...((__COMPAT__ ? [transformTransitionGroup] : []) as NodeTransform[])
]

// DOM特定的指令转换器
export const DOMDirectiveTransforms: Record<string, DirectiveTransform> = {
  cloak: noopDirectiveTransform,     // v-cloak
  html: transformVHtml,              // v-html
  text: transformVText,              // v-text
  model: transformModel,             // v-model
  on: transformOn,                   // v-on
  show: transformShow                // v-show
}
```

#### 2. 样式转换器 - transformStyle
```typescript
// 位置: packages/compiler-dom/src/transforms/transformStyle.ts

export const transformStyle: NodeTransform = (node) => {
  if (node.type === NodeTypes.ELEMENT) {
    node.props.forEach((p, i) => {
      if (p.type === NodeTypes.ATTRIBUTE && p.name === 'style' && p.value) {
        // 转换静态style属性为对象形式
        node.props[i] = {
          type: NodeTypes.DIRECTIVE,
          name: `bind`,
          arg: createSimpleExpression(`style`, true, p.loc),
          exp: parseInlineCSS(p.value.content, p.loc),
          modifiers: [],
          loc: p.loc
        }
      }
    })
  }
}

const parseInlineCSS = (
  cssText: string,
  loc: SourceLocation
): SimpleExpressionNode => {
  const normalized = parseStringStyle(cssText)
  return createSimpleExpression(
    JSON.stringify(normalized),
    false,
    loc,
    ConstantTypes.CAN_STRINGIFY
  )
}

// 解析CSS字符串为对象
function parseStringStyle(cssText: string): NormalizedStyle {
  const ret: NormalizedStyle = {}
  cssText
    .replace(listDelimiterRE, '')
    .split(propertyDelimiterRE)
    .forEach(item => {
      if (item) {
        const tmp = item.split(propertyDelimiterRE)
        if (tmp.length > 1) {
          ret[camelize(tmp[0].trim())] = tmp[1].trim()
        }
      }
    })
  return ret
}
```

### 第三步：内置指令转换详解

#### 1. v-model指令转换
```typescript
// 位置: packages/compiler-dom/src/transforms/vModel.ts

export const transformModel: DirectiveTransform = (dir, node, context) => {
  const baseResult = baseTransform(dir, node, context)
  
  // 基础转换处理了错误情况
  if (!baseResult.props.length || node.tagType === ElementTypes.COMPONENT) {
    return baseResult
  }
  
  if (dir.arg) {
    context.onError(
      createCompilerError(ErrorCodes.X_V_MODEL_ARG_ON_ELEMENT, dir.arg.loc)
    )
  }
  
  function checkDuplicatedValue() {
    const value = findProp(node, 'value')
    if (value) {
      context.onError(
        createCompilerError(ErrorCodes.X_V_MODEL_UNNECESSARY_VALUE, value.loc)
      )
    }
  }
  
  const { tag } = node
  const isCustomElement = context.isCustomElement(tag)
  
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || isCustomElement) {
    let directiveToUse = V_MODEL_TEXT
    let isInvalidType = false
    
    if (tag === 'input' || isCustomElement) {
      const type = findProp(node, 'type')
      if (type) {
        if (type.type === NodeTypes.DIRECTIVE) {
          // 动态类型，运行时处理
          directiveToUse = V_MODEL_DYNAMIC
        } else if (type.value) {
          switch (type.value.content) {
            case 'radio':
              directiveToUse = V_MODEL_RADIO
              break
            case 'checkbox':
              directiveToUse = V_MODEL_CHECKBOX
              break
            case 'file':
              isInvalidType = true
              context.onError(
                createCompilerError(ErrorCodes.X_V_MODEL_ON_FILE_INPUT_ELEMENT, dir.loc)
              )
              break
            default:
              // text类型
              checkDuplicatedValue()
              break
          }
        }
      } else if (hasDynamicKeyVBind(node)) {
        // 动态绑定，可能包含type
        directiveToUse = V_MODEL_DYNAMIC
      } else {
        // 默认为text
        checkDuplicatedValue()
      }
    } else if (tag === 'select') {
      directiveToUse = V_MODEL_SELECT
    } else {
      // textarea
      checkDuplicatedValue()
    }
    
    if (!isInvalidType) {
      baseResult.needRuntime = context.helper(directiveToUse)
    }
  } else {
    context.onError(
      createCompilerError(ErrorCodes.X_V_MODEL_ON_INVALID_ELEMENT, dir.loc)
    )
  }
  
  // 过滤掉空的修饰符
  baseResult.props = baseResult.props.filter(
    p => !(p.key.type === NodeTypes.SIMPLE_EXPRESSION && p.key.content === 'modelModifiers')
  )
  
  return baseResult
}
```

#### 2. v-on指令转换
```typescript
// 位置: packages/compiler-dom/src/transforms/vOn.ts

export const transformOn: DirectiveTransform = (dir, node, context) => {
  return transformOn(dir, node, context, baseResult => {
    const { modifiers } = dir
    if (!modifiers.length) return baseResult
    
    let { key, value: handlerExp } = baseResult.props[0]
    const keyModifiers: string[] = []
    const nonKeyModifiers: string[] = []
    const eventOptionModifiers: string[] = []
    
    for (let i = 0; i < modifiers.length; i++) {
      const modifier = modifiers[i]
      
      if (modifier === 'native' && checkCompatEnabled(DeprecationTypes.COMPILER_V_ON_NATIVE, context)) {
        eventOptionModifiers.push(modifier)
      } else if (isEventOptionModifier(modifier)) {
        // 事件选项修饰符 (.passive, .once, .capture)
        eventOptionModifiers.push(modifier)
      } else {
        // 其他修饰符
        if (isKeyboardEvent(modifier)) {
          keyModifiers.push(modifier)
        } else {
          if (isNonKeyModifier(modifier)) {
            nonKeyModifiers.push(modifier)
          } else {
            keyModifiers.push(modifier)
          }
        }
      }
    }
    
    // 处理事件选项修饰符
    if (eventOptionModifiers.length) {
      const modifierPostfix = eventOptionModifiers.map(capitalize).join('')
      key = isStaticExp(key) 
        ? createSimpleExpression(`${key.content}${modifierPostfix}`, true)
        : createCompoundExpression([`(`, key, `) + "${modifierPostfix}"`])
    }
    
    // 处理按键修饰符
    if (keyModifiers.length && (!isStaticExp(key) || isKeyboardEvent(key.content))) {
      handlerExp = wrapKeyHandler(handlerExp, keyModifiers)
    }
    
    // 处理其他修饰符
    if (nonKeyModifiers.length) {
      handlerExp = wrapHandler(handlerExp, nonKeyModifiers)
    }
    
    return {
      props: [createObjectProperty(key, handlerExp)]
    }
  })
}

// 包装按键处理器
function wrapKeyHandler(
  handlerExp: ExpressionNode,
  keyModifiers: string[]
): CallExpression {
  const keyFilters = keyModifiers.map(key => 
    parseInt(key, 10) 
      ? createSimpleExpression(key, true)
      : createSimpleExpression(`"${key}"`, true)
  )
  
  return createCallExpression(context.helper(WITH_KEYS), [
    handlerExp,
    createArrayExpression(keyFilters)
  ])
}

// 包装修饰符处理器
function wrapHandler(
  handlerExp: ExpressionNode, 
  modifiers: string[]
): CallExpression {
  return createCallExpression(context.helper(WITH_MODIFIERS), [
    handlerExp,
    createArrayExpression(
      modifiers.map(modifier => createSimpleExpression(modifier, true))
    )
  ])
}
```

#### 3. v-show指令转换
```typescript
// 位置: packages/compiler-dom/src/transforms/vShow.ts

export const transformShow: DirectiveTransform = (dir, node, context) => {
  const { exp, loc } = dir
  if (!exp) {
    context.onError(
      createCompilerError(ErrorCodes.X_V_SHOW_NO_EXPRESSION, loc)
    )
  }
  
  return {
    props: [],
    needRuntime: context.helper(V_SHOW)
  }
}
```

### 第四步：HTML实体解码

#### 1. 浏览器环境解码
```typescript
// 位置: packages/compiler-dom/src/decodeHtmlBrowser.ts

// 浏览器环境下的HTML实体解码
let decoder: HTMLDivElement

export function decodeHtmlBrowser(raw: string, asAttr = false): string {
  if (!decoder) {
    decoder = document.createElement('div')
  }
  
  if (asAttr) {
    // 属性值中的实体解码
    decoder.innerHTML = `<div foo="${raw.replace(/"/g, '&quot;')}">`
    return decoder.children[0].getAttribute('foo') || ''
  } else {
    // 文本内容中的实体解码
    decoder.innerHTML = raw
    return decoder.textContent || ''
  }
}
```

#### 2. Node.js环境解码
```typescript
// 位置: packages/compiler-dom/src/decodeHtml.ts

import { makeMap } from '@vue/shared'

// HTML实体映射表
const decodeMap: Record<string, string> = {
  lt: '<',
  gt: '>',
  nbsp: '\u00A0',
  iexcl: '\u00A1',
  cent: '\u00A2',
  // ... 更多实体
}

const decodeRE = /&(gt|lt|amp|apos|quot|#(?:\d+|x[\da-f]+));/gi

export function decodeHtml(raw: string, asAttr = false): string {
  return raw.replace(decodeRE, (_, p1) => {
    if (p1 === 'amp') return '&'
    if (p1 === 'apos' && asAttr) return "'"
    if (p1 === 'quot' && !asAttr) return '"'
    
    if (p1[0] === '#') {
      // 数字实体
      const num = p1[1] === 'x' 
        ? parseInt(p1.slice(2), 16)
        : parseInt(p1.slice(1), 10)
      return String.fromCharCode(num)
    } else {
      // 命名实体
      return decodeMap[p1] || `&${p1};`
    }
  })
}
```

### 第五步：静态字符串化优化

#### 1. 静态节点字符串化
```typescript
// 位置: packages/compiler-dom/src/transforms/stringifyStatic.ts

export function stringifyStatic(
  children: TemplateChildNode[],
  context: TransformContext,
  parent: ParentNode
): void {
  if (context.scopes.vSlot > 0) {
    // 插槽中不进行字符串化
    return
  }
  
  let nc = 0 // 连续静态节点计数
  let ec = 0 // 连续元素节点计数
  
  // 扫描连续的静态节点
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (
      child.type === NodeTypes.ELEMENT &&
      child.tagType === ElementTypes.ELEMENT
    ) {
      const constantType = doNotHoistNode.has(child)
        ? ConstantTypes.NOT_CONSTANT
        : getConstantType(child, context)
      
      if (constantType > ConstantTypes.NOT_CONSTANT) {
        if (constantType >= ConstantTypes.CAN_STRINGIFY) {
          nc++
          ec++
        } else {
          ec = 0
        }
      } else {
        ec = 0
      }
    } else if (
      child.type === NodeTypes.TEXT ||
      child.type === NodeTypes.COMMENT
    ) {
      nc++
    } else {
      nc = 0
      ec = 0
    }
    
    // 当连续静态节点达到阈值时，进行字符串化
    if (ec >= StringifyThresholds.ELEMENT_WITH_BINDING_COUNT) {
      stringifyNode(children, i - ec + 1, i, context, parent)
      nc = 0
      ec = 0
    }
  }
}

function stringifyNode(
  children: TemplateChildNode[],
  start: number,
  end: number,
  context: TransformContext,
  parent: ParentNode
) {
  const evaluated = evaluateConstant(
    children.slice(start, end + 1) as ElementNode[]
  )
  
  const stringified = createCallExpression(context.helper(CREATE_STATIC), [
    JSON.stringify(
      evaluated
        .map(node => {
          return stringifyElement(node as StringifiableNode, context)
        })
        .join('')
    )
  ])
  
  // 替换原始节点
  const hoisted = context.hoist(stringified)
  const placeholderNode: ElementNode = {
    type: NodeTypes.ELEMENT,
    tag: 'div',
    tagType: ElementTypes.ELEMENT,
    children: [],
    ns: Namespaces.HTML,
    loc: locStub,
    codegenNode: createVNodeCall(
      context,
      context.helper(STATIC),
      undefined,
      [hoisted],
      createSimpleExpression(`1 /* HOISTED */`, false),
      undefined,
      undefined,
      true,
      false,
      false,
      locStub
    )
  }
  
  children.splice(start, end - start + 1, placeholderNode)
}
```

## 🔍 关键源码文件详解

### 1. index.ts - DOM编译器主入口
- `compile()` - DOM编译主函数
- `parse()` - DOM解析函数
- `parserOptions` - DOM解析选项配置

### 2. transforms/index.ts - DOM转换器集合
- `DOMNodeTransforms` - DOM节点转换器数组
- `DOMDirectiveTransforms` - DOM指令转换器映射

### 3. transforms/vModel.ts - v-model转换
- 处理不同表单元素的双向绑定
- 支持各种输入类型和修饰符

### 4. transforms/vOn.ts - v-on转换
- 事件处理器的编译时优化
- 修饰符的处理和优化

### 5. transforms/vShow.ts - v-show转换
- v-show指令的运行时标记

### 6. runtimeHelpers.ts - 运行时辅助函数
- DOM相关的运行时辅助函数标识

### 7. parserOptions.ts - 解析选项配置
- HTML标签识别
- 命名空间处理
- 文本模式确定

## 🛠️ 实践练习

### 练习1：观察DOM编译优化
```javascript
import { compile } from '@vue/compiler-dom'

// v-model编译
const modelTemplate = `
  <form>
    <input v-model="text" type="text" />
    <input v-model="checked" type="checkbox" />
    <input v-model="radio" type="radio" value="a" />
    <select v-model="selected">
      <option value="1">Option 1</option>
    </select>
  </form>
`

const modelResult = compile(modelTemplate)
console.log('v-model编译结果:', modelResult.code)

// v-on编译
const eventTemplate = `
  <div>
    <button @click="handleClick">Click</button>
    <input @keyup.enter="handleEnter" />
    <div @click.prevent.stop="handlePrevent">Prevent</div>
  </div>
`

const eventResult = compile(eventTemplate)
console.log('v-on编译结果:', eventResult.code)
```

### 练习2：静态提升效果观察
```javascript
// 静态内容提升
const staticTemplate = `
  <div>
    <header class="header">
      <h1>Static Title</h1>
      <nav>
        <a href="/home">Home</a>
        <a href="/about">About</a>
      </nav>
    </header>
    <main>
      <p>{{ message }}</p>
    </main>
  </div>
`

const staticResult = compile(staticTemplate, { hoistStatic: true })
console.log('静态提升结果:', staticResult.code)
console.log('提升的节点:', staticResult.ast.hoists.length)
```

### 练习3：HTML实体解码
```javascript
// 观察HTML实体的处理
const entityTemplate = `
  <div>
    <p>Less than: &lt;</p>
    <p>Greater than: &gt;</p>
    <p>Ampersand: &amp;</p>
    <p>Non-breaking space: &nbsp;</p>
    <p title="Quote: &quot;Hello&quot;">Attribute entity</p>
  </div>
`

const entityResult = compile(entityTemplate)
console.log('实体解码结果:', entityResult.code)
```

### 练习4：自定义指令转换
```javascript
// 实现一个简单的自定义指令转换器
const customDirectiveTransform = (dir, node, context) => {
  if (dir.name === 'custom') {
    // 自定义指令的转换逻辑
    return {
      props: [
        createObjectProperty(
          createSimpleExpression('onCustom', true),
          dir.exp || createSimpleExpression('() => {}', false)
        )
      ],
      needRuntime: false
    }
  }
}

// 使用自定义转换器
const customTemplate = `<div v-custom="handleCustom">Custom directive</div>`
const customResult = compile(customTemplate, {
  directiveTransforms: {
    custom: customDirectiveTransform
  }
})
```

## 🚨 常见问题与陷阱

### 1. v-model在不同元素上的行为
```javascript
// 理解v-model在不同元素上的编译结果
const inputs = [
  '<input v-model="text" />',                    // 默认text
  '<input v-model="text" type="text" />',       // 显式text
  '<input v-model="checked" type="checkbox" />', // checkbox
  '<input v-model="radio" type="radio" />',     // radio
  '<select v-model="selected"></select>',       // select
  '<textarea v-model="content"></textarea>'     // textarea
]

inputs.forEach((template, i) => {
  const result = compile(template)
  console.log(`Input ${i + 1}:`, result.code)
})
```

### 2. 事件修饰符的编译优化
```javascript
// 不同修饰符的编译结果
const events = [
  '@click="handle"',           // 普通事件
  '@click.stop="handle"',      // stop修饰符
  '@click.prevent="handle"',   // prevent修饰符
  '@click.stop.prevent="handle"', // 多个修饰符
  '@keyup.enter="handle"',     // 按键修饰符
  '@click.once="handle"',      // once修饰符（事件选项）
  '@scroll.passive="handle"'   // passive修饰符（事件选项）
]

events.forEach((event, i) => {
  const template = `<div ${event}></div>`
  const result = compile(template)
  console.log(`Event ${i + 1}:`, result.code)
})
```

### 3. 命名空间处理
```javascript
// SVG和MathML命名空间的处理
const namespacedTemplate = `
  <div>
    <svg width="100" height="100">
      <circle cx="50" cy="50" r="40" />
    </svg>
    <math>
      <mi>x</mi>
      <mo>=</mo>
      <mn>1</mn>
    </math>
  </div>
`

const namespacedResult = compile(namespacedTemplate)
console.log('命名空间处理:', namespacedResult.code)
```

### 4. 静态字符串化的阈值
```javascript
// 理解静态字符串化的触发条件
const createStaticElements = (count) => {
  return Array.from({ length: count }, (_, i) => 
    `<div class="static-${i}">Static content ${i}</div>`
  ).join('')
}

// 测试不同数量的静态元素
[1, 5, 10, 20].forEach(count => {
  const template = `<div>${createStaticElements(count)}</div>`
  const result = compile(template, { hoistStatic: true })
  console.log(`${count} static elements:`, result.ast.hoists.length, 'hoisted')
})
```

## 📝 学习检查清单

- [ ] 理解DOM编译器与核心编译器的关系
- [ ] 掌握DOM特定指令的转换逻辑
- [ ] 理解v-model在不同表单元素上的实现
- [ ] 掌握事件修饰符的编译优化
- [ ] 理解HTML实体解码的实现
- [ ] 掌握静态字符串化优化的原理
- [ ] 理解命名空间的处理机制

## 🔗 相关资源

- [Vue 3 DOM编译器源码](../packages/compiler-dom/src)
- [DOM编译器测试用例](../packages/compiler-dom/__tests__)
- [Vue 3 指令文档](https://vuejs.org/api/built-in-directives.html)

---

*本教程基于 Vue 3.4.21 版本源码编写，建议结合源码阅读*
