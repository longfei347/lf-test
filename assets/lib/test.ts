interface A1 {
  name: string;
  [aa: string]: any;
}
interface Fn {
  (name: string): number[];
}
const fn: Fn = function (name: string) {
  return [1, 2, 3];
};
let long: A1 = {
  name: 'long',
  a: 1,
  b: 2
};
interface A {
  run: string;
}
interface B {
  sing: string;
}
let f1 = (type: A | B): void => {
  console.log((type as A).run);
  console.log((<A>type).run);
};

interface Data {
  name: string;
  age: number;
  sex: string;
}

type Options<T extends object> = {
  // [key in keyof T]?: T[key];
  readonly [key in keyof T]: T[key];
};
type B1 = Options<Data>;

namespace Test {
  let a = 1;
  export const add = 2;
}
namespace Test {
  export let b = 1;
}
// import { add } from './namespace';
// import a = Test.b;
console.log('🚀 ~ add:', Test.add); // namespace 的属性与方法需导出才能访问,  同自动合并
// ///<reference path="./index.ts"/> // 三斜线指令
// ///<reference types="node"/>
// ///<reference lib="node"/>

/* import express from 'express';
const app = express();
const router = express.Router();
app.use('/api', router);
router.get('/api', (req, res) => {}); */

/* declare module 'express' {
  interface Router{
    get(path: string, callback: (req: Request, res: Response, next: NextFunction) => void): Router;
  }
  interface App{
    use(path: string, callback: (req: Request, res: Response, next: NextFunction) => void): App;
    listen(port: number, callback: () => void): App;
  }
  interface Express{
    ():App
    Router():Router
  }
  const expresss: Express;
  export default expresss;
} */

// 1. 类装饰器 ClassDecorator
// 2. 属性装饰器 PropertyDecorator
// 3. 方法装饰器 MethodDecorator
// 4. 参数装饰器 ParameterDecorator
// 5. 装饰器工厂
// 6. 装饰器的执行顺序
// 7. 装饰器是可叠加的
// 8. 装饰器是可继承的
// 9. 装饰器是可重用的
// 10. 装饰器是可配置的
// 11. 装饰器是可组合的
// 12. 装饰器是可嵌套的
// 13. 装饰器是可重载的
// 14. 装饰器是可异步的
// 15. 装饰器是可并发的
// 16. 装饰器是可并行的
// 17. import 'reflect-metadata';

// partial属性,可选的意思
// Required属性,必选的意思
// Pick 提取部分属性
// Exclude排除部分属性
// Omit排除部分属性,并返回新的类型

interface Aa {
  name: string;
  address: string;
  age?: number;
}
type Aa1 = Pick<Aa, 'name'>;
type Aa2 = Exclude<keyof Aa, 'name'>; // age
type Aa3 = Omit<Aa, 'name' | 'address'>; // {age:number}
type Aa4 = Required<Aa>; // {name:string,age:number}
type Aa5 = Partial<Aa>; // {name?:string,age?:number}

type CoustomRequired<T> = {
  [P in keyof T]-?: T[P];
};

// Record 约束对象的key,value,接受2个泛型
type key1 = 'c' | 'x' | 'y';
type value1 = 'sing' | 'run' | 'jump';
type Aa6 = Record<'name' | 'age', string>;
let oj: Record<key1, value1> = {
  c: 'run',
  x: 'jump',
  y: 'run'
};
// 对象的key只能是string.number,symbol
type Objkey = keyof any;
type cc<K extends Objkey, V> = {
  [P in K]: V;
};

// ReturnType 获取函数类型返回值
const f2 = () => [1, 2, '', false];
type arrNum = ReturnType<typeof f2>;
type customReturnType<T extends Function> = T extends (...args: any[]) => infer R ? R : never;
type arrNums = customReturnType<typeof f2>;

// infer是推导泛型参数,只能出现在extends子语句中,
type promiseType = Promise<Aa>;
type getPromiseType<T> = T extends Promise<infer R> ? R : T;
type Tt = getPromiseType<promiseType>;

type Arr = ['a', 'b', 'c'];
type Last<T extends Arr> = T extends [...infer P, infer R] ? R : never;
type last = Last<Arr>; // c

type First<T extends Arr> = T extends [infer R, ...infer P] ? R : never;
type first = First<Arr>; // a

type Shift<T extends Arr> = T extends [unknown, ...infer P] ? P : [];
type shiftt = Shift<Arr>; // ['b','c']

type Pop<T extends Arr> = T extends [...infer P, unknown] ? P : [];
type pop = Pop<Arr>; // ['a','b']

type Unshift<T extends Arr, U> = [U, ...T];
type unshift = Unshift<Arr, 'd'>; // ['d','a','b','c']

type Push<T extends Arr, U> = [...T, U];
type push = Push<Arr, 'd'>; // ['a','b','c','d']
// infer 递归
type ReverArr<T extends Arr> = T extends [...infer P, infer R] ? [R, ...ReverArr<P>] : T;

type Rever = ReverArr<Arr>; // ['c','b','a']
