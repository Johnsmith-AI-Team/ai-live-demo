"use client";

/* 少量跨模块动作仍用原型的「名称:参数」字符串表达（比如列表主按钮 go:#/builder/… / qv:<id>），
   由各功能模块在这里登记实现，避免功能之间互相 import 页面组件。 */
import { go } from "./router";
import { render } from "./store";

type Fn = (arg: string, el?: Element) => void;
const ACTIONS: Record<string, Fn> = {
  go: (h) => go(h),
};
export function registerAction(name: string, fn: Fn) {
  ACTIONS[name] = fn;
}
export function runAct(raw: string, el?: Element) {
  const k = raw.indexOf(":");
  const name = k < 0 ? raw : raw.slice(0, k), arg = k < 0 ? "" : raw.slice(k + 1);
  const f = ACTIONS[name];
  if (!f) { console.warn("unknown action", raw); return; }
  f(arg, el);
}
export const rerender = render;
