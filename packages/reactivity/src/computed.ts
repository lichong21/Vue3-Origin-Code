import { type DebuggerOptions, ReactiveEffect } from './effect'
import { type Ref, trackRefValue, triggerRefValue } from './ref'
import { NOOP, hasChanged, isFunction } from '@vue/shared'
import { toRaw } from './reactive'
import type { Dep } from './dep'
import { DirtyLevels, ReactiveFlags } from './constants'
import { warn } from './warning'

declare const ComputedRefSymbol: unique symbol

// 只读的计算属性 Ref 接口。
// - 通过 getter 计算得到值，并具备依赖收集与触发的能力。
export interface ComputedRef<T = any> extends WritableComputedRef<T> {
  readonly value: T
  [ComputedRefSymbol]: true
}

// 可写计算属性 Ref 接口。
// - 暴露底层 ReactiveEffect，便于调试与追踪。
export interface WritableComputedRef<T> extends Ref<T> {
  readonly effect: ReactiveEffect<T>
}

// 计算属性的 getter，参数为旧值（用于避免无意义的比较/提升性能）。
export type ComputedGetter<T> = (oldValue?: T) => T
// 计算属性的 setter。
export type ComputedSetter<T> = (newValue: T) => void

// 可写计算属性的配置对象：get + set。
export interface WritableComputedOptions<T> {
  get: ComputedGetter<T>
  set: ComputedSetter<T>
}

// 在 getter 执行后依然处于脏态时的告警文案：
// 通常意味着在 computed 的 getter 内部修改了其自身依赖，属于副作用行为。
export const COMPUTED_SIDE_EFFECT_WARN =
  `Computed is still dirty after getter evaluation,` +
  ` likely because a computed is mutating its own dependency in its getter.` +
  ` State mutations in computed getters should be avoided. ` +
  ` Check the docs for more details: https://vuejs.org/guide/essentials/computed.html#getters-should-be-side-effect-free`

// 计算属性的具体实现类。
// - 通过 ReactiveEffect 实现依赖追踪与调度；
// - 使用缓存与脏标记（DirtyLevels）来延迟计算与去重触发；
// - 支持 SSR（禁用缓存，以便每次获取都执行）。
export class ComputedRefImpl<T> {
  // 用于依赖收集的 Dep（惰性创建）。
  public dep?: Dep = undefined

  // 当前缓存值。
  private _value!: T
  // 内部使用的 ReactiveEffect，封装 getter 与调度器。
  public readonly effect: ReactiveEffect<T>

  // 标记为 ref。
  public readonly __v_isRef = true
  // 只读标记（通过 ReactiveFlags 暴露），对只读/可写行为有影响。
  public readonly [ReactiveFlags.IS_READONLY]: boolean = false

  // 是否可缓存：在 SSR 模式下为 false，以避免跨请求缓存。
  public _cacheable: boolean

  /**
   * Dev only
   */
  // 当检测到递归副作用时用于控制是否告警。
  _warnRecursive?: boolean

  constructor(
    private getter: ComputedGetter<T>,
    private readonly _setter: ComputedSetter<T>,
    isReadonly: boolean,
    isSSR: boolean,
  ) {
    // 创建 ReactiveEffect：
    // - runner: 执行 getter，传入旧值（this._value）
    // - scheduler: 根据脏级别触发依赖（MaybeDirty 或 MaybeDirty_ComputedSideEffect）
    this.effect = new ReactiveEffect(
      () => getter(this._value),
      () =>
        triggerRefValue(
          this,
          this.effect._dirtyLevel === DirtyLevels.MaybeDirty_ComputedSideEffect
            ? DirtyLevels.MaybeDirty_ComputedSideEffect
            : DirtyLevels.MaybeDirty,
        ),
    )
    // 建立反向引用，便于在 effect 内识别自身为 computed。
    this.effect.computed = this
    // 在 SSR 时禁用缓存与激活状态，确保每次访问都运行。
    this.effect.active = this._cacheable = !isSSR
    // 设置只读标记（只读：仅 getter；可写：具备 setter）。
    this[ReactiveFlags.IS_READONLY] = isReadonly
  }

  get value() {
    // 计算 ref 可能被其它代理包装（如 readonly()）#3376，此处先解包到原始对象。
    const self = toRaw(this)
    if (
      (!self._cacheable || self.effect.dirty) &&
      hasChanged(self._value, (self._value = self.effect.run()!))
    ) {
      // 当（不可缓存或为脏）且新旧值发生变化时，触发 Dirty 通知依赖。
      triggerRefValue(self, DirtyLevels.Dirty)
    }
    // 进行依赖收集，使得后续写入能正确触发。
    trackRefValue(self)
    if (self.effect._dirtyLevel >= DirtyLevels.MaybeDirty_ComputedSideEffect) {
      if (__DEV__ && (__TEST__ || this._warnRecursive)) {
        warn(COMPUTED_SIDE_EFFECT_WARN, `\n\ngetter: `, this.getter)
      }
      // 若检测到副作用级别的脏态，再次以该级别触发，提示潜在的递归副作用。
      triggerRefValue(self, DirtyLevels.MaybeDirty_ComputedSideEffect)
    }
    return self._value
  }

  set value(newValue: T) {
    // 可写计算属性通过外部提供的 setter 写回源状态。
    this._setter(newValue)
  }

  // #region polyfill _dirty for backward compatibility third party code for Vue <= 3.3.x
  // 兼容 Vue <= 3.3.x：对第三方代码暴露 _dirty 访问器以维持旧行为。
  get _dirty() {
    return this.effect.dirty
  }

  set _dirty(v) {
    this.effect.dirty = v
  }
  // #endregion
}

/**
 * Takes a getter function and returns a readonly reactive ref object for the
 * returned value from the getter. It can also take an object with get and set
 * functions to create a writable ref object.
 *
 * @example
 * ```js
 * // Creating a readonly computed ref:
 * const count = ref(1)
 * const plusOne = computed(() => count.value + 1)
 *
 * console.log(plusOne.value) // 2
 * plusOne.value++ // error
 * ```
 *
 * ```js
 * // Creating a writable computed ref:
 * const count = ref(1)
 * const plusOne = computed({
 *   get: () => count.value + 1,
 *   set: (val) => {
 *     count.value = val - 1
 *   }
 * })
 *
 * plusOne.value = 1
 * console.log(count.value) // 0
 * ```
 *
 * @param getter - Function that produces the next value.
 * @param debugOptions - For debugging. See {@link https://vuejs.org/guide/extras/reactivity-in-depth.html#computed-debugging}.
 * @see {@link https://vuejs.org/api/reactivity-core.html#computed}
 */
export function computed<T>(
  getter: ComputedGetter<T>,
  debugOptions?: DebuggerOptions,
): ComputedRef<T>
export function computed<T>(
  options: WritableComputedOptions<T>,
  debugOptions?: DebuggerOptions,
): WritableComputedRef<T>
export function computed<T>(
  getterOrOptions: ComputedGetter<T> | WritableComputedOptions<T>,
  debugOptions?: DebuggerOptions,
  isSSR = false,
) {
  // 支持两种用法：
  // 1) computed(getter)
  // 2) computed({ get, set })
  let getter: ComputedGetter<T>
  let setter: ComputedSetter<T>

  const onlyGetter = isFunction(getterOrOptions)
  if (onlyGetter) {
    getter = getterOrOptions
    // 只读 computed：开发环境下写入给出告警；生产环境下静默 NOOP。
    setter = __DEV__
      ? () => {
          warn('Write operation failed: computed value is readonly')
        }
      : NOOP
  } else {
    getter = getterOrOptions.get
    setter = getterOrOptions.set
  }

  // 创建计算 Ref 实例；当无 setter 或仅 getter 时视为只读。
  const cRef = new ComputedRefImpl(getter, setter, onlyGetter || !setter, isSSR)

  if (__DEV__ && debugOptions && !isSSR) {
    // 调试钩子：暴露 onTrack/onTrigger 以观察依赖追踪与触发。
    cRef.effect.onTrack = debugOptions.onTrack
    cRef.effect.onTrigger = debugOptions.onTrigger
  }

  return cRef as any
}
