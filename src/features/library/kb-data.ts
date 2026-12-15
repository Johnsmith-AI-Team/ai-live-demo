"use client";

/* 知识库数据：品牌资料、通用问答、通用知识存在 S.kb；商品知识沿用 S.know（和搭建页「商品知识」抽屉同一份） */
import { PRODUCTS, SCRIPTS } from "../../lib/data";
import { plain, prodOf, textOf, type Product } from "../../lib/model";
import { S, save } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { CHANGED, know, newLocal, st, type Know } from "../sections/core";
import { resModel, resQuestions } from "../result/model";

/** call / tone 是预设之一，或 "custom"（这时用 callX / toneX 里商家自己写的） */
export type Brand = { line: string; story: string; keys: string[]; call: string; tone: string; callX?: string; toneX?: string };
export type FaqSrc = "manual" | "review" | "excel" | "tpl";
export type Faq = { id: string; q: string; sim: string[]; a: string; prods: string[]; auto: boolean; src: FaqSrc; from?: string; at: number };
export type DocSrc = "upload" | "link" | "manual";
export type Doc = { id: string; t: string; ic: string; body: string; src: DocSrc; ref?: string; on: boolean; at: number };
type Kb = { brand: Brand; faq: Faq[]; docs: Doc[]; gone: string[]; seen: string[]; synced?: number; impUpd?: string[]; syncAt?: Record<string, number> };

const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const DAY = 86400e3;

/* ---------- 种子 ---------- */
const FAQ0: Array<[string, string[], string, string[], FaqSrc, string?]> = [
  ["How long does shipping take?", ["When will it arrive?", "Delivery time?"], "Orders ship from our Singapore warehouse within 24 hours. Most arrive in 2–4 working days.", [], "manual"],
  ["Can I return it if I change my mind?", ["Return policy?"], "Yes. You have 14 days to return unused items in the original box. Return shipping is on us.", [], "manual"],
  ["Is the mug dishwasher safe?", ["Can it go in the microwave?"], "Yes, both. The glaze is food safe and won’t fade.", ["p1"], "excel"],
  ["Do you offer gift wrapping?", [], "Yes. Pick gift wrap at checkout and we’ll add a handwritten card for free.", [], "manual"],
  ["Is there a bundle with the kettle today?", ["Any set deal?"], "Put the kettle and any mug in one order and the live deal covers both.", ["p2", "p1"], "review", "Slow morning kitchen · Weekend"],
  ["Does the linen towel shrink?", [], "A little on the first wash, about 3%. After that it stays the same.", ["p3"], "excel"],
  ["Which payment methods do you accept?", ["Can I pay with PayNow?"], "Cards, PayNow and ShopeePay. Pay later is available on orders over $50.", [], "manual"],
  ["What size is the bread board?", [], "It’s 40 × 25 cm and 2 cm thick, big enough for a full loaf.", [], "review", "Slow morning kitchen · Weekend"],
];
export const FAQ_TPL: Array<[string, string]> = [
  ["How long does shipping take?", "Orders ship within 24 hours. Most arrive in 2–4 working days."],
  ["Can I return it?", "Yes. You have 14 days to return unused items in the original box."],
  ["Which payment methods do you accept?", "Cards and the main e-wallets in your region."],
  ["Is it in stock?", "Yes, what you see in the bag is in stock right now."],
  ["Do you ship overseas?", "We ship within the region for now. Tap the bag to check your address."],
];
export const DOC_TPL: Record<string, [string, string, string]> = {
  ship: ["Shipping", "route", "Orders ship from our local warehouse within 24 hours. Standard delivery takes 2–4 working days. Free shipping on orders over $40."],
  ret: ["Returns & refunds", "undo", "Return unused items within 14 days in the original box. Refunds go back to the original payment method within 5 working days."],
  pay: ["Payment", "card", "We accept cards, PayNow and ShopeePay. Pay later is available on orders over $50."],
  care: ["After-sales & warranty", "shield", "Ceramics and glass carry a 30-day breakage guarantee. Electronics have a 12-month warranty. Message us with your order number."],
};
const DOC0: Array<[keyof typeof DOC_TPL, DocSrc, string, boolean]> = [
  ["ship", "upload", "shipping_policy_2026.pdf", true],
  ["ret", "link", "juniperhome.co/returns", true],
  ["pay", "manual", "", true],
  ["care", "upload", "warranty_terms.docx", false],
];
/* 商品知识：老客大部分写完，留几件只有店铺带来的基础信息；新客全是基础信息，要补 */
const THIN = ["p4", "p7", "p9", "p11", "p16"];

function seedKb(): Kb {
  const t = Date.now(), ret = S.kind === "returning";
  return {
    brand: ret
      ? { line: "Slow, well-made things for everyday rituals.", story: "Juniper Home started in a small Singapore studio in 2019. We work with three family-run workshops to make stoneware, linen and wood pieces that get better with use.", keys: ["Handmade", "Small batch", "Slow mornings", "Natural materials"], call: "friends", tone: "warm" }
      : { line: "", story: "", keys: [], call: "everyone", tone: "warm" },
    faq: ret ? FAQ0.map(([q, sim, a, prods, src, from], i) => ({ id: "f" + i, q, sim, a, prods, auto: i !== 5, src, from, at: t - (i + 1) * 2 * DAY })) : [],
    docs: ret ? DOC0.map(([k, src, ref, on], i) => ({ id: "g" + i, t: DOC_TPL[k]![0], ic: DOC_TPL[k]![1], body: DOC_TPL[k]![2], src, ref, on, at: t - (i + 2) * 3 * DAY })) : [],
    gone: [],
    seen: [],
  };
}

export function kb(): Kb {
  const x = S as unknown as { kb?: Kb };
  if (!x.kb) { x.kb = seedKb(); seedKnow(); }
  return x.kb;
}
/** 知识库先于搭建页抽屉打开时，按角色给商品知识起个底（之后两边改的是同一份） */
function seedKnow() {
  const x = st(); x.know = x.know || {};
  const ret = S.kind === "returning";
  (PRODUCTS as Product[]).forEach((p) => {
    if (x.know![p.id]) return;
    const f = fillOf(p.id);
    x.know![p.id] = { ...f, doc: ret && !THIN.includes(p.id) ? fullOf(p.id) : baseOf(p.id) } as KDoc;
  });
}

const AVOID = "No medical or “best ever” claims. Don’t promise delivery dates.";

/* ---------- 商品 ---------- */
/* 商品知识是一整段文字（商品介绍与参数）：店铺 / 表格只带来名称和规格，卖点、用法、问答要补。
   老的四栏（卖点、规格、问答、不念）还留在数据里给旧代码读，第一次读的时候拼成一段 */
type KDoc = Know & { doc?: string };
export const KMAX = 20000;
/** 写到这么长才算「完整」；列表里的圆环按这个比例走 */
export const KMIN = 150;
/** 店铺带过来的基础信息 */
export function baseOf(pid: string) {
  const p = prodOf(pid)!;
  return ["Overview", p.name, [p.variant, p.sku && "SKU " + p.sku].filter(Boolean).join(" · ")].filter(Boolean).join("\n");
}
/** AI 补全接在后面的部分（原型：按商品资料拼出来） */
export function moreOf(pid: string) {
  const f = fillOf(pid);
  return `Selling points\n${f.points}\n\nFAQ\n${f.faq}\nQ: How long does shipping take?\nA: It ships within 24 hours. Most orders arrive in 2–4 working days.`;
}
export const fullOf = (pid: string) => baseOf(pid) + "\n\n" + moreOf(pid);
export function kDoc(pid: string): string {
  const k = know(pid) as KDoc;
  if (k.doc == null) {
    const extra = [k.points.trim() && "Selling points\n" + k.points.trim(), k.faq.replace(/^Q:\s*\nA:\s*$/, "").trim() && "FAQ\n" + k.faq.trim()].filter(Boolean);
    k.doc = [baseOf(pid), ...extra].join("\n\n");
  }
  return k.doc;
}
export const setKDoc = (pid: string, v: string) => { kDoc(pid); (know(pid) as KDoc).doc = v; };
export const kLen = (pid: string) => kDoc(pid).trim().length;
export const kFull = (pid: string) => kLen(pid) >= KMIN;

/* ---------- 会议议题 2：商品知识是话术和直播回答的依据 ---------- */
/** 一整段商品知识拆成 规格 / 卖点 / 问答：话术「依据」浮层、AI 写稿、直播回答都用这一份 */
export type KParts = { specs: string[]; points: string[]; qa: Array<{ q: string; a: string }> };
const HEAD = /^(overview|selling points?|features?|faq|specs?|specifications|details|care|how to use|questions?)\s*[:：]?$/i;
export function kParts(pid: string): KParts {
  const p = prodOf(pid), out: KParts = { specs: [], points: [], qa: [] };
  let q = "";
  kDoc(pid).split(/\n+/).map((x) => x.trim()).filter(Boolean).forEach((l) => {
    if (HEAD.test(l) || (p && l.toLowerCase() === p.name.toLowerCase())) return;
    const mq = l.match(/^Q[:：]\s*(.*)$/i); if (mq) { q = mq[1]!.trim(); return; }
    const ma = l.match(/^A[:：]\s*(.*)$/i); if (ma) { if (q && ma[1]!.trim()) out.qa.push({ q, a: ma[1]!.trim() }); q = ""; return; }
    if (/·/.test(l) || /\bSKU\b/.test(l) || l === p?.variant) { out.specs.push(l); return; }
    (l.match(/[^.!?]+[.!?]*/g) || [l]).map((x) => x.trim()).filter((x) => x.length > 2).forEach((x) => out.points.push(x));
  });
  return out;
}
export const kCount = (pid: string) => { const k = kParts(pid); return k.specs.length + k.points.length + k.qa.length; };
/** 商品知识改了：还没开播的场次里，这件商品写过的话术标上「依据改过」，话术步问要不要按新资料重写 */
export function kTouched(pid: string) {
  S.drafts.forEach((d) => {
    if (d.live === "live" || d.live === "preparing" || d.live === "ended" || !d.products.includes(pid)) return;
    const sc = d.scripts[pid]; if (sc && plain(textOf(sc))) (sc as { kNew?: boolean }).kNew = true;
  });
}
/** AI 补全资料（原型：按商品资料拼出来，直接接在后面）；已经够了就不动 */
export function kFill(pid: string) {
  if (kFull(pid)) return false;
  setKDoc(pid, kDoc(pid).trimEnd() + "\n\n" + moreOf(pid)); kTouched(pid);
  return true;
}
/** 老的四栏内容（AI 补全的素材） */
export function fillOf(pid: string): Know {
  const p = prodOf(pid)!, b = SCRIPTS[pid as keyof typeof SCRIPTS];
  return {
    points: b ? b.points : p.points || `The ${p.name.toLowerCase()} is made to last, easy to care for and looks good on any shelf.`,
    specs: [p.variant, p.sku].filter(Boolean).join(" · "),
    faq: b && b.use ? `Q: How do I care for it?\nA: ${b.use}` : `Q: Is it in stock?\nA: Yes, it ships within 24 hours.`,
    avoid: AVOID,
  };
}
export const libProds = () => { const g = kb().gone, conn = S.conn.Shopee || S.conn.TikTok; return (PRODUCTS as Product[]).filter((p) => !g.includes(p.id) && (conn || p.local)); };
export const usedIn = (pid: string): Draft[] => S.drafts.filter((d) => d.products.includes(pid));

/** 粘贴链接识别出来的商品（原型固定一件） */
export const LINK_PROD = { name: "Ceramic pour-over set", variant: "Speckled white · 2 cups", price: 38, sku: "JH-1688", icon: "kettle", theme: "Home & living", stock: 64 };
export function addLinked() {
  const p = newLocal({ ...LINK_PROD, local: "link" });
  st().know = st().know || {}; st().know![p.id] = { points: "", specs: [p.variant, p.sku].join(" · "), faq: "", avoid: "" };
  save(); return p;
}
export function addManual(o: { name: string; price: number; stock: number; variant: string; sku: string }) {
  const p = newLocal({ ...o, local: "manual" });
  st().know = st().know || {}; st().know![p.id] = { points: "", specs: [o.variant, o.sku].filter(Boolean).join(" · "), faq: "", avoid: "" };
  save(); return p;
}

/* ---------- 复盘里「加入通用问答」的问题落进通用问答 ---------- */
export function pullReview(): number {
  const k = kb(); let n = 0;
  // 只拉复盘里选了「同步到通用问答」的那些（qaLib）；「只写回本场」的不进来
  [...S.drafts, ...(S.gone || [])].forEach((d) => d.sessions.forEach((s, idx) => {
    const added = (s.qaLib as number[] | undefined) || [];
    if (!added.length) return;
    let qs: ReturnType<typeof resQuestions> = [];
    try { qs = resQuestions(resModel(d, idx)); } catch { return; }
    added.forEach((i) => {
      const key = `${d.id}:${idx}:${i}`, q = qs[i];
      if (!q || k.seen.includes(key)) return;
      k.seen.push(key);
      const own = ((d as Draft & { qa?: Array<{ q: string; a: string }> }).qa || []).find((x) => x.q === q.q);
      const a = own?.a || q.a || "";
      k.faq.unshift({ id: uid("f"), q: q.q, sim: [], a, prods: [], auto: !!a, src: "review", from: d.name, at: Date.now() });
      n++;
    });
  }));
  if (n) save();
  return n;
}

export const newFaq = (o: Partial<Faq>): Faq => ({ id: uid("f"), q: "", sim: [], a: "", prods: [], auto: true, src: "manual", at: Date.now(), ...o });
export const newDoc = (o: Partial<Doc>): Doc => ({ id: uid("g"), t: "", ic: "book", body: "", src: "manual", on: true, at: Date.now(), ...o });

/* ---------- 品牌 ---------- */
export const TONES = ["warm", "lively", "calm", "expert"] as const;
export const CALLS = ["everyone", "friends", "lovelies", "guys"] as const;
export const STORY = (name: string, keys: string[]) =>
  `${name || "We"} started with a simple idea: everyday things should feel good to use. ${keys.length ? `Everything we make is ${keys.slice(0, 2).map((k) => k.toLowerCase()).join(" and ")}, ` : "We work with small workshops, "}tested at home before it reaches you, and made to last for years.`;
export const CUSTOM = "custom";
/** 品牌资料里能直接念的：故事的前两句，没写故事就用一句话介绍 */
export const brandText = () => { const b = kb().brand; return (b.story.trim().match(/[^.!?]+[.!?]+/g) || [b.story]).slice(0, 2).join("").trim() || b.line.trim(); };
/** 「品牌故事」插播默认念的：开头一句加品牌资料；什么都没填就念通用的 */
export const BRAND_LEAD = "A quick word about us. ";
export const BRAND_LINE = "A quick word about us: we design every piece in-house and pack each order by hand.";
export const brandSay = () => { const s = brandText(); return s ? BRAND_LEAD + s : BRAND_LINE; };

/* ---------- 表格导入：示例表 6 行，其中 2 行按 SKU 更新已有商品 ---------- */
export const SHEET = [
  { name: "Glazed dinner plate", variant: "Set of 2 · Sand", price: 32, sku: "JH-1730", icon: "bowl", stock: 120 },
  { name: "Bamboo serving board", variant: "Large · 45 cm", price: 36, sku: "JH-1741", icon: "box", stock: 75 },
  { name: "Glass storage jar", variant: "1.2 L · Cork lid", price: 18, sku: "JH-1752", icon: "jar", stock: 210 },
  { name: "Linen napkins", variant: "Set of 4 · Oat", price: 22, sku: "JH-1763", icon: "towel", stock: 160 },
  { name: "Stoneware mug", variant: "Oat glaze · 350 ml", price: 24, sku: "JH-1042", icon: "mug", stock: 280 },
  { name: "Pour-over kettle", variant: "Matte black · 0.9 L", price: 56, sku: "JH-1107", icon: "kettle", stock: 92 },
];
export function importSheet() {
  const all = PRODUCTS as Product[];
  let add = 0, upd = 0;
  SHEET.forEach((r) => {
    const ex = all.find((p) => p.sku === r.sku);
    if (ex) { if (!(kb().impUpd ||= []).includes(ex.id)) kb().impUpd!.push(ex.id); if (ex.price !== r.price || ex.stock !== r.stock) { ex.price = r.price; ex.stock = r.stock; CHANGED[ex.id] = "Updated from spreadsheet · $" + r.price + " · " + r.stock + " in stock"; } upd++; return; }
    if (all.some((p) => String(p.local) === "excel" && p.name === r.name)) return;
    const p = newLocal({ ...r, local: "excel" });
    st().know = st().know || {}; st().know![p.id] = { points: "", specs: [r.variant, r.sku].join(" · "), faq: "", avoid: "" };
    add++;
  });
  save();
  return { add, upd };
}
/** 商品「有更新」：同步过店铺，或者表格导入时按 SKU 更新过 */
export const hasUpd = (id: string) => (!!kb().synced || !!kb().impUpd?.includes(id)) && !!CHANGED[id];
/** 同步之后的价格：店铺改过价就用新的（原型的改价写在 CHANGED 那句话里） */
export const priceOf = (p: Product) => { const v = hasUpd(p.id) && CHANGED[p.id]!.match(/→ \$(\d+(?:\.\d+)?)/); return v ? Number(v[1]) : p.price; };
/** 只从店铺更新这一件；返回上次同步的时间用 syncedAt */
export function syncOne(id: string) {
  const k = kb(); (k.syncAt ||= {})[id] = Date.now();
  if (CHANGED[id] && !(k.impUpd ||= []).includes(id)) k.impUpd.push(id);
  save();
}
export const syncedAt = (id: string) => Math.max(kb().synced || 0, kb().syncAt?.[id] || 0);
/** 改本地商品的基础信息：知识开头那段（名称、规格、SKU）还是原样的话跟着改 */
export function setLocal(p: Product, o: Partial<Pick<Product, "name" | "variant" | "sku" | "price" | "stock">>) {
  const was = baseOf(p.id), doc = kDoc(p.id);
  Object.assign(p, o);
  // 存档里的那份也改（热更新、恢复存档之后可能不是同一个对象）
  const my = st().myProds?.find((x) => x.id === p.id); if (my && my !== p) Object.assign(my, o);
  if (doc.startsWith(was)) setKDoc(p.id, baseOf(p.id) + doc.slice(was.length));
  save();
}
/** 下载导入模板（真的生成一个 CSV） */
export function downloadTemplate() {
  downloadCsv("product-import-template.csv", [["name", "sku", "price", "stock", "image_url", "variant"], ["Stoneware mug", "JH-1042", "24", "312", "https://example.com/mug.jpg", "Oat glaze · 350 ml"]]);
}
export function downloadCsv(name: string, rows: string[][]) {
  const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
