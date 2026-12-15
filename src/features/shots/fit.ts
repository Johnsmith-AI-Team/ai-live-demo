"use client";

/* 真人视频的动作是固定的，只能驱动口型：所以画面不动，话术跟着画面走。
   以片段为准自动改好，商家只看改了哪几句；原来的话术留着，换回公共主播时自动还原。
   没画面的卖点不硬塞：放到最后，播通用画面。对不上也不拦开播。 */
import { SCRIPTS } from "../../lib/data";
import { type Clip, clipsOfEl, clipUsable, cloneOn, type HoldAct, textOf } from "../../lib/model";
import { onBeforeRender, S, save } from "../../lib/store";
import type { Draft, Script } from "../../lib/types";
import { setText } from "../sections/core";
import { linesOf, secsOf } from "./core";

export type Mark = { host: string; base: string; txt?: string; keep?: boolean };
type Sc = Script & { fit?: Mark; text?: string };
/** see：这一段画面里在做什么；old：原来的话术（空 = 画面里有、原话术没讲到，补一句）；say：对着画面说的话 */
export type Beat = { see: string; act: HoldAct; secs: number; old: string; say: string; st: "ok" | "new" | "add" };
export type Fit = { beats: Beat[]; rest: string[] };

type Row = [see: string, act: HoldAct, old: number[], say?: string];
const DICT: Record<string, { rows: Row[]; rest: number[] }> = {
  p1: { rows: [["front", "lift", [0, 1]], ["close", "close", [2], "Here’s the oat glaze up close. See that soft satin finish?"], ["hand", "turn", [], "Three fingers fit through the handle, and it holds a full 350 ml."]], rest: [3, 4] },
  p2: { rows: [["front", "lift", [0]], ["pour", "turn", [1], "Watch the pour. Slow and even, right where you want it."], ["close", "close", [], "Up close, the matte finish stays fingerprint free."]], rest: [2] },
  p4: { rows: [["front", "lift", [0]], ["stack", "turn", [1], "See how all four stack together. Cereal, soup and salad, all covered."]], rest: [2] },
  p15: { rows: [["strap", "lift", [0], "Look at the neck strap first. It slides, so one size fits you."], ["pocket", "close", [1], "My hand goes right in here. Two deep pockets, like this one."], ["fabric", "turn", [], "And up close, that’s soft washed linen."]], rest: [2] },
};
const split = (x: string) => (x.match(/[^.!?]+[.!?]*/g) || []).map((v) => v.trim()).filter(Boolean);

/** 这件商品讲解时播的真人片段 */
export const realClip = (d: Draft, pid: string): Clip | undefined => (cloneOn(d) ? clipsOfEl(d, "p:" + pid).find((c) => !c.ai && clipUsable(c)) : undefined);
export function fitOf(d: Draft, pid: string): Fit | null {
  const s = d.scripts[pid] as Sc | undefined; if (!s || !realClip(d, pid)) return null;
  const L = s.fit?.base != null ? split(s.fit.base.replace(/⟦[^⟧]*⟧/g, "")) : linesOf(d, pid); if (!L.length) return null;
  const b = SCRIPTS[pid as keyof typeof SCRIPTS], def = b ? split([b.open, b.points, b.use].join(" ")) : [];
  const k = DICT[pid], known = k && def.join(" ") === L.join(" ");
  const rows: Row[] = known ? k.rows : L.length < 2 ? [["front", "lift", [0]]] : [["front", "lift", [0]], ["close", "close", [1], `Let me bring it closer. ${L[1]}`], ...(L.length > 2 ? ([["use", "turn", [2]]] as Row[]) : [])];
  const rest = known ? k.rest : L.map((_, i) => i).slice(3);
  return {
    beats: rows.map(([see, act, o, txt]) => { const old = o.map((i) => L[i]).filter(Boolean).join(" "), say = txt || old; return { see, act, old, say, secs: secsOf(say), st: !old ? "add" : say === old ? "ok" : "new" }; }),
    rest: rest.map((i) => L[i]!).filter(Boolean),
  };
}
export const editsOf = (f: Fit) => f.beats.filter((b) => b.st !== "ok").length;
/** none 不用对；todo 改好了等看一眼；ok 已对上；keep 商家选了保留原话术 */
export function fitSt(d: Draft, pid: string): "none" | "todo" | "ok" | "keep" {
  const f = fitOf(d, pid); if (!f) return "none";
  const k = (d.scripts[pid] as Sc).fit;
  if (k && k.host === d.host) return k.keep ? "keep" : "ok";
  return editsOf(f) ? "todo" : "ok";
}
export const fitTodo = (d: Draft) => (cloneOn(d) ? d.products.filter((p) => fitSt(d, p) === "todo") : []);
export function applyFit(d: Draft, pids: string[]) {
  pids.forEach((pid) => {
    const s = d.scripts[pid] as Sc, f = fitOf(d, pid); if (!f) return;
    const base = s.fit?.base ?? textOf(s);
    setText(s, [...f.beats.map((b) => b.say), ...f.rest].join(" "));
    s.fit = { host: d.host!, base, txt: s.text };
  });
  save(d);
}
export function keepBase(d: Draft, pids: string[]) {
  pids.forEach((pid) => { const s = d.scripts[pid] as Sc, base = s.fit?.base ?? textOf(s); setText(s, base); s.fit = { host: d.host!, base, keep: true }; });
  save(d);
}
/** 撤销：回到改之前 */
export function undoFit(d: Draft, pids: string[]) {
  pids.forEach((pid) => { const s = d.scripts[pid] as Sc; if (s.fit) setText(s, s.fit.base); delete s.fit; });
  save(d);
}
// 换了主播，画面就不是那段视频了：话术换回通用的那份
onBeforeRender("fit", () => {
  S.drafts.forEach((d) => { if (d.live === "live" || d.live === "ended") return; Object.values(d.scripts).forEach((x) => { const s = x as Sc; if (s.fit && s.fit.host !== d.host) { if (!s.fit.keep) setText(s, s.fit.base); delete s.fit; } }); });
});
