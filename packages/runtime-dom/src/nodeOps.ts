import type { RendererOptions } from '@vue/runtime-core'

// SVG命名空间URI，用于创建SVG元素
export const svgNS = 'http://www.w3.org/2000/svg'
// MathML命名空间URI，用于创建MathML元素
export const mathmlNS = 'http://www.w3.org/1998/Math/MathML'

// 安全地获取document对象，支持服务端环境
const doc = (typeof document !== 'undefined' ? document : null) as Document

// 用于静态内容插入的模板容器
const templateContainer = doc && /*#__PURE__*/ doc.createElement('template')

/**
 * DOM节点操作集合，实现了Vue渲染器所需的所有DOM操作
 * 这些操作被核心渲染器用来在DOM中创建、修改和移除节点
 */
export const nodeOps: Omit<RendererOptions<Node, Element>, 'patchProp'> = {
  /**
   * 将子节点插入到父节点中的指定位置
   * @param child 要插入的子节点
   * @param parent 父节点
   * @param anchor 锤点节点，在其之前插入子节点；如为null则插入到末尾
   */
  insert: (child, parent, anchor) => {
    parent.insertBefore(child, anchor || null)
  },

  /**
   * 从父节点中移除子节点
   * @param child 要移除的节点
   */
  remove: child => {
    const parent = child.parentNode
    if (parent) {
      parent.removeChild(child)
    }
  },

  /**
   * 创建新的DOM元素
   * @param tag 标签名
   * @param namespace 命名空间（svg、mathml或undefined）
   * @param is 自定义元素的is属性
   * @param props 元素属性（仅用于select元素的multiple属性特殊处理）
   * @returns 创建的DOM元素
   */
  createElement: (tag, namespace, is, props): Element => {
    // 根据命名空间创建不同类型的元素
    const el =
      namespace === 'svg'
        ? doc.createElementNS(svgNS, tag)      // SVG元素
        : namespace === 'mathml'
          ? doc.createElementNS(mathmlNS, tag) // MathML元素
          : doc.createElement(tag, is ? { is } : undefined)  // HTML元素

    // select元素的multiple属性特殊处理
    if (tag === 'select' && props && props.multiple != null) {
      ;(el as HTMLSelectElement).setAttribute('multiple', props.multiple)
    }

    return el
  },

  /**
   * 创建文本节点
   * @param text 文本内容
   * @returns 文本节点
   */
  createText: text => doc.createTextNode(text),

  /**
   * 创建注释节点
   * @param text 注释内容
   * @returns 注释节点
   */
  createComment: text => doc.createComment(text),

  /**
   * 设置文本节点的内容
   * @param node 文本节点
   * @param text 新的文本内容
   */
  setText: (node, text) => {
    node.nodeValue = text
  },

  /**
   * 设置元素的文本内容（替换所有子节点）
   * @param el 元素
   * @param text 新的文本内容
   */
  setElementText: (el, text) => {
    el.textContent = text
  },

  /**
   * 获取节点的父节点
   * @param node 节点
   * @returns 父节点或null
   */
  parentNode: node => node.parentNode as Element | null,

  /**
   * 获取节点的下一个兄弟节点
   * @param node 节点
   * @returns 下一个兄弟节点或null
   */
  nextSibling: node => node.nextSibling,

  /**
   * 根据选择器查找元素
   * @param selector CSS选择器
   * @returns 找到的元素或null
   */
  querySelector: selector => doc.querySelector(selector),

  /**
   * 为元素设置作用域ID（用于CSS作用域）
   * @param el 元素
   * @param id 作用域ID
   */
  setScopeId(el, id) {
    el.setAttribute(id, '')
  },

  // __UNSAFE__
  // 原因：使用innerHTML。
  // 这里的静态内容只能来自编译后的模板。
  // 只要用户只使用可信的模板，这就是安全的。
  /**
   * 插入静态内容（经过编译优化的HTML字符串）
   * @param content HTML内容字符串
   * @param parent 父元素
   * @param anchor 锤点元素
   * @param namespace 命名空间
   * @param start 缓存的起始节点（用于缓存优化）
   * @param end 缓存的结束节点（用于缓存优化）
   * @returns [第一个插入的节点, 最后一个插入的节点]
   */
  insertStaticContent(content, parent, anchor, namespace, start, end) {
    // 插入位置：<parent> before | first ... last | anchor </parent>
    const before = anchor ? anchor.previousSibling : parent.lastChild
    // #5308 只有在以下情况下才能使用缓存路径：
    // - 有一个单一根节点
    // - nextSibling信息仍然可用
    if (start && (start === end || start.nextSibling)) {
      // 使用缓存的节点
      while (true) {
        parent.insertBefore(start!.cloneNode(true), anchor)
        if (start === end || !(start = start!.nextSibling)) break
      }
    } else {
      // 全新插入
      templateContainer.innerHTML =
        namespace === 'svg'
          ? `<svg>${content}</svg>`
          : namespace === 'mathml'
            ? `<math>${content}</math>`
            : content

      const template = templateContainer.content
      // 对于SVG和MathML，需要移除外层包装元素
      if (namespace === 'svg' || namespace === 'mathml') {
        const wrapper = template.firstChild!
        while (wrapper.firstChild) {
          template.appendChild(wrapper.firstChild)
        }
        template.removeChild(wrapper)
      }
      parent.insertBefore(template, anchor)
    }
    return [
      // 第一个插入的节点
      before ? before.nextSibling! : parent.firstChild!,
      // 最后一个插入的节点
      anchor ? anchor.previousSibling! : parent.lastChild!,
    ]
  },
}
