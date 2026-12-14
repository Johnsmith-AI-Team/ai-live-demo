"use client";

/* ③ 商品与话术的弹层（原型 v15-s5 第 3–7 节）：选品弹窗（7 来源 + 篮子 + 原位授权 + SKU 核对）、片段批量匹配、
   单品 AI 帮写、批量 AI、敏感词抽屉、商品知识抽屉、讲解策略抽屉、停顿 / 发音 / 清空确认 */
import { Fragment, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { SCRIPTS } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { addClipLink, clipsFor, clipUsable, flagged, moveClipLinks, money, plain, prodOf, type Product, probs, scriptText, textOf, unconfirmed } from "../../lib/model";
import { closeMenu, closeOverlay, currentOverlay, openDrawer, openMenu, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { render, repaint, S, save, useVersion } from "../../lib/store";
import type { Draft, Script } from "../../lib/types";
import { openConnect } from "../shell/overlays";
import { openClipBind } from "../builder/clip-bind";
import { BREAKS } from "../builder/art";
import { runAct } from "../../lib/actions";
import { clipOfP, clipSay, cur, draftScript, FIX, fixWord, isLocal, newLocal, reduceM, score, setText, shopProds, SRC_LABEL, st, UI } from "./core";
import { commitEd, ED, edEl } from "./products";
import { Chip, CloseX, PImg, Sw } from "./ui";
import { qaOf } from "./interact";
import { CUSTOM, kFull, kParts, TONES } from "../library/kb-data";
import { fillKnow } from "./basis";
import { callWord, talkLine, talkOf } from "./talk";
import { Select } from "../../components/select";

const ovCls = () => { const o = currentOverlay(); return o && o.type === "modal" ? o.cls || "" : ""; };
const isLive = (d: Draft) => d.live === "live" || d.live === "preparing";
/** 原型 Step 7：直播中商品列表锁定，点了只提示原因 */
const lockedPr = () => { const d = cur(); if (d && isLive(d)) { toast(m("launch.lock.pr")); return true; } return false; };

/* ================= 选品弹窗 ================= */
const PK = { replace: false, src: "quick", basket: [] as string[], ids: "", idRes: null as null | { ok: string[]; miss: string[] }, link: "", linkSt: 0, xl: 0, past: null as string | null, q: "", lastSrc: null as string | null, seen: new Set<string>() };
const SRCS: Array<[string, string, string, number]> = [["quick", "quick", "plus", 0], ["manual", "manual", "edit", 0], ["excel", "excel", "upload", 0], ["shop", "shop", "store", 1], ["ids", "ids", "search", 1], ["link", "link", "link", 1], ["past", "past", "clock", 1]];
const XL = [{ name: "Stoneware mug 350 ml", sku: "JH-1042", price: 24 }, { name: "Bamboo bread board", sku: "JH-1560", price: 31 }, { name: "Linen apron · Sage", sku: "JH-1225", price: 34 }, { name: "Glass carafe", sku: "JH-1571", price: 0, err: "Price is missing" }];
const shopOk = (d: Draft) => !!(d.platform && S.conn[d.platform]);
const val = (k: string) => (document.querySelector<HTMLInputElement>(`[data-s5f="${k}"]`) || { value: "" }).value || "";
const shake = (k: string) => { const n = document.querySelector<HTMLInputElement>(`[data-s5f="${k}"]`); if (!n) return; n.focus(); n.classList.add("s5-shake"); setTimeout(() => n.classList.remove("s5-shake"), 400); };

/** 换一批：示例商品，或者「清空重选」——确认前原来的商品都不动 */
const rep = (d: Draft) => !!d.sample || PK.replace;
export function openPick(replace = false) {
  if (lockedPr()) return;
  const d = cur(); if (!d) return;
  Object.assign(PK, { replace, basket: [], seen: new Set(), lastSrc: null, idRes: null, linkSt: 0, xl: 0, past: null, q: "", src: shopOk(d) ? "shop" : "quick" });
  openModal(() => <Pick />, "s5-pkm");
}
const pkDraw = () => redrawOverlay();
function tog(id: string) { const d = cur()!; if (!rep(d) && d.products.includes(id)) return; PK.basket = PK.basket.includes(id) ? PK.basket.filter((x) => x !== id) : [...PK.basket, id]; pkDraw(); }

function Pick() {
  useVersion();
  const { t, label } = useTx();
  const d = cur();
  const anim = PK.lastSrc !== PK.src;
  const seen = PK.seen;
  useEffect(() => { PK.lastSrc = PK.src; PK.seen = new Set(PK.basket); });
  if (!d) return null;
  const ok = shopOk(d), src = SRCS.find((x) => x[0] === PK.src)!;
  const inB = (id: string) => PK.basket.includes(id) || (!rep(d) && d.products.includes(id));
  const prow = (p: Product, extra: React.ReactNode = null) => (
    <div key={p.id} className={`s5-pr ${inB(p.id) ? "on" : ""}`} onClick={() => tog(p.id)}>
      <span className={`s5-cb ${inB(p.id) ? "on" : ""} ${d.products.includes(p.id) ? "dis" : ""}`}><Icon n="check" /></span><PImg p={p} cls="s5-pi" />
      <span className="grow"><b data-no-i18n="1">{p.name}</b><span className="small muted" data-no-i18n="1">{`${p.variant || ""}${p.sku ? " · " + p.sku : ""}`}</span></span>{extra}
      <span className="num s5-pp">{p.price ? money(p.price) : "—"}</span>
    </div>
  );
  const allBar = (ids: string[]) => {
    const can = ids.filter((id) => rep(d) || !d.products.includes(id)), on = can.length > 0 && can.every((id) => PK.basket.includes(id));
    if (!can.length) return null;
    return (
      <div className="s5-allb" onClick={() => { PK.basket = on ? PK.basket.filter((x) => !can.includes(x)) : [...PK.basket, ...can.filter((x) => !PK.basket.includes(x))]; pkDraw(); }}>
        <span className={`s5-cb ${on ? "on" : ""}`}><Icon n="check" /></span><b>{t("scripts.pk.selectAllN", { n: can.length })}</b>
      </div>
    );
  };
  const nav = (flag: number) => SRCS.filter((x) => x[3] === flag).map(([k, n, ic, lock]) => (
    <button key={k} className={`s5-src-b ${PK.src === k ? "on" : ""}`} onClick={() => { PK.src = k; pkDraw(); }}><Icon n={ic} /><span className="grow">{t("scripts.pk.src_" + n)}</span>{lock && !ok ? <span className="s5-lk"><Icon n="lock" /></span> : null}</button>
  ));
  let body: React.ReactNode = null;
  if (src[3] && !ok) {
    const pf = d.platform || "Shopee", pl = pf === "TikTok" ? "TikTok Shop" : pf;
    body = (
      <div className="s5-auth"><span className="s5-ai"><PlatMark name={pf} size={30} /></span><b>{t("scripts.pk.connectToUse", { pf: pl })}</b><p className="small muted">{t("scripts.pk.authOnce")}</p>
        <button className="btn primary" onClick={auth}><Icon n="shield" />{t("scripts.pk.connect", { pf: pl })}</button>
        {pf === "TikTok" ? <span className="s5-tbd"><Icon n="info" />{t("scripts.pk.tbd")}</span> : null}</div>
    );
  } else if (PK.src === "quick") {
    const mine = ((st().myProds || []) as Product[]).filter((p) => p.local === ("quick" as unknown)).slice(-6).reverse();
    const kd = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); quick(); } };
    body = (
      <>
        <div className="s5-form row"><input className="input grow" placeholder={t("scripts.pk.name")} data-s5f="qn" data-no-i18n="1" onKeyDown={kd} /><input className="input s5-w90 num" placeholder={t("scripts.pk.price")} data-s5f="qp" inputMode="decimal" onKeyDown={kd} /><button className="btn primary" onClick={quick}><Icon n="plus" />{t("scripts.pk.add")}</button></div>
        <p className="small muted s5-hint">{t("scripts.pk.nameOnly")}</p><div className="s5-pl">{mine.map((p) => prow(p))}</div>
      </>
    );
  } else if (PK.src === "manual") {
    const f = (k: string, l: string, ph = "", cls = "") => <div className={`field ${cls}`}><label>{t("scripts.pk." + l)}</label><input className="input" data-s5f={k} placeholder={ph} data-no-i18n="1" /></div>;
    body = (
      <>
        <div className="s5-mf">{f("mn", "fName", "", "span2")}{f("mp", "fPrice", "0.00")}{f("ms", "fSku", "JH-0000")}{f("mv", "fVariant")}{f("mk", "fStock", "0")}<div className="field span2"><label>{t("scripts.pk.fPoints")}</label><textarea className="input" rows={3} data-s5f="mpt" data-no-i18n="1" /></div></div>
        <div className="s5-mfa"><button className="btn primary" onClick={manual}><Icon n="plus" />{t("scripts.pk.addToList")}</button></div>
      </>
    );
  } else if (PK.src === "excel") {
    body = PK.xl === 2 ? (
      <>
        <div className="s5-xh"><b>products.xlsx</b><span className="small muted">{t("scripts.pk.xlRows")}</span></div>
        <div className="s5-xt">{XL.map((r) => <div key={r.sku} className={`s5-xr ${r.err ? "err" : ""}`}><span data-no-i18n="1">{r.name}</span><span className="num" data-no-i18n="1">{r.sku}</span><span className="num">{r.price ? money(r.price) : ""}</span><span>{r.err ? <><Icon n="alert" />{t("scripts.pk.priceMissing")}</> : <Icon n="check" />}</span></div>)}</div>
        <div className="s5-mfa"><button className="btn primary" onClick={xlAdd}>{t("scripts.pk.add3")}</button></div>
      </>
    ) : PK.xl === 1 ? <div className="s5-drop busy"><span className="s5-spin" /><b>products.xlsx</b></div> : (
      <div className="s5-drop" onClick={(e) => { if ((e.target as Element).closest("[data-tpl]")) return; xlPick(); }}><Icon n="upload" /><b>{t("scripts.pk.dropXl")}</b>
        <span className="row" style={{ gap: 8 }}><span className="btn sm">{t("scripts.pk.chooseFile")}</span><span className="btn sm ghost" data-tpl="1" onClick={() => toast(m("scripts.pk.tplDone"))}>{t("scripts.pk.tpl")}</span></span></div>
    );
  } else if (PK.src === "shop") {
    const q = PK.q.toLowerCase(), l = shopProds().filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
    const prev = d.prevScripts as Record<string, Script> | undefined;
    body = (
      <>
        <div className="search s5-pq"><Icon n="search" /><input className="input" placeholder={t("scripts.pk.searchSku")} value={PK.q} onChange={(e) => { PK.q = e.target.value; pkDraw(); }} /></div>
        {allBar(l.map((p) => p.id))}
        <div className="s5-pl">{l.map((p) => prow(p, prev && prev[p.id] ? <Chip k="pre">{t("scripts.pk.hasScript")}</Chip> : null))}</div>
      </>
    );
  } else if (PK.src === "ids") {
    const r = PK.idRes;
    body = (
      <>
        <textarea className="input s5-ids num" rows={4} placeholder={t("scripts.pk.pasteIds")} data-s5f="ids" data-no-i18n="1" defaultValue={PK.ids} />
        <div className="s5-mfa"><button className="btn" onClick={findIds}><Icon n="search" />{t("scripts.pk.find")}</button></div>
        {r ? (
          <>
            <div className="s5-res"><span className="s5-ok"><Icon n="check" />{t("scripts.pk.found", { n: r.ok.length })}</span>{r.miss.length ? <span className="s5-miss"><Icon n="alert" />{`${t("scripts.pk.notFound", { n: r.miss.length })} · `}<span data-no-i18n="1">{r.miss.join(", ")}</span></span> : null}</div>
            {allBar(r.ok)}
            <div className="s5-pl">{r.ok.map((id) => prow(prodOf(id)!))}</div>
          </>
        ) : null}
      </>
    );
  } else if (PK.src === "link") {
    const p = prodOf("p17")!;
    body = (
      <>
        <div className="s5-form row"><input className="input grow" placeholder={t("scripts.pk.pasteLink")} defaultValue={PK.link} data-s5f="link" data-no-i18n="1" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); readLink(); } }} /><button className="btn" onClick={readLink}><Icon n="link" />{t("scripts.pk.readPage")}</button></div>
        {PK.linkSt === 1 ? <div className="s5-parse"><span className="s5-spin" />{t("scripts.pk.reading")}</div> : PK.linkSt === 2 ? (
          <div className="s5-pcard"><PImg p={p} cls="s5-pi lg" /><div className="grow"><b data-no-i18n="1">{p.name}</b><span className="small muted" data-no-i18n="1">{`${p.variant} · ${p.sku} · ${money(p.price)}`}</span><p className="small" data-no-i18n="1">{SCRIPTS.p17 ? SCRIPTS.p17.points : ""}</p></div>
            <button className={`btn ${inB(p.id) ? "" : "primary"}`} onClick={() => tog(p.id)}>{inB(p.id) ? <><Icon n="check" />{t("scripts.pk.selected")}</> : t("scripts.pk.addThis")}</button></div>
        ) : null}
      </>
    );
  } else if (PK.src === "past") {
    const lives = S.drafts.filter((x) => x.id !== d.id && x.products.length);
    const pl = lives.find((x) => x.id === PK.past);
    body = pl ? (
      <>
        <div className="between s5-pasth"><button className="btn sm ghost" onClick={() => { PK.past = null; pkDraw(); }}><Icon n="back" /><span data-no-i18n="1">{pl.name}</span></button><button className="btn sm ghost" onClick={() => pastAll(pl)}>{t("scripts.pk.selectAll")}</button></div>
        <div className="s5-pl">{pl.products.map((id) => prow(prodOf(id)!, pl.scripts[id] ? <Chip k="pre">{t("scripts.pk.hasScript")}</Chip> : null))}</div>
      </>
    ) : (
      <>
        <p className="small muted s5-hint">{t("scripts.pk.pickPast")}</p>
        <div className="s5-pl">{lives.map((x) => (
          <button key={x.id} className="s5-past" onClick={() => { if (lockedPr()) return; PK.past = x.id; pkDraw(); }}><span className="s5-pth">{x.products.slice(0, 3).map((id) => <PImg key={id} p={prodOf(id)} cls="s5-pi sm" />)}</span>
            <span className="grow"><b data-no-i18n="1">{x.name}</b><span className="small muted">{t("scripts.nProducts", { n: x.products.length })}</span></span><Icon n="chev" /></button>
        ))}</div>
      </>
    );
  }
  const n = PK.basket.length;
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t(PK.replace ? "scripts.repickTitle" : "scripts.addProducts")}</h2>{PK.replace ? <p className="small muted" style={{ marginTop: 4 }}>{t("scripts.repickSub", { n: d.products.length })}</p> : null}</div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="s5-pk">
        <nav className="s5-nav"><span className="s5-ng">{t("scripts.pk.noShop")}</span>{nav(0)}<span className="s5-ng">{t("scripts.pk.fromShop")}</span>{nav(1)}</nav>
        <section className={`s5-pm ${anim ? "anim" : ""}`} data-src={PK.src}>{body}</section>
        <aside className="s5-bk"><div className="s5-bh"><b>{t("scripts.pk.selectedH")}</b><i className="num">{n}</i></div>
          <div className="s5-bl">{n ? PK.basket.map((id) => { const p = prodOf(id)!; return (
            <div key={id} className={`s5-bi ${seen.has(id) ? "" : "new"}`}><PImg p={p} cls="s5-pi sm" /><span className="grow"><b className="ellipsis" data-no-i18n="1">{p.name}</b><i>{label(isLocal(p) ? SRC_LABEL[String(p.local)] : "Shop products")}</i></span><button className="s5-x" onClick={() => tog(id)} aria-label={t("scripts.remove")}><Icon n="close" /></button></div>
          ); }) : <p className="small muted">{t("scripts.pk.nothing")}</p>}</div></aside>
      </div>
      <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" disabled={!n} onClick={pickDoneGo}>{PK.replace ? t("scripts.pk.swapN", { n }) : n === 1 ? t("scripts.pk.add1") : t("scripts.pk.addN", { n })}</button></div>
    </>
  );
}
function quick() {
  if (!val("qn").trim()) return shake("qn");
  const p = newLocal({ name: val("qn").trim(), price: Number(val("qp")) || 0, local: "quick" });
  save(); PK.basket.push(p.id); pkDraw();
  setTimeout(() => { document.querySelectorAll<HTMLInputElement>('[data-s5f="qn"],[data-s5f="qp"]').forEach((x) => { x.value = ""; }); document.querySelector<HTMLInputElement>('[data-s5f="qn"]')?.focus(); }, 0);
}
function manual() {
  if (!val("mn").trim()) return shake("mn");
  const p = newLocal({ name: val("mn").trim(), price: Number(val("mp")) || 0, sku: val("ms").trim(), variant: val("mv").trim(), stock: Number(val("mk")) || 0, points: val("mpt").trim(), local: "manual" });
  save(); PK.basket.push(p.id); pkDraw(); toast(m("scripts.pk.addToList"));
  setTimeout(() => document.querySelectorAll<HTMLInputElement>("[data-s5f]").forEach((x) => { x.value = ""; }), 0);
}
function xlPick() { if (lockedPr()) return; PK.xl = 1; pkDraw(); setTimeout(() => { PK.xl = 2; pkDraw(); }, reduceM() ? 30 : 900); }
function xlAdd() {
  if (lockedPr()) return;
  XL.filter((r) => !r.err).forEach((r) => {
    let p = ((st().myProds || []) as Product[]).find((x) => x.local === ("excel" as unknown) && x.sku === r.sku);
    if (!p) p = newLocal({ name: r.name, price: r.price, sku: r.sku, local: "excel" });
    if (!PK.basket.includes(p.id)) PK.basket.push(p.id);
  });
  save(); PK.xl = 0; pkDraw();
}
function findIds() {
  const tt = val("ids"); PK.ids = tt;
  const d = cur()!, ok: string[] = [], miss: string[] = [];
  tt.split(/[\s,]+/).filter(Boolean).forEach((x) => { const p = shopProds().find((q) => q.sku.toLowerCase() === x.toLowerCase() || q.id === x.toLowerCase()); if (p) ok.push(p.id); else miss.push(x); });
  PK.idRes = { ok: [...new Set(ok)], miss };
  ok.forEach((id) => { if (!PK.basket.includes(id) && (rep(d) || !d.products.includes(id))) PK.basket.push(id); });
  pkDraw();
}
function readLink() { PK.link = val("link") || "https://shopee.sg/product/juniper-teapot"; PK.linkSt = 1; pkDraw(); setTimeout(() => { PK.linkSt = 2; pkDraw(); }, reduceM() ? 30 : 1000); }
function pastAll(pl: Draft) { if (lockedPr()) return; const d = cur()!; pl.products.forEach((id) => { if (!PK.basket.includes(id) && (rep(d) || !d.products.includes(id))) PK.basket.push(id); }); pkDraw(); }
function auth() {
  const d = cur()!, back = PK.src, keep = { ...PK, basket: [...PK.basket] };
  openConnect(d.platform || "Shopee", (pf, o) => {
    d.platform = d.platform || pf; d.shop = d.shop || o.shop; d.region = d.region || o.region; save(d);
    Object.assign(PK, keep, { src: back });
    skuCheck(() => openModal(() => <Pick />, "s5-pkm"));
  });
}
function pickDoneGo() { if (lockedPr()) return; if (shopOk(cur()!)) skuCheck(pickDone); else pickDone(); }
function pickDone() {
  const d = cur()!, add = PK.basket.filter((id) => !d.products.includes(id));
  if (rep(d)) { if (PK.replace) { d.prevScripts = Object.assign({}, d.prevScripts, JSON.parse(JSON.stringify(d.scripts))); d.prevFrom = d.prevFrom || d.name; } d.products = []; d.sample = false; PK.replace = false; add.push(...PK.basket.filter((id) => !add.includes(id))); }
  add.forEach((id) => { d.products.push(id); const prev = d.prevScripts as Record<string, Script> | undefined; if (!d.scripts[id] || (prev && prev[id])) draftScript(d, id); });
  UI.fresh = [...UI.fresh, ...add.filter((id) => d.scripts[id])];
  PK.basket = []; save(d); closeOverlay(); UI.tab = "products"; render();
  toast(add.length === 1 ? m("scripts.pk.added1") : m("scripts.pk.addedN", { n: add.length }));
}

/* ---------- SKU 撞码核对：本地商品和店铺商品 SKU 相同 → 默认合并 ---------- */
let SKU: { hits: Array<{ l: string; s: string; how: "merge" | "both" }>; after: () => void } | null = null;
function skuCheck(after: () => void) {
  const d = cur()!, keep = st().skuKeep || [];
  const local = [...new Set([...d.products, ...PK.basket])].map((x) => prodOf(x)!).filter((p) => p && isLocal(p) && p.sku && !keep.includes(p.id));
  const hits = local.map((p) => ({ l: p.id, s: (shopProds().find((x) => x.sku === p.sku) || { id: "" }).id, how: "merge" as const })).filter((h) => h.s);
  if (!hits.length) return after();
  SKU = { hits, after };
  openModal(() => <Sku />, "s5-skum");
}
function Sku() {
  useVersion();
  const { t, label } = useTx();
  if (!SKU) return null;
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 18 }}>{t("scripts.sku.title")}</h2><p className="small muted" style={{ marginTop: 4 }}>{t("scripts.sku.sub", { n: SKU.hits.length })}</p></div></div>
      <div className="modal-b"><div className="s5-sku">{SKU.hits.map((h, i) => { const a = prodOf(h.l)!, b = prodOf(h.s)!; return (
        <div key={i} className="s5-skr"><div className="s5-skp"><PImg p={a} cls="s5-pi sm" /><span><b data-no-i18n="1">{a.name}</b><i>{label(SRC_LABEL[String(a.local)])}</i></span></div><span className="s5-sk num" data-no-i18n="1">{a.sku}</span>
          <div className="s5-skp"><PImg p={b} cls="s5-pi sm" /><span><b data-no-i18n="1">{b.name}</b><i>{label("Shop products")}</i></span></div>
          <div className="seg sm s5-skseg"><button aria-pressed={h.how === "merge"} onClick={() => { h.how = "merge"; redrawOverlay(); }}>{t("scripts.sku.merge")}</button><button aria-pressed={h.how === "both"} onClick={() => { h.how = "both"; redrawOverlay(); }}>{t("scripts.sku.both")}</button></div></div>
      ); })}</div><p className="small muted" style={{ marginTop: 12 }}>{t("scripts.sku.note")}</p></div>
      <div className="modal-f"><button className="btn primary" onClick={skuOk}>{t("scripts.sku.confirm")}</button></div>
    </>
  );
}
function skuOk() {
  const d = cur()!; let n = 0;
  const x = st();
  SKU!.hits.forEach((h) => {
    if (h.how !== "merge") { x.skuKeep = [...new Set([...(x.skuKeep || []), h.l])]; return; }
    n++;
    const swap = (l: string[]) => l.map((y) => (y === h.l ? h.s : y)).filter((y, i, a) => a.indexOf(y) === i);
    d.products = swap(d.products); PK.basket = swap(PK.basket).filter((y) => !d.products.includes(y));
    const ls = d.scripts[h.l];
    if (ls && (!d.scripts[h.s] || plain(textOf(ls)))) d.scripts[h.s] = JSON.parse(JSON.stringify(ls));
    delete d.scripts[h.l];
    const vp = (d.vis as { product?: Record<string, unknown> } | undefined)?.product;
    if (vp && vp[h.l]) { if (!vp[h.s]) vp[h.s] = vp[h.l]; delete vp[h.l]; }
    if (x.know && x.know[h.l]) { if (!x.know[h.s]) x.know[h.s] = x.know[h.l]!; delete x.know[h.l]; }
    moveClipLinks(h.l, h.s);
  });
  save(d); render(); const after = SKU!.after; SKU = null; after(); if (n) toast(m("scripts.sku.merged", { n }));
}

/* ================= 片段：单品菜单 + 批量匹配 ================= */
/** 单品片段：统一走绑定窗口 */
export const clipMenu = (pid: string) => openClipBind("p:" + pid);
type MmRow = { pid: string; cid: string; sc: number; on: boolean; had: boolean };
let MM: { rows: MmRow[]; say: boolean; first: boolean } | null = null;
let mmBack: (() => void) | undefined;
/** 批量匹配片段；从片段库打开时传 back，关掉回到片段库 */
export function openMatch(back?: () => void) {
  mmBack = back;
  const d = cur()!, cl = clipsFor(d.host!).filter((c) => clipUsable(c) && !c.general);
  const taken = new Set<string>();
  MM = { say: false, first: true, rows: d.products.map((pid) => {
    const p = prodOf(pid)!, c0 = clipOfP(d, pid); let best: (typeof cl)[number] | null = null, sc = 0;
    cl.forEach((c) => { const v = score(p, c); if (v > sc && (!c.pid || c.pid === pid) && !taken.has(c.id)) { sc = v; best = c; } });
    const b = best as (typeof cl)[number] | null;
    if (!c0 && b && sc >= 45) taken.add(b.id);
    return { pid, cid: c0 ? c0.id : b && sc >= 45 ? b.id : "", sc: c0 ? 100 : sc, on: !c0 && !!b && sc >= 45, had: !!c0 };
  }) };
  openModal(() => <Match />, "s5-mmm");
}
function Match() {
  useVersion();
  const { t } = useTx();
  const d = cur();
  useEffect(() => { if (MM) MM.first = false; });
  if (!d || !MM) return null;
  const cl = clipsFor(d.host!).filter((c) => clipUsable(c) && !c.general);
  const n = MM.rows.filter((r) => r.on && r.cid).length;
  const pick = (r: MmRow, v: string) => {
    if (v) MM!.rows.forEach((o) => { if (o !== r && !o.had && o.cid === v) { o.cid = ""; o.on = false; o.sc = 0; } });
    r.cid = v; r.on = !!v; const c = cl.find((x) => x.id === v); r.sc = c ? Math.max(score(prodOf(r.pid)!, c), 30) : 0; redrawOverlay();
  };
  const ok = () => {
    const l = clipsFor(d.host!); let k = 0;
    MM!.rows.filter((r) => r.on && r.cid && !r.had).forEach((r) => { addClipLink(l.find((c) => c.id === r.cid)!, "p:" + r.pid); k++; if (MM!.say) { setText(d.scripts[r.pid]!, clipSay(r.pid)); d.scripts[r.pid]!.ready = false; } });
    save(d); closeOverlay(); render(); if (mmBack) mmBack(); toast(m("scripts.mm.linkedN", { n: k }));
  };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 18 }}>{t("scripts.mm.title")}</h2><p className="small muted" style={{ marginTop: 4 }}>{t("scripts.mm.sub")}</p></div><CloseX onClick={() => { closeOverlay(); mmBack?.(); }} label={t("common.close")} /></div>
      <div className="modal-b s5-mmb"><div className="s5-mmh"><span /><span>{t("scripts.colProduct")}</span><span>{t("scripts.mm.suggested")}</span><span>{t("scripts.mm.match")}</span></div>
        <div className={`s5-mml ${MM.first ? "stag" : ""}`}>{MM.rows.map((r, i) => { const p = prodOf(r.pid)!; return (
          <div key={r.pid} className={`s5-mmr ${r.had ? "had" : ""}`} style={{ ["--k" as string]: i }}>
            <span className={`s5-cb ${r.on ? "on" : ""} ${r.had ? "dis" : ""}`} onClick={() => { if (r.had) return; r.on = !r.on; redrawOverlay(); }}><Icon n="check" /></span>
            <span className="row" style={{ gap: 8, minWidth: 0 }}><PImg p={p} cls="s5-pi sm" /><b className="ellipsis" data-no-i18n="1">{p.name}</b></span>
            {r.had ? <span className="s5-had ellipsis" data-no-i18n="1"><Icon n="video" />{clipOfP(d, r.pid)?.name || ""}</span> : (
              <Select className="sm" value={r.cid} onChange={(v) => pick(r, v)} options={[{ v: "", l: t("scripts.mm.noMatch") }, ...cl.filter((c) => !c.pid || c.pid === r.pid).map((c) => ({ v: c.id, l: c.name }))]} />
            )}
            <span className="s5-sc2"><i style={{ ["--v" as string]: (r.cid ? r.sc : 0) + "%" }} /><b className="num">{r.had ? <Icon n="check" /> : r.cid ? r.sc + "%" : "—"}</b></span>
          </div>
        ); })}</div></div>
      <div className="modal-f"><label className="row small s5-say" style={{ gap: 8, marginRight: "auto" }}><Sw on={MM.say} label={t("scripts.mm.say")} onClick={() => { MM!.say = !MM!.say; redrawOverlay(); }} />{t("scripts.mm.say")}</label>
        <button className="btn" onClick={() => { closeOverlay(); mmBack?.(); }}>{t("common.cancel")}</button><button className="btn primary" disabled={!n} onClick={ok}>{t("scripts.mm.linkN", { n })}</button></div>
    </>
  );
}

/* ================= AI 帮写 ================= */
/** 按商品知识写（会议议题 2）：卖点取知识里的前两条，用法取知识里的护理 / 用法问答；资料太少写出来就会很空 */
function aiDraft(pid: string, sty: string, str: string) {
  const d = cur();
  const p = prodOf(pid)!, seed = SCRIPTS[pid as keyof typeof SCRIPTS], k = kParts(pid);
  const b = {
    open: seed?.open || `Meet the ${p.name.toLowerCase()}.`,
    points: k.points.slice(0, 2).join(" ") || `${p.variant || "A simple everyday piece"}, made to last.`,
    use: k.qa.find((x) => /care|use|clean|wash|store/i.test(x.q))?.a || (k.points.length && seed?.use) || "Easy to care for and easy to love.",
  };
  // 开场怎么称呼观众、用什么语气，跟这场的「说话风格」走（话术页右上角）
  const [a, z] = talkLine(d ? talkOf(d) : { call: "everyone", tone: "warm" }, sty);
  const body = str === "problem" ? `Tired of things that don’t last? ${b.points} ⟦p:0.8⟧ ${b.use}` : str === "story" ? `This one started on my own kitchen shelf. ⟦p:0.6⟧ ${b.points} ${b.use}` : `${b.open} ⟦p:0.8⟧ ${b.points} ⟦p:0.5⟧ ${b.use}`;
  return (a + body + z).replace(/best ever/gi, "a favourite").replace(/guaranteed/gi, "designed");
}
const AI = { pid: "", sty: "warm", str: "hook", st: 0, out: "" };
export function openAi(pid?: string) { const d = cur(); Object.assign(AI, { pid: pid || UI.sel || "", sty: d ? talkOf(d).tone : "warm", str: "hook", st: 0 }); openModal(() => <AiOne />, "s5-aim"); }
function aiGen() { AI.st = 1; redrawOverlay(); setTimeout(() => { AI.out = aiDraft(AI.pid, AI.sty, AI.str); AI.st = 2; redrawOverlay(); }, reduceM() ? 30 : 900); }
function AiOne() {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  const s = d.scripts[AI.pid];
  const seg = (k: "sty" | "str", opts: Array<[string, string]>) => (
    <div className="seg sm full">{opts.map(([v, n]) => <button key={v} aria-pressed={AI[k] === v} onClick={() => { AI[k] = v; if (AI.st === 2) AI.st = 0; redrawOverlay(); }} data-no-i18n={v === CUSTOM ? "1" : undefined}>{n}</button>)}</div>
  );
  // 语气默认是这场的说话风格，这里改只影响这一次
  const tk = talkOf(d), tones: Array<[string, string]> = [...TONES.map((x) => [x, t("kb.tone." + x)] as [string, string]), ...(tk.tone === CUSTOM && tk.toneX?.trim() ? [[CUSTOM, tk.toneX.trim()] as [string, string]] : [])];
  const thin = !kFull(AI.pid);
  const use = () => { const sc = d.scripts[AI.pid]!; setText(sc, AI.out); delete (sc as { changed?: string }).changed; delete (sc as { kNew?: boolean }).kNew; sc.ready = !probs(d, AI.pid).length; ED.gen++; save(d); closeOverlay(); render(); toast(m("scripts.updated")); };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 18 }}>{t("scripts.writeAi")}</h2><p className="small muted" data-no-i18n="1" style={{ marginTop: 4 }}>{prodOf(AI.pid)?.name}</p></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b">
        {/* 资料太少时提醒一句：AI 是照着商品知识写的（会议议题 2.3） */}
        {thin ? <div className="notice warn s5-kthin"><Icon n="book" /><div className="grow">{t("scripts.kb.thinAi")}</div><button className="btn sm" onClick={() => { fillKnow([AI.pid]); if (AI.st === 2) AI.st = 0; redrawOverlay(); }}><Icon n="sparkle" />{t("scripts.kb.fill")}</button></div> : null}
        <div className="s5-aio"><div className="field"><label>{t("scripts.ai.style")}</label>{seg("sty", tones)}</div><div className="field"><label>{t("scripts.ai.structure")}</label>{seg("str", [["hook", t("scripts.ai.hook")], ["problem", t("scripts.ai.problem")], ["story", t("scripts.ai.story")]])}</div></div>
        {AI.st === 1 ? <div className="s5-gen"><span className="s5-spin" />{t("scripts.ai.writing")}</div> : AI.st === 2 ? (
          <div className="s5-cmp"><div><span className="s5-ch">{t("scripts.ai.current")}</span><p data-no-i18n="1">{plain(textOf(s)) || "—"}</p></div><div className="new"><span className="s5-ch"><Icon n="sparkle" />{t("scripts.ai.newDraft")}</span><p data-no-i18n="1">{plain(AI.out)}</p></div></div>
        ) : null}
      </div>
      <div className="modal-f">{AI.st === 2 ? (
        <><button className="btn" onClick={() => closeOverlay()}>{t("scripts.ai.keep")}</button><button className="btn ghost" onClick={aiGen}><Icon n="refresh" />{t("scripts.ai.generate")}</button><button className="btn primary" onClick={use}>{t("scripts.ai.use")}</button></>
      ) : <button className="btn primary" disabled={AI.st === 1} onClick={aiGen}><Icon n="sparkle" />{t("scripts.ai.generate")}</button>}</div>
    </>
  );
}

/* ---------- 批量 AI：逐个生成，失败可单独重试 ---------- */
type BaRow = { pid: string; st: "wait" | "run" | "ok" | "fail" | "skip"; retry?: boolean };
const BA = { mode: "skip", go: false, rows: [] as BaRow[] };
export function openBatchAi(mode: "skip" | "all" = "skip") { Object.assign(BA, { mode, go: false, rows: [] }); openModal(() => <Batch />, "s5-bam"); }
function baRun() {
  const d = cur()!, r = BA.rows.find((x) => x.st === "wait"); if (!r) return;
  r.st = "run"; redrawOverlay();
  setTimeout(() => {
    const p = prodOf(r.pid)!;
    if (isLocal(p) && !p.points && !r.retry) r.st = "fail";
    else { r.st = "ok"; const s = d.scripts[r.pid]!; setText(s, aiDraft(r.pid, talkOf(d).tone, "hook")); s.ready = false; delete (s as { changed?: string }).changed; delete (s as { kNew?: boolean }).kNew; ED.gen++; }
    // r2：弹窗还开着只重画弹窗并接着跑下一条；弹窗关了才整页重绘
    save(d); if (ovCls() === "s5-bam") { redrawOverlay(); baRun(); } else render();
  }, reduceM() ? 30 : 380);
}
function Batch() {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  const done = !!BA.rows.length && BA.rows.every((r) => r.st !== "wait" && r.st !== "run");
  const wrote = BA.rows.filter((r) => r.st === "ok").length;
  const go = () => { BA.go = true; BA.rows = d.products.map((pid) => ({ pid, st: BA.mode === "skip" && plain(textOf(d.scripts[pid])) ? "skip" : "wait" })); baRun(); };
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("scripts.ba.title")}</h2><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b">{BA.go ? (
        <div className="s5-bal">{BA.rows.map((r) => { const p = prodOf(r.pid)!; return (
          <div key={r.pid} className={`s5-bar-r ${r.st}`}><PImg p={p} cls="s5-pi sm" /><b className="grow ellipsis" data-no-i18n="1">{p.name}</b>
            {r.st === "run" ? <span className="s5-spin" /> : r.st === "ok" ? <span className="s5-okc"><Icon n="check" /></span> : r.st === "fail" ? <><span className="s5-fail">{t("scripts.ba.noDetails")}</span><button className="btn xs" onClick={() => { r.st = "wait"; r.retry = true; baRun(); }}><Icon n="refresh" />{t("scripts.ba.retry")}</button></> : r.st === "skip" ? <span className="small muted">—</span> : <span className="s5-wait" />}</div>
        ); })}</div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <p className="s5-ba-st"><Icon n="chat" /><span>{t("scripts.talk.title")}</span><b data-no-i18n="1">{(() => { const k = talkOf(d); return `${callWord(k)} · ${k.tone === CUSTOM ? (k.toneX || "").trim() : t("kb.tone." + k.tone)}`; })()}</b></p>
          <button className="option" role="radio" aria-checked={BA.mode === "skip"} onClick={() => { BA.mode = "skip"; redrawOverlay(); }}><span className="radio" /><b>{t("scripts.ba.skip")}</b></button>
          <button className="option" role="radio" aria-checked={BA.mode === "all"} onClick={() => { BA.mode = "all"; redrawOverlay(); }}><span className="radio" /><b>{t("scripts.ba.all")}</b></button>
        </div>
      )}</div>
      <div className="modal-f">{BA.go ? (
        <><span className="small muted" style={{ marginRight: "auto" }}>{done ? t("scripts.ba.done", { n: wrote }) : ""}</span><button className="btn primary" disabled={!done} onClick={() => { closeOverlay(); render(); }}>{t("scripts.ba.doneBtn")}</button></>
      ) : <><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={go}><Icon n="sparkle" />{t("scripts.ba.start")}</button></>}</div>
    </>
  );
}

/* ================= 敏感词抽屉 ================= */
/* ================= 查找替换（老版本「全局查找替换」）：话术和问答回答一起找，按位置勾选后替换；停顿、发音、特写标记不动 ================= */
const TOK = /(⟦[^⟧]*⟧)/;
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 只在标记以外的正文里替换，返回新文本和替换次数 */
function replIn(text: string, f: string, r: string) {
  let n = 0;
  const out = text.split(TOK).map((seg) => (TOK.test(seg) ? seg : seg.replace(new RegExp(esc(f), "gi"), () => { n++; return r; }))).join("");
  return { out, n };
}
type Hit = { k: string; kind: "s" | "q"; title: string; text: string; n: number; a: string; b: string; c: string };
function findHits(d: Draft, f: string): Hit[] {
  if (!f.trim()) return [];
  const re = new RegExp(esc(f), "i"), hits: Hit[] = [];
  const snip = (k: string, kind: Hit["kind"], title: string, text: string) => {
    const n = replIn(text, f, f).n; if (!n) return;
    const p = plain(text), i = p.search(re);
    hits.push({ k, kind, title, text, n, a: (i > 32 ? "…" : "") + p.slice(Math.max(0, i - 32), i), b: p.slice(i, i + f.length), c: p.slice(i + f.length, i + f.length + 48) + (p.length > i + f.length + 48 ? "…" : "") });
  };
  if (!d.sample) d.products.forEach((pid) => { const s = d.scripts[pid]; if (s) snip("s:" + pid, "s", prodOf(pid)?.name || "", textOf(s)); });
  if (d.products.length) qaOf(d).forEach((q) => snip("q:" + q.id, "q", q.q, q.a));
  return hits;
}
function FindView() {
  useVersion();
  const { t } = useTx();
  const [f, setF] = useState(""), [r, setR] = useState(""), [off, setOff] = useState<string[]>([]);
  const d = cur(); if (!d) return null;
  const hits = findHits(d, f), on = hits.filter((h) => !off.includes(h.k)), total = on.reduce((a, h) => a + h.n, 0);
  const allOn = hits.length > 0 && on.length === hits.length;
  const run = () => {
    if (!total) return;
    const live = isLive(d);
    if (live && on.some((h) => h.kind === "s")) { toast(m("launch.lock.pr")); return; }
    on.forEach((h) => {
      if (h.kind === "s") { const s = d.scripts[h.k.slice(2)]!; setText(s, replIn(textOf(s), f, r).out); }
      else { const q = qaOf(d).find((x) => x.id === h.k.slice(2)); if (q) q.a = replIn(q.a, f, r).out; }
    });
    ED.gen++; save(d); closeOverlay(); render();
    toast(m("scripts.fr.done", { n: total }));
  };
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 19 }}>{t("scripts.fr.title")}</h2><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b fr-b">
        <div className="fr-in">
          <div className="search"><Icon n="search" /><input className="input" autoFocus placeholder={t("scripts.fr.find")} value={f} data-no-i18n="1" onChange={(e) => { setF(e.target.value); setOff([]); }} /></div>
          <Icon n="chev" cls="fr-ar" />
          <input className="input" placeholder={t("scripts.fr.with")} value={r} data-no-i18n="1" onChange={(e) => setR(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") run(); }} />
        </div>
        {hits.length ? (
          <>
            <div className="fr-h"><span className={`s5-cb ${allOn ? "on" : ""}`} role="checkbox" aria-checked={allOn} tabIndex={0} onClick={() => setOff(allOn ? hits.map((h) => h.k) : [])}><Icon n="check" /></span><span>{t("scripts.pk.selectAll")}</span><span className="grow" /><b>{t("scripts.fr.found", { n: hits.reduce((a, h) => a + h.n, 0), g: hits.length })}</b></div>
            <div className="fr-l">{hits.map((h) => { const sel = !off.includes(h.k); return (
              <div key={h.k} className={`fr-r ${sel ? "" : "off"}`} onClick={() => setOff(sel ? [...off, h.k] : off.filter((x) => x !== h.k))}>
                <span className={`s5-cb ${sel ? "on" : ""}`}><Icon n="check" /></span>
                <span className="fr-ic"><Icon n={h.kind === "s" ? "bag" : "chat"} /></span>
                <div className="grow"><div className="row" style={{ gap: 8 }}><b className="ellipsis" data-no-i18n="1">{h.title}</b><span className="fr-tag">{t(h.kind === "s" ? "scripts.colScript" : "scripts.ia.reply")}</span></div>
                  <p className="small" data-no-i18n="1">{h.a}{r ? <Fragment><s>{h.b}</s><mark>{r}</mark></Fragment> : <mark>{h.b}</mark>}{h.c}</p></div>
                <i className="num fr-n">{`×${h.n}`}</i>
              </div>
            ); })}</div>
          </>
        ) : <p className="small muted fr-e">{t(f.trim() ? "scripts.fr.none" : "scripts.fr.hint")}</p>}
      </div>
      <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" disabled={!total} onClick={run}>{t("scripts.fr.go", { n: total })}</button></div>
    </>
  );
}
export function openFind() { if (ED.dirty) { ED.dirty = false; commitEd(); } openModal(() => <FindView />, "fr-modal"); }
export function openComp() { openDrawer(() => <Comp />); }
const isDrawer = () => currentOverlay()?.type === "drawer";
/** 处理完敏感词就算看过这条：它原本只因为敏感词没进「全部沿用确认」，替换或加白名单后不再要求再确认一次 */
function settle(d: Draft, pid: string) { const s = d.scripts[pid]; if (s && s.ready === false && !probs(d, pid).length) s.ready = true; }
export function doFix(pid: string, w: string) {
  const d = cur()!; fixWord(d, pid, w); settle(d, pid); ED.gen++; save(d); render(); toast(m("scripts.wordReplaced"));
  // 走查：敏感词抽屉里最后一个处理完，停一下自己收起，不用再点一次关闭
  const left = d.products.some((p) => { const s = d.scripts[p]; return !!s && s.enabled && flagged(scriptText(s)).length > 0; });
  if (isDrawer() && !left) { const ov = currentOverlay(); setTimeout(() => { if (currentOverlay() === ov) closeOverlay(); }, 900); }
}
export function doAllow(w: string) {
  const d = cur();
  const hit = d ? d.products.filter((p) => { const s = d.scripts[p]; return !!s && flagged(scriptText(s)).includes(w); }) : [];
  S.allow = [...new Set([...(S.allow || []), w])];
  if (d) hit.forEach((p) => settle(d, p));
  ED.gen++; save(); render(); toast(m("scripts.wordAllowed"));
}
function Comp() {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  const hits: Array<{ pid: string; w: string; a: string; b: string; c: string }> = [];
  d.products.forEach((pid) => { const s = d.scripts[pid]; if (!s || !s.enabled) return; flagged(scriptText(s)).forEach((w) => { const tt = plain(textOf(s)), i = tt.toLowerCase().indexOf(w); hits.push({ pid, w, a: "…" + tt.slice(Math.max(0, i - 36), i), b: tt.substr(i, w.length), c: tt.slice(i + w.length, i + w.length + 36) + "…" }); }); });
  const allow = S.allow || [];
  return (
    <>
      <div className="drawer-h between"><div><h2 style={{ fontSize: 19 }}>{t("scripts.comp.title")}</h2></div><div className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => openFind()}><Icon n="search" />{t("scripts.fr.title")}</button><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div></div>
      <div className="drawer-b s5-comp">
        {hits.length ? hits.map((h, i) => (
          <div key={i} className="s5-hit"><div className="row" style={{ gap: 8 }}><PImg p={prodOf(h.pid)} cls="s5-pi sm" /><b data-no-i18n="1">{prodOf(h.pid)!.name}</b></div>
            <p className="small" data-no-i18n="1">{h.a}<mark>{h.b}</mark>{h.c}</p>
            <div className="row" style={{ gap: 6 }}><button className="btn sm" onClick={() => doFix(h.pid, h.w)}>{t("scripts.comp.replaceWith", { w: FIX[h.w] || "" })}</button><button className="btn sm ghost" onClick={() => doAllow(h.w)}>{t("scripts.comp.allow")}</button></div></div>
        )) : <div className="s5-empty"><Icon n="check" /><span>{t("scripts.comp.none")}</span></div>}
        {allow.length ? (
          <div className="s5-al"><b className="small">{t("scripts.comp.allowed")}</b><div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 8 }}>{allow.map((w) => <span key={w} className="s5-aw" data-no-i18n="1">{w}<button onClick={() => { S.allow = (S.allow || []).filter((x) => x !== w); ED.gen++; save(); render(); }} aria-label={t("scripts.remove")}><Icon n="close" /></button></span>)}</div></div>
        ) : null}
      </div>
    </>
  );
}
/** 点文中标出的词：先说一句为什么标它，再给替换 / 加白名单 */
export function flagMenu(w: string, pid: string, el: Element) {
  openMenu(el, [], { start: true, cls: "s5-flm", body: () => <FlagPop w={w} pid={pid} /> });
}
function FlagPop({ w, pid }: { w: string; pid: string }) {
  const { t } = useTx();
  return (
    <>
      <div className="s5-flh"><b data-no-i18n="1">{`“${w}”`}</b><span>{t(w === "cure" ? "scripts.comp.whyMed" : "scripts.comp.whyAbs")}</span></div>
      <button className="s5-flr" onClick={() => { closeMenu(); doFix(pid, w); }}><Icon n="edit" />{t("scripts.comp.replaceWith", { w: FIX[w] || "" })}</button>
      <button onClick={() => { closeMenu(); doAllow(w); }}><Icon n="check" />{t("scripts.comp.allow")}</button>
    </>
  );
}
function MenuTx({ k, v }: { k: string; v?: Record<string, string> }) { const { t } = useTx(); return <>{t(k, v)}</>; }

/* ================= 讲解策略抽屉 ================= */
/** 插播只有一份（画室 BREAKS）：说什么、怎么出画面在画室里改，什么时候插在这里和画室里都能设（同一份数据）。
    brk：每条插播开没开、每几个商品插一次；老数据的 deal / brand 并进来 */
export type BrkSet = { on: boolean; n: number };
export type Strat = { order: string; loops: string; brk: Record<string, BrkSet>; deal?: boolean; dealN?: number; brand?: boolean; brandN?: number };
const BRK0: Record<string, BrkSet> = { flash: { on: true, n: 3 }, brand: { on: false, n: 5 }, follow: { on: false, n: 4 }, restock: { on: false, n: 6 } };
export const stratOf = (d: Draft) => {
  const g = (d.strategy = Object.assign({ order: "order", loops: "2" }, d.strategy as Strat)) as Strat;
  if (!g.brk) {
    g.brk = { flash: { on: g.deal ?? BRK0.flash!.on, n: g.dealN ?? BRK0.flash!.n }, brand: { on: g.brand ?? BRK0.brand!.on, n: g.brandN ?? BRK0.brand!.n } };
    delete g.deal; delete g.dealN; delete g.brand; delete g.brandN;
  }
  BREAKS.forEach((b) => { g.brk[b.id] ||= { ...(BRK0[b.id] || { on: false, n: 4 }) }; });
  return g;
};
/** 第 i 个商品讲完后插哪些插播（每 n 个商品一次，最后一个之后不插） */
export const brkAfter = (d: Draft, i: number, len: number) => {
  if (i >= len - 1) return [];
  const g = stratOf(d);
  return BREAKS.filter((b) => g.brk[b.id]?.on && (i + 1) % g.brk[b.id]!.n === 0).map((b) => b.id);
};
export function openStrat() { openDrawer(() => <StratD />); }
function StratD() {
  useVersion();
  const { t, label } = useTx();
  const d = cur(); if (!d) return null;
  const g = stratOf(d), w = g.order !== "order";
  const set = (k: keyof Strat, v: unknown) => { (g as Record<string, unknown>)[k] = v; save(d); redrawOverlay(); };
  const seg = (k: "order" | "loops", opts: Array<[string, string]>) => <div className="seg sm full">{opts.map(([v, n]) => <button key={v} aria-pressed={String(g[k]) === v} onClick={() => set(k, v)}>{n}</button>)}</div>;
  // 每条插播：开关、每几个商品；右边小按钮去画室改台词和画面
  const brk = (id: string, l: string) => {
    const b = g.brk[id]!;
    return (
      <div key={id} className="s5-brk"><Sw on={b.on} label={l} onClick={() => { b.on = !b.on; save(d); redrawOverlay(); }} /><b className="grow">{l}</b>
        {b.on ? <Select className="sm" value={b.n} onChange={(v) => { b.n = Number(v); save(d); repaint(); }} options={[2, 3, 4, 5, 6].map((v) => ({ v: String(v), l: t("scripts.st.every", { n: v }) }))} /> : null}
        <button className="btn xs icon ghost" title={t("scripts.st.editVis")} aria-label={t("scripts.st.editVis")} onClick={() => { closeOverlay(); runAct("s4Open:break:" + id); }}><Icon n="layers" /></button></div>
    );
  };
  return (
    <>
      <div className="drawer-h between"><h2 style={{ fontSize: 19 }}>{t("scripts.st.title")}</h2><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="drawer-b stack" style={{ gap: 18 }}>
        <div className="field"><label>{t("scripts.st.order")}</label>{seg("order", [["order", t("scripts.st.inOrder")], ["weighted", t("scripts.st.weighted")], ["random", t("scripts.st.random")]])}</div>
        <div className="field"><label>{t("scripts.st.rounds")}</label>{seg("loops", [["1", "1"], ["2", "2"], ["3", "3"], ["end", t("scripts.st.noLimit")]])}</div>
        <div className="field"><label className="between"><span>{t("scripts.st.rotation")}</span>{w ? <span className="small muted">{t("scripts.st.weight")}</span> : null}</label>
          <div className="s5-strl">{d.products.map((pid) => { const p = prodOf(pid)!, s = d.scripts[pid] || ({} as Script); const wt = s.weight || 60; return (
            <div key={pid} className={`s5-str ${s.enabled ? "" : "off"}`}><PImg p={p} cls="s5-pi sm" /><b className="grow ellipsis" data-no-i18n="1">{p.name}</b>
              {w ? <><input type="range" min={10} max={100} step={5} value={wt} style={{ ["--p" as string]: ((wt - 10) / 90) * 100 + "%" }} onChange={(e) => { s.weight = Number(e.target.value); repaint(); }} onMouseUp={() => save(d)} /><b className="num s5-wv">{wt}</b></> : null}
              <Sw on={!!s.enabled} label={t("scripts.st.inRotation")} onClick={() => { s.enabled = !s.enabled; save(d); render(); }} /></div>
          ); })}</div></div>
        <div className="field"><label className="between"><span>{t("scripts.st.breakIns")}</span><span className="small muted">{t("scripts.st.brkHint")}</span></label>{BREAKS.map((b) => brk(b.id, label(b.name)))}</div>
      </div>
    </>
  );
}

/* 话术时间轴见 ./timeline */
export { openTimeline } from "./timeline";

/* ================= 编辑器里的标记：停顿 / 发音 / 近景 ================= */
const tkAt = (i: number) => document.querySelector<HTMLElement>(`[data-s5ed] [data-i="${i}"]`);
const PEND = { i: -1, w: "", r: null as Range | null };
export function pauseEd(i: number) {
  const el = tkAt(i); if (!el) return;
  PEND.i = i;
  const v = el.dataset.tk!.slice(3, -1);
  openModal(() => <PauseM v={v} />, "sm s5-pzm");
}
function PauseM({ v }: { v: string }) {
  const { t } = useTx();
  useEffect(() => { const f = () => { const n = document.querySelector<HTMLInputElement>("[data-s5pz]"); if (n) { n.focus(); n.select(); } }; f(); const x = setTimeout(f, 30); return () => clearTimeout(x); }, []);
  const saveIt = () => { let n = Number((document.querySelector<HTMLInputElement>("[data-s5pz]") || { value: "" }).value); n = Math.min(99.99, Math.max(0.01, isNaN(n) ? 1 : n)); const el = tkAt(PEND.i); if (el) el.dataset.tk = `⟦p:${+n.toFixed(2)}⟧`; commitEd(); closeOverlay(); render(); };
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 17 }}>{t("scripts.pz.title")}</h2></div>
      <div className="modal-b"><div className="row s5-pz"><input className="input num" type="number" min="0.01" max="99.99" step="0.1" defaultValue={v} data-s5pz="1" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveIt(); } }} /><span className="small muted">{t("scripts.pz.range")}</span></div>
        <div className="row s5-pzq">{["0.3", "0.5", "1.0", "1.5", "2.0"].map((x) => <button key={x} className="btn sm" onClick={() => { const n = document.querySelector<HTMLInputElement>("[data-s5pz]"); if (n) n.value = x; }}>{`${x}s`}</button>)}</div></div>
      <div className="modal-f"><button className="btn ghost danger" style={{ marginRight: "auto" }} onClick={() => { tkAt(PEND.i)?.remove(); commitEd(); closeOverlay(); render(); }}>{t("scripts.remove")}</button><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={saveIt}>{t("scripts.save")}</button></div>
    </>
  );
}
export function sayNew() {
  const ed = edEl(), r = ED.range;
  const w = r && ed && ed.contains(r.startContainer) ? r.toString().trim() : "";
  if (!w || w.length > 40) { toast(m("scripts.say.selectFirst")); return; }
  PEND.r = r!.cloneRange(); PEND.w = w; PEND.i = -1;
  openModal(() => <SayM w={w} r="" edit={false} />, "sm");
}
export function sayEd(i: number) {
  const el = tkAt(i); if (!el) return;
  const [w, r] = el.dataset.tk!.slice(3, -1).split("|");
  PEND.i = i; PEND.w = w || ""; PEND.r = null;
  openModal(() => <SayM w={w || ""} r={r || ""} edit />, "sm");
}
function SayM({ w, r, edit }: { w: string; r: string; edit: boolean }) {
  const { t } = useTx();
  useEffect(() => { const f = () => document.querySelector<HTMLInputElement>("[data-s5say]")?.focus(); f(); const x = setTimeout(f, 30); return () => clearTimeout(x); }, []);
  const saveIt = () => {
    const v = (document.querySelector<HTMLInputElement>("[data-s5say]") || { value: "" }).value || "";
    if (PEND.i >= 0) { const el = tkAt(PEND.i); if (el) el.dataset.tk = `⟦s:${PEND.w}|${v}⟧`; }
    else if (PEND.r && v.trim()) { PEND.r.deleteContents(); const s = document.createElement("span"); s.dataset.tk = `⟦s:${PEND.w}|${v.trim()}⟧`; s.textContent = PEND.w; PEND.r.insertNode(s); }
    commitEd(); closeOverlay(); render();
  };
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 17 }}>{t("scripts.say.title", { w })}</h2></div>
      <div className="modal-b"><div className="field"><label>{t("scripts.say.reading")}</label><input className="input" defaultValue={r} placeholder={t("scripts.say.ph")} data-s5say="1" data-no-i18n="1" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveIt(); } }} /></div></div>
      <div className="modal-f">{edit ? <button className="btn ghost danger" style={{ marginRight: "auto" }} onClick={() => { tkAt(PEND.i)?.replaceWith(document.createTextNode(PEND.w)); commitEd(); closeOverlay(); render(); }}>{t("scripts.remove")}</button> : null}
        <button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={saveIt}>{t("scripts.save")}</button></div>
    </>
  );
}
export function tokenMenu(i: number, el: Element) {
  openMenu(el, [{ label: <MenuTx k="scripts.remove" />, danger: true, on: () => { tkAt(i)?.remove(); commitEd(); render(); } }]);
}


export { unconfirmed };
