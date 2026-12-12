/* 直播中弹幕的自动回复（原型 Step 6 S6X.answer / compose / qaOf / rulesOf，Step 7 中控台复用）
   与 ④ 互动与问答用同一份本场问答数据 d.qa、回答规范 d.rules */
import { qaSeed } from "../../lib/data";
import { plain, prodOf, textOf } from "../../lib/model";
import type { Draft } from "../../lib/types";

const STOP = new Set(["the", "and", "you", "does", "this", "that", "with", "what", "how", "any", "are", "can", "for", "there", "your", "have", "has", "get", "its", "will", "about", "from", "like", "just", "please"]);
const words = (t: string) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOP.has(x));
const pname = (pid: string) => (prodOf(pid) || { name: "" }).name || "";

export type QaEntry = { id: string; q: string; sim: string[]; a: string; pub?: string; prods: string[]; bag: string; src?: string };
type Rules = { repeat: boolean; name: boolean; fallback: string; cut?: "pause" | "now" };
const RULES0: Rules = { repeat: true, name: true, fallback: "Good question! Let me check and come back to you." };

/** 示例：运费那条问答带一句公屏回复，演示「口播 + 评论区文字」两种回复（中控的示例弹幕里有人问运费） */
const PUB0 = "Delivery takes 3–5 working days 🚚";
export function qaOf(d: Draft): QaEntry[] {
  const x = d as Draft & { qa?: QaEntry[] };
  if (!x.qa) { const sd = qaSeed(d.products), on = (i: number) => !!sd.qp[i] && d.products.includes(sd.qp[i]!); x.qa = d.products.length ? sd.c.map((c, i) => ({ id: "q" + i, q: c.q, sim: (sd.sim[i] || []).slice(), a: c.a, pub: /shipping/i.test(c.q) ? PUB0 : undefined, prods: on(i) ? [sd.qp[i]!] : [], bag: on(i) && i === 0 ? sd.qp[i]! : "", src: "lib" })) : []; }
  return x.qa;
}
/** 始终返回同一个对象（只补缺省值），否则渲染中途再调一次会换掉对象，点开关改到的是旧的那份 */
export const rulesOf = (d: Draft): Rules => { const x = d as Draft & { rules?: Rules }; x.rules = Object.assign(x.rules || ({} as Rules), { ...RULES0, ...x.rules }); return x.rules; };
export const compose = (d: Draft, u: string, q: string, a: string) => { const r = rulesOf(d); return `${r.name ? "@" + u + ", " : ""}${r.repeat ? `you asked “${q}”${/[?!.]$/.test(q.trim()) ? "" : "."} ` : ""}${a}`; };
const pvLines = (d: Draft, pid: string) => (plain(textOf(d.scripts[pid])).match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean);

export type Answer = { kind: "qa" | "ai" | "talk" | "fb" | "none"; a?: string; pub?: string; why?: string };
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
  if (best && sc >= 60) return { kind: "qa", a: (best as QaEntry).a, pub: (best as QaEntry).pub?.trim() || undefined };
  if (mode === "qa") return { kind: "none", why: "No prepared answer matches. With Matched Q&A only, the host stays quiet." };
  const pid = d.products.find((p) => words(pname(p)).some((w) => ws.some((x) => x.slice(0, 5) === w.slice(0, 5))));
  // 问颜色时先正面回答，再接一句话术里的卖点（原型模拟商品知识）
  if (pid) { const L = pvLines(d, pid); if (/\b(black|white|colou?rs?)\b/i.test(text)) return { kind: "ai", a: `Yes, it comes in black and sand, and both are in stock. ${L[0] || ""}`.trim() }; return { kind: "ai", a: L[1] || L[0] || `The ${pname(pid).toLowerCase()} is one of my favourites.` }; }
  if (/^(hi|hey|hello|yo|good (morning|evening))\b/i.test(text.trim())) return { kind: "talk", a: "Hi! Welcome in. Ask me anything about today’s products." };
  return { kind: "fb", a: rulesOf(d).fallback };
}
/** 中控弹幕的最终回复文字（原型 s7 reply） */
export function reply(d: Draft, u: string, q: string): { kind: Answer["kind"]; a: string; pub?: string; why?: string } {
  const r = answer(d, q);
  const a = r.a ? (r.kind === "qa" || r.kind === "ai" ? compose(d, u, q, r.a) : (rulesOf(d).name ? "@" + u + ", " : "") + r.a) : "";
  return { kind: r.kind, a, pub: r.pub, why: r.why };
}
