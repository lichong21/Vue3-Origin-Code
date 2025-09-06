/**
 * Vue 3 响应式系统常量定义
 * 
 * 使用字面量字符串而不是数字，便于在调试器中检查事件类型
 */

/**
 * 依赖追踪操作类型枚举
 * 用于 track() 函数，定义响应式属性被访问的操作类型
 */
export enum TrackOpTypes {
  /** 
   * 获取属性值操作
   * 应用场景：
   * - 访问对象属性：obj.prop
   * - 访问数组元素：arr[0] 
   * - 访问 ref 值：ref.value
   * - 访问计算属性：computed.value
   */
  GET = 'get',
  
  /** 
   * 检查属性是否存在操作
   * 应用场景：
   * - in 操作符：'prop' in obj
   * - hasOwnProperty：obj.hasOwnProperty('prop')
   * - Reflect.has：Reflect.has(obj, 'prop')
   */
  HAS = 'has',
  
  /** 
   * 遍历操作
   * 应用场景：
   * - for...in 循环遍历对象
   * - Object.keys(obj)
   * - Object.values(obj) 
   * - Object.entries(obj)
   * - JSON.stringify(obj)
   * - 数组遍历方法：forEach, map, filter 等
   */
  ITERATE = 'iterate',
}

/**
 * 响应式更新触发操作类型枚举
 * 用于 trigger() 函数，定义触发响应式更新的操作类型
 */
export enum TriggerOpTypes {
  /** 
   * 设置已有属性的值
   * 应用场景：
   * - 修改对象已有属性：obj.prop = newValue
   * - 修改数组已有元素：arr[0] = newValue
   * - 设置 ref 值：ref.value = newValue
   * - Map.set() 更新已有键值
   */
  SET = 'set',
  
  /** 
   * 添加新属性或元素
   * 应用场景：
   * - 对象添加新属性：obj.newProp = value
   * - 数组添加新元素：arr.push(item)
   * - Map.set() 添加新键值对
   * - Set.add() 添加新值
   * - 会触发 ITERATE 相关的依赖更新
   */
  ADD = 'add',
  
  /** 
   * 删除属性或元素
   * 应用场景：
   * - delete obj.prop
   * - arr.splice() 删除元素
   * - Map.delete() 删除键值对
   * - Set.delete() 删除值
   * - 会触发 ITERATE 相关的依赖更新
   */
  DELETE = 'delete',
  
  /** 
   * 清空集合
   * 应用场景：
   * - Map.clear() 清空 Map
   * - Set.clear() 清空 Set
   * - 清空数组：arr.length = 0
   * - 会触发所有相关依赖的更新
   */
  CLEAR = 'clear',
}

/**
 * 响应式对象标识符枚举
 * 用于在代理对象上设置特殊属性，标识对象的响应式状态和类型
 */
export enum ReactiveFlags {
  /** 
   * 跳过响应式转换标识
   * 应用场景：
   * - 标记对象不进行响应式转换：markRaw(obj)
   * - Vue 内部对象避免被代理
   * - 第三方库对象避免响应式化
   */
  SKIP = '__v_skip',
  
  /** 
   * 响应式对象标识
   * 应用场景：
   * - isReactive() 函数检查对象是否为响应式
   * - 区分响应式对象和普通对象
   * - 用于条件判断和类型保护
   */
  IS_REACTIVE = '__v_isReactive',
  
  /** 
   * 只读对象标识
   * 应用场景：
   * - isReadonly() 函数检查对象是否为只读
   * - readonly() 创建的只读代理对象
   * - 防止修改操作的类型检查
   */
  IS_READONLY = '__v_isReadonly',
  
  /** 
   * 浅层响应式标识
   * 应用场景：
   * - isShallow() 函数检查对象是否为浅层响应式
   * - shallowReactive() 创建的浅层代理对象
   * - shallowRef() 创建的浅层 ref
   * - 只有第一层属性是响应式的
   */
  IS_SHALLOW = '__v_isShallow',
  
  /** 
   * 原始对象引用标识
   * 应用场景：
   * - toRaw() 函数获取代理对象的原始对象
   * - 避免代理嵌套
   * - 性能优化，直接操作原始对象
   * - 第三方库集成时获取原始数据
   */
  RAW = '__v_raw',
}

/**
 * 脏值等级枚举
 * 用于管理计算属性和 effect 的脏值状态，优化重新计算的时机
 */
export enum DirtyLevels {
  /** 
   * 干净状态，不需要重新计算
   * 应用场景：
   * - 计算属性的值是最新的
   * - effect 已经执行过且依赖没有变化
   * - 可以直接返回缓存的值
   */
  NotDirty = 0,
  
  /** 
   * 正在查询脏值状态
   * 应用场景：
   * - 正在检查计算属性是否需要重新计算
   * - 防止递归查询
   * - 临时状态，用于优化性能
   */
  QueryingDirty = 1,
  
  /** 
   * 可能脏（计算属性副作用相关）
   * 应用场景：
   * - 计算属性的依赖可能发生了变化
   * - 需要更深入的检查来确定是否真的脏了
   * - 与计算属性的副作用检测相关
   */
  MaybeDirty_ComputedSideEffect = 2,
  
  /** 
   * 可能脏
   * 应用场景：
   * - 依赖可能发生了变化，但不确定
   * - 需要进一步检查依赖链
   * - 延迟计算的中间状态
   */
  MaybeDirty = 3,
  
  /** 
   * 确定脏，需要重新计算
   * 应用场景：
   * - 依赖确实发生了变化
   * - 计算属性需要重新执行 getter
   * - effect 需要重新运行
   * - 会触发实际的重新计算
   */
  Dirty = 4,
}
