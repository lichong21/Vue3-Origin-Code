/**
 * Vue.js 运行时构建版本入口文件
 * 此入口仅导出运行时功能，不包含编译器，构建为 `dist/vue.esm-bundler.js`
 * 默认用于打包工具（如 webpack、vite 等）
 */
import { initDev } from './dev'
import { warn } from '@vue/runtime-dom'

// 开发环境下初始化开发工具
if (__DEV__) {
  initDev()
}

// 重新导出运行时 DOM 相关的所有内容
export * from '@vue/runtime-dom'

/**
 * 编译函数的占位符实现
 * 在运行时构建中，编译功能不可用，调用时会发出警告
 * @returns 空函数，不执行任何操作
 */
export const compile = () => {
  if (__DEV__) {
    warn(
      `Runtime compilation is not supported in this build of Vue.` +
        (__ESM_BUNDLER__
          ? ` Configure your bundler to alias "vue" to "vue/dist/vue.esm-bundler.js".`
          : __ESM_BROWSER__
            ? ` Use "vue.esm-browser.js" instead.`
            : __GLOBAL__
              ? ` Use "vue.global.js" instead.`
              : ``) /* should not happen */,
    )
  }
}
