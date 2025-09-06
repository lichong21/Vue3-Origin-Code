/**
 * 运行时助手符号定义
 * 
 * 这个文件定义了编译器在生成渲染函数代码时需要用到的所有运行时助手函数的符号。
 * 这些符号在编译阶段用于标识需要从运行时导入的函数，在开发模式下包含可读名称以便调试。
 */

// Vue 内置组件
export const FRAGMENT = Symbol(__DEV__ ? `Fragment` : ``)                       // Fragment 组件，用于包裹多个根节点
export const TELEPORT = Symbol(__DEV__ ? `Teleport` : ``)                       // Teleport 组件，用于将内容传送到 DOM 的其他位置
export const SUSPENSE = Symbol(__DEV__ ? `Suspense` : ``)                       // Suspense 组件，用于处理异步组件加载
export const KEEP_ALIVE = Symbol(__DEV__ ? `KeepAlive` : ``)                    // KeepAlive 组件，用于缓存组件实例
export const BASE_TRANSITION = Symbol(__DEV__ ? `BaseTransition` : ``)          // 基础过渡组件

// 虚拟节点创建函数
export const OPEN_BLOCK = Symbol(__DEV__ ? `openBlock` : ``)                    // 开启动态节点收集
export const CREATE_BLOCK = Symbol(__DEV__ ? `createBlock` : ``)                // 创建动态节点块
export const CREATE_ELEMENT_BLOCK = Symbol(__DEV__ ? `createElementBlock` : ``) // 创建元素动态节点块
export const CREATE_VNODE = Symbol(__DEV__ ? `createVNode` : ``)                // 创建虚拟节点
export const CREATE_ELEMENT_VNODE = Symbol(__DEV__ ? `createElementVNode` : ``) // 创建元素虚拟节点
export const CREATE_COMMENT = Symbol(__DEV__ ? `createCommentVNode` : ``)       // 创建注释节点
export const CREATE_TEXT = Symbol(__DEV__ ? `createTextVNode` : ``)             // 创建文本节点
export const CREATE_STATIC = Symbol(__DEV__ ? `createStaticVNode` : ``)         // 创建静态节点

// 组件和指令解析函数
export const RESOLVE_COMPONENT = Symbol(__DEV__ ? `resolveComponent` : ``)      // 解析组件
export const RESOLVE_DYNAMIC_COMPONENT = Symbol(                                // 解析动态组件
  __DEV__ ? `resolveDynamicComponent` : ``,
)
export const RESOLVE_DIRECTIVE = Symbol(__DEV__ ? `resolveDirective` : ``)      // 解析指令
export const RESOLVE_FILTER = Symbol(__DEV__ ? `resolveFilter` : ``)            // 解析过滤器（Vue 2 兼容）

// 指令处理函数
export const WITH_DIRECTIVES = Symbol(__DEV__ ? `withDirectives` : ``)          // 应用指令到虚拟节点

// 渲染相关函数
export const RENDER_LIST = Symbol(__DEV__ ? `renderList` : ``)                  // 渲染列表（v-for）
export const RENDER_SLOT = Symbol(__DEV__ ? `renderSlot` : ``)                  // 渲染插槽
export const CREATE_SLOTS = Symbol(__DEV__ ? `createSlots` : ``)                // 创建插槽对象

// 数据转换和格式化函数
export const TO_DISPLAY_STRING = Symbol(__DEV__ ? `toDisplayString` : ``)       // 转换为显示字符串
export const MERGE_PROPS = Symbol(__DEV__ ? `mergeProps` : ``)                  // 合并 props
export const NORMALIZE_CLASS = Symbol(__DEV__ ? `normalizeClass` : ``)          // 标准化 class
export const NORMALIZE_STYLE = Symbol(__DEV__ ? `normalizeStyle` : ``)          // 标准化 style
export const NORMALIZE_PROPS = Symbol(__DEV__ ? `normalizeProps` : ``)          // 标准化 props
export const GUARD_REACTIVE_PROPS = Symbol(__DEV__ ? `guardReactiveProps` : ``) // 保护响应式 props

// 事件处理相关函数
export const TO_HANDLERS = Symbol(__DEV__ ? `toHandlers` : ``)                  // 转换为事件处理器对象

// 字符串处理函数
export const CAMELIZE = Symbol(__DEV__ ? `camelize` : ``)                       // 转驼峰命名
export const CAPITALIZE = Symbol(__DEV__ ? `capitalize` : ``)                   // 首字母大写
export const TO_HANDLER_KEY = Symbol(__DEV__ ? `toHandlerKey` : ``)             // 转换为事件处理器键名

// 作用域和追踪相关函数
export const SET_BLOCK_TRACKING = Symbol(__DEV__ ? `setBlockTracking` : ``)     // 设置块追踪
export const PUSH_SCOPE_ID = Symbol(__DEV__ ? `pushScopeId` : ``)               // 推入作用域 ID
export const POP_SCOPE_ID = Symbol(__DEV__ ? `popScopeId` : ``)                 // 弹出作用域 ID
export const WITH_CTX = Symbol(__DEV__ ? `withCtx` : ``)                        // 提供上下文

// 响应式相关函数
export const UNREF = Symbol(__DEV__ ? `unref` : ``)                             // 解包 ref
export const IS_REF = Symbol(__DEV__ ? `isRef` : ``)                            // 判断是否为 ref

// 记忆化相关函数
export const WITH_MEMO = Symbol(__DEV__ ? `withMemo` : ``)                      // 应用记忆化
export const IS_MEMO_SAME = Symbol(__DEV__ ? `isMemoSame` : ``)                 // 判断记忆化是否相同

/**
 * 运行时助手名称映射表
 * 
 * 将助手符号映射为实际的函数名称，用于在生成的代码中从 'vue' 模块导入。
 * 确保这些名称与运行时中正确导出的函数名称一致！
 */
export const helperNameMap: Record<symbol, string> = {
  [FRAGMENT]: `Fragment`,
  [TELEPORT]: `Teleport`,
  [SUSPENSE]: `Suspense`,
  [KEEP_ALIVE]: `KeepAlive`,
  [BASE_TRANSITION]: `BaseTransition`,
  [OPEN_BLOCK]: `openBlock`,
  [CREATE_BLOCK]: `createBlock`,
  [CREATE_ELEMENT_BLOCK]: `createElementBlock`,
  [CREATE_VNODE]: `createVNode`,
  [CREATE_ELEMENT_VNODE]: `createElementVNode`,
  [CREATE_COMMENT]: `createCommentVNode`,
  [CREATE_TEXT]: `createTextVNode`,
  [CREATE_STATIC]: `createStaticVNode`,
  [RESOLVE_COMPONENT]: `resolveComponent`,
  [RESOLVE_DYNAMIC_COMPONENT]: `resolveDynamicComponent`,
  [RESOLVE_DIRECTIVE]: `resolveDirective`,
  [RESOLVE_FILTER]: `resolveFilter`,
  [WITH_DIRECTIVES]: `withDirectives`,
  [RENDER_LIST]: `renderList`,
  [RENDER_SLOT]: `renderSlot`,
  [CREATE_SLOTS]: `createSlots`,
  [TO_DISPLAY_STRING]: `toDisplayString`,
  [MERGE_PROPS]: `mergeProps`,
  [NORMALIZE_CLASS]: `normalizeClass`,
  [NORMALIZE_STYLE]: `normalizeStyle`,
  [NORMALIZE_PROPS]: `normalizeProps`,
  [GUARD_REACTIVE_PROPS]: `guardReactiveProps`,
  [TO_HANDLERS]: `toHandlers`,
  [CAMELIZE]: `camelize`,
  [CAPITALIZE]: `capitalize`,
  [TO_HANDLER_KEY]: `toHandlerKey`,
  [SET_BLOCK_TRACKING]: `setBlockTracking`,
  [PUSH_SCOPE_ID]: `pushScopeId`,
  [POP_SCOPE_ID]: `popScopeId`,
  [WITH_CTX]: `withCtx`,
  [UNREF]: `unref`,
  [IS_REF]: `isRef`,
  [WITH_MEMO]: `withMemo`,
  [IS_MEMO_SAME]: `isMemoSame`,
}

/**
 * 注册运行时助手函数
 * 
 * 允许更高层的编译器（如 @vue/compiler-dom）注册额外的运行时助手函数。
 * 这些助手函数将被添加到 helperNameMap 中，以便在代码生成时使用。
 * 
 * @param helpers 助手符号到名称的映射对象
 */
export function registerRuntimeHelpers(helpers: Record<symbol, string>) {
  Object.getOwnPropertySymbols(helpers).forEach(s => {
    helperNameMap[s] = helpers[s]
  })
}
