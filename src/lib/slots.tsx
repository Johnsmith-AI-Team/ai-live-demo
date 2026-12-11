"use client";

/* 挂载点：让各功能模块往公共外壳里挂东西，而不必改外壳代码
   - demo：右下角演示面板里的分组（Step 7「开播演示」、Step 8「评审演示」）
   - root：页面之外的全局浮层（Step 6 悬浮试播小窗、Step 8 导览卡） */
import type { ComponentType } from "react";

type Slot = { order: number; C: ComponentType };
const demo: { top: Slot[]; bottom: Slot[] } = { top: [], bottom: [] };
const roots: Slot[] = [];
export function registerDemoSection(where: "top" | "bottom", order: number, C: ComponentType) {
  demo[where].push({ order, C });
  demo[where].sort((a, b) => a.order - b.order);
}
export function registerRoot(order: number, C: ComponentType) {
  roots.push({ order, C });
  roots.sort((a, b) => a.order - b.order);
}
export const demoSections = (where: "top" | "bottom") => demo[where];
export const rootSlots = () => roots;
