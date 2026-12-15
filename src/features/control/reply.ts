/* 直播中弹幕的自动回复（原型 Step 6 S6X.answer / compose / qaOf / rulesOf，Step 7 中控台复用）
   与 ④ 互动与问答用同一份本场问答数据 d.qa、回答规范 d.rules */
import { qaSeed } from "../../lib/data";
import { cloneOn, money, pickClip, prodOf, whatOf } from "../../lib/model";
import type { Draft } from "../../lib/types";
import { kb, kParts } from "../library/kb-data";

const STOP = new Set(["the", "and", "you", "does", "this", "that", "with", "what", "how", "any", "are", "can", "for", "there", "your", "have", "has", "get", "its", "will", "about", "from", "like", "just", "please"]);
const words = (t: string) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOP.has(x));
const pname = (pid: string) => (prodOf(pid) || { name: "" }).name || "";

export type QaEntry = { id: string; q: string; sim: string[]; a: string; pub?: string; prods: string[]; bag: string; src?: string };
type Rules = { repeat: boolean; name: boolean; fallback: string; cut?: "pause" | "now" };
export const FALLBACK = "Good question! Let me check and come back to you.";
const RULES0: Rules = { repeat: true, name: true, fallback: FALLBACK };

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

/** AI 回答用到的知识：通用问答、商品知识、通用知识、品牌资料（本场问答没匹配上时按这个顺序找） */
export type KnowSrc = "faq" | "ai" | "doc" | "brand";
export type Answer = { kind: "qa" | "ai" | "talk" | "fb" | "none"; a?: string; pub?: string; why?: string; src?: KnowSrc; e?: QaEntry };
const score = (ws: string[], qq: string) => { const a = words(qq); if (!a.length || !ws.length) return 0; const hit = a.filter((y) => ws.some((x) => x.slice(0, 5) === y.slice(0, 5))).length; return Math.round((hit / Math.max(a.length, ws.length)) * 100); };
export const first2 = (t: string) => (t.match(/[^.!?]+[.!?]+/g) || [t]).slice(0, 2).join(" ").trim();
const DOC_HINT: Array<[RegExp, RegExp]> = [[/ship|deliver|arriv/i, /ship/i], [/return|refund|exchange|fit/i, /return/i], [/pay|cash|card|cod\b/i, /pay/i], [/warrant|broke|break|repair|after/i, /warrant|after/i]];
/** 一件商品的知识里找答案：先对问答，再看问的是价格、款式，再按卖点里最贴的一句；都没有返回 null */
export function fromProduct(pid: string, text: string, ws: string[] = words(text)): string | null {
  const p = prodOf(pid)!, k = kParts(pid);
  const own = new Set(words(p.name).map((w) => w.slice(0, 5)));
  const ask = ws.filter((w) => !own.has(w.slice(0, 5)));
  let qa = null as (typeof k.qa)[number] | null, sc = 0;
  k.qa.forEach((x) => { const v = score(ask, x.q); if (v > sc) { sc = v; qa = x; } });
  if (qa && sc >= 50) return (qa as (typeof k.qa)[number]).a;
  if (/how much|price|cost|\$/i.test(text) && p.price) return p.stock === 0 ? `It’s ${money(p.price)}, but it’s sold out right now.` : `It’s ${money(p.price)} today.`;
  if (/\b(colou?rs?|black|white|size|sizes|come in|variant)\b/i.test(text) && p.variant) { const v = p.variant.replace(/\s*·\s*/g, ", "); return `This one is ${v.charAt(0).toLowerCase() + v.slice(1)}.`; }
  if (!k.points.length) return null;
  const hit = (x: string) => words(x).filter((w) => ask.some((y) => y.slice(0, 5) === w.slice(0, 5))).length;
  const best = k.points.reduce((a, b) => (hit(b) > hit(a) ? b : a), k.points[0]!);
  // 问的是值不值、好在哪（没对上具体词）：讲第一条卖点
  if (hit(best) || /\b(worth|good|why|tell|about|recommend|any good|made of|material)\b/i.test(text)) return best;
  return null;
}
function fromKnowledge(d: Draft, text: string, ws: string[]): Answer | null {
  const K = kb();
  // 1. 通用问答（关了「自动回复」的不拿来答）
  let best = null as (typeof K.faq)[number] | null, sc = 0;
  K.faq.filter((f) => f.auto && f.a.trim()).forEach((f) => [f.q, ...f.sim].forEach((qq) => { const v = score(ws, qq); if (v > sc) { sc = v; best = f; } }));
  if (best && sc >= 50) return { kind: "ai", a: (best as (typeof K.faq)[number]).a, src: "faq" };
  // 2. 商品知识（会议议题 2.4：照商品知识答，不再从话术里摘句子；知识里没有的就不编，往下找或兜底）
  const pid = d.products.find((p) => words(pname(p)).some((w) => ws.some((x) => x.slice(0, 5) === w.slice(0, 5))));
  if (pid) { const a = fromProduct(pid, text, ws); if (a) return { kind: "ai", a, src: "ai" }; }
  // 3. 通用知识（发货、退换、付款、售后；自己新建的按标题对）
  const hint = DOC_HINT.find(([q]) => q.test(text));
  const docs = K.docs.filter((x) => x.on && x.body.trim());
  const doc = (hint && docs.find((x) => hint[1].test(x.t))) || docs.find((x) => words(x.t).some((w) => ws.includes(w)));
  if (doc) return { kind: "ai", a: first2(doc.body), src: "doc" };
  // 4. 品牌资料
  if (/\b(brand|who (makes|made)|where .* from|your (shop|store|company)|handmade|made by)\b/i.test(text) && (K.brand.story || K.brand.line)) return { kind: "ai", a: first2(K.brand.story || K.brand.line), src: "brand" };
  return null;
}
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
  if (best && sc >= 60) return { kind: "qa", a: (best as QaEntry).a, pub: (best as QaEntry).pub?.trim() || undefined, e: best as QaEntry };
  if (mode === "qa") return { kind: "none", why: "No prepared answer matches. With Matched Q&A only, the host stays quiet." };
  const k = fromKnowledge(d, text, ws); if (k) return k;
  if (/^(hi|hey|hello|yo|good (morning|evening))\b/i.test(text.trim())) return { kind: "talk", a: "Hi! Welcome in. Ask me anything about today’s products." };
  return { kind: "fb", a: rulesOf(d).fallback };
}
/** 中控弹幕的最终回复文字（原型 s7 reply）；复刻主播回答时，按问题挑到的片段一并带上（clip：片段名，cw：拍的是什么） */
export function reply(d: Draft, u: string, q: string): { kind: Answer["kind"]; a: string; pub?: string; why?: string; src?: KnowSrc; clip?: string; cw?: string } {
  const r = answer(d, q);
  const a = r.a ? (r.kind === "qa" || r.kind === "ai" ? compose(d, u, q, r.a) : (rulesOf(d).name ? "@" + u + ", " : "") + r.a) : "";
  const pk = cloneOn(d) && (r.kind === "qa" || r.kind === "ai") ? (r.e ? pickClip(d, [q, r.e.q, ...r.e.sim], r.e.prods[0]) : pickClip(d, [q])) : null;
  return { kind: r.kind, a, pub: r.pub, why: r.why, src: r.src, clip: pk?.c ? pk.c.name.replace(/\.(mp4|mov)$/i, "") : undefined, cw: pk?.c ? whatOf(pk.c) : undefined };
}

