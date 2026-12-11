"use client";
// 待迁移：编辑页外壳、左侧清单、顶栏、① 主播与声音、② 画面与贴片 + 画室（builder*.js + v15-s3 + v15-s4）
import type { ReactNode } from "react";
import type { Draft } from "../../lib/types";
import { Shell } from "../shell/shell";
export function BuilderPage({ id, sec, view }: { id: string; sec: string; view?: string }) { void id; void sec; void view; return <Shell active="live" sub="content"><div className="page" /></Shell>; }
/** 编辑页与中控共用的外壳（原型 Step 7：中控和配置页同一套外壳） */
export function BuilderFrame({ d, active, children }: { d: Draft; active: string; children: ReactNode }) { void d; void active; return <Shell active="live" sub="content">{children}</Shell>; }
