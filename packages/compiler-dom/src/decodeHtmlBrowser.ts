/* eslint-disable no-restricted-globals */

/**
 * 浏览器环境下的 HTML 实体解码器
 * 使用 DOM API 来解码 HTML 实体，仅在浏览器环境中可用
 */

let decoder: HTMLDivElement

/**
 * 在浏览器中解码 HTML 实体
 * 利用浏览器的原生解析能力来处理 HTML 实体
 * @param raw - 包含 HTML 实体的原始字符串
 * @param asAttr - 是否作为属性值进行解码
 * @returns 解码后的字符串
 */
export function decodeHtmlBrowser(raw: string, asAttr = false): string {
  // 懒加载创建解码器 div 元素
  if (!decoder) {
    decoder = document.createElement('div')
  }
  
  if (asAttr) {
    // 作为属性值解码：将字符串放入属性中，然后读取属性值
    decoder.innerHTML = `<div foo="${raw.replace(/"/g, '&quot;')}">`
    return decoder.children[0].getAttribute('foo')!
  } else {
    // 作为文本内容解码：将字符串放入 innerHTML，然后读取 textContent
    decoder.innerHTML = raw
    return decoder.textContent!
  }
}
