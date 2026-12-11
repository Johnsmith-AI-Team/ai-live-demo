"use client";
// 待迁移：原型 Step 2 直播列表 / 速览、日历、历史（pages.js + v15-s2）。登记动作 qv:<id>
import { Shell } from "../shell/shell";
export function LivePage() { return <Shell active="live" sub="content"><div className="page" /></Shell>; }
export function CalendarPage() { return <Shell active="live" sub="calendar"><div className="page" /></Shell>; }
export function HistoryPage() { return <Shell active="live" sub="history"><div className="page" /></Shell>; }
