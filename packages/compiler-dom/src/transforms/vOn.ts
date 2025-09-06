import {
  CompilerDeprecationTypes,
  type DirectiveTransform,
  type ExpressionNode,
  NodeTypes,
  type SimpleExpressionNode,
  type SourceLocation,
  type TransformContext,
  transformOn as baseTransform,
  checkCompatEnabled,
  createCallExpression,
  createCompoundExpression,
  createObjectProperty,
  createSimpleExpression,
  isStaticExp,
} from '@vue/compiler-core'
import { V_ON_WITH_KEYS, V_ON_WITH_MODIFIERS } from '../runtimeHelpers'
import { capitalize, makeMap } from '@vue/shared'

// 事件选项修饰符（用于 addEventListener 选项）
const isEventOptionModifier = /*#__PURE__*/ makeMap(`passive,once,capture`)

// 非按键修饰符（需要运行时守卫的修饰符）
const isNonKeyModifier = /*#__PURE__*/ makeMap(
  // 事件传播管理修饰符
  `stop,prevent,self,` +
    // 系统修饰符 + exact 修饰符
    `ctrl,shift,alt,meta,exact,` +
    // 鼠标修饰符
    `middle`,
)

// left 和 right 可能是鼠标修饰符或按键修饰符，取决于事件类型
const maybeKeyModifier = /*#__PURE__*/ makeMap('left,right')

// 键盘事件判断
const isKeyboardEvent = /*#__PURE__*/ makeMap(
  `onkeyup,onkeydown,onkeypress`,
  true,
)

/**
 * 解析事件修饰符
 * 将修饰符按类型分类：键盘修饰符、非键盘修饰符、事件选项修饰符
 * @param key - 事件名表达式
 * @param modifiers - 修饰符列表
 * @param context - 转换上下文
 * @param loc - 源码位置
 * @returns 分类后的修饰符对象
 */
const resolveModifiers = (
  key: ExpressionNode,
  modifiers: string[],
  context: TransformContext,
  loc: SourceLocation,
) => {
  const keyModifiers = []        // 按键修饰符
  const nonKeyModifiers = []     // 非按键修饰符  
  const eventOptionModifiers = [] // 事件选项修饰符

  for (let i = 0; i < modifiers.length; i++) {
    const modifier = modifiers[i]

    if (
      __COMPAT__ &&
      modifier === 'native' &&
      checkCompatEnabled(
        CompilerDeprecationTypes.COMPILER_V_ON_NATIVE,
        context,
        loc,
      )
    ) {
      // 兼容模式下的 native 修饰符
      eventOptionModifiers.push(modifier)
    } else if (isEventOptionModifier(modifier)) {
      // 事件选项修饰符：用于 addEventListener() 选项，如 .passive 和 .capture
      eventOptionModifiers.push(modifier)
    } else {
      // 运行时修饰符：需要运行时守卫的修饰符
      if (maybeKeyModifier(modifier)) {
        // left/right 修饰符可能是鼠标或按键修饰符
        if (isStaticExp(key)) {
          if (isKeyboardEvent((key as SimpleExpressionNode).content)) {
            keyModifiers.push(modifier)
          } else {
            nonKeyModifiers.push(modifier)
          }
        } else {
          // 动态事件名，同时添加到两个数组
          keyModifiers.push(modifier)
          nonKeyModifiers.push(modifier)
        }
      } else {
        if (isNonKeyModifier(modifier)) {
          nonKeyModifiers.push(modifier)
        } else {
          keyModifiers.push(modifier)
        }
      }
    }
  }

  return {
    keyModifiers,
    nonKeyModifiers,
    eventOptionModifiers,
  }
}

/**
 * 转换点击事件
 * 处理 .right 和 .middle 修饰符，将 click 事件转换为对应的鼠标事件
 * @param key - 事件名表达式
 * @param event - 目标事件名
 * @returns 转换后的事件名表达式
 */
const transformClick = (key: ExpressionNode, event: string) => {
  const isStaticClick =
    isStaticExp(key) && key.content.toLowerCase() === 'onclick'
  return isStaticClick
    ? createSimpleExpression(event, true) // 静态点击事件直接替换
    : key.type !== NodeTypes.SIMPLE_EXPRESSION
      ? createCompoundExpression([     // 复合表达式需要动态判断
          `(`,
          key,
          `) === "onClick" ? "${event}" : (`,
          key,
          `)`,
        ])
      : key // 其他情况保持不变
}

/**
 * v-on 指令转换器 (DOM 版本)
 * 基于 compiler-core 的基础转换器，为 DOM 环境添加了事件修饰符处理
 * 支持键盘修饰符、鼠标修饰符、事件传播修饰符和 addEventListener 选项修饰符
 */
export const transformOn: DirectiveTransform = (dir, node, context) => {
  return baseTransform(dir, node, context, baseResult => {
    const { modifiers } = dir
    if (!modifiers.length) return baseResult // 没有修饰符直接返回基础结果

    let { key, value: handlerExp } = baseResult.props[0]
    const { keyModifiers, nonKeyModifiers, eventOptionModifiers } =
      resolveModifiers(key, modifiers, context, dir.loc)

    // 标准化 click.right 和 click.middle，因为它们实际上不会触发 click 事件
    if (nonKeyModifiers.includes('right')) {
      key = transformClick(key, `onContextmenu`) // .right 转换为 contextmenu 事件
    }
    if (nonKeyModifiers.includes('middle')) {
      key = transformClick(key, `onMouseup`)     // .middle 转换为 mouseup 事件
    }

    // 处理非键盘修饰符（事件传播等）
    if (nonKeyModifiers.length) {
      handlerExp = createCallExpression(context.helper(V_ON_WITH_MODIFIERS), [
        handlerExp,
        JSON.stringify(nonKeyModifiers),
      ])
    }

    // 处理键盘修饰符
    if (
      keyModifiers.length &&
      // 如果事件名是动态的，总是包装键盘守卫
      (!isStaticExp(key) || isKeyboardEvent(key.content))
    ) {
      handlerExp = createCallExpression(context.helper(V_ON_WITH_KEYS), [
        handlerExp,
        JSON.stringify(keyModifiers),
      ])
    }

    // 处理事件选项修饰符（passive、once、capture）
    if (eventOptionModifiers.length) {
      const modifierPostfix = eventOptionModifiers.map(capitalize).join('')
      key = isStaticExp(key)
        ? createSimpleExpression(`${key.content}${modifierPostfix}`, true)
        : createCompoundExpression([`(`, key, `) + "${modifierPostfix}"`])
    }

    return {
      props: [createObjectProperty(key, handlerExp)],
    }
  })
}
