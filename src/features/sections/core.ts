"use client";

/* 编辑页各节共用的数据与小工具（原型 v15-s5 / s6 / s7 顶部的那些常量和函数）。
   判定逻辑（probs / secState / flagged…）用 lib/model，这里只放节内自己的状态和数据操作。 */
import { PRODUCTS, SCRIPTS } from "../../lib/data";
import { clipOfP, clipsFor, cloneOn, plain, prodOf, type Product, probs, textOf } from "../../lib/model";
import { route } from "../../lib/router";
import { draftOf, localISO, now, S } from "../../lib/store";
import type { Draft, Script } from "../../lib/types";

export type Sc = Script & { text?: string; carried?: boolean; changed?: string };
export const cur = () => { const [a, b] = route(); return a === "builder" || a === "control" ? draftOf(b) : undefined; };
export const reduceM = () => typeof window !== "undefined" && !!window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const PF = (d: Draft): "Shopee" | "TikTok" => (d.platform === "TikTok" ? "TikTok" : "Shopee");
export const PLAT_LABEL = (p: string | null | undefined) => (p === "TikTok" ? "TikTok Shop" : p || "");
export const isLive = (d: Draft | undefined) => !!d && (d.live === "live" || d.live === "preparing");
/** 切到「定一个开播时间」时的默认时间：明天 19:00 */
export const defStart = () => { const x = new Date(now() + 86400e3); x.setHours(19, 0, 0, 0); return localISO(x.getTime()); };

/* ---------- 话术文本 ---------- */
/** 整段写入，同时拆回 open / points / use（1.0 的口径还在用） */
export function setText(s: Script, t: string) {
  const x = s as Sc;
  x.text = t;
  const ss = (plain(t).match(/[^.!?]+[.!?]*/g) || []).map((v) => v.trim()).filter(Boolean);
  x.open = ss[0] || ""; x.use = ss.length > 2 ? ss[ss.length - 1]! : ""; x.points = ss.slice(1, ss.length > 2 ? -1 : undefined).join(" ");
}
export const FIX: Record<string, string> = { "best ever": "a favourite", guaranteed: "designed", "100%": "fully", cure: "soothe" };
export const CHANGED: Record<string, string> = { p2: "Price on the shop changed · $58 → $52", p9: "Product page updated · new size 50 ml" };
export function fixWord(d: Draft, pid: string, w: string) {
  const s = d.scripts[pid]!;
  setText(s, textOf(s).replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\%]/g, "\\$&"), "gi"), FIX[w] || ""));
}

/* ---------- 本地建品 ---------- */
type St = { myProds?: Product[]; skuKeep?: string[]; know?: Record<string, Know> };
export const st = () => S as unknown as St;
export function restoreLocal() { if (!st()) return; (st().myProds || []).forEach((p) => { if (!PRODUCTS.find((x) => x.id === p.id)) (PRODUCTS as Product[]).push(p); }); }
export function newLocal(o: Record<string, string | number>) {
  const x = st();
  x.myProds = x.myProds || [];
  const p = Object.assign({ id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), icon: "box", theme: "Home & living", stock: 0, variant: "", sku: "", price: 0, img: "", name: "" }, o) as Product;
  x.myProds.push(p); (PRODUCTS as Product[]).push(p); return p;
}
export const isLocal = (p: Product | undefined) => !!p && !!p.local;
/** 商品库里移出了的商品（S.kb.gone）：选商品、⌘K 都不再出现 */
export const removedProds = () => ((S as { kb?: { gone?: string[] } }).kb?.gone) || [];
export const shopProds = () => (PRODUCTS as Product[]).filter((p) => !p.local && !removedProds().includes(p.id));
export const SRC_LABEL: Record<string, string> = { quick: "Quick created", manual: "Manual", excel: "Excel" };

/* ---------- 复刻主播片段 ---------- */
export const clipSay = (pid: string) => { const p = prodOf(pid); const s = SCRIPTS[pid as keyof typeof SCRIPTS]; return s ? s.points : `Here’s a closer look at the ${p ? p.name.toLowerCase() : "product"}.`; };
export function score(p: Product, c: { name: string }) {
  const a = p.name.toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 3);
  const b = c.name.toLowerCase().split(/[^a-z]+/);
  const hit = a.filter((x) => b.some((y) => y.startsWith(x.slice(0, 5)))).length;
  const jit = [...c.name].reduce((x, ch) => x + ch.charCodeAt(0), 0) % 17; // 演示用：名字越像分越高，但不全是 100%
  return a.length ? Math.max(0, Math.round((hit / a.length) * 100) - jit) : 0;
}
export { clipOfP, clipsFor, cloneOn, probs };

/* ---------- 页签与选中 ---------- */
/** fresh：刚从选品弹窗加进来的商品，商品页顶部提示去检查它们的话术草稿 */
export const UI = { tab: "products" as "products" | "scripts", sel: null as string | null, fresh: [] as string[] };
export const P5 = { did: null as string | null, q: "", f: "all", sel: [] as string[] };

/** 原型 S5X.draftScript：新加商品时起一份草稿话术；往期带回的话术标「上次沿用 · 核对一下」 */
export function draftScript(d: Draft, pid: string) {
  const prev = (d.prevScripts as Record<string, Script> | undefined)?.[pid];
  if (prev) {
    d.scripts[pid] = Object.assign({}, prev, { ready: false, carried: true });
    if (CHANGED[pid]) d.scripts[pid]!.changed = CHANGED[pid];
    delete (d.prevScripts as Record<string, Script>)[pid];
    return;
  }
  const p = prodOf(pid)!, base = SCRIPTS[pid as keyof typeof SCRIPTS];
  d.scripts[pid] = base ? Object.assign({ enabled: true, weight: 60, loops: 2, ready: false }, base) : ({ enabled: true, weight: 60, loops: 2, ready: false } as Script);
  if (!base) setText(d.scripts[pid]!, isLocal(p) && !p.points ? "" : `Let me show you the ${p.name.toLowerCase()}. ${p.points || ""}`.trim());
}

/* ---------- 商品知识 ---------- */
export type Know = { points: string; specs: string; faq: string; avoid: string };
export function know(pid: string): Know {
  const x = st();
  x.know = x.know || {};
  if (!x.know[pid]) {
    const p = prodOf(pid)!, b = SCRIPTS[pid as keyof typeof SCRIPTS];
    x.know[pid] = { points: b ? b.points : p.points || "", specs: [p.variant, p.sku].filter(Boolean).join(" · "), faq: b ? `Q: ${b.use ? "How do I care for it?" : ""}\nA: ${b.use || ""}` : "", avoid: "No medical or “best ever” claims." };
  }
  return x.know[pid]!;
}

/* ---------- 预览 / 检查共用 ---------- */
export const pvQueue = (d: Draft) => d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled && plain(textOf(d.scripts[p])));
export const pvLines = (d: Draft, pid: string) => (plain(textOf(d.scripts[pid])).match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean);
export const cloneClips = (d: Draft) => (d.host ? clipsFor(d.host) : []);
export const clipOf = clipOfP;
