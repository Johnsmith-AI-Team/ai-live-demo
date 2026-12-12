"use client";

/* 知识库 › 通用知识：发货、退换、付款、售后这类店铺规则。上传文件或贴链接 → 识别成卡片，可编辑、可停用 */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { ago } from "../../lib/model";
import { closeOverlay, openDrawer, toast } from "../../lib/overlay";
import { render, repaint, save, useApp } from "../../lib/store";
import { CloseX, Sw } from "../sections/ui";
import { Shell } from "../shell/shell";
import { DOC_TPL, kb, newDoc, type Doc } from "./kb-data";
import { AutoTa, shake, Skel, stag, UndoBar, undoToast } from "./kb-ui";

type Job = { id: string; src: "upload" | "link"; ref: string };
const GK = { jobs: [] as Job[], link: false, fresh: [] as string[] };
/* 原型：上传和链接各识别出固定的一份 */
const PARSED: Record<Job["src"], { t: string; ic: string; body: string; ref: string }> = {
  upload: { t: "Store hours & contact", ic: "clock", ref: "store_faq.pdf", body: "Our team replies to messages from 9 am to 9 pm, every day. Live chat is fastest. For order changes, message us within 2 hours of buying." },
  link: { t: "Shipping to Malaysia", ic: "route", ref: "juniperhome.co/shipping-my", body: "We ship to West Malaysia in 3–5 working days and East Malaysia in 5–8. Free shipping on orders over RM 150." },
};
function parse(src: Job["src"], ref?: string) {
  const j: Job = { id: "j" + Date.now(), src, ref: ref || PARSED[src].ref };
  GK.jobs.push(j); GK.link = false; render();
  setTimeout(() => {
    GK.jobs = GK.jobs.filter((x) => x.id !== j.id);
    const p = PARSED[src], d = newDoc({ t: p.t, ic: p.ic, body: p.body, src, ref: j.ref });
    kb().docs.unshift(d); GK.fresh = [d.id]; setTimeout(() => { GK.fresh = []; }, 1600);
    save(); render(); toast(m("kb.g.parsed", { t: p.t }));
  }, 1700);
}

function DocDrawer({ id }: { id: string }) {
  const { t, tx } = useTx();
  const [, force] = useState(0);
  const k = kb(), d = k.docs.find((x) => x.id === id);
  if (!d) return null;
  const set = (fn: () => void) => { fn(); save(); force((n) => n + 1); repaint(); };
  const del = () => {
    const at = k.docs.indexOf(d); k.docs.splice(at, 1); save(); closeOverlay(); render();
    undoToast(m("kb.g.deleted", { t: d.t }), () => { kb().docs.splice(at, 0, d); save(); render(); });
  };
  return (
    <>
      <div className="drawer-h between"><div className="row" style={{ gap: 12 }}><span className="kn-gic"><Icon n={d.ic} /></span><div><span className="eyebrow">{t("shell.nav.gk")}</span><h2 style={{ fontSize: 18 }} data-no-i18n="1">{d.t || t("kb.g.untitled")}</h2></div></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="drawer-b stack" style={{ gap: 16 }}>
        <div className="field"><label>{t("kb.g.title")}</label><input className="input" data-no-i18n="1" value={d.t} onChange={(e) => set(() => { d.t = e.target.value; })} /></div>
        <div className="field"><label>{t("kb.g.body")}</label><AutoTa value={d.body} placeholder={t("kb.g.bodyPh")} onChange={(e) => set(() => { d.body = e.target.value; })} /></div>
        <div className="kn-gsw"><Sw on={d.on} label={t("kb.g.use")} onClick={() => set(() => { d.on = !d.on; })} /><span>{t(d.on ? "kb.g.useOn" : "kb.g.useOff")}</span></div>
        <p className="small muted kn-gsrc"><Icon n={d.src === "link" ? "link" : d.src === "upload" ? "folder" : "edit"} /><span data-no-i18n="1">{d.ref || t("kb.g.src.manual")}</span> · {tx(ago(d.at))}</p>
      </div>
      <div className="drawer-f between"><button className="btn ghost kn-rm" onClick={del}><Icon n="trash" />{t("kb.g.del")}</button><button className="btn primary" onClick={() => closeOverlay()}>{t("common.done")}</button></div>
    </>
  );
}
const openDoc = (id: string) => openDrawer(() => <DocDrawer id={id} />);

function LinkIn() {
  const { t } = useTx();
  const [v, setV] = useState("");
  const go = () => { if (!v.trim()) { shake(document.querySelector(".kn-glb input")); return; } parse("link", v.trim().replace(/^https?:\/\//, "")); };
  return (
    <div className="kn-lb kn-glb"><div className="kn-lb-in">
      <Icon n="link" />
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(); if (e.key === "Escape") { GK.link = false; render(); } }} placeholder={t("kb.g.linkPh")} data-no-i18n="1" />
      <button className="btn sm primary" onClick={go}>{t("kb.p.read")}</button>
      <button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => { GK.link = false; render(); }}><Icon n="close" /></button>
    </div></div>
  );
}

function Card({ d, i }: { d: Doc; i: number }) {
  const { t, tx } = useTx();
  return (
    <div className={`kn-gc ${d.on ? "" : "off"} ${GK.fresh.includes(d.id) ? "fresh" : ""}`} style={stag(i)} role="button" tabIndex={0} onClick={() => openDoc(d.id)} onKeyDown={(e) => { if (e.key === "Enter") openDoc(d.id); }}>
      <div className="kn-gc-h"><span className="kn-gic"><Icon n={d.ic} /></span><b data-no-i18n="1">{d.t || t("kb.g.untitled")}</b><span onClick={(e) => e.stopPropagation()}><Sw on={d.on} label={t("kb.g.use")} onClick={() => { d.on = !d.on; save(); render(); }} /></span></div>
      <p className="kn-gc-b" data-no-i18n="1">{d.body || "—"}</p>
      <div className="kn-gc-f"><Icon n={d.src === "link" ? "link" : d.src === "upload" ? "folder" : "edit"} /><span className="ellipsis" data-no-i18n="1">{d.ref || t("kb.g.src.manual")}</span><i>{tx(ago(d.at))}</i></div>
    </div>
  );
}

export function GkPage() {
  useApp();
  const { t } = useTx();
  const k = kb();
  const tpl = (key: keyof typeof DOC_TPL) => {
    const [tt, ic, body] = DOC_TPL[key]!; const d = newDoc({ t: tt, ic, body });
    k.docs.push(d); GK.fresh = [d.id]; setTimeout(() => { GK.fresh = []; }, 1600); save(); render();
  };
  const blank = () => { const d = newDoc({}); k.docs.push(d); save(); render(); openDoc(d.id); };
  const used = Object.keys(DOC_TPL).filter((x) => !k.docs.some((d) => d.t === DOC_TPL[x]![0])) as Array<keyof typeof DOC_TPL>;
  const none = !k.docs.length && !GK.jobs.length;
  return (
    <Shell active="kb" sub="gk">
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.gk")}</h1>{k.docs.length ? <p className="muted">{t("kb.g.sub", { n: k.docs.length, a: k.docs.filter((d) => d.on).length })}</p> : null}</div>
          {none ? null : <div className="row">
            <button className="btn lg" onClick={() => { GK.link = !GK.link; render(); }}><Icon n="link" />{t("kb.g.link")}</button>
            <button className="btn primary lg" onClick={() => parse("upload")}><Icon n="upload" />{t("kb.g.upload")}</button>
          </div>}
        </div>
        {GK.link ? <LinkIn /> : null}
        {none ? (
          <div className="kn-gdrop card">
            <button className="kn-gdrop-z" onClick={() => parse("upload")}><span className="kn-empty-ic"><Icon n="upload" /></span><b>{t("kb.g.drop")}</b><span className="small muted">{t("kb.g.fmt")}</span></button>
            <div className="kn-gdrop-o">
              <button className="btn" onClick={() => { GK.link = true; render(); }}><Icon n="link" />{t("kb.g.link")}</button>
              <span className="faint small">{t("kb.g.orTpl")}</span>
              <div className="chips">{(Object.keys(DOC_TPL) as Array<keyof typeof DOC_TPL>).map((x) => <button key={x} className="chip" onClick={() => tpl(x)}>{t("kb.g.tpl." + x)}</button>)}</div>
            </div>
          </div>
        ) : (
          <div className="kn-grid">
            {GK.jobs.map((j) => (
              <div key={j.id} className="kn-gc parsing">
                <div className="kn-gc-h"><span className="kn-gic"><span className="kn-spin" /></span><b>{t("kb.g.reading")}</b></div>
                <Skel lines={3} />
                <div className="kn-gc-f"><Icon n={j.src === "link" ? "link" : "folder"} /><span className="ellipsis" data-no-i18n="1">{j.ref}</span></div>
              </div>
            ))}
            {k.docs.map((d, i) => <Card key={d.id} d={d} i={i} />)}
            <div className="kn-gc add">
              <button className="kn-gc-new" onClick={blank}><Icon n="plus" />{t("kb.g.new")}</button>
              {used.length ? <div className="chips">{used.map((x) => <button key={x} className="chip" onClick={() => tpl(x)}>{t("kb.g.tpl." + x)}</button>)}</div> : null}
            </div>
          </div>
        )}
      </div>
      <UndoBar />
    </Shell>
  );
}
