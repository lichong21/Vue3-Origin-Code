import { registerRuntimeHelpers } from '@vue/compiler-core'

/**
 * DOM 运行时辅助符号定义
 * 这些符号在编译时用于标识需要在运行时导入的辅助函数
 */

// v-model 指令相关的运行时辅助符号
export const V_MODEL_RADIO = Symbol(__DEV__ ? `vModelRadio` : ``)        // 单选框 v-model 辅助
export const V_MODEL_CHECKBOX = Symbol(__DEV__ ? `vModelCheckbox` : ``)  // 复选框 v-model 辅助
export const V_MODEL_TEXT = Symbol(__DEV__ ? `vModelText` : ``)          // 文本输入 v-model 辅助
export const V_MODEL_SELECT = Symbol(__DEV__ ? `vModelSelect` : ``)      // 选择框 v-model 辅助
export const V_MODEL_DYNAMIC = Symbol(__DEV__ ? `vModelDynamic` : ``)    // 动态组件 v-model 辅助

// v-on 指令修饰符相关的运行时辅助符号
export const V_ON_WITH_MODIFIERS = Symbol(__DEV__ ? `vOnModifiersGuard` : ``) // 事件修饰符辅助
export const V_ON_WITH_KEYS = Symbol(__DEV__ ? `vOnKeysGuard` : ``)           // 按键修饰符辅助

// v-show 指令运行时辅助符号
export const V_SHOW = Symbol(__DEV__ ? `vShow` : ``)

// 内置组件运行时辅助符号
export const TRANSITION = Symbol(__DEV__ ? `Transition` : ``)           // Transition 组件
export const TRANSITION_GROUP = Symbol(__DEV__ ? `TransitionGroup` : ``) // TransitionGroup 组件

/**
 * 注册运行时辅助符号到字符串名称的映射
 * 编译器会根据这些映射生成相应的导入语句
 */
registerRuntimeHelpers({
  [V_MODEL_RADIO]: `vModelRadio`,          // 单选框 v-model 辅助函数
  [V_MODEL_CHECKBOX]: `vModelCheckbox`,    // 复选框 v-model 辅助函数
  [V_MODEL_TEXT]: `vModelText`,            // 文本输入 v-model 辅助函数
  [V_MODEL_SELECT]: `vModelSelect`,        // 选择框 v-model 辅助函数
  [V_MODEL_DYNAMIC]: `vModelDynamic`,      // 动态组件 v-model 辅助函数
  [V_ON_WITH_MODIFIERS]: `withModifiers`,  // 事件修饰符辅助函数
  [V_ON_WITH_KEYS]: `withKeys`,            // 按键修饰符辅助函数
  [V_SHOW]: `vShow`,                       // v-show 指令辅助函数
  [TRANSITION]: `Transition`,              // Transition 组件
  [TRANSITION_GROUP]: `TransitionGroup`,   // TransitionGroup 组件
})
