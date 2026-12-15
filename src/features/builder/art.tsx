"use client";

/* ② 画面与贴片的素材和图层数据（原型 v15-s4 第 1–3 部分）：贴纸样式、视频块、素材库种子、各视角的图层、画布渲染 */
import type { CSSProperties } from "react";
import { Icon } from "../../components/icon";
import { samplesOf } from "../../lib/data";
import { useTx } from "../../lib/i18n";
import { type Clip, clipSecs, money, PROD_BG, prodOf } from "../../lib/model";
import { S } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Room } from "../create/room";
import { qaOf } from "../sections/interact";
import { artOf, lineAt } from "../shots/core";
import { fitOf } from "../shots/fit";
import { HoldFrame } from "../shots/hold";
import type { BD, Layer, Vis } from "./data";
import { HOST_ID, HostBox, hostShown, hostVars } from "./host-at";

export const uid = () => "l" + Math.random().toString(36).slice(2, 9);
export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const reduce = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const cssv = (o: Record<string, string>) => o as CSSProperties;

/* ---------- 1. 素材 ---------- */
type Art = { t: string; bg: string; fg: string; sh: string; rg?: string };
export const ART: Record<string, Art> = {
  new: { t: "NEW", bg: "rgb(17 17 16)", fg: "rgb(255 255 255)", sh: "circle" },
  new2: { t: "JUST IN", bg: "rgb(17 17 16)", fg: "rgb(255 255 255)", sh: "circle" },
  new3: { t: "NEW", bg: "rgb(255 255 255)", fg: "rgb(17 17 16)", sh: "circle", rg: "rgb(17 17 16)" },
  best: { t: "BEST SELLER", bg: "rgb(244 197 66)", fg: "rgb(17 17 16)", sh: "circle" },
  hot: { t: "HOT", bg: "rgb(255 106 26)", fg: "rgb(255 255 255)", sh: "burst" },
  gift: { t: "FREE GIFT", bg: "rgb(155 79 138)", fg: "rgb(255 255 255)", sh: "circle" },
  sale: { t: "-20%", bg: "rgb(214 52 43)", fg: "rgb(255 255 255)", sh: "circle" },
  free: { t: "FREE SHIPPING", bg: "rgb(31 107 69)", fg: "rgb(255 255 255)", sh: "pill" },
  bundle: { t: "2 FOR 15% OFF", bg: "rgb(17 17 16)", fg: "rgb(255 255 255)", sh: "ribbon" },
  limited: { t: "LIMITED", bg: "rgb(255 255 255)", fg: "rgb(214 52 43)", sh: "pill", rg: "rgb(214 52 43)" },
  count: { t: "14:59", bg: "rgb(17 17 16)", fg: "rgb(255 255 255)", sh: "count" },
  follow: { t: "FOLLOW +", bg: "rgb(254 44 85)", fg: "rgb(255 255 255)", sh: "pill" },
};
export function ArtEl({ k, flip }: { k: string | undefined; flip?: boolean }) {
  const a = ART[k || "new"] || ART.new!, n = a.t.length;
  const fs = a.sh === "pill" || a.sh === "ribbon" ? (n > 10 ? 8.6 : 11.5) : a.sh === "count" ? 25 : n > 8 ? 13.5 : n > 4 ? 18 : 24;
  return <div className={`s4-artw${flip ? " s4-flip" : ""}`}><div className={`s4-art ${a.sh}`} style={cssv({ "--bg": a.bg, "--fg": a.fg, "--rg": a.rg || "rgb(255 255 255)", "--fs": `${fs}cqw` })}><span>{a.t}</span></div></div>;
}
export function VidEl({ tint, dur, loop }: { tint?: string; dur?: string; loop?: boolean }) {
  return <div className="s4-vid" style={cssv({ "--t": tint || "" })}><span className="s4-vp"><Icon n="play" /></span><span className="s4-vd num">{dur}</span>{loop && <span className="s4-vl">∞</span>}<i className="s4-vbar" /></div>;
}

export type Asset = { id: string; kind: "sticker" | "bg" | "video" | "trans"; name: string; g: string; fmt: string; size: string; art?: string; scene?: string; tint?: string; dur?: string | number };
type Assets = { groups: { id: string; name: string }[]; items: Asset[] };
const SEED_ASSETS: Assets = {
  groups: [{ id: "stk", name: "Stickers" }, { id: "price", name: "Price & deals" }, { id: "bg", name: "Backgrounds" }, { id: "close", name: "Close-ups" }, { id: "trans", name: "Transitions" }],
  items: ([
    ["new", "NEW_badge.png", "stk"], ["new2", "Just_in.png", "stk"], ["new3", "New_outline.png", "stk"], ["best", "Best_seller.png", "stk"], ["hot", "Hot_burst.png", "stk"], ["gift", "Free_gift.png", "stk"], ["follow", "Follow_pill.png", "stk"],
    ["sale", "Sale_20.png", "price"], ["free", "Free_shipping.png", "price"], ["bundle", "Bundle_15.png", "price"], ["limited", "Limited.png", "price"], ["count", "Countdown.png", "price"],
  ] as const).map(([art, name, g], i): Asset => ({ id: "a" + i, kind: "sticker", art, name, g, fmt: "PNG", size: 40 + i * 7 + " KB" }))
    .concat(["kitchen", "cozy", "sage", "slate", "rose", "holiday"].map((sc, i): Asset => ({ id: "b" + i, kind: "bg", scene: sc, name: `${sc[0]!.toUpperCase() + sc.slice(1)}_room.jpg`, g: "bg", fmt: "JPG", size: (1.2 + i * 0.3).toFixed(1) + " MB" })))
    .concat(([["Mug_pour.mp4", "rgb(226 210 191)", "0:04"], ["Kettle_steam.mp4", "rgb(205 214 223)", "0:06"], ["Towel_fold.mp4", "rgb(223 211 207)", "0:05"]] as const).map(([name, tint, dur], i): Asset => ({ id: "c" + i, kind: "video", name, tint, dur, g: "close", fmt: "MP4", size: 3 + i + ".4 MB" })))
    .concat(([["Swipe_wipe.mp4", "rgb(217 210 199)", 2], ["Spark_burst.mp4", "rgb(207 216 227)", 3], ["Shelf_pan.mp4", "rgb(227 211 207)", 4], ["Soft_fade.mp4", "rgb(222 219 210)", 2]] as const).map(([name, tint, dur], i): Asset => ({ id: "t" + i, kind: "trans", name, tint, dur, g: "trans", fmt: "MP4", size: 1 + i + ".1 MB" }))),
};
export const assets = (): Assets => { const s = S as unknown as { assets?: Assets }; if (!s.assets || !s.assets.items) s.assets = clone(SEED_ASSETS); return s.assets; };
export const assetOf = (id: string) => assets().items.find((x) => x.id === id);
export function Thumb({ it }: { it: Asset }) {
  if (it.kind === "sticker") return <div className="s4-th st"><ArtEl k={it.art} /></div>;
  if (it.kind === "bg") return <div className="s4-th bg"><Room id={it.scene!} fmt="p" /></div>;
  return <div className="s4-th vd"><VidEl tint={it.tint} dur={typeof it.dur === "number" ? `0:0${it.dur}` : it.dur} /></div>;
}

/* ---------- 2. 数据 ---------- */
export const CARD_POS: Record<string, { x: number; y: number; w: number }> = { "Product card · Bottom": { x: 5, y: 80, w: 90 }, "Product card · Side": { x: 66.5, y: 21.5, w: 28.5 } };
/** 窄的就是竖版小卡，宽的是横条：拖到左边、右边都不变形 */
export const cardSide = (L: { w: number }) => L.w < 62;
/** 插播只有这一份：话术「讲解策略与插播」里定每几个商品插一次，画室里改台词和画面，中控按这个排 */
export const BREAKS = [{ id: "flash", name: "Flash deal" }, { id: "brand", name: "Brand story" }, { id: "follow", name: "Follow reminder" }, { id: "restock", name: "Back in stock" }];
/** 问答画面跟着「互动和问答」里真实的问答走；没有草稿时用样例 */
export const QAS = (d?: Draft) => (d ? qaOf(d).map((x, i) => ({ id: x.id, q: x.q, a: x.a, u: samplesOf(d.products)[i]?.u || "viewer" })) : samplesOf().slice(0, 4).map((c, i) => ({ id: "q" + i, q: c.q, a: c.a, u: c.u })));
export const sticker = (art: string, name: string, x: number, y: number, w: number, extra?: Partial<Layer>): Layer => Object.assign({ id: uid(), kind: "sticker" as const, name, art, x, y, w }, extra);
function seedGeneral(d: BD): Layer[] {
  const ov = d.ov || { new: true };
  const card = CARD_POS[d.layout] || CARD_POS["Product card · Bottom"]!;
  return [
    Object.assign({ id: "card", kind: "card" as const, name: "Product card", hidden: d.layout === "Hidden" }, card),
    { id: "banner", kind: "banner", name: "Banner", x: 7, y: 14, w: 74, hidden: !d.banner },
    sticker("hot", "Hot pick", 6, 30, 20, { id: "ov-hot", hidden: !ov.hot }),
    sticker("sale", "Sale badge", 73, 30, 20, { id: "ov-sale", hidden: !ov.sale }),
    sticker("new", "“NEW” sticker", 70, 5, 23, { id: "ov-new", frames: ["new", "new2", "new3"], play: "order", hidden: !ov.new }),
  ];
}
export function seedBreak(id: string): Layer[] {
  const card: Layer = Object.assign({ id: uid(), kind: "card" as const, name: "Product card" }, CARD_POS["Product card · Bottom"]!);
  if (id === "follow") return [{ id: uid(), kind: "banner", name: "Banner", text: "New drops every Friday", x: 7, y: 14, w: 86 }, sticker("follow", "Follow", 26, 44, 48)];
  if (id === "brand") return [{ id: uid(), kind: "banner", name: "Banner", text: "Made by hand, in small batches", x: 7, y: 14, w: 86 }];
  if (id === "restock") return [card, { id: uid(), kind: "banner", name: "Banner", text: "Back in stock · limited", x: 7, y: 14, w: 86 }, sticker("limited", "Limited", 26, 36, 48)];
  return [card, { id: uid(), kind: "banner", name: "Banner", text: "Flash deal · ends soon", x: 7, y: 14, w: 86 }, sticker("count", "Countdown", 25, 34, 50)];
}
export const reId = (layers: Layer[]) => layers.map((L) => Object.assign(clone(L), { id: uid() }));
export function vis(d: BD): Vis {
  if (!d.vis) {
    d.vis = { general: { layers: seedGeneral(d) }, product: {}, qa: {}, brk: {}, trans: { mode: "order", line: "Next up, one you will love.", items: [{ id: "t0", on: true }, { id: "t1", on: true }, { id: "t2", on: false }] } };
    Object.keys(d.custom || {}).forEach((pid) => { if (d.custom![pid] && d.products.includes(pid)) d.vis!.product[pid] = { rounds: [{ layers: customFrom(d) }] }; });
  }
  fixSide(d.vis);
  return d.vis;
}
/** 侧边商品卡改小、挪到主播肩膀旁边之后：以前放侧边、没再动过的卡也跟着换过来 */
const fixSide = (v: Vis) => [v.general, ...Object.values(v.product).flatMap((p) => p.rounds), ...Object.values(v.qa), ...Object.values(v.brk), ...Object.values(v.gd || {})]
  .forEach((g) => g.layers.forEach((L) => { if (L.kind === "card" && L.x === 50 && L.y === 60 && L.w === 46) Object.assign(L, CARD_POS["Product card · Side"]); }));
export const customFrom = (d: BD) => [...reId(vis(d).general.layers).filter((L) => L.kind !== "sticker" || !L.hidden), sticker("best", "Best seller", 6, 44, 26)];
/** 通用图层里的贴片开关、商品卡同步回 1.0 字段（审核页等还在读） */
export function syncGeneral(d: BD) {
  const G = vis(d).general.layers;
  d.ov = Object.assign({}, d.ov);
  (["new", "sale", "hot"] as const).forEach((k) => { const L = G.find((x) => x.id === "ov-" + k); d.ov![k] = !!(L && !L.hidden); });
  const card = G.find((x) => x.kind === "card"); if (card) d.layout = card.hidden ? "Hidden" : cardSide(card) ? "Product card · Side" : "Product card · Bottom";
}

/* ---------- 3. 画布 ---------- */
export const KIND_IC: Record<string, string> = { sticker: "sticker", banner: "text", card: "card", video: "film", qa: "chat" };
function ProdImg({ p, cls }: { p: NonNullable<ReturnType<typeof prodOf>>; cls: string }) {
  return <span className={`${cls} ${p.img ? "ph" : ""}`} style={{ background: PROD_BG[p.theme] || "rgb(240 240 237)" }}>{p.img ? <img className="pimg" src={p.img} alt="" /> : <Icon n={p.icon} />}</span>;
}
export { ProdImg };
function LayerInner({ d, L, pid, art, flip }: { d: Draft; L: Layer; pid?: string | null; art?: string; flip?: boolean }) {
  if (L.kind === "sticker") return <ArtEl k={art || L.art} flip={flip} />;
  if (L.kind === "banner") { const tx = L.text != null ? L.text : d.banner; return <div className="s4-ban" data-gban={L.text == null ? "1" : undefined}>{tx || " "}</div>; }
  if (L.kind === "video") return <VidEl tint={L.tint} dur={L.dur} loop={L.loop} />;
  if (L.kind === "qa") return <div className="s4-qa"><div className="s4-qq"><i>{(L.u || "v")[0]!.toUpperCase()}</i><span><b>{L.u || "viewer"}</b>{L.q}</span></div><div className="s4-qaa">{L.a}</div></div>;
  return <ProdCard d={d} pid={pid} side={cardSide(L)} />;
}
/* ---------- 商品贴片：像真直播间里的商品卡（序号、主图、名称、规格、价格、购买）；还没加商品时按背景放一件示例 ---------- */
export const CARD_STYLES = ["classic", "dark", "bold", "mini"] as const;
const SAMPLE: Record<string, string> = { rose: "p8", sage: "p8", vanity: "p8", slate: "p5" };
export const cardStyleOf = (d: Draft) => (d as BD).cardStyle || "classic";
export function ProdCard({ d, pid, side, cs }: { d: Draft; pid?: string | null; side?: boolean; cs?: string }) {
  const { t } = useTx();
  const real = prodOf(pid || d.products[0]);
  const p = (real || prodOf(SAMPLE[d.scene || ""] || "p1"))!;
  const st = cs || cardStyleOf(d), n = real ? Math.max(1, d.products.indexOf(real.id) + 1) : 1;
  const low = p.stock < 150;
  const stk = <span className="s4-stk"><span><i style={{ width: `${Math.max(18, Math.min(92, 100 - p.stock / 6))}%` }} /></span>{t(low ? "studio.cardLow" : "studio.cardLeft", { n: p.stock })}</span>;
  // 放侧边：竖版小卡，整件商品都看得见；字号跟着卡片宽度走，拉大拉小都不变形
  if (side) return (
    <div key={st} className="s4-sdw">
      <div className={`s4-card cs-side sd-${st}`}>
        <span className="s4-pw"><ProdImg p={p} cls="s4-pimg" />{real ? <i className="s4-rank num">{n}</i> : <u className="s4-samp">{t("studio.sample")}</u>}{st === "bold" ? stk : null}</span>
        <span className="s4-cn">
          <b>{p.name}</b>
          <span className="s4-sdb"><span className="s4-pr num">{money(p.price)}</span><em aria-label={t("studio.buy")}><Icon n="cart" />{st === "bold" ? t("studio.buy") : null}</em></span>
        </span>
      </div>
    </div>
  );
  return (
    <div key={st} className={`s4-card cs-${st}${real ? "" : " sample"}`}>
      <span className="s4-pw"><ProdImg p={p} cls="s4-pimg" /><i className="s4-rank num">{n}</i></span>
      <span className="s4-cn">
        <b>{p.name}</b>
        {st === "bold" ? stk : <small>{p.variant}</small>}
        <span className="s4-pr num">{money(p.price)}</span>
      </span>
      <em>{st === "mini" ? <Icon n="cart" /> : <>{st === "bold" ? <Icon n="cart" /> : null}{t("studio.buy")}</>}</em>
      {!real && <u className="s4-samp">{t("studio.sample")}</u>}
    </div>
  );
}
/* ---------- 4. 复刻主播片段的画面（原型里没有真视频：用直播间 + 主播 + 商品，按播放进度推镜头来模拟） ---------- */
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const cutOf = (c: { name: string }) => (/closeup|detail|drops|apply/i.test(c.name) ? "close" : /greet|general|angle/i.test(c.name) ? "wide" : "mid");
export function ClipFrame({ d, c, t, pid }: { d: Draft; c: Clip; t: number; pid?: string | null }) {
  const dur = clipSecs(c), k = Math.min(1, t / dur), cut = cutOf(c);
  const p = prodOf(pid || c.pid);
  // AI 拿着讲：商品在主播手里，镜头跟着这一句的动作走
  if (c.ai && artOf(d.host) != null) return <div className="s4-clip"><HoldFrame scene={d.scene} hid={d.host} pid={c.pid} act={c.ai.acts[lineAt(c.ai.lines, t)] || "wide"} size={c.ai.size} pose={c.ai.pose} /><i className="s4-clipv" /></div>;
  // 从往期直播剪的：画面就是剪的时候看到的那一段，动作固定，讲到哪段就推到哪段
  if (c.id.startsWith("rp") && p) {
    const b = fitOf(d, p.id)?.beats || [], i = b.length ? b.findIndex((_, j) => t < b.slice(0, j + 1).reduce((a, x) => a + x.secs, 0)) : -1;
    const act = b.length ? b[i < 0 ? b.length - 1 : i]!.act : (["lift", "close", "turn"] as const)[Math.min(2, Math.floor(k * 3))]!;
    return <div className="s4-clip"><HoldFrame scene="cozy" art={2} pid={p.id} act={act} cls="raw" /><i className="s4-clipv" /></div>;
  }
  const z = cut === "close" ? 1.34 + 0.08 * k : cut === "mid" ? 1.1 + 0.06 * k : 1.01 + 0.04 * k;
  const x = Math.sin(t * 0.6) * (cut === "close" ? 1.6 : 1), y = cut === "close" ? -15 : cut === "mid" ? -4 : 0;
  return (
    <div className={`s4-clip c-${cut}`}>
      <div className="s4-clipm" style={{ transform: `translate(${x.toFixed(2)}%, ${y}%) scale(${z.toFixed(3)})` }}>
        <Room id={d.scene || "kitchen"} fmt="p" host={d.host} />
        {p ? <span className="s4-clipp"><ProdImg p={p} cls="s4-clipi" /></span> : null}
      </div>
      <i className="s4-clipv" />
    </div>
  );
}
/** 片段缩略图：竖屏小画面；绑了多段时叠成一摞，悬停时推镜头像在播放 */
export function ClipThumb({ d, c, pid, n = 1 }: { d: Draft; c: Clip; pid?: string | null; n?: number }) {
  return (
    <span className={`clip-th ${n > 1 ? "stk" : ""} ${c.st === "failed" ? "bad" : c.st !== "ready" ? "wait" : ""}`}>
      <span className="clip-thf"><ClipFrame d={d} c={c} t={Math.min(2, clipSecs(c) / 3)} pid={pid} /></span>
      {c.st === "failed" ? <Icon n="alert" /> : <Icon n="play" />}
    </span>
  );
}
/** 元素绑定的主播片段：缩略图 + 名字 + 段数时长；没绑就是虚线加号（商品表、问答编辑共用） */
export function ClipCell({ d, cs, pid, cls = "", on, none, meta }: { d: Draft; cs: Clip[]; pid?: string | null; cls?: string; on: () => void; none?: string; meta?: string }) {
  const { t } = useTx();
  const bad = cs.find((x) => x.st === "failed"), c = bad || cs[0], secs = cs.reduce((a, x) => a + clipSecs(x), 0);
  return (
    <button className={`s5-ck ${cls} ${c ? (bad ? "bad" : "on") : ""}`} onClick={on} aria-label={t("studio.changeClips")}>
      {c ? <ClipThumb d={d} c={c} pid={pid} n={cs.length} /> : <span className="clip-th add"><Icon n="plus" /></span>}
      {c ? (
        <span className="s5-ckt"><b className="ellipsis" data-no-i18n="1">{c.name.replace(/\.(mp4|mov)$/i, "")}</b>
          <i>{bad ? t("builder.clips.f.failed") : meta ? meta : [cs.length > 1 ? t("scripts.clipMeta", { n: cs.length, d: mmss(secs) }) : c.dur, cs.some((x) => x.st === "training" || x.st === "review") ? t("builder.clips.f.training") : ""].filter(Boolean).join(" · ")}</i></span>
      ) : <span className="s5-ckt"><span className="muted">{none || t("scripts.generalClips")}</span></span>}
    </button>
  );
}
export const ClipTag = ({ c, t }: { c: Clip; t: number }) => <span className="s4-clipc" data-no-i18n="1"><i />{c.name.replace(/\.(mp4|mov)$/i, "")}<em className="num">{`${mmss(t)} / ${c.dur}`}</em></span>;

export type StageOpt = { edit?: boolean; sel?: string | null; pop?: boolean; pid?: string | null; ghost?: boolean; guides?: boolean; cls?: string; frames?: Record<string, { art: string; n: number }>; clip?: { c: Clip; t: number } | null; /** 只看画面：不出片段名和进度 */ plain?: boolean; /** 换掉背景里的主播（还在训练时先站个占位） */ host?: string | null };
export function Stage({ d, layers, o }: { d: BD; layers: Layer[]; o: StageOpt }) {
  const { t } = useTx();
  const els = layers.map((L, i) => {
    if (L.hidden) return null;
    const sel = o.edit && L.id === o.sel;
    const fr = o.frames?.[L.id];
    return (
      <div key={L.id} className={`s4-l k-${L.kind}${sel ? " sel" : ""}${sel && o.pop ? " pop" : ""}${L.locked ? " lk" : ""}${L.fill ? " fill" : ""}`} data-l={L.id}
        style={L.fill ? { left: 0, top: 0, width: "100%", height: "100%", opacity: L.op == null ? 1 : L.op / 100, zIndex: 200 + i }
          : { left: `${L.x}%`, top: `${L.y}%`, width: `${L.w}%`, opacity: L.op == null ? 1 : L.op / 100, zIndex: i + 2 }}>
        <LayerInner key={fr ? fr.n : 0} d={d} L={L} pid={o.pid} art={fr?.art} flip={!!fr} />
        {sel && !L.locked && !L.fill && <><span className="s4-h nw" data-h="nw" /><span className="s4-h ne" data-h="ne" /><span className="s4-h sw" data-h="sw" /><span className="s4-h se" data-h="se" /></>}
        {sel && L.locked && <span className="s4-lkb"><Icon n="lock" /></span>}
      </div>
    );
  });
  return (
    <div className={`s4-stage ${o.cls || ""}${o.edit && o.sel === HOST_ID ? " hsel" : ""}`} style={hostVars(d)} data-stage={o.edit ? "1" : undefined} data-room={o.plain ? undefined : "hero"}>
      <div className="s4-bg">{o.clip ? <ClipFrame d={d} c={o.clip.c} t={o.clip.t} pid={o.pid} /> : <Room id={d.scene || "blank"} fmt="p" host={o.host === undefined ? d.host : o.host} />}</div>
      {o.clip && !o.plain ? <ClipTag c={o.clip.c} t={o.clip.t} /> : null}
      {o.edit && hostShown(d) ? <HostBox d={d} sel={o.sel === HOST_ID} pop={o.pop} /> : null}
      {o.ghost ? <div className="s4-ghost">{els}</div> : els}
      {o.guides && <div className="s4-guides"><div className="s4-safe" /><div className="s4-zone top"><span>{t("studio.liveInfo")}</span></div><div className="s4-zone side"><span>{t("studio.platformBtns")}</span></div></div>}
      <i className="s4-gv" /><i className="s4-gh" />
    </div>
  );
}
