/**
 * Vue.js 完整构建版本入口文件
 * 此入口是"完整构建"版本，包含运行时和编译器，支持模板选项的即时编译
 */
import { initDev } from './dev'
import {
  type CompilerError,
  type CompilerOptions,
  compile,
} from '@vue/compiler-dom'
import {
  type RenderFunction,
  registerRuntimeCompiler,
  warn,
} from '@vue/runtime-dom'
import * as runtimeDom from '@vue/runtime-dom'
import {
  EMPTY_OBJ,
  NOOP,
  extend,
  generateCodeFrame,
  isString,
} from '@vue/shared'
import type { InternalRenderFunction } from 'packages/runtime-core/src/component'

// 开发环境下初始化开发工具
if (__DEV__) {
  initDev()
}

// 编译缓存：使用 WeakMap 存储不同编译选项对应的渲染函数缓存
// 避免重复编译相同的模板，提高性能
const compileCache = new WeakMap<
  CompilerOptions,
  Record<string, RenderFunction>
>()

/**
 * 获取指定编译选项对应的缓存对象
 * @param options 编译选项
 * @returns 缓存对象，用于存储模板字符串到渲染函数的映射
 */
function getCache(options?: CompilerOptions) {
  let c = compileCache.get(options ?? EMPTY_OBJ)
  if (!c) {
    // 创建一个干净的对象作为缓存容器
    c = Object.create(null) as Record<string, RenderFunction>
    compileCache.set(options ?? EMPTY_OBJ, c)
  }
  return c
}

/**
 * 将模板编译为渲染函数
 * @param template 模板字符串或 HTML 元素
 * @param options 编译选项
 * @returns 编译后的渲染函数
 */
function compileToFunction(
  template: string | HTMLElement,
  options?: CompilerOptions,
): RenderFunction {
  // 如果 template 不是字符串，尝试从 DOM 元素中获取 innerHTML
  if (!isString(template)) {
    if (template.nodeType) {
      template = template.innerHTML
    } else {
      __DEV__ && warn(`invalid template option: `, template)
      return NOOP
    }
  }

  const key = template
  const cache = getCache(options)
  const cached = cache[key]
  // 如果缓存中已存在编译结果，直接返回
  if (cached) {
    return cached
  }

  // 如果模板以 # 开头，视为选择器，从 DOM 中获取模板内容
  if (template[0] === '#') {
    const el = document.querySelector(template)
    if (__DEV__ && !el) {
      warn(`Template element not found or is empty: ${template}`)
    }
    // __UNSAFE__ 不安全操作
    // 原因：DOM 内模板可能包含 JS 表达式的执行
    // 用户必须确保 DOM 内模板是可信的。如果由服务器渲染，模板不应包含任何用户数据
    template = el ? el.innerHTML : ``
  }

  // 合并编译选项，设置默认值
  const opts = extend(
    {
      hoistStatic: true, // 启用静态提升优化
      onError: __DEV__ ? onError : undefined, // 错误处理回调
      onWarn: __DEV__ ? e => onError(e, true) : NOOP, // 警告处理回调
    } as CompilerOptions,
    options,
  )

  // 如果没有提供自定义元素检测函数，且支持 customElements API，则自动设置
  if (!opts.isCustomElement && typeof customElements !== 'undefined') {
    opts.isCustomElement = tag => !!customElements.get(tag)
  }

  // 编译模板为 JavaScript 代码
  const { code } = compile(template, opts)

  /**
   * 编译错误处理函数
   * @param err 编译错误对象
   * @param asWarning 是否作为警告处理（而非错误）
   */
  function onError(err: CompilerError, asWarning = false) {
    const message = asWarning
      ? err.message
      : `Template compilation error: ${err.message}`
    // 生成错误位置的代码片段，帮助定位问题
    const codeFrame =
      err.loc &&
      generateCodeFrame(
        template as string,
        err.loc.start.offset,
        err.loc.end.offset,
      )
    warn(codeFrame ? `${message}\n${codeFrame}` : message)
  }

  // 通配符导入会产生一个包含所有导出的巨大对象，
  // 这些键无法被压缩，在体积上可能相当沉重。
  // 在全局构建中，我们知道 `Vue` 在全局可用，所以可以避免通配符对象。
  const render = (
    __GLOBAL__ ? new Function(code)() : new Function('Vue', code)(runtimeDom)
  ) as RenderFunction

  // 标记该函数为运行时编译的函数
  ;(render as InternalRenderFunction)._rc = true

  // 将编译结果缓存并返回
  return (cache[key] = render)
}

// 注册运行时编译器，使 Vue 能够在运行时编译模板
registerRuntimeCompiler(compileToFunction)

// 导出编译函数，别名为 compile
export { compileToFunction as compile }
// 重新导出运行时 DOM 相关的所有内容
export * from '@vue/runtime-dom'
