/**
 * Vue.js 主入口文件
 * 根据当前环境（生产环境或开发环境）动态加载对应的构建版本
 */
'use strict'

// 根据环境变量 NODE_ENV 判断当前运行环境
if (process.env.NODE_ENV === 'production') {
  // 生产环境：导出经过压缩优化的生产版本
  // 该版本移除了开发时的警告信息和调试代码，体积更小，性能更好
  module.exports = require('./dist/vue.cjs.prod.js')
} else {
  // 开发环境：导出包含完整功能的开发版本
  // 该版本包含详细的错误提示、警告信息和调试工具，便于开发调试
  module.exports = require('./dist/vue.cjs.js')
}
