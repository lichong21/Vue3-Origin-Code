# TypeScript 类型谓词（Type Predicate）完全指南

## 概述

类型谓词（Type Predicate）是 TypeScript 中一种特殊的类型注解，用于在运行时检查的同时为编译器提供类型信息。它的核心作用是**将 boolean 判断与类型推断结合**，实现类型缩窄（Type Narrowing）。

## 基础语法

```typescript
function isType(param: unknown): param is TargetType {
  // 运行时检查逻辑
  return boolean_expression
}
```

**语法结构**：`参数名 is 类型`

## 1. 基础类型守卫

### 1.1 基本类型检查

```typescript
function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number'
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

// 使用示例
function processValue(input: unknown) {
  if (isString(input)) {
    // TypeScript 知道 input 是 string
    console.log(input.toUpperCase()) // ✅ 类型安全
  } else if (isNumber(input)) {
    // TypeScript 知道 input 是 number
    console.log(input.toFixed(2)) // ✅ 类型安全
  }
}
```

### 1.2 对象类型检查

```typescript
interface User {
  name: string
  age: number
}

function isUser(obj: unknown): obj is User {
  return obj !== null && 
         typeof obj === 'object' && 
         'name' in obj && 
         'age' in obj &&
         typeof (obj as User).name === 'string' &&
         typeof (obj as User).age === 'number'
}

// 使用示例
const userData: unknown = JSON.parse(jsonString)
if (isUser(userData)) {
  console.log(`用户: ${userData.name}, 年龄: ${userData.age}`) // ✅ 类型安全
}
```

### 1.3 与普通 boolean 函数的对比

```typescript
// 普通 boolean 函数
function checkIsString(value: unknown): boolean {
  return typeof value === 'string'
}

// 类型谓词函数
function isString(value: unknown): value is string {
  return typeof value === 'string'
}

const unknownValue: unknown = getUserInput()

// 使用普通函数
if (checkIsString(unknownValue)) {
  // unknownValue 仍然是 unknown 类型
  console.log(unknownValue.length) // ❌ TypeScript 错误
}

// 使用类型谓词
if (isString(unknownValue)) {
  // unknownValue 现在是 string 类型
  console.log(unknownValue.length) // ✅ 类型安全
}
```

## 2. 断言函数（Assertion Functions）

断言函数使用 `asserts` 关键字，在条件不满足时抛出错误：

```typescript
function assertIsString(value: unknown): asserts value is string {
  if (typeof value !== 'string') {
    throw new Error('Expected string!')
  }
}

function assertIsNumber(value: unknown): asserts value is number {
  if (typeof value !== 'number') {
    throw new Error('Expected number!')
  }
}

// 使用示例
function processValue(input: unknown) {
  assertIsString(input)
  // 执行到这里，TypeScript 确定 input 是 string 类型
  console.log(input.toUpperCase()) // ✅ 类型安全
}
```

## 3. 数组方法中的应用

### 3.1 filter 方法的类型缩窄

```typescript
interface User {
  name: string
  age: number
}

interface Admin extends User {
  permissions: string[]
}

function isAdmin(user: User | Admin): user is Admin {
  return 'permissions' in user
}

const users: (User | Admin)[] = [
  { name: 'Alice', age: 30 },
  { name: 'Bob', age: 25, permissions: ['read', 'write'] }
]

// 过滤出管理员，类型自动推断为 Admin[]
const admins = users.filter(isAdmin)
admins.forEach(admin => {
  console.log(admin.permissions) // ✅ 安全访问 permissions 属性
})
```

### 3.2 去除空值

```typescript
function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined
}

const maybeNumbers: (number | null | undefined)[] = [1, null, 2, undefined, 3]
const numbers = maybeNumbers.filter(isDefined) // 类型是 number[]

numbers.forEach(num => {
  console.log(num.toFixed(2)) // ✅ 类型安全，不会有 null 或 undefined
})
```

## 4. 类方法中的类型谓词

```typescript
interface Dog {
  type: 'dog'
  bark(): void
}

interface Cat {
  type: 'cat'
  meow(): void
}

class AnimalChecker {
  isDog(animal: Dog | Cat): animal is Dog {
    return animal.type === 'dog'
  }
  
  isCat(animal: Dog | Cat): animal is Cat {
    return animal.type === 'cat'
  }
}

const checker = new AnimalChecker()
const pet: Dog | Cat = getPet()

if (checker.isDog(pet)) {
  pet.bark() // ✅ TypeScript 知道这是 Dog
} else {
  pet.meow() // ✅ TypeScript 知道这是 Cat
}
```

## 5. 泛型场景

### 5.1 Promise 类型检查

```typescript
function isPromise<T>(value: unknown): value is Promise<T> {
  return value instanceof Promise
}

// 使用示例
async function processUnknown(input: unknown) {
  if (isPromise<string>(input)) {
    const result = await input // result 是 string
    console.log(result.toUpperCase())
  }
}
```

### 5.2 泛型接口检查

```typescript
interface Container<T> {
  value: T
  type: string
}

function isContainer<T>(obj: unknown): obj is Container<T> {
  return obj !== null && 
         typeof obj === 'object' && 
         'value' in obj && 
         'type' in obj
}

function processContainer(input: unknown) {
  if (isContainer<number>(input)) {
    console.log(input.value.toFixed(2)) // value 是 number
  }
}
```

## 6. 联合类型的精确判断

```typescript
interface LoadingState {
  status: 'loading'
}

interface SuccessState {
  status: 'success'
  data: any
}

interface ErrorState {
  status: 'error'
  message: string
}

type AppState = LoadingState | SuccessState | ErrorState

// 精确的状态判断
function isLoadingState(state: AppState): state is LoadingState {
  return state.status === 'loading'
}

function isSuccessState(state: AppState): state is SuccessState {
  return state.status === 'success'
}

function isErrorState(state: AppState): state is ErrorState {
  return state.status === 'error'
}

function handleState(state: AppState) {
  if (isSuccessState(state)) {
    console.log(state.data) // ✅ 可以安全访问 data
  } else if (isErrorState(state)) {
    console.log(state.message) // ✅ 可以安全访问 message
  } else {
    // TypeScript 推断这里是 LoadingState
    console.log('加载中...')
  }
}
```

## 7. 否定形式的类型谓词

```typescript
function isNotNull<T>(value: T | null): value is T {
  return value !== null
}

function isNotUndefined<T>(value: T | undefined): value is T {
  return value !== undefined
}

// 组合使用
function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined
}

const maybeValue: string | null | undefined = getValue()

if (isDefined(maybeValue)) {
  // maybeValue 现在确定是 string 类型
  console.log(maybeValue.length)
}
```

## 8. 在 Vue 3 源码中的实际应用

Vue 3 源码中大量使用了类型谓词来确保类型安全：

### 8.1 ref 相关

```typescript
// packages/reactivity/src/ref.ts
export function isRef<T>(r: Ref<T> | unknown): r is Ref<T> {
  return !!(r && r.__v_isRef === true)
}

// 使用示例
function processValue(value: unknown) {
  if (isRef(value)) {
    console.log(value.value) // ✅ 安全访问 .value 属性
  }
}
```

### 8.2 VNode 相关

```typescript
// packages/runtime-core/src/vnode.ts
export function isVNode(value: any): value is VNode {
  return value ? value.__v_isVNode === true : false
}

// packages/runtime-core/src/component.ts
export function isClassComponent(value: unknown): value is ClassComponent {
  return isFunction(value) && '__vccOpts' in value
}
```

### 8.3 响应式相关

```typescript
// packages/reactivity/src/reactive.ts
export function isReactive(value: unknown): value is object {
  return !!(value && (value as Target)[ReactiveFlags.IS_REACTIVE])
}

export function isProxy(value: unknown): value is object {
  return isReactive(value) || isReadonly(value)
}
```

## 9. 高级应用模式

### 9.1 组合类型谓词

```typescript
function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(item => typeof item === 'number')
}
```

### 9.2 递归类型检查

```typescript
interface TreeNode {
  value: string
  children?: TreeNode[]
}

function isTreeNode(obj: unknown): obj is TreeNode {
  if (!obj || typeof obj !== 'object') return false
  
  const node = obj as any
  if (typeof node.value !== 'string') return false
  
  if (node.children !== undefined) {
    if (!Array.isArray(node.children)) return false
    return node.children.every(isTreeNode)
  }
  
  return true
}
```

### 9.3 条件类型与类型谓词结合

```typescript
type NonNullable<T> = T extends null | undefined ? never : T

function isNonNullable<T>(value: T): value is NonNullable<T> {
  return value !== null && value !== undefined
}
```

## 10. 最佳实践

### 10.1 命名约定

- 类型谓词函数通常以 `is` 开头：`isString`, `isUser`, `isValid`
- 断言函数通常以 `assert` 开头：`assertIsString`, `assertIsNumber`

### 10.2 错误处理

```typescript
function isUser(obj: unknown): obj is User {
  try {
    return obj !== null && 
           typeof obj === 'object' && 
           'name' in obj && 
           'age' in obj &&
           typeof (obj as User).name === 'string' &&
           typeof (obj as User).age === 'number'
  } catch {
    return false
  }
}
```

### 10.3 性能考虑

```typescript
// 优先检查简单条件
function isComplexObject(obj: unknown): obj is ComplexObject {
  return obj !== null && 
         typeof obj === 'object' && // 简单检查放在前面
         expensiveCheck(obj) &&     // 复杂检查放在后面
         anotherExpensiveCheck(obj)
}
```

### 10.4 类型安全

```typescript
// 使用类型断言时要谨慎
function isUser(obj: unknown): obj is User {
  if (!obj || typeof obj !== 'object') return false
  
  const candidate = obj as Record<string, unknown>
  return typeof candidate.name === 'string' &&
         typeof candidate.age === 'number'
}
```

## 11. 常见陷阱

### 11.1 类型谓词与实际实现不匹配

```typescript
// ❌ 错误：类型谓词声明与实现不匹配
function isString(value: unknown): value is string {
  return typeof value === 'number' // 实际检查的是 number！
}

// ✅ 正确：保持一致
function isString(value: unknown): value is string {
  return typeof value === 'string'
}
```

### 11.2 过度复杂的类型谓词

```typescript
// ❌ 避免过度复杂的单个类型谓词
function isComplexType(obj: unknown): obj is ComplexType {
  // 几十行的复杂检查逻辑...
}

// ✅ 推荐：拆分为多个简单的类型谓词
function isBasicType(obj: unknown): obj is BasicType { /* ... */ }
function hasRequiredMethods(obj: BasicType): obj is ComplexType { /* ... */ }
```

## 12. 总结

类型谓词是 TypeScript 中强大的工具，它：

1. **结合运行时检查和编译时类型推断**
2. **实现类型缩窄，提高类型安全性**
3. **在框架和库中广泛应用**
4. **支持多种形式：基础类型谓词、断言函数等**

通过合理使用类型谓词，我们可以编写更安全、更优雅的 TypeScript 代码，在保证运行时安全的同时获得完整的类型检查支持。

## 参考资源

- [TypeScript 官方文档 - Type Guards](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)
- [Vue 3 源码中的类型谓词应用](https://github.com/vuejs/core)
- [TypeScript Handbook - Assertion Functions](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-7.html#assertion-functions)
