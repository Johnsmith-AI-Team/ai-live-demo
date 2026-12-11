"use client";
// 待迁移：创建直播内容弹窗（create.js + builder3/7 + v15-s2 + v15-s8）。登记动作 create、s2Reuse:<id>
import { registerAction } from "../../lib/actions";
import { toast } from "../../lib/overlay";
export type CreateOpts = { host?: string; products?: string[] };
export function openCreate(opts: CreateOpts = {}) { void opts; toast("create"); }
registerAction("create", () => openCreate());
