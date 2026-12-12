/* 直播中弹幕的自动回复（原型 Step 6 S6X.answer / compose / qaOf / rulesOf，Step 7 中控台复用）
   与 ④ 互动与问答用同一份本场问答数据 d.qa、回答规范 d.rules */
import { SAMPLE_COMMENTS } from "../../lib/data";
import { plain, prodOf, textOf } from "../../lib/model";
import type { Draft } from "../../lib/types";

const STOP = new Set(["the", "and", "you", "does", "this", "that", "with", "what", "how", "any", "are", "can", "for", "there", "your", "have", "has", "get", "its", "will", "about", "from", "like", "just", "please"]);
const words = (t: string) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOP.has(x));
const pname = (pid: string) => (prodOf(pid) || { name: "" }).name || "";
const SIM = [["Can it go in the dishwasher?", "Dishwasher ok?"], ["How many days to ship?"], ["Induction ok?", "Can I use it on induction?"], ["Any discount today?", "Is there a bundle?"], ["Real colour?"]];
const QPROD = ["p1", "", "p2", "", "p1"];

export type QaEntry = { id: string; q: string; sim: string[]; a: string; prods: string[]; bag: string; src?: string };
type Rules = { repeat: boolean; name: boolean; fallback: string };
const RULES0: Rules = { repeat: true, name: true, fallback: "Good question! Let me check and come back to you." };

export function qaOf(d: Draft): QaEntry[] {
  const x = d as Draft & { qa?: QaEntry[] };
  if (!x.qa) x.qa = d.products.length ? SAMPLE_COMMENTS.map((c, i) => ({ id: "q" + i, q: c.q, sim: (SIM[i] || []).slice(), a: c.a, prods: QPROD[i] && d.products.includes(QPROD[i]!) ? [QPROD[i]!] : [], bag: QPROD[i] && d.products.includes(QPROD[i]!) && i === 0 ? QPROD[i]! : "", src: "lib" })) : [];
  return x.qa;
}
export const rulesOf = (d: Draft): Rules => ((d as Draft & { rules?: Rules }).rules = Object.assign({}, RULES0, (d as Draft & { rules?: Rules }).rules));
export const compose = (d: Draft, u: string, q: string, a: string) => { const r = rulesOf(d); return `${r.name ? "@" + u + ", " : ""}${r.repeat ? `you asked “${q}”${/[?!.]$/.test(q.trim()) ? "" : "."} ` : ""}${a}`; };
const pvLines = (d: Draft, pid: string) => (plain(textOf(d.scripts[pid])).match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean);

export type Answer = { kind: "qa" | "ai" | "talk" | "fb" | "none"; a?: string; why?: string };
export function answer(d: Draft, text: string): Answer {
  const mode = d.interaction || "off";
  if (mode === "off") return { kind: "none", why: "Replies are off for this live" };
  const ws = words(text);
  let best: QaEntry | null = null, sc = 0;
  qaOf(d).forEach((e) => [e.q, ...e.sim].forEach((qq) => {
    const a = words(qq); if (!a.length || !ws.length) return;
    const hit = a.filter((y) => ws.some((x) => x.slice(0, 5) === y.slice(0, 5))).length;
    const v = Math.round((hit / Math.max(a.length, ws.length)) * 100);
    if (v > sc) { sc = v; best = e; }
  }));
  if (best && sc >= 60) return { kind: "qa", a: (best as QaEntry).a };
  if (mode === "qa") return { kind: "none", why: "No prepared answer matches. With Matched Q&A only, the host stays quiet." };
  const pid = d.products.find((p) => words(pname(p)).some((w) => ws.some((x) => x.slice(0, 5) === w.slice(0, 5))));
  if (pid) { const L = pvLines(d, pid); return { kind: "ai", a: L[1] || L[0] || `The ${pname(pid).toLowerCase()} is one of my favourites.` }; }
  if (/^(hi|hey|hello|yo|good (morning|evening))\b/i.test(text.trim())) return { kind: "talk", a: "Hi! Welcome in. Ask me anything about today’s products." };
  return { kind: "fb", a: rulesOf(d).fallback };
}
/** 中控弹幕的最终回复文字（原型 s7 reply） */
export function reply(d: Draft, u: string, q: string): { kind: Answer["kind"]; a: string; why?: string } {
  const r = answer(d, q);
  const a = r.a ? (r.kind === "qa" || r.kind === "ai" ? compose(d, u, q, r.a) : (rulesOf(d).name ? "@" + u + ", " : "") + r.a) : "";
  return { kind: r.kind, a, why: r.why };
}
