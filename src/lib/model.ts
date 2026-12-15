/* 直播内容的判定逻辑：原型 core.js 打底，再叠 builder2 / Step 3 / Step 5 / Step 7 / polish 的改写，这里是叠完之后的最终版本。
   需要给用户看的说明一律返回 Msg（见 i18n.tsx），由组件翻译。 */
import { FLAG_WORDS, HOSTS, INTERACTION_MODES, MORE_SHOPS, PRODUCTS, SCRIPTS, SHOP_OPTIONS, VOICES } from "./data";
import { lb, m, type Msg, uiLocale } from "./i18n";
import { byId, hostOf, localISO, now, S, sceneOf } from "./store";
import type { Draft, Platform, Script, ShopOption } from "./types";

export type Product = (typeof PRODUCTS)[number] & { local?: boolean; points?: string; src?: string };
export const prodOf = (id: string | null | undefined) => byId(PRODUCTS as Product[], id);
export const voiceOf = (id: string | null | undefined) => byId(VOICES, id);
export const money = (n: number) => "$" + Number(n).toFixed(2).replace(/\.00$/, "");
export const PROD_BG: Record<string, string> = { "Home & living": "rgb(243 235 224)", Electronics: "rgb(230 233 239)", Beauty: "rgb(244 230 230)" };

/* ---------- 话术文本 ---------- */
// 富文本里的停顿 ⟦p:…⟧、发音 ⟦s:词|读法⟧、近景 ⟦c:…⟧ 标记，算字数和查敏感词时去掉
export const plain = (t: string | undefined) => (t || "").replace(/⟦p:[^⟧]*⟧/g, " ").replace(/⟦s:([^|⟧]*)\|[^⟧]*⟧/g, "$1").replace(/⟦c:[^⟧]*⟧/g, " ").replace(/\s+/g, " ").trim();
export const textOf = (s: Script | undefined) => (s ? ((s as Script & { text?: string }).text != null ? (s as Script & { text?: string }).text! : [s.open, s.points, s.use].filter(Boolean).join(" ")) : "");
export function scriptText(s: Script | undefined) {
  const x = s as (Script & { text?: string }) | undefined;
  if (x && x.text != null) return plain(x.text);
  return x ? [x.open, x.points, x.use].join(" ") : "";
}
/** 命中的敏感词（白名单里的不算） */
/** 开播失败原因：界面上用 control.why 翻译 */
export const WHY_KEY: Record<string, string> = { "The voice service didn’t respond in time": "voice", "Your TikTok sign-in expired": "signin", "Your TikTok sign-in expired 12 minutes before the start.": "signinStart", "Setup wasn’t finished at the start time": "setupLate" };
export const whyMsg = (why: string): Msg => (WHY_KEY[why] ? m("control.why." + WHY_KEY[why]) : why);
/** 平台给的场次 ID（Shopee）/ 直播间号（TikTok）：开播时记下的优先；预置的直播中场次没有开播记录，按 id 算一个固定值 */
/** 开播失败发生的时间：优先用这次开播流程的开始时间，其次是预置的失败时间 */
export const failedAt = (d: Draft): number => Number((d.prep as { t0?: number } | undefined)?.t0 || d.errAt || d.updated);
export function liveIdOf(d: Draft): string {
  const tt = d.platform === "TikTok", P = d.prep as { sid?: string; room?: string } | undefined;
  if (!tt && d.sessionId) return d.sessionId as string;
  if (P && (tt ? P.room : P.sid)) return (tt ? P.room : P.sid)!;
  let h = 7; for (const c of d.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = String(h).padStart(10, "0");
  return tt ? `7314 ${n.slice(0, 4)} ${n.slice(4, 8)}` : `LS-${n.slice(-6)}`;
}
export function flagged(text: string) {
  const t = (text || "").toLowerCase();
  const allow = S.allow || [];
  return FLAG_WORDS.filter((w) => t.includes(w)).filter((w) => !allow.includes(w));
}
export const scriptReady = (s: Script | undefined) => !!s && !!s.enabled && s.ready !== false && !flagged(scriptText(s)).length;
export const freshScript = (pid: string): Script => Object.assign({ enabled: true, weight: 60, loops: 2 }, SCRIPTS[pid as keyof typeof SCRIPTS]);

/* ---------- 复刻主播片段 ---------- */
/** links：绑定到的直播元素，p:商品 / b:插播；一个片段可绑多处，一个元素也可绑多段。pid 是第一个绑定的商品，给旧代码读。
    主动互动（g:）不换画面、不绑片段：嘴上回应，画面接着播当前商品。
    问答不直接绑（会议 6.4）：片段写清「拍的是什么」（what），被问到时按问题挑；手动指定过的问法记在 asks 上，跨场生效 */
export type Clip = { id: string; name: string; dur: string; st: "ready" | "review" | "failed" | "notcloned" | "uploading" | "training"; pid: string | null; mb: number; general?: boolean; why?: string; links?: string[]; pg?: number; auto?: boolean; tr?: boolean; what?: string; asks?: string[]; main?: boolean; ai?: AiHold };
/** AI 生成的「拿着讲」：动作跟着话术一句一句来（lines 是生成时的话术，acts 是每句的动作）；tech 是生成时用的哪一代技术 */
export type HoldAct = "lift" | "close" | "turn" | "wide";
export type AiHold = { t0: number; q: number; tech: number; size: number; pose: number; lines: string[]; acts: HoldAct[] };
const CUTS = ["Closeup", "Pour", "Detail", "Hands_On", "Unbox", "Angle"];
export const isClone = (h: { kind?: string } | undefined) => !!h && (h.kind === "Clone" || h.kind === "Custom");
/** 这场用的是复刻主播：训练中也算，片段可以先绑；开播要等主播练好（见开播检查） */
export const cloneOn = (d: Draft) => isClone(hostOf(d.host));
/** 能排进讲解、能绑的片段：已就绪，或者还在训练 / 审核（练好前预览先用训练中的画面） */
export const clipUsable = (c: Clip) => c.st === "ready" || c.st === "training" || c.st === "review";
export function clipsFor(hid: string): Clip[] {
  const st = S as unknown as { clips?: Record<string, Clip[]>; clipSeed?: Record<string, number> };
  st.clips = st.clips || {};
  if (!st.clips[hid]) st.clips[hid] = [
    { id: "c1", name: "Mug_Closeup_01.mp4", dur: "0:18", st: "ready", pid: "p1", mb: 86 },
    { id: "c2", name: "Kettle_Pour_02.mp4", dur: "0:24", st: "ready", pid: "p2", mb: 112 },
    { id: "c3", name: "Ceramic_Bowl_Stack_05.mp4", dur: "0:15", st: "ready", pid: null, mb: 74 },
    { id: "c4", name: "Towel_Fold_03.mp4", dur: "0:21", st: "review", pid: "p4", mb: 98 },
    { id: "c5", name: "Greeting_General.mp4", dur: "0:09", st: "ready", pid: null, general: true, mb: 41 },
    { id: "c6", name: "Face_Cream_Apply.mp4", dur: "0:27", st: "failed", pid: "p8", mb: 130, why: "Face not clear in 0:12–0:18" },
    { id: "c7", name: "Serum_Drops_01.mp4", dur: "0:12", st: "notcloned", pid: null, mb: 55 },
  ];
  const l = st.clips[hid]!;
  seedWhat(hid, l);
  st.clipSeed = st.clipSeed || {};
  if (!st.clipSeed[hid] && !(l as unknown as { s5?: boolean }).s5) {
    (PRODUCTS as Product[]).filter((p) => !p.local).forEach((p, i) => {
      const w = p.name.split(" ").filter((x) => x.length > 3).map((x) => x[0]!.toUpperCase() + x.slice(1)).join("_");
      [0, 1].forEach((k) => {
        if (k && i % 3) return;
        const name = `${w}_${CUTS[(i + k) % CUTS.length]}_0${k + 1}.mp4`;
        if (!l.find((c) => c.name === name)) l.push({ id: "k" + i + k, name, dur: `0:${10 + ((i * 7 + k * 5) % 20)}`, st: i === 9 && k === 0 ? "review" : "ready", pid: null, mb: 40 + i * 3 });
      });
    });
    st.clipSeed[hid] = 1;
  }
  seedFk(hid, l);
  return l;
}
/* ---------- 片段拍的是什么、被问到时播哪段（会议 6.4） ---------- */
const WHAT0: Record<string, string> = {
  "Mug_Closeup_01.mp4": "Close-up of the glaze", "Mug_Black_Glaze_02.mp4": "Black glaze, in hand", "Kettle_Pour_02.mp4": "Pouring hot water",
  "Ceramic_Bowl_Stack_05.mp4": "Stacking the bowls", "Towel_Fold_03.mp4": "Folding the towel", "Greeting_General.mp4": "Waving hello, no product",
  "Face_Cream_Apply.mp4": "Applying the cream", "Serum_Drops_01.mp4": "Serum drops on the hand",
};
/** 第二版片段数据：写上「拍的是什么」，补一段黑色釉面的马克杯（演示「能看下黑色的吗」）；片段上旧的问答绑定迁成问法 */
function seedWhat(hid: string, l: Clip[]) {
  const st = S as unknown as { clipV?: Record<string, number> };
  st.clipV = st.clipV || {};
  if ((st.clipV[hid] || 0) >= 2) return;
  l.forEach((c) => { if (c.what === undefined && WHAT0[c.name]) c.what = WHAT0[c.name]; });
  const at = l.findIndex((c) => c.name === "Mug_Closeup_01.mp4");
  if (at >= 0 && !l.some((c) => c.name === "Mug_Black_Glaze_02.mp4")) l.splice(at + 1, 0, { id: "c8", name: "Mug_Black_Glaze_02.mp4", dur: "0:14", st: "ready", pid: "p1", mb: 68, what: WHAT0["Mug_Black_Glaze_02.mp4"], links: ["p:p1"] });
  // 旧的 q: 绑定：问答 ID 每场都从 q0 起，分不清是哪一场的；取最近改过、用这位主播、有这条问答的那场，把问题记成问法
  const drafts = ((S as unknown as { drafts?: Draft[] }).drafts || []).filter((d) => d.host === hid).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  l.forEach((c) => {
    const qk = (c.links || []).filter((k) => k.startsWith("q:")); if (!qk.length) return;
    qk.forEach((k) => { const q = drafts.map((d) => qaList(d).find((x) => x.id === k.slice(2))).find(Boolean); if (q && q.q.trim()) addAsk(c, q.q); });
    c.links = (c.links || []).filter((k) => !k.startsWith("q:"));
  });
  st.clipV[hid] = 2;
}
/** 复刻创建流程的演示数据：几段已经练好、名字就是商品的视频，给它们打上商品标签（一次） */
function seedFk(hid: string, l: Clip[]) {
  const st = S as unknown as { fkSeed2?: Record<string, number> };
  st.fkSeed2 = st.fkSeed2 || {};
  if (st.fkSeed2[hid]) return;
  // Alex 和其他自己的主播拍过的商品不一样，演示「只能复刻这位主播的视频」
  const alex = hid === "alex";
  const MAP: Record<string, string> = alex ? { k30: "p4", k40: "p5", k60: "p7", k120: "p13", k160: "p17" } : { k10: "p2", k50: "p6", k70: "p8", k80: "p9", k140: "p15" };
  if (!alex) l.forEach((c) => { if (c.id === "c1" || c.id === "c8" || c.id === "c2") { c.links = []; c.pid = null; } });
  l.forEach((c) => { const p = MAP[c.id]; if (p && !linksOf(c).length) { c.links = ["p:" + p]; c.pid = p; } });
  st.fkSeed2[hid] = 1;
}
/** 没写「拍的是什么」时按文件名先填：Stoneware_Closeup_01.mp4 → Stoneware close-up */
export function autoWhat(name: string) {
  const w = name.replace(/\.(mp4|mov)$/i, "").split(/[_\-\s]+/).filter((x) => x && !/^\d+$/.test(x)).map((x) => x.toLowerCase().replace(/^closeup$/, "close-up"));
  const s = w.join(" ").replace(/\bhands on\b/, "in hand");
  return s ? s[0]!.toUpperCase() + s.slice(1) : "";
}
export const whatOf = (c: Clip) => (c.what ?? autoWhat(c.name)).trim();
const STOPW = new Set(["the", "and", "you", "does", "this", "that", "with", "what", "how", "any", "are", "can", "for", "there", "your", "have", "has", "get", "its", "will", "about", "from", "like", "just", "please", "show", "see", "look", "one", "come", "comes", "some", "me"]);
const qWords = (t: string) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOPW.has(x));
const same = (a: string, b: string) => a.slice(0, 5) === b.slice(0, 5);
const overlap = (a: string[], b: string[]) => a.filter((x) => b.some((y) => same(x, y))).length;
const simScore = (a: string, b: string) => { const x = qWords(a), y = qWords(b); return x.length && y.length ? Math.round((overlap(x, y) / Math.max(x.length, y.length)) * 100) : 0; };
export const normAsk = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
type QaLite = { id: string; q: string; sim?: string[]; prods?: string[] };
const qaList = (d: Draft) => (d as Draft & { qa?: QaLite[] }).qa || [];
function addAsk(c: Clip, q: string) { const n = normAsk(q); if (!n) return; c.asks = c.asks || []; if (!c.asks.some((a) => normAsk(a) === n)) c.asks.push(q.trim()); }
export type ClipPick = { c: Clip | null; how: "ask" | "what" | "keep"; pid: string | null };
/** 被问到时播哪段：
    1. 某段片段记过这个问法（手动指定过，跨场生效）→ 播它；
    2. 问到的商品（问答关联的，或者话里提到的）的片段里，「拍的是什么」和问题最贴的一段；
    3. 都没有 → 接着播当前画面（见 idleClips） */
export function pickClip(d: Draft, qs: string[], pid?: string | null, noAsk = false): ClipPick {
  const all = qs.filter(Boolean).join(" ");
  const p = pid || d.products.find((x) => { const n = qWords(prodOf(x)?.name || ""); return n.length > 0 && overlap(n, qWords(all)) > 0; }) || null;
  if (!cloneOn(d)) return { c: null, how: "keep", pid: p };
  const pool = clipsFor(d.host!).filter((c) => clipUsable(c) && !c.general);
  let best: Clip | null = null, sc = 0;
  pool.forEach((c) => (c.asks || []).forEach((a) => qs.forEach((q) => { const v = normAsk(a) === normAsk(q) ? 100 : simScore(a, q); if (v > sc) { sc = v; best = c; } })));
  if (best && sc >= 60 && !noAsk) return { c: best, how: "ask", pid: p };
  if (p) {
    const pn = qWords(prodOf(p)?.name || ""), ws = qWords(all).filter((w) => !pn.some((y) => same(w, y)));
    let bw: Clip | null = null, bs = 0;
    clipsFor(d.host!).filter((c) => clipUsable(c) && linksOf(c).includes("p:" + p)).forEach((c) => { const v = overlap(ws, qWords(whatOf(c)).filter((w) => !pn.some((y) => same(w, y)))); if (v > bs) { bs = v; bw = c; } });
    if (bw) return { c: bw, how: "what", pid: p };
  }
  return { c: null, how: "keep", pid: p };
}
/** 本场某条问答被问到时播哪段 */
export function qaPick(d: Draft, id: string): ClipPick {
  const q = qaList(d).find((x) => x.id === id);
  return q ? pickClip(d, [q.q, ...(q.sim || [])], q.prods?.[0]) : { c: null, how: "keep", pid: null };
}
/** 手动指定过的那段（记着这个问法的片段） */
export const askedClip = (d: Draft, q: string) => { const n = normAsk(q); return n && cloneOn(d) ? clipsFor(d.host!).find((c) => (c.asks || []).some((a) => normAsk(a) === n)) : undefined; };
/** 「换一段」：把这个问法记到选中的片段上，以后这么问都播它；id 为空就改回按问题自动挑 */
export function setAsk(d: Draft, q: string, id: string | null) {
  const n = normAsk(q); if (!n) return;
  clipsFor(d.host!).forEach((c) => {
    if (c.asks) c.asks = c.asks.filter((a) => normAsk(a) !== n);
    if (c.id === id) addAsk(c, q);
    if (c.asks && !c.asks.length) delete c.asks;
  });
}
export function dropAsk(c: Clip, a: string) { c.asks = (c.asks || []).filter((x) => x !== a); if (!c.asks.length) delete c.asks; }
export const linksOf = (c: Clip): string[] => {
  if (!c.links) c.links = c.pid ? ["p:" + c.pid] : [];
  if (c.links.some((k) => k.startsWith("g:"))) c.links = c.links.filter((k) => !k.startsWith("g:"));
  return c.links;
};
const syncPid = (c: Clip) => { const p = linksOf(c).find((k) => k.startsWith("p:")); c.pid = p ? p.slice(2) : null; };
/** 某个直播元素绑定的片段（按片段库顺序播放） */
export const clipsOfEl = (d: Draft, key: string): Clip[] => {
  if (!cloneOn(d) || key.startsWith("g:")) return [];
  if (key.startsWith("q:")) { const p = qaPick(d, key.slice(2)); return p.c ? [p.c] : []; }
  // 复刻视频（创建流程 D1）：一件商品只播选定的那一段复刻视频；选了「用 AI 主播」就不播
  if (key.startsWith("p:")) { const c = fkOf(d, key.slice(2)); return c ? [c] : []; }
  return clipsFor(d.host!).filter((c) => c.st !== "notcloned" && linksOf(c).includes(key));
};

/* ---------- 复刻视频（创建流程 D1）：商品视频属于一位主播 + 一件商品，只有「可以使用」的能复刻 ---------- */
/** 这位主播下这件商品可以使用的复刻视频，新的在前；主播自己也要练好 */
export function fkVids(hid: string | null | undefined, pid: string): Clip[] {
  const h = hostOf(hid) as { id: string; kind?: string; status?: string } | undefined;
  if (!h || !isClone(h) || h.status !== "Ready") return [];
  return clipsFor(h.id).filter((c) => c.st === "ready" && !c.general && !c.main && linksOf(c).includes("p:" + pid));
}
/** 这位主播有复刻视频的商品 */
export function fkProdIds(hid: string | null | undefined): string[] {
  const h = hostOf(hid) as { id: string; kind?: string; status?: string } | undefined;
  if (!h || !isClone(h) || h.status !== "Ready") return [];
  return [...new Set(clipsFor(h.id).filter((c) => c.st === "ready" && !c.general && !c.main).flatMap((c) => linksOf(c).filter((k) => k.startsWith("p:")).map((k) => k.slice(2))))]
    .filter((p) => (PRODUCTS as { id: string }[]).some((x) => x.id === p));
}
export const hasFk = (hid: string | null | undefined) => fkProdIds(hid).length > 0;
/** 这场里每件商品的选择：视频 id，或 "ai"（不用复刻视频）；没选过 = 默认用最新的那段 */
export const fkMap = (d: Draft) => ((d.fk as Record<string, string> | undefined) || {});
export function setFk(d: Draft, pid: string, v: string | null) {
  const o = { ...fkMap(d) };
  if (v == null) delete o[pid]; else o[pid] = v;
  d.fk = o;
}
export function fkOf(d: Draft, pid: string): Clip | undefined {
  const l = fkVids(d.host, pid); if (!l.length) return undefined;
  const k = fkMap(d)[pid]; if (k === "ai") return undefined;
  return l.find((c) => c.id === k) || l[0];
}
/** 这场里用复刻视频的商品 */
export const fkProds = (d: Draft) => d.products.filter((p) => fkOf(d, p));
/** 用了哪些视频：画面那一步确认过的就是这一组，变了要重新确认 */
export const fkSig = (d: Draft) => fkProds(d).map((p) => p + ":" + fkOf(d, p)!.id).join(",");
export const clipOfP = (d: Draft, pid: string) => clipsOfEl(d, "p:" + pid)[0];
/* 训练视频（会议 6.9）：本身就是一段不拿商品的画面，默认当通用片段用；片段库里设了别的通用片段就用那段 */
type Vid = { n: string; d: number };
const MAINS = new Map<string, Clip>();
export function mainClip(hid: string): Clip {
  const st = S as unknown as { trainVids?: Record<string, Vid[]>; trainClips?: Vid[]; mainVid?: Record<string, string> };
  const v = st.trainVids?.[hid] || (hid === "you" && st.trainClips?.length ? st.trainClips : null);
  const name = v?.[0]?.n || (st.mainVid?.[hid] || "").split(" · ")[0] || (hid === "alex" ? "Alex_Live_1202_full.mp4" : `${hostOf(hid)?.name.replace(/\W+/g, "_") || "Host"}_Training.mp4`);
  const tot = v ? Math.round(v.reduce((a, x) => a + x.d, 0)) : 0;
  const dur = tot ? `${Math.floor(tot / 60)}:${String(tot % 60).padStart(2, "0")}` : (st.mainVid?.[hid] || "").split(" · ")[1] || (hid === "alex" ? "8:42" : "3:20");
  let c = MAINS.get(hid);
  if (!c) { c = { id: "main", name, dur, st: "ready", pid: null, mb: 0, main: true, what: "Training video, no product" }; MAINS.set(hid, c); }
  c.name = name; c.dur = dur;
  return c;
}
/** 设成通用的那段（没设就是空，播训练视频） */
export const setGeneral = (hid: string) => clipsFor(hid).find((c) => c.general && clipUsable(c));
/** 没绑片段时播的通用片段：设了就用那段，没设就用训练视频 */
export const generalClip = (d: Draft) => (cloneOn(d) ? setGeneral(d.host!) || mainClip(d.host!) : undefined);
/** 没绑片段时播什么：排好的段落（商品、插播）播通用片段；临时插进来的回应（问答、互动）接着播当前商品的片段，
    当前商品也没有片段再播通用片段。curPid 是这时正在讲的商品（问答取它关联的第一个商品，没有就取第一个商品） */
export function idleClips(d: Draft, key: string, curPid?: string | null): Clip[] {
  const g = generalClip(d);
  if (/^[qg]:/.test(key)) {
    const pid = curPid || d.products[0];
    const pc = pid ? clipsOfEl(d, "p:" + pid).filter(clipUsable) : [];
    if (pc.length) return pc;
  }
  return g ? [g] : [];
}
export function setClipLinks(d: Draft, key: string, ids: string[]) {
  clipsFor(d.host!).forEach((c) => {
    const l = linksOf(c), on = ids.includes(c.id), had = l.includes(key);
    if (on && !had) l.push(key);
    if (!on && had) l.splice(l.indexOf(key), 1);
    syncPid(c);
  });
}
export function addClipLink(c: Clip, key: string) { const l = linksOf(c); if (!l.includes(key)) l.push(key); syncPid(c); }
export function dropClipLink(c: Clip, key: string) { const l = linksOf(c); const i = l.indexOf(key); if (i >= 0) l.splice(i, 1); syncPid(c); }
/** 商品换了 ID（合并 SKU）时，片段上的绑定跟着换 */
export function moveClipLinks(from: string, to: string) {
  const all = (S as unknown as { clips?: Record<string, Clip[]> }).clips || {};
  Object.values(all).forEach((l) => l.forEach((c) => { const ls = linksOf(c), i = ls.indexOf("p:" + from); if (i >= 0) { if (ls.includes("p:" + to)) ls.splice(i, 1); else ls[i] = "p:" + to; } syncPid(c); }));
}
export const clipSecs = (c: { dur: string }) => { const [a, b] = c.dur.split(":").map(Number); return Math.max(1, (a || 0) * 60 + (b || 0)); };
/** 多段片段排进一段讲解：按片段时长等比分配，片段比自己那格短就来回播（和 next/apps/web 时间轴一致） */
export type Slot = { c: Clip; a: number; b: number };
export function clipSlots(clips: Clip[], total: number): Slot[] {
  const ok = clips.filter(clipUsable); if (!ok.length || total <= 0) return [];
  const sum = ok.reduce((x, c) => x + clipSecs(c), 0); let a = 0;
  return ok.map((c) => { const b = a + (clipSecs(c) / sum) * total; const sl = { c, a, b }; a = b; return sl; });
}
export function clipAt(slots: Slot[], t: number): { c: Clip; t: number } | null {
  const sl = slots.find((x) => t >= x.a && t < x.b) || slots[slots.length - 1]; if (!sl) return null;
  const d = clipSecs(sl.c), u = Math.max(0, t - sl.a), k = Math.floor(u / d), r = u - k * d;
  return { c: sl.c, t: k % 2 ? d - r : r };
}

/** 某个商品话术上的问题（英文原文，界面上用 label() 翻译） */
export function probs(d: Draft, pid: string): string[] {
  const s = d.scripts[pid]; const out: string[] = [];
  if (!s || !s.enabled) return out;
  if (!plain(textOf(s))) out.push("No script");
  if (flagged(scriptText(s)).length) out.push("Flagged word");
  if (s.changed) out.push("Product page changed");
  const c = clipOfP(d, pid); if (c && c.st === "failed") out.push("Clip failed");
  return out;
}
export const unconfirmed = (d: Draft) => d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled && d.scripts[p]!.ready === false);

/* ---------- 各步状态（1.0 STEPS 口径，Step 3 补了「已连接但没选店铺」） ---------- */
export type StepSt = { done: boolean; attn?: boolean; wait?: boolean; msg?: Msg };
export const STEP_IDS = ["platform", "products", "avatar", "visuals", "script", "interact", "review", "launch"] as const;
export function stepState(d: Draft, id: string): StepSt {
  if (id === "platform" && d.platform && S.conn[d.platform] && !d.shop) return { done: false, msg: m("common.st.pickShop") };
  const conn = d.platform && d.shop && S.conn[d.platform];
  switch (id) {
    case "platform":
      if (!d.platform) return { done: false, msg: m("common.st.choosePlatform") };
      if (!conn) return { done: false, msg: m("common.st.connectShop", { platform: d.platform }) };
      return { done: true };
    case "products":
      if (!d.products.length) return { done: false, msg: m("common.st.addOneProduct") };
      if (d.sample) return { done: false, attn: true, msg: m("common.st.replaceSample") };
      return { done: true };
    case "avatar": {
      if (!d.host || !d.voice) return { done: false, msg: m("common.st.chooseAvatarVoice") };
      const h = hostOf(d.host)!, v = voiceOf(d.voice)!;
      if (h.gender !== v.gender) return { done: false, attn: true, msg: m("common.st.mismatch") };
      if (h.status !== "Ready") return isClone(h) ? { done: false, wait: true, msg: m("common.st.trainingN", { n: (h as { progress?: number }).progress ?? 0 }) } : { done: false, attn: true, msg: m("common.st.training") };
      return { done: true };
    }
    case "visuals": return d.scene ? { done: true } : { done: false, msg: m("common.st.pickLook") };
    case "script": {
      const en = d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled);
      if (!en.length) return { done: false, msg: m("common.st.turnOnScript") };
      const bad = en.filter((p) => flagged(scriptText(d.scripts[p])).length);
      if (bad.length) return { done: false, attn: true, msg: m(bad.length > 1 ? "common.st.flaggedN" : "common.st.flagged1", { n: bad.length }) };
      return { done: true };
    }
    case "interact": return d.interaction ? { done: true } : { done: false, msg: m("common.st.chooseReplies") };
    case "review": {
      const pend = STEP_IDS.slice(0, 6).filter((s) => !stepState(d, s).done);
      if (pend.length) return { done: false, msg: m(pend.length > 1 ? "common.st.itemsLeftN" : "common.st.itemsLeft1", { n: pend.length }) };
      return d.reviewed ? { done: true } : { done: false, msg: m("common.st.finalCheck") };
    }
    case "launch":
      if (d.live === "live") return { done: true, msg: m("common.st.liveNow") };
      if (d.live === "scheduled") return { done: true, msg: m("common.st.scheduled") };
      return { done: false, msg: m("common.st.goLiveOrSchedule") };
  }
  return { done: true };
}

/** 默认自动关播：按剩余时长给，新客试播 60 分钟时第一场默认 1 小时，不会一开播就提示时长不够 */
export const defEnd = () => (S.quotaMins >= 120 ? "120" : S.quotaMins >= 60 ? "60" : "30");
/** 指定时间关播：autoEnd 存 "at:2026-12-13T21:00"，不是就返回 null */
export const endAtOf = (e: string | undefined | null) => { if (!e || !e.startsWith("at:")) return null; const x = new Date(e.slice(3)).getTime(); return isNaN(x) ? null : x; };

/* ---------- 编辑页 6 节（builder2 的 SECS；Step 3 把第一节改名为「定时和开播设置」并挪到最后；会议议题 1 把商品和话术拆开，内容 5 节在前） ---------- */
export const SECS = [
  { id: "avatar", name: "Avatar & voice", ic: "user", short: "Avatar" },
  // 会议议题 1：「卖什么」和「主播说什么」是两个决定，拆成两节
  { id: "products", name: "Products", ic: "box", short: "Products" },
  { id: "scripts", name: "Scripts", ic: "edit", short: "Scripts" },
  // 复刻创建流程 D1：画面挪到商品、话术之后——先知道哪些商品用复刻视频，才知道哪些画面能改
  { id: "visuals", name: "Room & visuals", ic: "layers", short: "Room" },
  { id: "interact", name: "Interactions & Q&A", ic: "chat", short: "Q&A" },
  { id: "platform", name: "Schedule & live settings", ic: "calendar", short: "Schedule" },
] as const;
export type SecId = (typeof SECS)[number]["id"];
export const CONTENT: SecId[] = ["avatar", "products", "scripts", "visuals", "interact"];
/** wait：复刻主播还在训练，配置上没什么要改的，只是开播要等它练好 */
export const B2LABEL = { ok: "Done", warn: "Fix", pre: "Check", todo: "To do", wait: "Training" } as const;
/** 要用户动手的节（训练中的不算） */
export const openSt = (st: SecSt["st"]) => st !== "ok" && st !== "wait";
export type SecSt = { st: keyof typeof B2LABEL; val: Msg };

function secStateBase(d: Draft, id: string): SecSt {
  const conf = ((d.confirmed as Record<string, boolean>) || {})[id];
  const fromSetup = d.preset || d.copied;
  if (id === "platform") {
    const st = stepState(d, "platform");
    // TikTok 定的是计划时间（会议议题 4），清单上一样写出来
    const when = d.platform === "TikTok" ? (d.planTime ? m("lists.plannedYourself", { time: fmtTime(d.planTime) }) : m("common.sec.whenReady"))
      : d.timing !== "schedule" ? m("common.sec.whenReady") : d.time ? fmtTime(d.time) : m("common.sec.pickTime");
    if (!st.done) return { st: "todo", val: st.msg! };
    return { st: "ok", val: when };
  }
  if (id === "products") {
    const n = d.products.length;
    if (!n) return { st: "todo", val: m("common.sec.addProducts") };
    // 商品库里移出了的商品还挂在这场：要重新确认
    const gone = d.products.filter((p) => ((S as { kb?: { gone?: string[] } }).kb?.gone || []).includes(p)).length;
    if (gone) return { st: "warn", val: m("common.sec.prodGone", { n: gone }) };
    if (d.sample) return { st: "warn", val: m("common.sec.sample") };
    return { st: "ok", val: m(n > 1 ? "common.sec.prodN" : "common.sec.prod1", { n }) };
  }
  if (id === "scripts") {
    if (!d.products.length) return { st: "todo", val: m("common.sec.pickFirst") };
    const en = d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled);
    const rd = en.filter((p) => scriptReady(d.scripts[p])).length;
    const fl = en.filter((p) => flagged(scriptText(d.scripts[p])).length).length;
    // 示例商品的话术只是示意：换成店铺商品后重写，这里不催
    if (d.sample) return { st: "pre", val: m("common.sec.sampleScripts") };
    if (!en.length) return { st: "todo", val: m("common.st.turnOnScript") };
    if (fl) return { st: "warn", val: m(fl > 1 ? "common.sec.flaggedN" : "common.sec.flagged1", { n: fl }) };
    const val = m("common.sec.scriptsRd", { rd, en: en.length });
    return { st: rd < en.length ? "todo" : "ok", val };
  }
  const st = stepState(d, id);
  const val: Msg = id === "avatar" ? (d.host ? [lb(hostOf(d.host)!.name), " · ", voiceOf(d.voice) ? lb(voiceOf(d.voice)!.name) : m("common.sec.noVoice")] : m("common.sec.chooseAvatar"))
    : id === "visuals" ? (d.scene ? [sceneOf(d.scene) ? lb(sceneOf(d.scene)!.name) : m("common.sec.room"), ...(customVis(d).length ? [" · ", m("common.sec.visN", { n: customVis(d).length })] : [])] : m("common.sec.pickRoom"))
    : (d.interaction ? lb(byId(INTERACTION_MODES, d.interaction)!.name) : m("common.st.chooseReplies"));
  if (!st.done) return { st: st.wait ? "wait" : st.attn ? "warn" : "todo", val: st.wait ? [lb(hostOf(d.host)!.name), " · ", st.msg!] : st.msg || val };
  // 走查：已经开过播 / 定了时 / 有往期场次的内容，等于商家认过这套配置，不再写「待你确认」
  const ran = (!!d.live && d.live !== "none") || (d.sessions || []).length > 0;
  if (fromSetup && !conf && !ran) return { st: "pre", val };
  return { st: "ok", val };
}
/** 有专属画面的商品（会议议题 3.2：画面卡、话术步、预览、复盘都用它回显） */
export const customVis = (d: Draft) => { const v = (d.vis as { product?: Record<string, unknown> } | undefined)?.product || {}; return d.products.filter((p) => !!v[p]); };
export function secState(d: Draft, id: string): SecSt {
  let st = secStateBase(d, id);
  // 复刻 D1：有商品用复刻视频、画面还没确认过这一组 → 画面这一节「待确认」
  if (id === "visuals" && (st.st === "ok" || st.st === "pre") && fkProds(d).length && d.fkOk !== fkSig(d)) st = { st: "pre", val: m("fk.room.railN", { n: fkProds(d).length }) };
  // Step 3：改了平台或语言后要重检的节
  const why = (d.recheck as Record<string, string> | undefined)?.[id];
  if (why && (st.st === "ok" || st.st === "pre")) st = { st: "pre", val: lb(why) };
  // Step 5：有问题的话术让「话术」显示需处理
  if (id !== "scripts" || !d.products.length || d.sample) return st;
  const bad = d.products.filter((p) => probs(d, p).length).length;
  if (bad) return { st: "warn", val: m(bad === 1 ? "common.sec.needFix1" : "common.sec.needFixN", { n: bad }) };
  const u = unconfirmed(d).length;
  if (u) return { st: "todo", val: m(u === 1 ? "common.sec.toConfirm1" : "common.sec.toConfirmN", { n: u }) };
  return st;
}
/** 配置进度：5 节内容（Step 3 口径，会议议题 1 把商品和话术拆开） */
export function setupProg(d: Draft) {
  const l = CONTENT.map((id) => secState(d, id));
  return { done: l.filter((x) => x.st === "ok" || x.st === "pre" || x.st === "wait").length, total: CONTENT.length, warn: l.some((x) => x.st === "warn") };
}
export function readiness(d: Draft) {
  const p = setupProg(d);
  // 训练中的主播排在最后：先把要动手的做完，剩下的只是等它练好
  const s = SECS.find((x) => { const st = secState(d, x.id).st; return st === "warn" || st === "todo"; }) || SECS.find((x) => secState(d, x.id).st === "wait");
  if (!s) return { done: p.total, total: p.total, ready: true as const, first: null };
  const st = secState(d, s.id);
  return { done: Math.min(p.done, p.total - 1), total: p.total, ready: false as const, first: { s: { id: s.id, name: s.name }, st: { done: false, msg: st.val, attn: st.st === "warn" } } };
}
export const firstStep = (d: Draft) => { const r = readiness(d); return r.first ? r.first.s.id : "launch"; };

/** 列表、速览上的主按钮（act 字符串由 lib/actions 执行） */
export type PAction = { label: Msg; act: string; strong?: boolean };
export function primaryAction(d: Draft): PAction {
  if (d.live === "preparing") return { label: m("common.pa.starting"), act: `go:#/control/${d.id}`, strong: true };
  if (d.live === "error" && d.prep) return { label: m("common.pa.viewIssue"), act: `go:#/control/${d.id}`, strong: true };
  const r = readiness(d);
  if (d.live === "live") return { label: m("common.pa.openControl"), act: `go:#/control/${d.id}`, strong: true };
  if (d.live === "error") return { label: m("common.pa.viewIssue"), act: `qv:${d.id}`, strong: true };
  if (d.live === "scheduled") return r.ready ? { label: m("common.pa.viewSchedule"), act: `go:#/builder/${d.id}/launch` } : { label: m("common.pa.continueSetup"), act: `go:#/builder/${d.id}/${firstStep(d)}` };
  if (!r.ready) return { label: m("common.pa.continueSetup"), act: `go:#/builder/${d.id}/${firstStep(d)}` };
  if (d.live === "ended") return { label: m("common.pa.goLiveAgain"), act: `go:#/builder/${d.id}/launch`, strong: true };
  return { label: m("common.pa.goLive"), act: `go:#/builder/${d.id}/launch`, strong: true };
}

export const LIVE_LABEL: Record<string, string> = { none: "Not started", scheduled: "Scheduled", live: "Live", ended: "Ended", error: "Needs attention", preparing: "Starting" };

/* ---------- 时间 ---------- */
export function ago(t: number): Msg {
  const mm = Math.round((now() - t) / 60e3);
  if (mm < 1) return m("common.ago.now");
  if (mm < 60) return m("common.ago.min", { n: mm });
  const h = Math.round(mm / 60); if (h < 24) return m("common.ago.hr", { n: h });
  const dd = Math.round(h / 24); return dd === 1 ? m("common.ago.yesterday") : m("common.ago.days", { n: dd });
}
/** 日期时间跟界面语言走（原型把 toLocaleString 的默认语言换成了界面语言） */
export function fmtTime(iso: string | number | undefined) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(uiLocale(), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
export const fmtClock = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });

export { HOSTS };

/** 只挂进购物袋、不讲解的商品（开播设置里按商品 ID 批量加的） */
export const bagExtra = (d: Draft) => ((d.bagExtra as string[] | undefined) || []).filter((id) => !d.products.includes(id));
/** 开播时挂进购物袋的商品数：讲解的商品 + 只挂袋的商品 */
export const bagCount = (d: Draft) => d.products.length + bagExtra(d).length;

/** 已关联的店铺：授权时带出来的 + 后来新关联的（含后加的账号）；单独断开的账号，它的店铺记在 offShops 里 */
export const shopsOf = (pf: Platform): ShopOption[] => { const off = ((S as { offShops?: Partial<Record<Platform, string[]>> }).offShops || {})[pf] || []; return [...(SHOP_OPTIONS[pf] as ShopOption[]), ...((S.extraShops || {})[pf] || [])].filter((o) => !off.includes(o.shop)); };
/** 还能新关联的店铺 */
export const newShopsOf = (pf: Platform): ShopOption[] => (MORE_SHOPS[pf] as ShopOption[]).filter((o) => !shopsOf(pf).some((x) => x.shop === o.shop));

/** 同一平台同一店铺、前后两小时内已定时的其他场次（同店同时只能开一场） */
export function clashOf(d: Draft, time: string | null | undefined) {
  if (!time || !d.platform) return undefined;
  const t0 = new Date(time).getTime();
  return S.drafts.find((x) => x.id !== d.id && x.live === "scheduled" && !!x.time && x.platform === d.platform && (x.shop || "") === (d.shop || "") && Math.abs(new Date(x.time).getTime() - t0) < 2 * 3600e3);
}
/** 切到定时的默认开播时间：明天 19:00；同店铺那个时段已有一场就顺延到后一天（走查：默认值不该一进来就撞车） */
export function freeStart(d?: Draft) {
  const x = new Date(now() + 86400e3); x.setHours(19, 0, 0, 0);
  for (let i = 0; d && i < 14 && clashOf(d, localISO(x.getTime())); i++) x.setDate(x.getDate() + 1);
  return localISO(x.getTime());
}
