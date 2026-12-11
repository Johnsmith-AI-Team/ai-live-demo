"use client";
// 待迁移：编辑页的定时与开播设置、③ 商品与话术、④ 互动与问答、汇总 / 开播、预览、播前检查、额度购买（builder*.js + v15-s5/s6/s7）
import type { Draft } from "../../lib/types";
export type SectionProps = { d: Draft; view?: string };
export function PlatformSection(_: SectionProps) { return null; }
export function ProductsSection(_: SectionProps) { return null; }
export function InteractSection(_: SectionProps) { return null; }
export function ReviewSection(_: SectionProps) { return null; }
export function LaunchSection(_: SectionProps) { return null; }
/** 顶栏「预览」 */
export function openPreview(d: Draft) { void d; }
/** 顶栏「开播」：进播前检查 */
export function openGoLive(d: Draft) { void d; }
