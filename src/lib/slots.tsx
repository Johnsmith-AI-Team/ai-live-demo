"use client";

/* 挂载点：让各功能模块往公共外壳里挂东西，而不必改外壳代码
   - demo：右下角演示面板里的分组（Step 7「开播演示」、Step 8「评审演示」）
   - root：页面之外的全局浮层（Step 6 悬浮试播小窗、Step 8 导览卡） */
import type { ComponentType } from "react";

type Slot = { order: number; C: ComponentType };
const demo: { top: Slot[]; bottom: Slot[] } = { top: [], bottom: [] };
const roots: Slot[] = [];
/** 同一个位置（order）只放一个：开发时模块热更新会重新执行注册，换掉旧的，不再一份份叠上去 */
function put(list: Slot[], order: number, C: ComponentType) {
  const i = list.findIndex((x) => x.order === order);
  if (i >= 0) list[i] = { order, C };
  else list.push({ order, C });
  list.sort((a, b) => a.order - b.order);
}
export function registerDemoSection(where: "top" | "bottom", order: number, C: ComponentType) { put(demo[where], order, C); }
export function registerRoot(order: number, C: ComponentType) { put(roots, order, C); }
export const demoSections = (where: "top" | "bottom") => demo[where];
export const rootSlots = () => roots;
