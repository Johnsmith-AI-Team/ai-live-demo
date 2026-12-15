"use client";

/* 知识库 › 通用问答：每场直播都能用的问答。复盘里「加入通用问答」的问题会落到这里。
   批量：鼠标移到一行上，行首出现勾选框；选了之后底部升起操作条（开关自动回复、删除），这时点行是选中而不是展开 */
import { useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { ago, prodOf } from "../../lib/model";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { render, save, useApp } from "../../lib/store";
import { ProdPick } from "../sections/prod-pick";
import { PImg, Sw } from "../sections/ui";
import { Shell } from "../shell/shell";
import { DropPick } from "./common";
import { FAQ_TPL, kb, libProds, newFaq, pullReview, type Faq, type FaqSrc } from "./kb-data";
import { AutoTa, BulkBar, BulkBtn, ChipsEd, Ck, pickToggle, shake, stag, undoToast } from "./kb-ui";
import { Uses } from "./kb-uses";

/* sel / last：批量选中的问答和上次点的那条（Shift 连选用）；vis：眼下列表里的顺序 */
const FQ = { q: "", f: "all" as "all" | FaqSrc, add: false, open: "", was: "", fresh: [] as string[], sel: [] as string[], last: "", vis: [] as string[] };
const toggle = (id: string) => { FQ.was = FQ.open; FQ.open = FQ.open === id ? "" : id; render(); };
const flash = (ids: string[]) => { FQ.fresh = ids; setTimeout(() => { FQ.fresh = []; }, 1600); };
/** 选中 / 取消一条；开始选的时候把展开的那条收起来 */
const pick = (id: string, shift: boolean) => { pickToggle(FQ, FQ.vis, id, shift); if (FQ.sel.length && FQ.open) { FQ.was = FQ.open; FQ.open = ""; } render(); };
const unpick = () => { FQ.sel = []; FQ.last = ""; };

/** 问答编辑字段（新增和展开编辑共用）：左边问法和商品，右边回答；onEdit 让展开行的标题跟着改 */
function Fields({ x, onEdit }: { x: Faq; onEdit?: () => void }) {
  const { t } = useTx();
  const [, force] = useState(0);
  const set = (fn: () => void) => { fn(); save(); if (onEdit) onEdit(); else force((n) => n + 1); };
  const ids = libProds().map((p) => p.id);
  return (
    <div className="kn-ff">
      <div className="kn-ff-l">
        <div className="field"><label>{t("kb.f.q")}</label><input className="input" data-kbf="q" data-no-i18n="1" value={x.q} placeholder={t("kb.f.qPh")} onChange={(e) => set(() => { x.q = e.target.value; })} /></div>
        <div className="field"><label>{t("kb.f.sim")}</label><ChipsEd value={x.sim} ph={t("kb.f.simPh")} onChange={(v) => set(() => { x.sim = v; })} /></div>
        <div className="field"><label>{t("kb.f.prods")}</label><ProdPick ids={ids} value={x.prods} multi empty={t("kb.f.anyProd")} onChange={(v) => set(() => { x.prods = v; })} /></div>
      </div>
      <div className="field kn-ff-r"><label>{t("kb.f.a")}</label><AutoTa data-kbf="a" fill minRows={5} value={x.a} placeholder={t("kb.f.aPh")} onChange={(e) => set(() => { x.a = e.target.value; })} /></div>
    </div>
  );
}

/** 自动回复开关（新增卡片底部用；列表行里开关在标题行） */
function AutoSw({ x }: { x: Faq }) {
  const { t } = useTx();
  const [, force] = useState(0);
  return <span className="kn-sw"><Sw on={x.auto} label={t("kb.f.auto")} onClick={() => { x.auto = !x.auto; force((n) => n + 1); }} /><span>{t("kb.f.auto")}</span></span>;
}

function AddCard() {
  const { t } = useTx();
  const [x] = useState(() => newFaq({}));
  const add = () => {
    if (!x.q.trim()) { shake(document.querySelector(".kn-fadd [data-kbf=q]")); return; }
    if (!x.a.trim()) { shake(document.querySelector(".kn-fadd [data-kbf=a]")); return; }
    kb().faq.unshift({ ...x, q: x.q.trim(), a: x.a.trim(), at: Date.now() }); FQ.add = false; FQ.f = "all"; FQ.q = ""; flash([x.id]); save(); render();
  };
  return (
    <div className="kn-fadd card">
      <Fields x={x} />
      <div className="kn-fadd-f"><AutoSw x={x} /><span className="grow" /><button className="btn ghost" onClick={() => { FQ.add = false; render(); }}>{t("common.cancel")}</button><button className="btn primary" onClick={add}>{t("kb.f.add")}</button></div>
    </div>
  );
}

function Row({ x, i }: { x: Faq; i: number }) {
  const { t, tx } = useTx();
  const [, bump] = useState(0);
  const open = FQ.open === x.id, picked = FQ.sel.includes(x.id);
  // 已经在选了：点整行就是选中 / 取消（按住 Shift 连选），不展开
  const tap = (shift: boolean) => (FQ.sel.length ? pick(x.id, shift) : toggle(x.id));
  const del = () => {
    const k = kb(), at = k.faq.indexOf(x); k.faq.splice(at, 1); FQ.open = ""; save(); render();
    undoToast(m("kb.f.deleted"), () => { kb().faq.splice(at, 0, x); flash([x.id]); save(); render(); });
  };
  return (
    <div className={`kn-fr ${open ? "open" : ""} ${x.auto ? "" : "off"} ${picked ? "pick" : ""} ${FQ.fresh.includes(x.id) ? "fresh" : ""}`} style={stag(i)}>
      <div className="kn-fr-h" role="button" tabIndex={0} aria-expanded={open} onMouseDown={(e) => { if (e.shiftKey && FQ.sel.length) e.preventDefault(); }} onClick={(e) => tap(e.shiftKey)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") tap(e.shiftKey); }}>
        <Ck on={picked} onPick={(shift) => pick(x.id, shift)} />
        <span className="kn-fr-q"><b data-no-i18n="1">{x.q || "—"}</b>{x.sim.length ? <em className="kn-sim">{t("kb.f.simN", { n: x.sim.length })}</em> : null}</span>
        <span className="kn-fr-a" data-no-i18n="1">{x.a || <em className="kn-need">{t("kb.f.needA")}</em>}</span>
        <span className="kn-fr-p">{x.prods.slice(0, 3).map((id) => <PImg key={id} p={prodOf(id)} cls="prod-img" />)}{x.prods.length > 3 ? <em className="num">+{x.prods.length - 3}</em> : null}</span>
        <span className={`kn-fsrc ${x.src}`} title={x.from || ""}>{t("kb.f.src." + x.src)}</span>
        <span className="kn-fr-sw" onClick={(e) => e.stopPropagation()}><Sw on={x.auto} label={t("kb.f.auto")} onClick={() => { x.auto = !x.auto; save(); render(); }} /></span>
        <Icon n="chevd" cls="kn-fr-c" />
      </div>
      <div className="kn-fr-b"><div>
        {open || FQ.was === x.id ? <>
          <Fields x={x} onEdit={() => bump((n) => n + 1)} />
          <div className="kn-fr-f">
            <span className="small muted">{x.from ? <>{t("kb.f.fromLive")} · <b data-no-i18n="1">{x.from}</b> · </> : null}{tx(ago(x.at))}</span>
            <button className="btn sm ghost kn-rm" onClick={del}><Icon n="trash" />{t("kb.f.del")}</button>
          </div>
        </> : null}
      </div></div>
    </div>
  );
}

let pickedX = false;
function ImportX() {
  const { t } = useTx();
  const [, force] = useState(0);
  const go = () => {
    const rows = [["Is the carafe heat resistant?", "Yes, it’s borosilicate glass, so hot water is fine."], ["Can I buy replacement lids?", "Yes, message us with your order number and we’ll send one."], ["Do the towels come in sets?", "They come in a set of two, in the colour shown."]].map(([q, a]) => newFaq({ q, a, src: "excel", auto: true }));
    kb().faq.unshift(...rows); FQ.f = "all"; FQ.q = ""; flash(rows.map((r) => r.id)); save(); closeOverlay(); render(); toast(m("kb.f.imported", { n: rows.length }));
  };
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 20 }}>{t("kb.f.importT")}</h2><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b"><DropPick file={pickedX ? "faq_2026.xlsx" : null} meta={t("kb.f.xlRows", { n: 3 })} icon="layers" drop={t("library.imp.drop")} fmt={t("kb.f.xlFmt")} onPick={() => { pickedX = true; force(1); }} onClear={() => { pickedX = false; force(0); }} /></div>
      <div className="modal-f"><span /><button className="btn primary" disabled={!pickedX} onClick={go}>{t("kb.f.importN", { n: 3 })}</button></div>
    </>
  );
}

export function FaqPage() {
  useApp();
  const { t } = useTx();
  const k = kb();
  useEffect(() => { const n = pullReview(); if (n) { flash(k.faq.slice(0, n).map((x) => x.id)); render(); toast(m("kb.f.pulled", { n })); } }, [k]);
  const q = FQ.q.trim().toLowerCase();
  const by = (s: FaqSrc) => k.faq.filter((x) => x.src === s).length;
  const list = k.faq.filter((x) => (FQ.f === "all" || x.src === FQ.f) && (!q || `${x.q} ${x.sim.join(" ")} ${x.a}`.toLowerCase().includes(q)));
  // 批量：只认眼下看得见的那些（换了筛选或搜索词就清掉，免得删到看不见的）；离开页面也清掉
  FQ.vis = list.map((x) => x.id);
  FQ.sel = FQ.sel.filter((id) => FQ.vis.includes(id));
  useEffect(() => unpick, []);
  const sel = list.filter((x) => FQ.sel.includes(x.id));
  const setAuto = (v: boolean) => { sel.forEach((x) => { x.auto = v; }); save(); render(); };
  const delSel = () => {
    const at = sel.map((x) => [k.faq.indexOf(x), x] as const).sort((a, b) => a[0] - b[0]);
    at.slice().reverse().forEach(([i]) => k.faq.splice(i, 1));
    unpick(); save(); render();
    undoToast(m("kb.f.deletedN", { n: at.length }), () => { at.forEach(([i, x]) => kb().faq.splice(i, 0, x)); flash(at.map(([, x]) => x.id)); save(); render(); });
  };
  const segs = (["all", "manual", "review", "excel", "tpl"] as const).filter((s) => s === "all" || by(s));
  const tpl = () => { const rows = FAQ_TPL.map(([q2, a]) => newFaq({ q: q2, a, src: "tpl" })); k.faq.push(...rows); flash(rows.map((r) => r.id)); save(); render(); };
  return (
    <Shell active="kb" sub="faq">
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.faq")}</h1><div className="kn-sub">{k.faq.length ? <p className="muted">{t("kb.f.sub", { n: k.faq.length, a: k.faq.filter((x) => x.auto).length })}</p> : null}<Uses pg="faq" /></div></div>
          <div className="row">
            <button className="btn lg" onClick={() => { pickedX = false; openModal(() => <ImportX />, "sm"); }}><Icon n="upload" />{t("kb.f.import")}</button>
            <button className="btn primary lg" onClick={() => { FQ.add = !FQ.add; FQ.was = FQ.open; FQ.open = ""; render(); setTimeout(() => document.querySelector<HTMLInputElement>(".kn-fadd [data-kbf=q]")?.focus(), 80); }}><Icon n="plus" />{t("kb.f.addBtn")}</button>
          </div>
        </div>
        <div className={`kn-fold ${FQ.add ? "in" : ""}`}><div>{FQ.add ? <AddCard /> : null}</div></div>
        {!k.faq.length && !FQ.add ? (
          <div className="kn-empty card">
            <span className="kn-empty-ic"><Icon n="chat" /></span><b>{t("kb.f.emptyT")}</b>
            <div className="row"><button className="btn" onClick={tpl}><Icon n="sparkle" />{t("kb.f.useTpl")}</button><button className="btn primary" onClick={() => { FQ.add = true; render(); }}><Icon n="plus" />{t("kb.f.addBtn")}</button></div>
          </div>
        ) : k.faq.length ? (
          <>
            <div className="kn-bar">
              <label className="search kn-q"><Icon n="search" /><input className="input" value={FQ.q} placeholder={t("kb.f.search")} onChange={(e) => { FQ.q = e.target.value; unpick(); render(); }} /></label>
              {segs.length > 2 ? <div className="seg kn-seg">{segs.map((s) => <button key={s} aria-pressed={FQ.f === s} onClick={() => { FQ.f = s; unpick(); render(); }}>{t(s === "all" ? "kb.p.f.all" : "kb.f.src." + s)}<em className="num">{s === "all" ? k.faq.length : by(s)}</em></button>)}</div> : null}
            </div>
            <div className={`kn-fl ${sel.length ? "picking" : ""}`} key={FQ.f}>
              {list.map((x, i) => <Row key={x.id} x={x} i={i} />)}
              {!list.length ? <p className="kn-nor">{t("kb.p.noMatch")}</p> : null}
            </div>
          </>
        ) : null}
        <BulkBar n={sel.length} all={sel.length === list.length} onAll={() => { FQ.sel = FQ.vis.slice(); render(); }} onClear={() => { unpick(); render(); }}>
          {sel.some((x) => !x.auto) ? <BulkBtn onClick={() => setAuto(true)}>{t("kb.f.autoOn")}</BulkBtn> : null}
          {sel.some((x) => x.auto) ? <BulkBtn onClick={() => setAuto(false)}>{t("kb.f.autoOff")}</BulkBtn> : null}
          <BulkBtn icon="trash" danger onClick={delSel}>{t("kb.f.del")}</BulkBtn>
        </BulkBar>
      </div>
    </Shell>
  );
}
