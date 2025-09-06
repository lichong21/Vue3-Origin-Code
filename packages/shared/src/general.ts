import { makeMap } from './makeMap'

/**
 * 空对象常量
 * 在开发环境下会被冻结，防止意外修改
 */
export const EMPTY_OBJ: { readonly [key: string]: any } = __DEV__
  ? Object.freeze({})
  : {}

/**
 * 空数组常量
 * 在开发环境下会被冻结，防止意外修改
 */
export const EMPTY_ARR = __DEV__ ? Object.freeze([]) : []

/**
 * 空操作函数，什么都不做
 */
export const NOOP = () => {}

/**
 * 总是返回 false 的函数
 */
export const NO = () => false

/**
 * 检查字符串是否是事件处理器属性名
 * 判断是否以 "on" 开头且第三个字符是大写字母
 * @param key 要检查的字符串
 * @returns 是否是事件处理器属性名
 */
export const isOn = (key: string) =>
  key.charCodeAt(0) === 111 /* o */ &&
  key.charCodeAt(1) === 110 /* n */ &&
  // uppercase letter
  (key.charCodeAt(2) > 122 || key.charCodeAt(2) < 97)

/**
 * 检查是否是 v-model 的更新监听器
 * 判断是否以 "onUpdate:" 开头
 * @param key 要检查的字符串
 * @returns 是否是 v-model 更新监听器
 */
export const isModelListener = (key: string) => key.startsWith('onUpdate:')

/**
 * Object.assign 的别名
 * 用于对象属性的浅拷贝和合并
 */
export const extend = Object.assign

/**
 * 从数组中移除指定元素
 * 如果元素存在则将其从数组中删除
 * @param arr 目标数组
 * @param el 要移除的元素
 */
export const remove = <T>(arr: T[], el: T) => {
  const i = arr.indexOf(el)
  if (i > -1) {
    arr.splice(i, 1)
  }
}

const hasOwnProperty = Object.prototype.hasOwnProperty
/**
 * 检查对象是否拥有指定的自有属性（非继承属性）
 * @param val 要检查的对象
 * @param key 属性名
 * @returns 是否拥有该属性
 */
export const hasOwn = (
  val: object,
  key: string | symbol,
): key is keyof typeof val => hasOwnProperty.call(val, key)

/**
 * 检查值是否为数组
 */
export const isArray = Array.isArray

/**
 * 检查值是否为 Map 对象
 * @param val 要检查的值
 * @returns 是否为 Map 对象
 */
export const isMap = (val: unknown): val is Map<any, any> =>
  toTypeString(val) === '[object Map]'

/**
 * 检查值是否为 Set 对象
 * @param val 要检查的值
 * @returns 是否为 Set 对象
 */
export const isSet = (val: unknown): val is Set<any> =>
  toTypeString(val) === '[object Set]'

/**
 * 检查值是否为 Date 对象
 * @param val 要检查的值
 * @returns 是否为 Date 对象
 */
export const isDate = (val: unknown): val is Date =>
  toTypeString(val) === '[object Date]'

/**
 * 检查值是否为正则表达式
 * @param val 要检查的值
 * @returns 是否为正则表达式
 */
export const isRegExp = (val: unknown): val is RegExp =>
  toTypeString(val) === '[object RegExp]'

/**
 * 检查值是否为函数
 * @param val 要检查的值
 * @returns 是否为函数
 */
export const isFunction = (val: unknown): val is Function =>
  typeof val === 'function'

/**
 * 检查值是否为字符串
 * @param val 要检查的值
 * @returns 是否为字符串
 */
export const isString = (val: unknown): val is string => typeof val === 'string'

/**
 * 检查值是否为 Symbol
 * @param val 要检查的值
 * @returns 是否为 Symbol
 */
export const isSymbol = (val: unknown): val is symbol => typeof val === 'symbol'

/**
 * 检查值是否为对象（不包括 null）
 * @param val 要检查的值
 * @returns 是否为对象
 */
export const isObject = (val: unknown): val is Record<any, any> =>
  val !== null && typeof val === 'object'

/**
 * 检查值是否为 Promise 对象
 * 通过检查是否有 then 和 catch 方法来判断
 * @param val 要检查的值
 * @returns 是否为 Promise 对象
 */
export const isPromise = <T = any>(val: unknown): val is Promise<T> => {
  return (
    (isObject(val) || isFunction(val)) &&
    isFunction((val as any).then) &&
    isFunction((val as any).catch)
  )
}

/**
 * Object.prototype.toString 的引用
 */
export const objectToString = Object.prototype.toString

/**
 * 获取值的类型字符串表示
 * 返回如 "[object Object]"、"[object Array]" 等格式的字符串
 * @param value 要检查的值
 * @returns 类型字符串
 */
export const toTypeString = (value: unknown): string =>
  objectToString.call(value)

/**
 * 获取值的原始类型名称
 * 从 "[object RawType]" 格式的字符串中提取出 "RawType"
 * @param value 要检查的值
 * @returns 类型名称
 */
export const toRawType = (value: unknown): string => {
  // extract "RawType" from strings like "[object RawType]"
  return toTypeString(value).slice(8, -1)
}

/**
 * 检查值是否为纯对象（由 Object 构造函数创建的对象）
 * @param val 要检查的值
 * @returns 是否为纯对象
 */
export const isPlainObject = (val: unknown): val is object =>
  toTypeString(val) === '[object Object]'

/**
 * 检查键是否为整数字符串
 * 用于数组索引的有效性检查
 * @param key 要检查的键
 * @returns 是否为整数键
 */
export const isIntegerKey = (key: unknown) =>
  isString(key) &&
  key !== 'NaN' &&
  key[0] !== '-' &&
  '' + parseInt(key, 10) === key

/**
 * 检查属性名是否为 Vue 保留属性
 * 包括 key、ref 和各种生命周期钩子
 */
export const isReservedProp = /*#__PURE__*/ makeMap(
  // the leading comma is intentional so empty string "" is also included
  ',key,ref,ref_for,ref_key,' +
    'onVnodeBeforeMount,onVnodeMounted,' +
    'onVnodeBeforeUpdate,onVnodeUpdated,' +
    'onVnodeBeforeUnmount,onVnodeUnmounted',
)

/**
 * 检查是否为 Vue 内置指令
 * 包括 v-bind、v-if、v-for、v-model 等
 */
export const isBuiltInDirective = /*#__PURE__*/ makeMap(
  'bind,cloak,else-if,else,for,html,if,model,on,once,pre,show,slot,text,memo',
)

/**
 * 缓存字符串处理函数的结果
 * 避免重复计算相同输入的结果，提高性能
 * @param fn 要缓存的字符串处理函数
 * @returns 带缓存功能的函数
 */
const cacheStringFunction = <T extends (str: string) => string>(fn: T): T => {
  const cache: Record<string, string> = Object.create(null)
  return ((str: string) => {
    const hit = cache[str]
    return hit || (cache[str] = fn(str))
  }) as T
}

const camelizeRE = /-(\w)/g
/**
 * 将短横线命名转换为驼峰命名
 * 例如：'foo-bar' -> 'fooBar'
 * @private
 */
export const camelize = cacheStringFunction((str: string): string => {
  return str.replace(camelizeRE, (_, c) => (c ? c.toUpperCase() : ''))
})

const hyphenateRE = /\B([A-Z])/g
/**
 * 将驼峰命名转换为短横线命名
 * 例如：'fooBar' -> 'foo-bar'
 * @private
 */
export const hyphenate = cacheStringFunction((str: string) =>
  str.replace(hyphenateRE, '-$1').toLowerCase(),
)

/**
 * 将字符串首字母大写
 * 例如：'foo' -> 'Foo'
 * @private
 */
export const capitalize = cacheStringFunction(<T extends string>(str: T) => {
  return (str.charAt(0).toUpperCase() + str.slice(1)) as Capitalize<T>
})

/**
 * 将字符串转换为事件处理器键名
 * 例如：'click' -> 'onClick'
 * @private
 */
export const toHandlerKey = cacheStringFunction(<T extends string>(str: T) => {
  const s = str ? `on${capitalize(str)}` : ``
  return s as T extends '' ? '' : `on${Capitalize<T>}`
})

/**
 * 比较两个值是否发生变化，正确处理 NaN 的情况
 * 使用 Object.is 进行比较，NaN === NaN 会返回 true
 * @param value 新值
 * @param oldValue 旧值
 * @returns 是否发生变化
 */
export const hasChanged = (value: any, oldValue: any): boolean =>
  !Object.is(value, oldValue)

/**
 * 调用函数数组中的所有函数
 * @param fns 函数数组
 * @param arg 传递给每个函数的参数
 */
export const invokeArrayFns = (fns: Function[], arg?: any) => {
  for (let i = 0; i < fns.length; i++) {
    fns[i](arg)
  }
}

/**
 * 在对象上定义不可枚举的属性
 * @param obj 目标对象
 * @param key 属性名
 * @param value 属性值
 */
export const def = (obj: object, key: string | symbol, value: any) => {
  Object.defineProperty(obj, key, {
    configurable: true,
    enumerable: false,
    value,
  })
}

/**
 * 宽松的数字转换，会尝试从字符串开头解析数字
 * "123-foo" 会被解析为 123
 * 用于 v-model 的 .number 修饰符
 * @param val 要转换的值
 * @returns 转换后的数字或原值
 */
export const looseToNumber = (val: any): any => {
  const n = parseFloat(val)
  return isNaN(n) ? val : n
}

/**
 * 严格的数字转换，只处理纯数字字符串
 * "123-foo" 会返回原值不变
 * @param val 要转换的值
 * @returns 转换后的数字或原值
 */
export const toNumber = (val: any): any => {
  const n = isString(val) ? Number(val) : NaN
  return isNaN(n) ? val : n
}

let _globalThis: any
/**
 * 获取全局对象的跨平台方法
 * 按优先级尝试 globalThis、self、window、global
 * @returns 全局对象
 */
export const getGlobalThis = (): any => {
  return (
    _globalThis ||
    (_globalThis =
      typeof globalThis !== 'undefined'
        ? globalThis
        : typeof self !== 'undefined'
          ? self
          : typeof window !== 'undefined'
            ? window
            : Function('return typeof global !== "undefined" ? global : this')())
  )
}

const identRE = /^[_$a-zA-Z\xA0-\uFFFF][_$a-zA-Z0-9\xA0-\uFFFF]*$/

/**
 * 生成属性访问表达式
 * 如果属性名是有效标识符则使用点号访问，否则使用方括号访问
 * @param name 属性名
 * @returns 属性访问表达式字符串
 */
export function genPropsAccessExp(name: string) {
  return identRE.test(name)
    ? `__props.${name}`
    : `__props[${JSON.stringify(name)}]`
}
