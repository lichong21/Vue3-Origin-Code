/**
 * Vue.js 开发模式初始化模块
 * 包含开发环境特有的功能，如开发提示和调试工具初始化
 */
import { initCustomFormatter } from '@vue/runtime-dom'

/**
 * 初始化开发环境
 * 在开发模式下执行必要的初始化工作，包括显示开发提示和启用调试工具
 */
export function initDev() {
  // 仅在浏览器环境下执行
  if (__BROWSER__) {
    /* istanbul ignore if */
    // 如果不是 ESM bundler 构建版本，显示开发提示信息
    if (!__ESM_BUNDLER__) {
      console.info(
        `You are running a development build of Vue.\n` +
          `Make sure to use the production build (*.prod.js) when deploying for production.`,
      )
    }

    // 初始化自定义格式化器，用于在浏览器开发工具中更好地显示 Vue 数据
    initCustomFormatter()
  }
}
