"use client";

/* 全局状态：沿用原型的做法——一份可变的 S 存在 localStorage，改完调 render() 统一刷新。
   组件用 useApp() 订阅，拿到的就是最新的 S。 */
import { useSyncExternalStore } from "react";
import { CUSTOM_HOST, HOSTS, PRESETS, SCENES, SCRIPTS, SHOP_OPTIONS, VOICES } from "./data";
import type { AppState, Draft, Notification, Persona, Platform, Session } from "./types";

export const STORE_KEY = "xiaoxiao-v15next-v1";
export const now = () => Date.now();

// 复刻主播（原型 Step 3 加入 HOSTS）
const CLONE_IMG = "assets/host-clone.svg";
if (!HOSTS.find((h) => h.id === "alex")) {
  HOSTS.push({ id: "alex", name: "Alex", img: CLONE_IMG, gender: "F", style: "Trained from your 12.02 live", fit: "Custom", kind: "Clone", status: "Ready", bg: "green" } as unknown as (typeof HOSTS)[number]);
}

/** 演示「主播很多」时多出来的一批（图片轮流用公共主播的；名字里有一个特别长的，看截断） */
type HostRow = (typeof HOSTS)[number] & { progress?: number };
const XP: [string, string, "F" | "M"][] = [
  ["ava", "Ava", "F"], ["noah", "Noah", "M"], ["lena", "Lena", "F"], ["ethan", "Ethan", "M"], ["chloe", "Chloe", "F"], ["ryan", "Ryan", "M"],
  ["maya", "Maya", "F"], ["liam", "Liam", "M"], ["zara", "Zara", "F"], ["owen", "Owen", "M"], ["iris", "Iris", "F"], ["kai", "Kai", "M"],
  ["elena", "Elena Rodriguez-Whitfield", "F"], ["nina", "Nina", "F"], ["leo", "Leo", "M"], ["hana", "Hana", "F"], ["omar", "Omar", "M"],
  ["ruby", "Ruby", "F"], ["sam", "Sam", "M"], ["tara", "Tara", "F"], ["ivan", "Ivan", "M"],
];
const IMG = { F: ["claire", "alya-2", "mia", "sofia-2", "alya", "sofia", "claire-2", "mia-2"], M: ["adrian", "jordan-2", "jordan", "adrian-2"] }, FIT = ["Home & living", "Electronics", "Beauty"], FSTY = ["Warm and conversational", "Calm and expressive"];
export const EXTRA_HOSTS: HostRow[] = [
  ...XP.map(([id, name, g], i) => ({ id, name, gender: g, img: `assets/pub-${IMG[g][XP.slice(0, i).filter((x) => x[2] === g).length % IMG[g].length]}.jpg`, style: g === "M" ? "Clear and energetic" : FSTY[i % 2]!, fit: FIT[i % 3]!, kind: "Public", status: "Ready" })),
  ...([["jamie", "Jamie", "F", "assets/host-2.jpg"], ["marcus", "Marcus", "M", "assets/host-1.jpg"], ["priya", "Priya", "F", "assets/host-0.jpg"],
    ["alex-studio", "Alex · Studio look", "F", CLONE_IMG], ["alex-holiday", "Alex · Holiday sweater, warm lighting", "F", CLONE_IMG], ["dan", "Dan", "M", "assets/host-1.jpg"]] as const)
    .map(([id, name, g, img]) => ({ id, name, gender: g, img, style: "Trained from your past live", fit: "Custom", kind: "Clone", status: "Ready", bg: id === "alex-studio" ? "green" : "real" })),
  { id: "you-2", name: "Alex · Outdoor", img: null, gender: "F", style: "Trained from your past stream", fit: "Custom", kind: "Custom", status: "Training", progress: 18 },
] as unknown as HostRow[];
const extra = (k: "pub" | "own") => (S.manyHosts ? EXTRA_HOSTS.filter((h) => (h.kind === "Public") === (k === "pub")) : []);
/** 所有主播（公共 + 复刻，演示「主播很多」时带上多出来的那批） */
export const hostsAll = () => [...HOSTS, ...extra("pub")] as typeof HOSTS;

/* ---------- 订阅 ---------- */
let version = 0;
const listeners = new Set<() => void>();
const beforeRender: Array<() => void> = [];
/** 每次 render 之前要跑的状态修正（对应原型各层包在 render 外面的那些逻辑） */
export function onBeforeRender(fn: () => void) {
  beforeRender.push(fn);
}
/** r2 每次重绘都整块替换 innerHTML，焦点落在按钮、勾选框、下拉框上的会丢回 body；
 *  React 复用节点会保留焦点，之后按键会多出焦点框、回车会再触发一次。这里按 r2 的结果丢掉焦点。
 *  正在输入的文本框不动（r2 输入时不重绘，或重绘后自己把焦点放回去）。 */
export function dropFocus(scope: string) {
  if (typeof document === "undefined") return;
  const a = document.activeElement as HTMLElement | null;
  if (!a || a === document.body || !a.closest(scope) || a.isContentEditable || a.tagName === "TEXTAREA") return;
  if (a.tagName === "INPUT" && !/^(checkbox|radio|range|button|submit|reset|file|color)$/.test((a as HTMLInputElement).type)) return;
  a.blur();
}
/* ---------- 模拟原型的「整块重建」 ----------
   原型 render() 用 innerHTML 整块重建 #app（并原地重画弹层内容）：
   1) 挂在元素上的入场动画（.s5-head、.s6-qe、.s7-cr 等）每次重绘都会重播；
   2) 新节点没有「上一状态」，类名变化不会触发 CSS 过渡。
   React 复用节点，这两点都会不同。这里在每次整页重绘提交后，把范围内挂着的动画重播一遍，并在这次提交里关掉过渡。
   只重画弹层（redrawOverlay）时只作用于弹层内容；正在输入文字时不做（原型打字时不重绘）。
   1.5 评审反馈：页面里点选、切换时整块动画重播看起来像在闪烁重载，所以页面内的重绘不再模拟这一点——
   只有换页（地址变了）那一次关掉过渡，且不重播页面里的动画；弹层自己的重画（redrawOverlay）照旧。 */
let fx: "" | "app" | "overlay" = "";
let lastHash: string | null = null;
const typing = () => {
  const a = document.activeElement as HTMLElement | null;
  if (!a || !a.closest("#app, #overlay")) return false;
  return a.isContentEditable || a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !/^(checkbox|radio|range|button|submit|reset|file|color)$/.test((a as HTMLInputElement).type));
};
export function markRedraw(scope: "app" | "overlay") {
  if (typeof document === "undefined" || typing()) return;
  if (fx !== "app") fx = scope;
  document.documentElement.classList.add(fx === "app" ? "r2-redraw" : "r2-ovdraw");
  // 保险：万一这次没有提交，下一帧也把类摘掉
  requestAnimationFrame(() => requestAnimationFrame(() => { if (fx) runRedrawFx(); }));
}
const OV = "#overlay .modal > *, #overlay .drawer > *";
/** 提交后立刻调用（RedrawFx 在树的最前面，它的 layout effect 先于页面里的跑，新 DOM 已经在了） */
export function runRedrawFx() {
  if (!fx) return;
  if (fx === "app") {
    // 换页：新页面的节点本来就会播入场动画，常驻的侧栏、左栏不重播，免得闪
    fx = "";
    document.documentElement.classList.remove("r2-redraw", "r2-ovdraw");
    return;
  }
  const scope = OV;
  fx = "";
  const els: HTMLElement[] = [];
  document.querySelectorAll<HTMLElement>(scope).forEach((root) => {
    [root, ...root.querySelectorAll<HTMLElement>("*")].forEach((el) => { if (getComputedStyle(el).animationName !== "none") els.push(el); });
  });
  const keep = els.map((el) => el.style.animationName);
  els.forEach((el) => { el.style.animationName = "none"; });
  void document.body.offsetWidth; // 在关掉过渡的状态下算一次样式：类名变化直接到位
  els.forEach((el, i) => { el.style.animationName = keep[i]!; });
  document.documentElement.classList.remove("r2-redraw", "r2-ovdraw");
}

export function render() {
  // 调试：window.__traceRender = true 后每次整页重绘打印调用栈（对照多余的重绘用）
  if (typeof window !== "undefined" && (window as { __traceRender?: boolean }).__traceRender) console.log("render", new Error().stack);
  dropFocus("#app, #overlay");
  const h = typeof location === "undefined" ? "" : location.hash;
  if (h !== lastHash) { lastHash = h; markRedraw("app"); }
  beforeRender.forEach((fn) => fn());
  version++;
  listeners.forEach((l) => l());
}
/** 原型里就地改 DOM、不整页重绘的操作（收起侧栏、展开分组等）用这个：只刷新界面，
 *  不跑重绘前的钩子（关菜单、停试听等），也不丢焦点 */
export function repaint() {
  version++;
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function useApp(): AppState {
  useSyncExternalStore(subscribe, () => version, () => version);
  return S;
}
/** 只订阅刷新，不关心 S（比如纯本地 UI 状态的模块） */
export function useVersion() {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

/* ---------- 查找 ---------- */
export const byId = <T extends { id: string }>(arr: readonly T[], id: string | null | undefined) => arr.find((x) => x.id === id);
/** 自己的形象：老用户有一个复刻好的分身和一个训练中的；新用户开始训练后才有训练中的那个 */
export const ownHosts = () => {
  const clones = HOSTS.filter((h) => h.kind === "Clone");
  if (S.kind === "returning") return [...clones, CUSTOM_HOST, ...extra("own")] as unknown as typeof HOSTS;
  return [...(S.trainStarted ? [CUSTOM_HOST] : []), ...extra("own")] as unknown as typeof HOSTS;
};
export const hostOf = (id: string | null | undefined) => (id === "you" ? CUSTOM_HOST : byId(HOSTS, id) || byId(EXTRA_HOSTS, id));
/** 主播视频的背景：绿幕拍的开播可以换场景，实景拍的背景跟着视频走。
    上传训练时自动识别（h.bg），识别错了用户可以改（S.hostBg）；公共主播都是绿幕拍的 */
export type HostBg = "green" | "real";
/** 自动识别的结果（训练时识别的记在 S.hostDet） */
export const autoBg = (id: string | null | undefined): HostBg | null => {
  const h = hostOf(id) as (HostRow & { bg?: HostBg }) | undefined; if (!h) return null;
  return S.hostDet?.[h.id] || h.bg || (h.kind === "Public" ? "green" : "real");
};
export const hostBg = (id: string | null | undefined): HostBg | null => (id && S.hostBg?.[id]) || autoBg(id);
/** 实景主播：场次背景锁成视频原背景（own）；换回能换背景的主播时恢复之前选的场景 */
export function fitScene(d: Draft) {
  const locked = hostBg(d.host) === "real";
  if (locked && d.scene !== "own") { if (d.scene) d.sceneWas = d.scene; d.scene = "own"; }
  else if (!locked && d.scene === "own" && d.host) { d.scene = d.sceneWas && d.sceneWas !== "own" ? d.sceneWas : "kitchen"; }
}
/** 列表、卡片上的主播小图：复刻主播还在训练、没有形象图时先用占位图 */
export const hostPic = (id: string | null | undefined) => { const h = hostOf(id); return h ? h.img || (h.kind === "Clone" || h.kind === "Custom" ? CLONE_IMG : null) : null; };
export const sceneOf = (id: string | null | undefined) => byId(SCENES, id);

/* ---------- 草稿 ---------- */
export function blankDraft(over: Partial<Draft> = {}): Draft {
  const t = now();
  return Object.assign(
    {
      id: "d" + Math.random().toString(36).slice(2, 8), name: "Untitled live", platform: null, shop: null, region: null, lang: "English",
      preset: null, host: null, voice: null, scene: "mono", layout: "Product card · Bottom", banner: "", products: [], sample: true,
      scripts: {}, interaction: null, guides: { welcome: true, follow: true, like: false, cart: true, detail: false }, reviewed: false,
      timing: "now", time: "", live: "none", created: t, updated: t, sessions: [],
    } as Draft,
    over,
  );
}
export function applyPreset(d: Draft, p: (typeof PRESETS)[number]) {
  d.preset = p.id; d.host = p.host; d.voice = p.voice; d.scene = p.scene; d.layout = p.layout;
  d.banner = sceneOf(p.scene)?.banner ?? ""; d.interaction = p.interaction;
  if (!d.products.length || d.sample) { d.products = [...p.products]; d.sample = true; }
  d.products.forEach((id) => { if (!d.scripts[id]) d.scripts[id] = Object.assign({ enabled: true, weight: 60, loops: 2 }, SCRIPTS[id as keyof typeof SCRIPTS]); });
  return d;
}
import { prodOf } from "./model";
export function mkSession(d: Draft, start: number, mins: number, peak: number, conv: number, end: string): Session {
  let r = (start % 9973) / 9973;
  const rnd = () => { r = ((r * 9301 + 49297) % 233280) / 233280; return r; };
  const avg = Math.round(peak * (0.38 + rnd() * 0.12));
  const comments = Math.round(peak * (0.07 + rnd() * 0.05));
  const answered = Math.round(comments * (0.84 + rnd() * 0.14));
  const clicks = Math.round(peak * (0.18 + rnd() * 0.1));
  const orders = Math.max(0, Math.round(clicks * conv));
  const prods = d.products.length ? d.products : ["p1"];
  const w = prods.map((_, i) => prods.length - i + rnd());
  const ws = w.reduce((a, b) => a + b, 0);
  let left = orders;
  const products = prods.map((pid, i) => {
    const o = i === prods.length - 1 ? left : Math.round((orders * w[i]!) / ws); left -= o;
    const c = Math.round((clicks * w[i]!) / ws);
    return { pid, clicks: c, orders: o, sales: o * (prodOf(pid)?.price ?? 0) };
  });
  const sales = products.reduce((a, p) => a + p.sales, 0);
  const curve = Array.from({ length: 16 }, (_, i) => {
    const x = i / 15;
    const base = end === "Interrupted" && x > 0.6 ? 0.05 : Math.sin(Math.PI * Math.min(1, x * 1.15)) * 0.75 + 0.25;
    return Math.max(0.04, Math.min(1, base * (0.85 + rnd() * 0.3)));
  });
  const hrs = Math.floor(mins / 60), mm = mins % 60;
  return {
    start, mins, dur: hrs ? `${hrs}h ${String(mm).padStart(2, "0")}m` : `${mm} min`, viewers: peak, avg, comments, answered, clicks, orders, sales,
    conv: clicks ? orders / clicks : 0, end, products, curve, host: d.host, voice: d.voice, platform: d.platform, shop: d.shop,
  };
}
export function localISO(ms: number) {
  const d = new Date(ms);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
}
export const ymd = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

/* ---------- 种子（原型 core.seed + Step 0 + Step 1 叠加后的结果） ---------- */
const QUOTA_TOTAL: Record<Persona, number> = { new_self: 60, new_admin: 600, returning: 1000 };
export const QUOTA_DEFAULT: Record<Persona, number> = { new_self: 60, new_admin: 600, returning: 717 };

function defaultNotifications(persona: Persona): Notification[] {
  if (persona === "new_self") return [{ id: "n_trial", type: "avatar_ready", read: false, time: "2m ago", titleEn: "Your 60 free minutes are ready", titleZh: "60 分钟免费试播已到账", descEn: "Set up as much as you like. Minutes only count once you go live.", descZh: "配置随便试，只有正式开播才开始计时。", target: "#/home" }];
  if (persona === "new_admin") return [{ id: "n_admin", type: "launch_ok", read: false, time: "10m ago", titleEn: "Shopee SG is already connected", titleZh: "管理员已为你连好 Shopee SG", descEn: "Your admin set up the shop and plan, so you can create your first live right away.", descZh: "店铺和套餐都配好了，可以直接创建第一场直播。", target: "#/live" }];
  return [
    { id: "n_err", type: "launch_err", read: false, time: "12m ago", titleEn: "Didn't start · Flash sale · Desk audio", titleZh: "未能开播 · Flash sale · Desk audio", descEn: "Your TikTok sign-in expired 12 minutes before the start. Sign in again in the desktop app, then retry.", descZh: "开播前 12 分钟 TikTok 登录过期了，在桌面端重新登录后重试即可。", target: "#/live" },
    { id: "n_av", type: "avatar_ready", read: false, time: "45m ago", titleEn: "Clip approved · Ceramic_Bowl_Stack_05.mp4", titleZh: "片段审核通过 · Ceramic_Bowl_Stack_05.mp4", descEn: "You can now link it to products in Slow morning kitchen · Weekend.", descZh: "可以在 Slow morning kitchen · Weekend 里把它关联到商品了。", target: "#/live" },
    { id: "n_ok", type: "launch_ok", read: true, time: "42m ago", titleEn: "Live started · Tech week · Headphones launch", titleZh: "已开播 · Tech week · Headphones launch", descEn: "Started on TikTok. Open live control to keep an eye on it.", descZh: "已在 TikTok 开播，可以打开中控随时查看。", target: "#/live" },
  ];
}

type SessionSpec = [number, number, number, number, string];
function seedCore(kind: "new" | "returning"): AppState {
  const st = { v: 1, kind, conn: { Shopee: null, TikTok: null }, drafts: [], dismissedGuide: false, goal: "quick", assetsTab: "looks", listTab: "all", listLayout: "table", firstLive: false } as unknown as AppState;
  if (kind !== "returning") return st;
  st.conn.Shopee = SHOP_OPTIONS.Shopee[0]!;
  st.conn.TikTok = SHOP_OPTIONS.TikTok[0]!;
  st.firstLive = true; st.dismissedGuide = true;
  const h = 3600e3, day = 24 * h, t = now();
  const mk = (name: string, preset: string, over: Partial<Draft> & { sessions?: unknown }) => Object.assign(applyPreset(blankDraft({ name }), byId(PRESETS, preset)!), over) as Draft;
  const at = (dd: number, hr: number, mn = 0) => { const x = new Date(t - dd * day); x.setHours(hr, mn, 0, 0); return x.getTime(); };
  const conn = (pf: Platform) => ({ platform: pf, shop: SHOP_OPTIONS[pf][0]!.shop, region: SHOP_OPTIONS[pf][0]!.region, sample: false });
  const S_ = (l: SessionSpec[]) => l as unknown as Session[];
  st.drafts = [
    mk("Tech week · Headphones launch", "tech", { ...conn("TikTok"), live: "live", liveStart: t - 42 * 60e3, autoEnd: "240", reviewed: true, updated: t - 2 * h, sessions: S_([[at(2, 19), 125, 2310, 0.31, "Completed"], [at(6, 20, 30), 90, 1475, 0.27, "Completed"], [at(13, 20), 110, 1890, 0.29, "Completed"], [at(36, 20), 80, 1200, 0.24, "Completed"], [at(33, 20, 30), 115, 1900, 0.3, "Completed"], [at(54, 20), 120, 2100, 0.31, "Completed"], [at(44, 19), 70, 980, 0.21, "Completed"], [at(21, 19, 30), 64, 820, 0.22, "Ended early"]]) }),
    mk("Slow morning kitchen · Weekend", "kitchen", { ...conn("Shopee"), live: "scheduled", timing: "schedule", time: (() => { const x = new Date(t + day); x.setHours(19, 0, 0, 0); return localISO(x.getTime()); })(), reviewed: true, updated: t - 5 * h, products: ["p2", "p1", "p17", "p4", "p14", "p3", "p12", "p11", "p18", "p13", "p15", "p16"], sessions: S_([]) }),
    mk("Glow week · Face cream", "beauty", { ...conn("Shopee"), updated: t - 1 * h, sessions: S_([[at(10, 20), 38, 640, 0.19, "Ended early"]]) }),
    mk("Holiday gifting · Bowls", "holiday", { updated: t - 26 * h }),
    mk("Spring skincare refresh", "spa", { ...conn("Shopee"), live: "ended", reviewed: true, updated: t - 3 * day, sessions: S_([]) }),
    mk("Flash sale · Desk audio", "flash", { ...conn("TikTok"), shop: SHOP_OPTIONS.TikTok[1]!.shop, region: SHOP_OPTIONS.TikTok[1]!.region, live: "error", reviewed: true, error: "Your TikTok sign-in expired 12 minutes before the start.", errAt: t - 12 * 60e3, updated: t - 30 * 60e3, sessions: S_([[at(5, 21), 46, 1020, 0.24, "Interrupted"]]) }),
  ];
  // 第 2、5 场的往期场次较多，单独放在 SESSION_SPECS 里，内容与原型逐条一致
  st.drafts[1]!.sessions = S_(SESSION_SPECS.kitchen(at));
  st.drafts[4]!.sessions = S_(SESSION_SPECS.spa(at));
  st.drafts.forEach((d) => { d.sessions = (d.sessions as unknown as SessionSpec[]).map((sp) => mkSession(d, ...sp)).sort((a, b) => b.start - a.start); });
  st.drafts.forEach((d) => d.products.forEach((id) => { if (!d.scripts[id]) d.scripts[id] = Object.assign({ enabled: true, weight: 60, loops: 2 }, SCRIPTS[id as keyof typeof SCRIPTS]); }));
  st.drafts.forEach((d) => d.products.forEach((id) => { const s = d.scripts[id]!; s.points = s.points.replace(" It is the best ever sound at this price.", ""); }));
  st.drafts[2]!.scripts.p8 = Object.assign({}, st.drafts[2]!.scripts.p8, { points: "It is light, absorbs in seconds and is guaranteed to fix dry skin overnight." });
  return st;
}
import { SESSION_SPECS } from "./seed-sessions";

/** 演示「数据很多」：多出 40 个直播内容（待配置、已定时、已结束带往期场次），看列表分页。带 bulk 标记，关掉时整批删掉 */
const OCC = ["Weekend", "Payday", "Flash sale", "Holiday", "Spring", "Mid-year", "11.11", "12.12", "Back to school", "Summer"];
const THM: [string, string][] = [["Kitchen", "kitchen"], ["Desk audio", "tech"], ["Skincare", "beauty"], ["Gift sets", "holiday"], ["Headphones", "flash"], ["Bath & spa", "spa"], ["Ceramics", "kitchen"], ["Tea time", "kitchen"]];
export function bulkDrafts(): Draft[] {
  const h = 3600e3, day = 24 * h, t = now();
  const at = (dd: number, hr: number) => { const x = new Date(t - dd * day); x.setHours(hr, 0, 0, 0); return x.getTime(); };
  return Array.from({ length: 40 }, (_, i) => {
    const [thm, pre] = THM[i % THM.length]!, pf: Platform = i % 3 === 0 ? "TikTok" : "Shopee";
    const name = i === 7 ? "Mid-year mega sale · Ceramic dinnerware, linen and kitchen tools bundle" : `${OCC[(i * 3) % OCC.length]} · ${thm}`;
    const d = applyPreset(blankDraft({ name }), byId(PRESETS, pre)!);
    Object.assign(d, { platform: pf, shop: SHOP_OPTIONS[pf][0]!.shop, region: SHOP_OPTIONS[pf][0]!.region, sample: false, bulk: true, created: t - (i + 2) * 9 * h, updated: t - (i + 1) * 7 * h });
    const kind = i % 5;
    if (kind === 0) {
      const x = new Date(t + (1 + (i % 9)) * day); x.setHours(i % 2 ? 20 : 19, 0, 0, 0);
      Object.assign(d, { live: "scheduled", timing: "schedule", timingSet: true, time: localISO(x.getTime()), reviewed: true });
    } else if (kind === 1 || kind === 2) {
      const n = 1 + (i % 3), ends = ["Completed", "Completed", "Ended early", "Completed", "Interrupted"];
      d.live = "ended"; d.reviewed = true;
      d.sessions = Array.from({ length: n }, (_, j) => mkSession(d, at(3 + i * 2 + j * 5, 19 + (j % 3)), 45 + ((i * 7 + j * 11) % 90), 600 + ((i * 131 + j * 57) % 2200), 0.18 + ((i + j) % 5) * 0.03, ends[(i + j) % ends.length]!)).sort((a, b) => b.start - a.start);
    }
    d.products.forEach((id) => { if (!d.scripts[id]) d.scripts[id] = Object.assign({ enabled: true, weight: 60, loops: 2 }, SCRIPTS[id as keyof typeof SCRIPTS]); });
    return d;
  });
}

function pointNotifications(st: AppState) {
  const by = (n: string) => st.drafts.find((d) => d.name.startsWith(n));
  (st.notifications || []).forEach((n) => {
    if (n.id === "n_err" && by("Flash sale")) n.target = `#/builder/${by("Flash sale")!.id}/launch`;
    if (n.id === "n_av" && by("Slow morning kitchen")) n.target = `#/builder/${by("Slow morning kitchen")!.id}/products`;
    if (n.id === "n_ok" && by("Tech week")) n.target = `#/control/${by("Tech week")!.id}`;
  });
  return st;
}

export function seed(persona: Persona): AppState {
  const st = seedCore(persona === "returning" ? "returning" : "new");
  st.persona = persona;
  st.runtime = (S && S.runtime) || "web";
  st.officialAnalytics = S && typeof S.officialAnalytics === "boolean" ? S.officialAnalytics : true;
  st.quotaMins = QUOTA_DEFAULT[persona];
  st.quotaTotal = QUOTA_TOTAL[persona];
  st.notifications = defaultNotifications(persona);
  if (persona === "new_admin") { st.conn.Shopee = SHOP_OPTIONS.Shopee[0]!; st.brandName = "Juniper Home SG"; }
  st.onboard = persona === "new_self" ? { stage: "signup" } : { stage: "done", via: persona === "new_admin" ? "admin" : "existing" };
  if (persona === "returning") st.brandName = "Juniper Home";
  if (persona === "new_self") delete st.brandName;
  return pointNotifications(st);
}

/* ---------- 读写 ---------- */
export let S: AppState = undefined as unknown as AppState;
export function setState(next: AppState) {
  S = next;
}
/** 旧版本存在本机的通知还带「复刻」的叫法（第 43 轮起统一叫「你的主播」），读出来时顺手改掉 */
const OLD_WORDS: Array<[string, string]> = [
  ["复刻主播训练完成 · Your avatar", "你的主播练好了"], ["复刻主播训练完成", "你的主播练好了"], ["复刻主播", "你的主播"], ["复刻声音", "你的声音"], ["复刻短片段", "片段"],
  ["Custom avatar ready · Your avatar", "Your host is ready"], ["Your custom host", "Your host"], ["Your custom voice", "Your voice"], ["Cloned clip", "Clip"],
];
const reword = <T extends string | undefined>(x: T): T => (x ? (OLD_WORDS.reduce((v, [a, b]) => v.split(a).join(b), x as string) as T) : x);
export function load() {
  let st: AppState | null = null;
  try { st = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch { st = null; }
  S = !st || st.v !== 1 ? seed("returning") : st;
  (S.notifications || []).forEach((n) => { n.titleZh = reword(n.titleZh); n.titleEn = reword(n.titleEn); n.descZh = reword(n.descZh); n.descEn = reword(n.descEn); });
  S.drafts.forEach((d) => { if (d.live !== "live" && d.live !== "ended") fitScene(d); });
}

type SaveListener = (state: "saving" | "saved") => void;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
export let saveState: "saving" | "saved" = "saved";
const saveListeners = new Set<SaveListener>();
export const onSaveState = (fn: SaveListener) => { saveListeners.add(fn); return () => saveListeners.delete(fn); };
const afterSave: Array<(touch?: Draft) => void> = [];
/** 保存之后的附加动作（原型 Step 7：直播中改内容给一次「下一轮生效」提示） */
export const onAfterSave = (fn: (touch?: Draft) => void) => afterSave.push(fn);
export function save(touch?: Draft) {
  if (touch) { touch.updated = now(); fitScene(touch); saveState = "saving"; saveListeners.forEach((l) => l("saving")); }
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch { /* 存不下就算了 */ }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveState = "saved"; saveListeners.forEach((l) => l("saved")); }, 600);
  afterSave.forEach((fn) => fn(touch));
}
export const draftOf = (id: string | null | undefined) => S.drafts.find((d) => d.id === id);
/** 删除的直播内容（场次、复盘保留） */
export const goneDrafts = () => (S.gone ||= []);
/** 直播记录、复盘页用：删除了的内容也能找到 */
export const anyDraft = (id: string | null | undefined) => draftOf(id) || goneDrafts().find((d) => d.id === id);
export const isGone = (id: string | null | undefined) => !draftOf(id) && !!goneDrafts().find((d) => d.id === id);
/** 关播时扣时长：不够的部分记成超出，下次充值时补扣（直播不会因为时长用完而停） */
export function chargeMins(mins: number) {
  const over = Math.max(0, mins - Math.max(0, S.quotaMins || 0));
  S.quotaMins = Math.max(0, (S.quotaMins || 0) - mins);
  if (over) S.overMins = (S.overMins || 0) + over;
}
/** 充值记录：老用户、顾问开户各带几条历史 */
export type TopUpRec = { at: number; mins: number; kind: "buy" | "temp" | "advisor" | "trial"; price?: number; owe?: number };
export function topUps(): TopUpRec[] {
  if (!S.topups) {
    const d = (n: number) => now() - n * 86400e3;
    S.topups = S.persona === "returning" ? [{ at: d(5), mins: 1000, kind: "buy", price: 89 }, { at: d(36), mins: 300, kind: "buy", price: 29 }]
      : S.persona === "new_admin" ? [{ at: d(1), mins: 600, kind: "advisor" }] : [{ at: d(0), mins: 60, kind: "trial" }];
  }
  return S.topups as TopUpRec[];
}
/** 充值：先补扣之前超出的分钟（试用、临时加时不算「已付费」） */
export function topUp(mins: number, rec: Omit<TopUpRec, "at" | "mins"> = { kind: "buy" }) {
  const owe = S.overMins || 0;
  S.quotaMins = Math.max(0, Math.max(0, S.quotaMins) + mins - owe); S.overMins = 0;
  if (rec.kind === "buy") S.paid = true;
  topUps().unshift({ at: now(), mins, ...rec, ...(owe ? { owe } : {}) });
  return owe;
}
/** 顾问开户的客户：余额不够时申请临时加时，顾问确认后加 60 分钟（原型几秒后自动确认） */
export const TEMP_MINS = 60;
export function requestTemp(done?: () => void) {
  if (S.tempReq) return false;
  S.tempReq = now(); save();
  setTimeout(() => {
    S.tempReq = 0; topUp(TEMP_MINS, { kind: "temp" }); S.quotaTotal = (S.quotaTotal || 0) + TEMP_MINS;
    (S.notifications ||= []).unshift({ id: "n_tmp" + Date.now().toString(36), type: "launch_ok", read: false, time: "Just now", titleEn: `Your advisor added ${TEMP_MINS} min`, titleZh: `顾问给你加了 ${TEMP_MINS} 分钟`, descEn: "Temporary live time. It’s settled with your next renewal.", descZh: "临时加时，下次续套餐时一起结算。", target: "#/settings" });
    save(); render(); done?.();
  }, 4000);
  return true;
}
/** 直播中已经超出可用时长多少分钟 */
export const liveOver = (d: Draft) => (d.live === "live" && d.liveStart ? Math.max(0, Math.floor((now() - d.liveStart) / 60e3) - Math.max(0, S.quotaMins)) : 0);
/** TikTok 登录过期：老用户那场开播失败就是因为它，重新登录后恢复 */
export const ttExpired = () => S.kind === "returning" && !!S.conn.TikTok && !S.ttRelogged;
/** 老用户的 Shopee 授权 3 天后过期（刷新后不再过期）：返回过期时刻 */
export function shopeeExpAt(): number | null {
  if (S.persona !== "returning" || !S.conn.Shopee || S.shopeeRefreshed) return null;
  if (typeof S.shopeeExp !== "number") { const x = new Date(now() + 3 * 86400e3); x.setHours(9, 0, 0, 0); S.shopeeExp = x.getTime(); }
  return S.shopeeExp as number;
}

/* ---------- 复刻主播训练：按时间往前走，到 100% 变成可用、发通知 ---------- */
const TRAIN_RATE = 0.5; // 每秒走多少 %，老用户 62% 一分多钟练完
const trainDoneHooks: Array<() => void> = [];
export const onTrainDone = (fn: () => void) => trainDoneHooks.push(fn);
export function trainPct() {
  const x = S.train; if (!x) return 0;
  return Math.min(100, Math.floor(x.p0 + ((now() - x.t0) / 1000) * TRAIN_RATE));
}
function syncTrain() {
  const h = CUSTOM_HOST as { progress: number; status: string; img: string | null };
  if (S.kind !== "returning" && !S.trainStarted) { h.progress = 0; h.status = "Training"; h.img = null; return false; }
  if (!S.train) S.train = { t0: now(), p0: S.kind === "returning" ? 62 : 4 };
  const p = trainPct();
  h.progress = p; h.status = p >= 100 ? "Ready" : "Training"; h.img = p >= 100 ? CLONE_IMG : null;
  if (p < 100 || S.trainDone) return false;
  S.trainDone = true;
  // 跟着主播一起训练的视频片段也练好了
  ((S.clips as Record<string, Array<{ st: string; tr?: boolean }>> | undefined)?.you || []).forEach((c) => { if (c.tr) { if (c.st === "training") c.st = "ready"; delete c.tr; } });
  // 已经用复刻主播配了一场：直接去那场的预览开播
  const dd = S.drafts.filter((x) => x.host === "you" && x.live !== "live" && x.live !== "ended").sort((a, b) => b.updated - a.updated)[0];
  (S.notifications ||= []).unshift({
    id: "n_tr" + Date.now().toString(36), type: "avatar_ready", read: false, time: "Just now",
    titleEn: "Your host is ready", titleZh: "你的主播练好了",
    ...(dd
      ? { descEn: `${dd.name} can go live now. Preview it first.`, descZh: `「${dd.name}」可以开播了，先预览一下。`, target: `#/builder/${dd.id}/review` }
      : { descEn: "Training finished. Pick it in Host & voice for your next live.", descZh: "训练完成，在「主播和声音」里就能选。", target: "#/avatars" }),
  });
  save();
  return true;
}
/* 替换主视频：复刻主播重新训练（约 80 秒），片段跟着重新训练 */
export function retrainHost(id: string) {
  const h = hostOf(id) as { img: string | null } | undefined; if (!h) return;
  const r = ((S.retrain ||= {}) as Record<string, { t0: number; img: string | null }>);
  r[id] = { t0: now(), img: r[id]?.img ?? h.img };
  save();
}
export const retrainPct = (id: string) => { const x = (S.retrain as Record<string, { t0: number }> | undefined)?.[id]; return x ? Math.min(100, Math.floor(((now() - x.t0) / 1000) * 1.25)) : 100; };
/** 改过的主播对象（模块里的常量）：演示里重置数据后要还原 */
const RT_ORIG: Record<string, string | null> = {};
function syncRetrain() {
  const r = (S.retrain || {}) as Record<string, { t0: number; img: string | null }>;
  Object.keys(RT_ORIG).forEach((id) => {
    if (r[id]) return;
    const h = hostOf(id) as { progress?: number; status: string; img: string | null } | undefined;
    if (h) { h.status = "Ready"; h.progress = 100; h.img = RT_ORIG[id]!; }
    delete RT_ORIG[id];
  });
  let fin = false;
  Object.keys(r).forEach((id) => {
    const h = hostOf(id) as { progress?: number; status: string; img: string | null; name: string } | undefined; if (!h) return;
    const p = retrainPct(id);
    if (p < 100) { if (!(id in RT_ORIG)) RT_ORIG[id] = r[id]!.img; h.status = "Training"; h.progress = p; h.img = null; return; }
    h.status = "Ready"; h.progress = 100; h.img = r[id]!.img; delete r[id]; delete RT_ORIG[id]; fin = true;
    (S.notifications ||= []).unshift({ id: "n_rt" + Date.now().toString(36), type: "avatar_ready", read: false, time: "Just now", titleEn: `${h.name} is retrained`, titleZh: `${h.name} 重新训练好了`, descEn: "Trained from the new main video. Clips are being retrained too.", descZh: "已按新的主视频训练完，片段也在跟着重新训练。", target: "#/avatars" });
  });
  if (fin) save();
  return fin;
}
/* 复刻声音：提交样本后约 30 秒处理完，进声音列表，配置页能选到 */
const MY_VOICE = { id: "myvoice", name: "My voice", gender: "F", accent: "English (US)", tone: "Warm", lang: "English", file: "assets/voice-0.mp3", synth: "Samantha" };
export const myVoicePct = () => { const x = S.myVoice as { at: number } | undefined; return x ? Math.min(100, Math.floor((now() - x.at) / 300)) : 0; };
function syncVoice() {
  const x = S.myVoice as { at: number; done?: boolean } | undefined;
  const has = VOICES.some((v) => v.id === MY_VOICE.id);
  if (!x || myVoicePct() < 100) { if (has) VOICES.splice(VOICES.findIndex((v) => v.id === MY_VOICE.id), 1); return false; }
  if (!has) (VOICES as unknown as (typeof MY_VOICE)[]).unshift(MY_VOICE);
  if (x.done) return false;
  x.done = true;
  (S.notifications ||= []).unshift({ id: "n_vo" + Date.now().toString(36), type: "avatar_ready", read: false, time: "Just now", titleEn: "Your voice is ready", titleZh: "你的声音处理好了", descEn: "Pick “My voice” in Host & voice.", descZh: "在「主播和声音」里选「My voice」就能用。", target: "#/avatars/voices" });
  save();
  return true;
}
onBeforeRender(() => { if (syncTrain()) trainDoneHooks.forEach((f) => f()); syncVoice(); syncRetrain(); });
if (typeof window !== "undefined") {
  setInterval(() => {
    if (S && S.retrain && Object.keys(S.retrain).length) { if (syncRetrain()) { render(); return; } if (document.querySelector("[data-train]")) repaint(); }
    if (S && S.myVoice && !(S.myVoice as { done?: boolean }).done) { if (syncVoice()) { render(); return; } if (document.querySelector("[data-train]")) repaint(); }
    if (!S || S.trainDone || (S.kind !== "returning" && !S.trainStarted)) return;
    if (syncTrain()) { render(); trainDoneHooks.forEach((f) => f()); return; }
    if (document.querySelector("[data-train]")) repaint();
  }, 1500);
}

/* ---------- 每次渲染前的状态修正 ---------- */
// Step 2：老客第一次进来时，首页「This week」那几场落成真实的定时 / 计划状态；开播后计划时间作废
onBeforeRender(() => {
  if (S.kind === "returning" && !S.s2Week) {
    S.s2Week = true;
    const t = now(), day = 86400e3;
    const at = (dd: number, hr: number, mn: number) => { const x = new Date(t + dd * day); x.setHours(hr, mn, 0, 0); return `${ymd(x)}T${String(hr).padStart(2, "0")}:${String(mn).padStart(2, "0")}`; };
    ([["Glow week", 2, 20, 0], ["Spring skincare", 4, 19, 30], ["Slow morning kitchen", 5, 10, 0]] as const).forEach(([n, dd, hr, mn]) => {
      const d = S.drafts.find((x) => x.name.startsWith(n));
      if (!d || d.live === "live" || d.live === "error" || d.live === "scheduled") return;
      if (d.platform === "TikTok") d.planTime = at(dd, hr, mn);
      else { d.timing = "schedule"; d.time = at(dd, hr, mn); d.live = "scheduled"; }
    });
    save();
  }
  S.drafts.forEach((d) => { if (d.live === "live" && d.planTime) delete d.planTime; });
});

/* ---------- 换角色 / 重置 ---------- */
const resetHooks: Array<() => void> = [];
/** 换角色时要清掉的模块内状态（比如中控的弹幕流） */
export const onReset = (fn: () => void) => resetHooks.push(fn);
export function resetTo(p: Persona) {
  S = seed(p);
  save();
  resetHooks.forEach((f) => f());
}
