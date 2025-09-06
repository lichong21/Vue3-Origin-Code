# Vue 3 运行时DOM(@vue/runtime-dom)详细学习教程

## 📖 模块概述

运行时DOM是Vue 3在浏览器环境下的具体实现，它基于runtime-core提供的通用渲染器接口，实现了DOM操作、事件处理、属性更新等浏览器特有的功能。

### 核心特性
- **DOM操作封装**: 提供跨浏览器的DOM操作接口
- **事件系统**: 高效的事件委托和处理机制
- **属性处理**: 智能的属性和特性更新
- **样式处理**: CSS样式的标准化和优化
- **内置指令**: v-model、v-show等DOM相关指令的实现

## 🎯 学习路径

### 第一步：理解DOM操作封装

#### 1. DOM操作接口 - nodeOps
```typescript
// 位置: packages/runtime-dom/src/nodeOps.ts

export const nodeOps: Omit<RendererOptions<Node, Element>, 'patchProp'> = {
  // 节点创建
  createElement: (tag, isSVG, is, props): Element => {
    const el = isSVG
      ? doc.createElementNS(svgNS, tag)
      : doc.createElement(tag, is ? { is } as any : undefined)

    if (tag === 'select' && props && props.multiple != null) {
      ;(el as HTMLSelectElement).setAttribute('multiple', props.multiple)
    }
    return el
  },

  createText: text => doc.createTextNode(text),
  
  createComment: text => doc.createComment(text),

  // 节点操作
  setText: (node, text) => {
    node.nodeValue = text
  },

  setElementText: (el, text) => {
    el.textContent = text
  },

  // 节点插入和移除
  insert: (child, parent, anchor) => {
    parent.insertBefore(child, anchor || null)
  },

  remove: child => {
    const parent = child.parentNode
    if (parent) {
      parent.removeChild(child)
    }
  },

  // 节点查询
  parentNode: node => node.parentNode as Element | null,
  
  nextSibling: node => node.nextSibling,

  querySelector: selector => doc.querySelector(selector),

  // 作用域ID设置（用于组件样式隔离）
  setScopeId(el, id) {
    el.setAttribute(id, '')
  },

  // 静态内容插入（用于静态提升优化）
  insertStaticContent(content, parent, anchor, isSVG, start, end) {
    const before = anchor ? anchor.previousSibling : parent.lastChild
    if (start && (start === end || start.nextSibling)) {
      // 复用已有的静态内容
      while (true) {
        parent.insertBefore(start.cloneNode(true), anchor)
        if (start === end || !(start = start.nextSibling)) break
      }
    } else {
      // 创建新的静态内容
      templateContainer.innerHTML = isSVG ? `<svg>${content}</svg>` : content
      const template = templateContainer.content
      if (isSVG) {
        const wrapper = template.firstChild!
        while (wrapper.firstChild) {
          template.appendChild(wrapper.firstChild)
        }
        template.removeChild(wrapper)
      }
      parent.insertBefore(template, anchor)
    }
    
    return [
      before ? before.nextSibling! : parent.firstChild!,
      anchor ? anchor.previousSibling! : parent.lastChild!
    ]
  }
}
```

### 第二步：深入属性处理系统

#### 1. 属性更新核心 - patchProp
```typescript
// 位置: packages/runtime-dom/src/patchProp.ts

export const patchProp: DOMRendererOptions['patchProp'] = (
  el,
  key,
  prevValue,
  nextValue,
  isSVG = false,
  prevChildren,
  parentComponent,
  parentSuspense,
  unmountChildren
) => {
  const tag = el.tagName
  
  switch (key) {
    // 类名处理
    case 'class':
      patchClass(el, nextValue, isSVG)
      break
    
    // 样式处理  
    case 'style':
      patchStyle(el, prevValue, nextValue)
      break
    
    // 其他属性
    default:
      if (isOn(key)) {
        // 事件处理
        if (!isModelListener(key)) {
          patchEvent(el, key, prevValue, nextValue, parentComponent)
        }
      } else if (
        key[0] === '.'
          ? ((key = key.slice(1)), true)
          : key[0] === '^'
          ? ((key = key.slice(1)), false)
          : shouldSetAsProp(el, key, nextValue, isSVG)
      ) {
        // 属性设置
        patchDOMProp(el, key, nextValue, prevChildren, parentComponent, parentSuspense, unmountChildren)
      } else {
        // 特性设置
        patchAttr(el, key, nextValue, isSVG, parentComponent)
      }
      break
  }
}
```

#### 2. 类名处理
```typescript
// 位置: packages/runtime-dom/src/modules/class.ts

export function patchClass(el: Element, value: string | null, isSVG: boolean) {
  // 获取过渡类名(如果有)
  const transitionClasses = (el as any)._vtc
  if (transitionClasses) {
    value = (
      value ? [value, ...transitionClasses] : [...transitionClasses]
    ).join(' ')
  }
  
  if (value == null) {
    el.removeAttribute('class')
  } else if (isSVG) {
    el.setAttribute('class', value)
  } else {
    el.className = value
  }
}
```

#### 3. 样式处理
```typescript
// 位置: packages/runtime-dom/src/modules/style.ts

export function patchStyle(el: Element, prev: Style, next: Style) {
  const style = (el as HTMLElement).style
  const isCssString = isString(next)
  
  if (next && !isCssString) {
    // 对象形式的样式
    if (prev && !isString(prev)) {
      // 删除旧样式中新样式没有的属性
      for (const key in prev) {
        if (next[key] == null) {
          setStyle(style, key, '')
        }
      }
    }
    // 设置新样式
    for (const key in next) {
      setStyle(style, key, next[key])
    }
  } else {
    const currentDisplay = style.display
    if (isCssString) {
      if (prev !== next) {
        // 字符串形式的样式
        style.cssText = next as string
      }
    } else if (prev) {
      // 清空样式
      el.removeAttribute('style')
    }
    
    // 保持display属性（用于v-show）
    if ('_vod' in el) {
      style.display = currentDisplay
    }
  }
}

const setStyle = (
  style: CSSStyleDeclaration,
  name: string,
  val: string | string[]
) => {
  if (isArray(val)) {
    // 处理供应商前缀
    val.forEach(v => setStyle(style, name, v))
  } else {
    if (val == null) val = ''
    if (name.startsWith('--')) {
      // CSS自定义属性
      style.setProperty(name, val)
    } else {
      const prefixed = autoPrefix(style, name)
      style[prefixed as any] = val
    }
  }
}
```

### 第三步：事件系统深入

#### 1. 事件处理 - patchEvent
```typescript
// 位置: packages/runtime-dom/src/modules/events.ts

interface Invoker extends Function {
  value: EventValue
  attached: number
  shouldRemove?: boolean
}

export function patchEvent(
  el: Element & { _vei?: Record<string, Invoker | undefined> },
  rawName: string,
  prevValue: EventValue | null,
  nextValue: EventValue | null,
  instance: ComponentInternalInstance | null = null
) {
  // vei = vue event invokers
  const invokers = el._vei || (el._vei = {})
  const existingInvoker = invokers[rawName]
  
  if (nextValue && existingInvoker) {
    // 更新现有的事件处理器
    existingInvoker.value = nextValue
  } else {
    const [name, options] = parseName(rawName)
    
    if (nextValue) {
      // 添加新的事件处理器
      const invoker = (invokers[rawName] = createInvoker(nextValue, instance))
      addEventListener(el, name, invoker, options)
    } else if (existingInvoker) {
      // 移除事件处理器
      removeEventListener(el, name, existingInvoker, options)
      invokers[rawName] = undefined
    }
  }
}

function createInvoker(
  initialValue: EventValue,
  instance: ComponentInternalInstance | null
) {
  const invoker: Invoker = (e: Event & { _vts?: number }) => {
    // 确保事件时间戳晚于附加时间戳
    // 用于处理浏览器中一些边界情况
    if (!e._vts) {
      e._vts = Date.now()
    } else if (e._vts <= invoker.attached) {
      return
    }
    
    // 调用实际的事件处理函数
    callWithAsyncErrorHandling(
      patchStopImmediatePropagation(e, invoker.value),
      instance,
      ErrorCodes.NATIVE_EVENT_HANDLER,
      [e]
    )
  }
  
  invoker.value = initialValue
  invoker.attached = getNow()
  return invoker
}
```

#### 2. 事件修饰符处理
```typescript
// 解析事件名和修饰符
function parseName(name: string): [string, EventListenerOptions | undefined] {
  let options: EventListenerOptions | undefined
  
  if (name.endsWith('Capture')) {
    options = { capture: true }
    name = name.slice(0, -7) // 移除 'Capture'
  } else if (name.endsWith('Once')) {
    options = { once: true }
    name = name.slice(0, -4) // 移除 'Once'
  } else if (name.endsWith('Passive')) {
    options = { passive: true }
    name = name.slice(0, -7) // 移除 'Passive'
  }
  
  return [name.toLowerCase(), options]
}

// 处理阻止冒泡的修饰符
function patchStopImmediatePropagation(
  e: Event,
  value: EventValue
): EventValue {
  if (isArray(value)) {
    const originalStop = e.stopImmediatePropagation
    e.stopImmediatePropagation = () => {
      originalStop.call(e)
      ;(e as any)._stopped = true
    }
    
    return value.map(fn => (e: Event) => !(e as any)._stopped && fn && fn(e))
  } else {
    return value
  }
}
```

### 第四步：内置指令实现

#### 1. v-model指令
```typescript
// 位置: packages/runtime-dom/src/directives/vModel.ts

export const vModelText: ModelDirective<HTMLInputElement | HTMLTextAreaElement> = {
  created(el, { modifiers: { lazy, trim, number } }, vnode) {
    el._assign = getModelAssigner(vnode)
    const castToNumber = number || (vnode.props && vnode.props.type === 'number')
    
    addEventListener(el, lazy ? 'change' : 'input', e => {
      if ((e.target as any).composing) return
      
      let domValue: string | number = el.value
      if (trim) {
        domValue = domValue.trim()
      }
      if (castToNumber) {
        domValue = looseToNumber(domValue)
      }
      el._assign(domValue)
    })
    
    if (trim) {
      addEventListener(el, 'change', () => {
        el.value = el.value.trim()
      })
    }
    
    if (!lazy) {
      addEventListener(el, 'compositionstart', onCompositionStart)
      addEventListener(el, 'compositionend', onCompositionEnd)
      addEventListener(el, 'change', onCompositionEnd)
    }
  },
  
  mounted(el, { value }) {
    el.value = value == null ? '' : value
  },
  
  beforeUpdate(el, { value, modifiers: { lazy, trim, number } }, vnode) {
    el._assign = getModelAssigner(vnode)
    
    if ((el as any).composing) return
    
    if (document.activeElement === el && el.type !== 'range') {
      if (lazy) {
        return
      }
      if (trim && el.value.trim() === value) {
        return
      }
      if ((number || el.type === 'number') && looseToNumber(el.value) === value) {
        return
      }
    }
    
    const newValue = value == null ? '' : value
    if (el.value !== newValue) {
      el.value = newValue
    }
  }
}
```

#### 2. v-show指令
```typescript
// 位置: packages/runtime-dom/src/directives/vShow.ts

interface VShowElement extends HTMLElement {
  _vod: string // 原始display值
}

export const vShow: ObjectDirective<VShowElement> = {
  beforeMount(el, { value }, { transition }) {
    el._vod = el.style.display === 'none' ? '' : el.style.display
    if (transition && value) {
      transition.beforeEnter(el)
    } else {
      setDisplay(el, value)
    }
  },
  
  mounted(el, { value }, { transition }) {
    if (transition && value) {
      transition.enter(el)
    }
  },
  
  updated(el, { value, oldValue }, { transition }) {
    if (!value === !oldValue) return
    
    if (transition) {
      if (value) {
        transition.beforeEnter(el)
        setDisplay(el, true)
        transition.enter(el)
      } else {
        transition.leave(el, () => {
          setDisplay(el, false)
        })
      }
    } else {
      setDisplay(el, value)
    }
  },
  
  beforeUnmount(el, { value }) {
    setDisplay(el, value)
  }
}

function setDisplay(el: VShowElement, value: unknown): void {
  el.style.display = value ? el._vod : 'none'
}
```

### 第五步：过渡动画系统

#### 1. Transition组件
```typescript
// 位置: packages/runtime-dom/src/components/Transition.ts

export const Transition: FunctionalComponent<TransitionProps> = (
  props,
  { slots }
) => h(BaseTransition, resolveTransitionProps(props), slots)

function resolveTransitionProps(rawProps: TransitionProps): BaseTransitionProps {
  const {
    name = 'v',
    type,
    css = true,
    duration,
    enterFromClass = `${name}-enter-from`,
    enterActiveClass = `${name}-enter-active`, 
    enterToClass = `${name}-enter-to`,
    appearFromClass = enterFromClass,
    appearActiveClass = enterActiveClass,
    appearToClass = enterToClass,
    leaveFromClass = `${name}-leave-from`,
    leaveActiveClass = `${name}-leave-active`,
    leaveToClass = `${name}-leave-to`
  } = rawProps
  
  const baseProps: BaseTransitionProps = {}
  
  for (const key in rawProps) {
    if (!(key in DOMTransitionPropsValidators)) {
      ;(baseProps as any)[key] = (rawProps as any)[key]
    }
  }
  
  if (!css) {
    return baseProps
  }
  
  const durations = normalizeDuration(duration)
  const enterDuration = durations && durations[0]
  const leaveDuration = durations && durations[1]
  
  const {
    onBeforeEnter,
    onEnter,
    onEnterCancelled,
    onLeave,
    onLeaveCancelled,
    onBeforeAppear = onBeforeEnter,
    onAppear = onEnter,
    onAppearCancelled = onEnterCancelled
  } = baseProps
  
  const finishEnter = (el: Element, isAppear: boolean, done?: () => void) => {
    removeTransitionClass(el, isAppear ? appearToClass : enterToClass)
    removeTransitionClass(el, isAppear ? appearActiveClass : enterActiveClass)
    done && done()
  }
  
  const finishLeave = (el: Element, done?: () => void) => {
    el._isLeaving = false
    removeTransitionClass(el, leaveFromClass)
    removeTransitionClass(el, leaveToClass)
    removeTransitionClass(el, leaveActiveClass)
    done && done()
  }
  
  const makeEnterHook = (isAppear: boolean) => {
    return (el: Element, done: () => void) => {
      const hook = isAppear ? onAppear : onEnter
      const resolve = () => finishEnter(el, isAppear, done)
      
      callHook(hook, [el, resolve])
      nextFrame(() => {
        removeTransitionClass(el, isAppear ? appearFromClass : enterFromClass)
        addTransitionClass(el, isAppear ? appearToClass : enterToClass)
        
        if (!hasExplicitCallback(hook)) {
          whenTransitionEnds(el, type, enterDuration, resolve)
        }
      })
    }
  }
  
  return extend(baseProps, {
    onBeforeEnter(el) {
      callHook(onBeforeEnter, [el])
      addTransitionClass(el, enterFromClass)
      addTransitionClass(el, enterActiveClass)
    },
    
    onBeforeAppear(el) {
      callHook(onBeforeAppear, [el])
      addTransitionClass(el, appearFromClass)
      addTransitionClass(el, appearActiveClass)
    },
    
    onEnter: makeEnterHook(false),
    onAppear: makeEnterHook(true),
    
    onLeave(el, done) {
      el._isLeaving = true
      const resolve = () => finishLeave(el, done)
      
      addTransitionClass(el, leaveFromClass)
      forceReflow()
      addTransitionClass(el, leaveActiveClass)
      
      nextFrame(() => {
        if (!el._isLeaving) {
          return
        }
        removeTransitionClass(el, leaveFromClass)
        addTransitionClass(el, leaveToClass)
        
        if (!hasExplicitCallback(onLeave)) {
          whenTransitionEnds(el, type, leaveDuration, resolve)
        }
      })
      
      callHook(onLeave, [el, resolve])
    },
    
    onEnterCancelled(el) {
      finishEnter(el, false)
      callHook(onEnterCancelled, [el])
    },
    
    onAppearCancelled(el) {
      finishEnter(el, true)
      callHook(onAppearCancelled, [el])
    },
    
    onLeaveCancelled(el) {
      finishLeave(el)
      callHook(onLeaveCancelled, [el])
    }
  })
}
```

## 🔍 关键源码文件详解

### 1. index.ts - 主入口文件
- 创建DOM渲染器
- 导出createApp函数
- 整合所有DOM相关功能

### 2. nodeOps.ts - DOM操作接口
- 元素创建、插入、删除
- 文本和注释节点操作
- 静态内容优化

### 3. patchProp.ts - 属性更新核心
- 统一的属性更新接口
- 区分属性(property)和特性(attribute)
- 事件、样式、类名的特殊处理

### 4. modules/ - 各类属性处理模块
- `attrs.ts` - HTML属性处理
- `class.ts` - 类名处理
- `events.ts` - 事件处理
- `props.ts` - DOM属性处理
- `style.ts` - 样式处理

### 5. directives/ - 内置指令实现
- `vModel.ts` - v-model双向绑定
- `vShow.ts` - v-show显示隐藏

### 6. components/ - DOM特定组件
- `Transition.ts` - 过渡动画组件
- `TransitionGroup.ts` - 列表过渡组件

## 🛠️ 实践练习

### 练习1：理解事件处理机制
```javascript
// 观察事件处理器的创建和更新
const { createApp, ref } = Vue

const EventDemo = {
  setup() {
    const count = ref(0)
    const eventType = ref('click')
    
    const handleEvent = () => {
      console.log('事件触发:', eventType.value)
      count.value++
    }
    
    const changeEventType = () => {
      eventType.value = eventType.value === 'click' ? 'mouseenter' : 'click'
    }
    
    return {
      count,
      eventType,
      handleEvent,
      changeEventType
    }
  },
  
  template: `
    <div>
      <button @click="changeEventType">
        切换事件类型 (当前: {{ eventType }})
      </button>
      <br><br>
      <button @[eventType]="handleEvent">
        触发事件 ({{ count }})
      </button>
    </div>
  `
}

createApp(EventDemo).mount('#app')
```

### 练习2：自定义v-model指令
```javascript
// 理解v-model的实现原理，创建自定义版本
const vCustomModel = {
  created(el, binding, vnode) {
    console.log('v-custom-model created')
    
    // 保存更新函数
    el._updateValue = binding.value
    
    // 监听input事件
    el.addEventListener('input', (e) => {
      const newValue = e.target.value
      console.log('输入值变化:', newValue)
      
      // 调用更新函数
      if (typeof el._updateValue === 'function') {
        el._updateValue(newValue)
      }
    })
  },
  
  mounted(el, binding) {
    // 设置初始值
    el.value = binding.value || ''
    console.log('v-custom-model mounted, value:', el.value)
  },
  
  updated(el, binding) {
    // 更新值
    if (el.value !== binding.value) {
      el.value = binding.value || ''
      console.log('v-custom-model updated, value:', el.value)
    }
  }
}

const CustomModelDemo = {
  setup() {
    const text = ref('Hello')
    
    return {
      text,
      updateText: (value) => {
        text.value = value
      }
    }
  },
  
  directives: {
    customModel: vCustomModel
  },
  
  template: `
    <div>
      <input v-custom-model="updateText" />
      <p>值: {{ text }}</p>
    </div>
  `
}
```

### 练习3：样式处理实验
```javascript
// 观察不同样式设置方式的处理
const StyleDemo = {
  setup() {
    const styleType = ref('object')
    const color = ref('red')
    const fontSize = ref(16)
    
    const computedStyle = computed(() => {
      if (styleType.value === 'object') {
        return {
          color: color.value,
          fontSize: fontSize.value + 'px',
          fontWeight: 'bold'
        }
      } else {
        return `color: ${color.value}; font-size: ${fontSize.value}px; font-weight: bold;`
      }
    })
    
    return {
      styleType,
      color,
      fontSize,
      computedStyle,
      toggleStyleType() {
        styleType.value = styleType.value === 'object' ? 'string' : 'object'
      }
    }
  },
  
  template: `
    <div>
      <button @click="toggleStyleType">
        切换样式类型 (当前: {{ styleType }})
      </button>
      <br><br>
      
      <div>
        <label>颜色:</label>
        <select v-model="color">
          <option value="red">红色</option>
          <option value="blue">蓝色</option>
          <option value="green">绿色</option>
        </select>
      </div>
      
      <div>
        <label>字体大小:</label>
        <input type="range" v-model="fontSize" min="12" max="32" />
        {{ fontSize }}px
      </div>
      
      <br>
      <p :style="computedStyle">
        这段文字的样式会动态更新 ({{ styleType }}模式)
      </p>
    </div>
  `
}
```

## 🚨 常见问题与陷阱

### 1. 事件处理器内存泄漏
```javascript
// ❌ 错误：没有正确清理事件监听器
onMounted(() => {
  document.addEventListener('scroll', handleScroll)
})

// ✅ 正确：在组件销毁时清理
onMounted(() => {
  document.addEventListener('scroll', handleScroll)
})

onBeforeUnmount(() => {
  document.removeEventListener('scroll', handleScroll)
})
```

### 2. v-model修饰符理解
```javascript
// 理解不同修饰符的作用
export default {
  template: `
    <!-- .lazy: 在change事件触发时更新 -->
    <input v-model.lazy="text1" />
    
    <!-- .number: 自动转换为数字 -->
    <input v-model.number="num" type="text" />
    
    <!-- .trim: 自动过滤首尾空白符 -->
    <input v-model.trim="text2" />
  `
}
```

### 3. CSS过渡类名时机
```javascript
// 理解过渡过程中类名的添加和移除时机
const TransitionDemo = {
  setup() {
    const show = ref(true)
    
    // 监听过渡事件
    const onBeforeEnter = (el) => {
      console.log('beforeEnter: 添加enter-from和enter-active类')
    }
    
    const onEnter = (el, done) => {
      console.log('enter: 移除enter-from，添加enter-to类')
      // 过渡完成后调用done()
    }
    
    return { show, onBeforeEnter, onEnter }
  },
  
  template: `
    <button @click="show = !show">Toggle</button>
    <Transition 
      name="fade"
      @before-enter="onBeforeEnter"
      @enter="onEnter"
    >
      <div v-if="show">Hello</div>
    </Transition>
  `
}
```

## 📝 学习检查清单

- [ ] 理解DOM操作的封装和抽象
- [ ] 掌握属性(property)和特性(attribute)的区别
- [ ] 理解事件系统的委托和优化机制
- [ ] 掌握v-model指令的双向绑定原理
- [ ] 理解样式处理的标准化过程
- [ ] 掌握过渡动画的实现机制
- [ ] 理解浏览器兼容性处理

## 🔗 相关资源

- [Vue 3 DOM相关API](https://vuejs.org/api/application.html#mount)
- [运行时DOM测试用例](../packages/runtime-dom/__tests__)
- [内置指令文档](https://vuejs.org/api/built-in-directives.html)

---

*本教程基于 Vue 3.4.21 版本源码编写，建议结合源码阅读*
