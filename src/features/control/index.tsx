"use client";
// 待迁移：中控台（control.js + v15-s7）
import { Shell } from "../shell/shell";
export function ControlPage({ id }: { id: string }) { void id; return <Shell active="live" sub="content"><div className="page" /></Shell>; }
