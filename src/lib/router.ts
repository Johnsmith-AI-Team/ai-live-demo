"use client";

/* 哈希路由：路径与原型完全一致（#/home、#/builder/<id>/<节> …），评审文档和导览里的链接不用改 */
import { useSyncExternalStore } from "react";

export const route = (): string[] => (location.hash.replace(/^#\/?/, "").split("?")[0] || "home").split("/");
const sub = (f: () => void) => { window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); };
export function useRoute(): string[] {
  const h = useSyncExternalStore(sub, () => location.hash, () => "");
  void h;
  return route();
}
let forceRender: (() => void) | null = null;
export const setRouteRenderer = (f: () => void) => { forceRender = f; };
/** 跳转；已经在这个地址就原地刷新（与原型 go() 一致） */
export function go(hash: string) {
  if (location.hash === hash) forceRender?.();
  else location.hash = hash;
}
