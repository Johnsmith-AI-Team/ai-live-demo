/* 复盘数据（原型 result.js 的 resModel / snapOf / resChanges / resQuestions）：按场次开始时间生成可重复的伪随机分时数据 */
import { INTERACTION_MODES, samplesOf, SCRIPTS } from "../../lib/data";
import { prodOf, voiceOf } from "../../lib/model";
import { byId, hostOf, save, sceneOf } from "../../lib/store";
import type { Draft, Session, SessionProduct } from "../../lib/types";
import type { BD, HostAt } from "../builder/data";

const RES_SHADE = ["rgb(27 27 25)", "rgb(90 90 84)", "rgb(154 154 146)", "rgb(207 207 200)"];
export const LIGHT = new Set([RES_SHADE[2], RES_SHADE[3]]);
export type Seg = { pid: string; a: number; b: number };
export type Ev = { m: number; ic: string; t: string; n?: number };
export type Model = ReturnType<typeof resModel>;

export function resModel(d: Draft, idx: number) {
  const s = d.sessions[idx]!;
  const others = d.sessions.filter((_, i) => i !== idx);
  let r = (s.start % 7919) / 7919; const rnd = () => { r = ((r * 9301 + 49297) % 233280) / 233280; return r; };
  const prods = s.products.map((p) => p.pid);
  const bySales: SessionProduct[] = [...s.products].sort((a, b) => b.sales - a.sales);
  const order = prods.length > 1 ? [...prods, ...bySales.slice(0, 2).map((p) => p.pid)] : prods;
  const seg: Seg[] = order.map((pid, i) => ({ pid, a: Math.round((i * s.mins) / order.length), b: Math.round(((i + 1) * s.mins) / order.length) }));
  const shade: Record<string, string> = {}; prods.forEach((pid, i) => (shade[pid] = RES_SHADE[i % RES_SHADE.length]!));
  const N = s.curve.length, minAt = (i: number) => Math.round((i / (N - 1)) * s.mins);
  const segAt = (mm: number) => seg.find((x) => mm >= x.a && mm < x.b) || seg[seg.length - 1]!;
  const maxC = Math.max(...s.curve);
  const viewers = s.curve.map((c) => Math.round((c / maxC) * s.viewers));
  const pw: Record<string, number> = {}; s.products.forEach((p) => (pw[p.pid] = (p.orders + 1) / (p.clicks + 2)));
  const spread = (tot: number, w: number[]) => { const t = w.reduce((a, b) => a + b, 0) || 1; let left = tot; return w.map((x, i) => { const v = i === w.length - 1 ? left : Math.round((tot * x) / t); left -= v; return Math.max(0, v); }); };
  const orders = spread(s.orders, s.curve.map((c, i) => c * pw[segAt(minAt(i)).pid]! * (0.7 + rnd() * 0.6)));
  const comments = spread(s.comments, s.curve.map((c) => c * (0.6 + rnd() * 0.8)));
  const peakI = s.curve.indexOf(maxC), cmI = comments.indexOf(Math.max(...comments));
  const events: Ev[] = [{ m: 2, ic: "sparkle", t: "“NEW” sticker on" }, { m: minAt(cmI), ic: "chat", t: "Q&A spike", n: comments[cmI] }];
  if (s.end === "Interrupted") events.push({ m: Math.round(s.mins * 0.62), ic: "alert", t: "Stream stopped" });
  else events.push({ m: Math.round(s.mins * 0.7), ic: "clock", t: "Flash deal banner" });
  const avg = (k: keyof Session) => (others.length ? others.reduce((a, x) => a + (x[k] as number), 0) / others.length : 0);
  const rank = [...d.sessions].sort((a, b) => b.sales - a.sales).indexOf(s) + 1;
  return { d, s, idx, others, seg, shade, N, minAt, segAt, series: { viewers, orders, comments } as Record<string, number[]>, peakI, events, avg, rank, bySales, num: d.sessions.length - idx, total: d.sessions.length };
}

export type Snap = { host: string | null; voice: string | null; scene: string; hostAt?: HostAt; banner: string; layout: string; interaction: string | null; products: string[]; scripts: Record<string, { open: string; points: string; use: string }>; platform: string | null; shop: string | null };
/** 开播时的配置；第一次看时冻结，之后改直播内容会显示为“已改动” */
export function snapOf(d: Draft, idx: number, persist = true): Snap {
  const s = d.sessions[idx]!;
  if (s.snap) return s.snap as Snap;
  const scripts: Snap["scripts"] = {};
  s.products.forEach((p) => { const c = d.scripts[p.pid] || (SCRIPTS as Record<string, { open: string; points: string; use: string }>)[p.pid] || { open: "", points: "", use: "" }; scripts[p.pid] = { open: c.open || "", points: c.points || "", use: c.use || "" }; });
  const banner = d.banner || sceneOf(d.scene)?.banner || "";
  s.snap = { host: s.host, voice: s.voice, scene: d.scene, hostAt: (d as BD).vis?.host && { ...(d as BD).vis!.host! }, banner, layout: d.layout, interaction: d.interaction, products: s.products.map((p) => p.pid), scripts, platform: s.platform, shop: s.shop };
  if (persist) save();
  return s.snap as Snap;
}

export type Change = { sec: string; k: string; was?: string; now: string; pid?: string };
export function resChanges(d: Draft, snap: Snap): Change[] {
  const ch: Change[] = [];
  const curBanner = d.banner || sceneOf(d.scene)?.banner || "";
  if (snap.host !== d.host) ch.push({ sec: "avatar", k: "Avatar", was: hostOf(snap.host)?.name, now: hostOf(d.host)?.name || "None" });
  if (snap.voice !== d.voice) ch.push({ sec: "avatar", k: "Voice", was: voiceOf(snap.voice)?.name, now: voiceOf(d.voice)?.name || "None" });
  if (snap.scene !== d.scene) ch.push({ sec: "visuals", k: "Scene", was: sceneOf(snap.scene)?.name, now: sceneOf(d.scene)?.name || "" });
  if (snap.banner !== curBanner) ch.push({ sec: "visuals", k: "Banner", was: `“${snap.banner}”`, now: curBanner ? `“${curBanner}”` : "No banner" });
  if (snap.interaction !== d.interaction) ch.push({ sec: "interact", k: "Replies", was: byId(INTERACTION_MODES, snap.interaction)?.name, now: byId(INTERACTION_MODES, d.interaction)?.name || "Not set" });
  const add = d.products.filter((p) => !snap.products.includes(p)), rm = snap.products.filter((p) => !d.products.includes(p));
  if (add.length || rm.length) ch.push({ sec: "products", k: "Products", was: `${snap.products.length} products`, now: [add.length ? `${add.length} added` : "", rm.length ? `${rm.length} removed` : ""].filter(Boolean).join(", ") });
  snap.products.filter((p) => d.products.includes(p)).forEach((p) => { const a = snap.scripts[p], b = d.scripts[p] || { open: undefined, points: undefined, use: undefined }; if (a && (a.open !== b.open || a.points !== b.points || a.use !== b.use)) ch.push({ sec: "scripts", k: "Script", pid: p, was: prodOf(p)?.name, now: "Edited since" }); });
  return ch;
}

export type Q = { q: string; n: number; how: "none" | "prepared" | "ai"; a?: string; i: number; added: boolean };
export function resQuestions(m: Model): Q[] {
  const { s, d } = m; const top = prodOf(m.bySales[0]!.pid)!, sec = prodOf((m.bySales[1] || m.bySales[0])!.pid)!;
  const region = d.region || (s.shop || "").split("·").pop()!.trim() || "my area";
  const SC = samplesOf(d.products);
  const th = (top as { theme?: string }).theme, ts = (sec as { theme?: string }).theme;
  const qs = [
    { q: th === "Beauty" ? `Is the ${top.name.toLowerCase()} okay for oily skin?` : `Does the ${top.name.toLowerCase()} come in other colours?`, n: 9, how: "none" },
    { q: `How long does shipping take to ${region}?`, n: 7, how: "none" },
    { q: `Is there a bundle with the ${sec.name.toLowerCase()} today?`, n: 5, how: "none" },
    { q: `Is the ${top.name.toLowerCase()} in stock?`, n: 11, how: "prepared", a: "Yes, it ships from our local warehouse within 24 hours." },
    { q: SC[3]!.q, n: 8, how: "ai", a: SC[3]!.a },
    ts === "Home & living"
      ? { q: `What size is the ${sec.name.toLowerCase()}?`, n: 6, how: "ai", a: `It is ${sec.variant.toLowerCase()}.` }
      : { q: `Is the ${sec.name.toLowerCase()} good for gifts?`, n: 6, how: "ai", a: "Yes, it comes in a gift-ready box, and we can add a card for free." },
    { q: SC[4]!.q, n: 4, how: "prepared", a: SC[4]!.a },
  ] as Q[];
  const added = (s.qaAdded as number[]) || [];
  qs.forEach((x, i) => { x.i = i; x.added = added.includes(i); });
  return qs;
}

export function applySnap(d: Draft, snap: Snap) {
  Object.assign(d, { host: snap.host, voice: snap.voice, scene: snap.scene, banner: snap.banner, interaction: snap.interaction, products: [...snap.products], sample: false });
  if (snap.layout) d.layout = snap.layout;
  const v = (d as BD).vis; if (v) { if (snap.hostAt) v.host = { ...snap.hostAt }; else delete v.host; }
  snap.products.forEach((p) => { d.scripts[p] = Object.assign({ enabled: true, weight: 60, loops: 2 }, d.scripts[p], snap.scripts[p], { ready: true }); });
}

/* 未回复的问题一键起草（老版本「互动分析 · 一键改进」）：AI 先给建议，改好、勾选后一起加进问答；拿不准的留给人写 */
export function aiDraft(q: string): string | null {
  if (/shipping|deliver/i.test(q)) return null;
  if (/oily skin/i.test(q)) return "Yes. It’s light and non-greasy, so it sits well on oily skin. Patch test first if your skin is sensitive.";
  if (/colou?rs?\b/i.test(q)) return "Today it comes in the colour you see on screen. Tap the bag to check what else is in stock.";
  if (/bundle/i.test(q)) return "There’s no set today, but put both in one order and the live deal covers them together.";
  return "Good question! Let me check and get back to you in the chat.";
}
