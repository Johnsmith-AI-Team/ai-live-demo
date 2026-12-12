"use client";

/* Products（原型 pages.js pageProducts + Step 8 勾选后带着商品进创建） */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/icon";
import { Pager, paged } from "../../components/pager";
import { registerAction, runAct } from "../../lib/actions";
import { PRODUCTS } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { money, prodOf, type Product } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { render, useApp } from "../../lib/store";
import { openCreate } from "../create";
import { openConnect } from "../shell/overlays";
import { Shell } from "../shell/shell";
import { DropPick, ProdImg } from "./common";

const P8 = { sel: new Set<string>(), vis: [] as string[] };
const all = () => PRODUCTS as Product[];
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

export function ProductsPage() {
  const st = useApp();
  const { t, label } = useTx();
  const shopConn = st.conn.Shopee || st.conn.TikTok;
  const list = all(), n = P8.sel.size;
  const pg = paged("prods", list);
  P8.vis = pg.rows.map((p) => p.id);
  const onPage = P8.vis.filter((id) => P8.sel.has(id)).length;
  return (
    <Shell active="products">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.products.title")}</h1><p className="muted">{shopConn ? t("library.products.synced", { shop: shopConn.shop }) : t("library.products.connectToImport")}</p></div>
          <div className="row">
            <button className="btn lg" onClick={() => runAct("importProducts")}>{t("library.products.importFile")}</button>
            <button className="btn primary lg" onClick={() => (shopConn ? toast(m("library.products.syncedToast")) : openConnect("Shopee", () => render()))}><Icon n="refresh" />{t(shopConn ? "library.products.sync" : "library.products.connectShop")}</button>
          </div>
        </div>
        {!shopConn ? (
          <div className="table-wrap"><div className="empty">
            <Icon n="box" /><h3 className="h-sec">{t("library.products.emptyT")}</h3><p className="muted">{t("library.products.emptyB")}</p>
            <div className="row" style={{ justifyContent: "center" }}>
              <button className="btn primary" onClick={() => openConnect("Shopee", () => render())}>{t("library.products.connectX", { p: "Shopee" })}</button>
              <button className="btn" onClick={() => openConnect("TikTok", () => render())}>{t("library.products.connectX", { p: "TikTok Shop" })}</button>
            </div>
          </div></div>
        ) : <div className="table-wrap" data-pg="prods"><table className="table">
          <thead><tr>
            <th className="s8-ck"><button className={`s8-cb ${onPage && onPage === P8.vis.length ? "on" : onPage ? "part" : ""}`} onClick={() => runAct("s8All")} aria-label={t("library.products.selectAll")} /></th>
            <th>{t("library.products.product")}</th><th>{t("library.products.sku")}</th><th>{t("library.products.category")}</th><th>{t("library.products.price")}</th><th>{t("library.products.stock")}</th><th>{t("library.products.script")}</th>
          </tr></thead>
          <tbody className="pg-b" key={pg.page}>
            {pg.rows.map((p) => { const on = P8.sel.has(p.id); return (
              <tr key={p.id} className={`s8-pr ${on ? "on" : ""}`} onClick={() => runAct(`s8Sel:${p.id}`)}>
                <td className="s8-ck"><span className={`s8-cb ${on ? "on" : ""}`} /></td>
                <td><div className="name"><ProdImg p={p} /><div><b>{p.name}</b><span className="sub">{p.variant}</span></div></div></td>
                <td className="sub">{p.sku}</td>
                <td>{label(p.theme)}</td>
                <td className="num">{money(p.price)}</td>
                <td className="num">{p.stock}</td>
                <td><span className="tag">{t("library.products.templateReady")}</span></td>
              </tr>
            ); })}
          </tbody>
        </table><Pager pg={pg} info={n ? ` · ${t("library.products.selected", { n })}` : undefined} /></div>}
      </div>
      {shopConn && <SelBar />}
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
        <DropPick file={pickedSheet ? "spring_catalog.xlsx" : null} meta={t("library.imp.found", { n: 24, k: 3 })} icon="layers" drop={t("library.imp.drop")} fmt={t("library.imp.fmt")} onPick={() => { pickedSheet = true; render(); }} onClear={() => { pickedSheet = false; render(); }} />
        <p className="small muted">{t("library.imp.cols")}<button className="link small" style={{ marginLeft: 6 }} onClick={() => toast(m("library.imp.tplToast"))}>{t("library.imp.tpl")}</button></p>
      </div>
      <div className="modal-f"><span /><button className="btn primary" disabled={!pickedSheet} onClick={() => { closeOverlay(); pickedSheet = false; toast(m("library.imp.done", { n: 24 })); }}>{pickedSheet ? t("library.imp.goN", { n: 24 }) : t("library.imp.go")}</button></div>
    </>
  );
}
registerAction("importProducts", () => { pickedSheet = false; openModal(() => <ImportModal />, "sm"); });

