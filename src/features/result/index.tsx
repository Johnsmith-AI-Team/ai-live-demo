"use client";
// 待迁移：播后复盘（result.js + v15-s7）。登记动作 report:<draftId>:<n>
import { Shell } from "../shell/shell";
export function ResultPage({ id, n, extra }: { id: string; n?: string; extra?: string }) { void id; void n; void extra; return <Shell active="live" sub="history"><div className="page" /></Shell>; }
