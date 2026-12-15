"use client";

/* Products（原型 pages.js pageProducts + Step 8 勾选后带着商品进创建）
   1.5 补全：搜索筛选、粘贴链接 / 手动添加、店铺同步、知识完整度和用到几场，点一行看详情 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/icon";
import { Pager, paged } from "../../components/pager";
import { registerAction, runAct } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { money, prodOf } from "../../lib/model";
import { closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { render, useApp } from "../../lib/store";
import { openCreate } from "../create";
import { CHANGED } from "../sections/core";
import { openConnect } from "../shell/overlays";
import { Shell } from "../shell/shell";
import { DropPick, ProdImg } from "./common";
import { addLinked, addManual, downloadTemplate, hasUpd, importSheet, kb, kLen, KMIN, libProds, LINK_PROD, priceOf, SHEET, usedIn } from "./kb-data";
import { Ring, shake, Skel, stag } from "./kb-ui";
import { openProd, srcKey } from "./prod-drawer";
import { ProdVidCell } from "./videos";

const P8 = { sel: new Set<string>(), vis: [] as string[], q: "", f: "all" as "all" | "todo" | "local", link: 0 as 0 | 1 | 2 | 3, sync: false, sweep: 0, fresh: "" };
registerAction("s8Sel", (id) => { if (P8.sel.has(id)) P8.sel.delete(id); else P8.sel.add(id); render(); });
// 表头勾选框只管当前这一页
registerAction("s8All", () => { const v = P8.vis; if (v.every((id) => P8.sel.has(id))) v.forEach((id) => P8.sel.delete(id)); else v.forEach((id) => P8.sel.add(id)); render(); });
registerAction("s8Clear", () => { P8.sel.clear(); render(); });
registerAction("s8New", () => { const l = [...P8.sel]; if (!l.length) return; P8.sel.clear(); openCreate({ products: l }); });

/** 底部选择条：原型插在 .shell 末尾（.main 之后），这里用 portal 放回同一位置 */
function SelBar() {
  const { t } = useTx();
  const [host, setHost] = useState<Element | null>(null);
  // 外壳的 DOM 要等这一轮提交后才有，挂载后再取
  useEffect(() => { queueMicrotask(() => setHost(document.querySelector(".shell.nv1"))); }, []);
  const n = P8.sel.size;
  if (!host) return null;
  return createPortal(
    <div className={`s8-bar ${n ? "in" : ""}`}>
      <span className="s8-bp">{[...P8.sel].slice(0, 4).map((id) => <ProdImg key={id} p={prodOf(id)!} />)}</span>
      <b>{t("library.products.selected", { n })}</b>
      <button className="btn sm ghost" onClick={() => runAct("s8Clear")}>{t("library.products.clear")}</button>
      <button className="btn primary" onClick={() => runAct("s8New")}><Icon n="video" />{t("library.products.useInNew")}</button>
    </div>,
    host,
  );
}

function sync() {
  if (P8.sync) return;
  P8.sync = true; render();
  setTimeout(() => { P8.sync = false; P8.sweep++; kb().synced = Date.now(); render(); toast(m("kb.p.synced", { n: libProds().filter((p) => !p.local).length, c: Object.keys(CHANGED).length })); }, 1400);
}
function addMenu(el: Element, t: (k: string) => string) {
  openMenu(el, [
    { label: <><Icon n="link" />{t("kb.p.byLink")}</>, on: () => { P8.link = 1; render(); setTimeout(() => document.querySelector<HTMLInputElement>(".kn-lb input")?.focus(), 60); } },
    { label: <><Icon n="edit" />{t("kb.p.manual")}</>, on: () => openModal(() => <ManualModal />, "sm") },
    { label: <><Icon n="upload" />{t("library.products.importFile")}</>, on: () => runAct("importProducts") },
  ]);
}

/** 粘贴链接：识别 → 骨架 1.3s → 识别结果 → 加入商品库并打开详情 */
function LinkBar() {
  const { t } = useTx();
  const [v, setV] = useState("");
  const read = () => {
    if (!v.trim()) { shake(document.querySelector(".kn-lb input")); return; }
    P8.link = 2; render();
    setTimeout(() => { if (P8.link === 2) { P8.link = 3; render(); } }, 1300);
  };
  const add = () => { const p = addLinked(); P8.link = 0; P8.fresh = p.id; P8.q = ""; P8.f = "all"; render(); setTimeout(() => openProd(p.id), 260); };
  return (
    <div className="kn-lb">
      <div className="kn-lb-in">
        <Icon n="link" />
        <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") read(); if (e.key === "Escape") { P8.link = 0; render(); } }} placeholder={t("kb.p.linkPh")} disabled={P8.link > 1} data-no-i18n="1" />
        <button className="btn sm primary" onClick={read} disabled={P8.link > 1}>{t("kb.p.read")}</button>
        <button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => { P8.link = 0; render(); }}><Icon n="close" /></button>
      </div>
      {P8.link === 2 ? <div className="kn-lb-r"><span className="kn-lb-img sk" /><Skel lines={2} /></div> : null}
      {P8.link === 3 ? (
        <div className="kn-lb-r found">
          <span className="kn-lb-img"><Icon n={LINK_PROD.icon} /></span>
          <div className="grow"><b data-no-i18n="1">{LINK_PROD.name}</b><span className="small muted" data-no-i18n="1">{LINK_PROD.variant} · {money(LINK_PROD.price)}</span></div>
          <span className="kn-ok"><Icon n="check" />{t("kb.p.found")}</span>
          <button className="btn primary" onClick={add}><Icon n="plus" />{t("kb.p.addLib")}</button>
        </div>
      ) : null}
    </div>
  );
}

function ManualModal() {
  const { t } = useTx();
  const [o, setO] = useState({ name: "", price: "", stock: "", variant: "", sku: "" });
  const go = () => {
    if (!o.name.trim()) { shake(document.querySelector("[data-kbf=name]")); return; }
    const p = addManual({ name: o.name.trim(), price: Number(o.price) || 0, stock: Number(o.stock) || 0, variant: o.variant.trim(), sku: o.sku.trim() });
    closeOverlay(); P8.fresh = p.id; P8.q = ""; P8.f = "all"; render(); setTimeout(() => openProd(p.id), 260);
  };
  const f = (k: keyof typeof o, l: string, ph = "") => (
    <div className={`field ${k === "price" ? "kn-cur" : ""}`}><label>{t(l)}</label><input className="input" data-kbf={k} data-no-i18n="1" value={o[k]} placeholder={ph} inputMode={k === "price" ? "decimal" : k === "stock" ? "numeric" : undefined} onChange={(e) => setO({ ...o, [k]: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") go(); }} /></div>
  );
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 20 }}>{t("kb.p.manual")}</h2><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b kn-mm">{f("name", "kb.p.fName")}{f("variant", "kb.p.fVariant")}<div className="kn-mm2 three">{f("price", "kb.info.price", "0.00")}{f("stock", "kb.info.stock", "0")}{f("sku", "kb.info.sku")}</div></div>
      <div className="modal-f"><span /><button className="btn primary" onClick={go}>{t("kb.p.add")}</button></div>
    </>
  );
}

export function ProductsPage() {
  const st = useApp();
  const { t } = useTx();
  kb();
  const shopConn = st.conn.Shopee || st.conn.TikTok;
  const lib = libProds(), n = P8.sel.size;
  const todo = lib.filter((p) => kLen(p.id) < KMIN), local = lib.filter((p) => p.local);
  const k = P8.q.trim().toLowerCase();
  const list = (P8.f === "todo" ? todo : P8.f === "local" ? local : lib).filter((p) => !k || `${p.name} ${p.sku} ${p.variant}`.toLowerCase().includes(k));
  const pg = paged("prods", list, `${P8.f}|${k}`);
  P8.vis = pg.rows.map((p) => p.id);
  const onPage = P8.vis.filter((id) => P8.sel.has(id)).length;
  useEffect(() => { if (!P8.fresh) return; const h = setTimeout(() => { P8.fresh = ""; }, 1800); return () => clearTimeout(h); });
  const empty = !lib.length;
  return (
    <Shell active="products">
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.products.title")}</h1><p className="muted">{shopConn ? t("kb.p.sub", { shop: shopConn.shop, n: lib.length }) : t("library.products.connectToImport")}</p></div>
          <div className="row">
            {shopConn
              ? <button className={`btn lg ${P8.sync ? "kn-syncing" : ""}`} onClick={sync}><Icon n="refresh" />{t(P8.sync ? "kb.p.syncing" : "library.products.sync")}</button>
              : <button className="btn lg" onClick={() => openConnect("Shopee", () => render())}><Icon n="store" />{t("library.products.connectShop")}</button>}
            <button className="btn primary lg" onClick={(e) => addMenu(e.currentTarget, t)}><Icon n="plus" />{t("kb.p.addBtn")}<Icon n="chevd" /></button>
          </div>
        </div>
        {P8.link ? <LinkBar /> : null}
        {empty ? (
          <div className="table-wrap"><div className="empty">
            <Icon n="box" /><h3 className="h-sec">{t("library.products.emptyT")}</h3><p className="muted">{t("library.products.emptyB")}</p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn primary" onClick={() => openConnect("Shopee", () => render())}>{t("library.products.connectX", { p: "Shopee" })}</button>
              <button className="btn" onClick={() => openConnect("TikTok", () => render())}>{t("library.products.connectX", { p: "TikTok Shop" })}</button>
            </div>
          </div></div>
        ) : (
          <>
            <div className="kn-bar">
              <label className="search kn-q"><Icon n="search" /><input className="input" value={P8.q} onChange={(e) => { P8.q = e.target.value; render(); }} placeholder={t("kb.p.search")} /></label>
              <div className="seg kn-seg">
                {([["all", lib.length], ["todo", todo.length], ...(local.length ? [["local", local.length]] : [])] as Array<[typeof P8.f, number]>).map(([x, c]) => (
                  <button key={x} aria-pressed={P8.f === x} onClick={() => { P8.f = x; render(); }}>{t("kb.p.f." + x)}<em className="num">{c}</em></button>
                ))}
              </div>
            </div>
            <div className="table-wrap kn-tw" data-pg="prods">
              {P8.sweep ? <i className="kn-sweep" key={P8.sweep} /> : null}
              <table className="table kn-pt">
                <thead><tr>
                  <th className="s8-ck"><button className={`s8-cb ${onPage && onPage === P8.vis.length ? "on" : onPage ? "part" : ""}`} onClick={() => runAct("s8All")} aria-label={t("library.products.selectAll")} /></th>
                  <th>{t("library.products.product")}</th><th>{t("library.products.sku")}</th><th>{t("library.products.price")}</th><th>{t("library.products.stock")}</th><th>{t("kb.p.know")}</th><th>{t("library.videos.nav")}</th><th>{t("kb.p.lives")}</th><th aria-hidden="true" />
                </tr></thead>
                <tbody className="pg-b" key={`${pg.page}|${P8.f}`}>
                  {pg.rows.map((p, i) => {
                    const on = P8.sel.has(p.id), len = kLen(p.id), miss = len < KMIN, lv = usedIn(p.id).length, chg = hasUpd(p.id);
                    return (
                      <tr key={p.id} className={`s8-pr kn-r ${on ? "on" : ""} ${P8.fresh === p.id ? "fresh" : ""}`} style={stag(i)} onClick={() => openProd(p.id)}>
                        <td className="s8-ck" onClick={(e) => { e.stopPropagation(); runAct(`s8Sel:${p.id}`); }}><span className={`s8-cb ${on ? "on" : ""}`} /></td>
                        <td><div className="name"><ProdImg p={p} /><div><b data-no-i18n="1">{p.name}</b><span className="sub" data-no-i18n="1">{p.variant}</span></div>
                          {p.local ? <span className="tag kn-tag">{t(srcKey(p))}</span> : chg ? <span className="tag kn-tag up">{t("kb.p.updated")}</span> : null}</div></td>
                        <td className="sub">{p.sku || "—"}</td>
                        <td className="num">{money(priceOf(p))}</td>
                        <td className="num">{p.stock}</td>
                        <td><span className={`kn-kc ${miss ? "miss" : ""}`}><Ring n={Math.min(len, KMIN)} of={KMIN} />{miss ? t("kb.p.miss") : t("kb.p.full")}</span></td>
                        <td className="fk-pvc"><ProdVidCell pid={p.id} /></td>
                        <td className="num">{lv ? t("kb.p.nLives", { n: lv }) : <span className="faint">—</span>}</td>
                        <td className="kn-go"><Icon n="chev" /></td>
                      </tr>
                    );
                  })}
                  {!pg.rows.length ? <tr className="kn-nor"><td colSpan={9}>{t("kb.p.noMatch")}</td></tr> : null}
                </tbody>
              </table>
              <Pager pg={pg} info={n ? ` · ${t("library.products.selected", { n })}` : undefined} />
            </div>
          </>
        )}
      </div>
      {!empty && <SelBar />}
    </Shell>
  );
}

/* 从表格导入商品：选文件 → 显示识别到多少行 → 导入 */
let pickedSheet = false;
function ImportModal() {
  useApp();
  const { t } = useTx();
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t("library.imp.title")}</h2><p className="muted small" style={{ marginTop: 4 }}>{t("library.imp.sub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b stack" style={{ gap: 14 }}>
        <DropPick file={pickedSheet ? "spring_catalog.xlsx" : null} meta={t("library.imp.found", { n: SHEET.length, k: 2 })} icon="layers" drop={t("library.imp.drop")} fmt={t("library.imp.fmt")} onPick={() => { pickedSheet = true; render(); }} onClear={() => { pickedSheet = false; render(); }} />
        <p className="small muted">{t("library.imp.cols")}<button className="link small" style={{ marginLeft: 6 }} onClick={() => { downloadTemplate(); toast(m("library.imp.tplToast")); }}>{t("library.imp.tpl")}</button></p>
      </div>
      <div className="modal-f"><span /><button className="btn primary" disabled={!pickedSheet} onClick={() => { closeOverlay(); pickedSheet = false; const r = importSheet(); P8.q = ""; if (r.add) P8.f = "local"; render(); toast(m("library.imp.doneN", { n: r.add, k: r.upd })); }}>{pickedSheet ? t("library.imp.goN", { n: SHEET.length }) : t("library.imp.go")}</button></div>
    </>
  );
}
registerAction("importProducts", () => { pickedSheet = false; openModal(() => <ImportModal />, "sm"); });
