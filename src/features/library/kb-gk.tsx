"use client";

/* 知识库 › 通用知识：发货、退换、付款、售后这类店铺规则。上传文件或贴链接 → 识别成卡片，可编辑、可停用。
   批量：鼠标移到卡片上，左上角的图标换成勾选框；选了之后底部升起操作条（启用、停用、删除），这时点卡片是选中而不是打开 */
import { useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { ago } from "../../lib/model";
import { closeOverlay, openDrawer, toast } from "../../lib/overlay";
import { render, repaint, save, useApp } from "../../lib/store";
import { CloseX, Sw } from "../sections/ui";
import { Shell } from "../shell/shell";
import { DOC_TPL, kb, newDoc, type Doc } from "./kb-data";
import { AutoTa, BulkBar, BulkBtn, Ck, pickToggle, shake, Skel, stag, undoToast } from "./kb-ui";
import { Uses } from "./kb-uses";

type Job = { id: string; src: "upload" | "link"; ref: string };
const GK = { jobs: [] as Job[], link: false, fresh: [] as string[], sel: [] as string[], last: "" };
const pick = (id: string, shift: boolean) => { pickToggle(GK, kb().docs.map((d) => d.id), id, shift); render(); };
const unpick = () => { GK.sel = []; GK.last = ""; };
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
      <div className="drawer-h kn-dh">
        <span className="kn-gic"><Icon n={d.ic} /></span>
        <div className="grow">
          <span className="eyebrow kn-gsrc"><Icon n={d.src === "link" ? "link" : d.src === "upload" ? "folder" : "edit"} /><span data-no-i18n="1">{d.ref || t("kb.g.src.manual")}</span><em>· {tx(ago(d.at))}</em></span>
          <input className="kn-title-in" autoFocus={!d.t} aria-label={t("kb.g.title")} data-no-i18n="1" value={d.t} placeholder={t("kb.g.untitled")} onChange={(e) => set(() => { d.t = e.target.value; })} />
        </div>
        <CloseX onClick={() => closeOverlay()} label={t("common.close")} />
      </div>
      {/* 正文框撑满抽屉，开关贴在底部 */}
      <div className="drawer-b kn-gd-b">
        <div className="field"><label>{t("kb.g.body")}</label><AutoTa fill value={d.body} minRows={10} placeholder={t("kb.g.bodyPh")} onChange={(e) => set(() => { d.body = e.target.value; })} /></div>
        <div className="kn-gsw"><Sw on={d.on} label={t("kb.g.use")} onClick={() => set(() => { d.on = !d.on; })} /><span>{t(d.on ? "kb.g.useOn" : "kb.g.useOff")}</span></div>
      </div>
      <div className="drawer-f kn-df"><button className="btn ghost kn-rm" onClick={del}><Icon n="trash" />{t("kb.g.del")}</button><button className="btn primary" onClick={() => closeOverlay()}>{t("common.done")}</button></div>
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
  const picked = GK.sel.includes(d.id);
  // 已经在选了：点卡片就是选中 / 取消（按住 Shift 连选），不打开
  const tap = (shift: boolean) => (GK.sel.length ? pick(d.id, shift) : openDoc(d.id));
  return (
    <div className={`kn-gc ${d.on ? "" : "off"} ${picked ? "pick" : ""} ${GK.fresh.includes(d.id) ? "fresh" : ""}`} style={stag(i)} role="button" tabIndex={0} onMouseDown={(e) => { if (e.shiftKey && GK.sel.length) e.preventDefault(); }} onClick={(e) => tap(e.shiftKey)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") tap(e.shiftKey); }}>
      <div className="kn-gc-h"><span className="kn-gic kn-gpk"><Icon n={d.ic} /><Ck on={picked} onPick={(shift) => pick(d.id, shift)} /></span><b data-no-i18n="1">{d.t || t("kb.g.untitled")}</b><span onClick={(e) => e.stopPropagation()}><Sw on={d.on} label={t("kb.g.use")} onClick={() => { d.on = !d.on; save(); render(); }} /></span></div>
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
  // 批量：删掉的、不在了的不算；离开页面清掉
  GK.sel = GK.sel.filter((id) => k.docs.some((d) => d.id === id));
  useEffect(() => unpick, []);
  const sel = k.docs.filter((d) => GK.sel.includes(d.id));
  const setOn = (v: boolean) => { sel.forEach((d) => { d.on = v; }); save(); render(); };
  const delSel = () => {
    const at = sel.map((d) => [k.docs.indexOf(d), d] as const).sort((a, b) => a[0] - b[0]);
    at.slice().reverse().forEach(([i]) => k.docs.splice(i, 1));
    unpick(); save(); render();
    undoToast(m("kb.g.deletedN", { n: at.length }), () => { at.forEach(([i, d]) => kb().docs.splice(i, 0, d)); GK.fresh = at.map(([, d]) => d.id); setTimeout(() => { GK.fresh = []; }, 1600); save(); render(); });
  };
  return (
    <Shell active="kb" sub="gk">
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.gk")}</h1><div className="kn-sub">{k.docs.length ? <p className="muted">{t("kb.g.sub", { n: k.docs.length, a: k.docs.filter((d) => d.on).length })}</p> : null}<Uses pg="gk" /></div></div>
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
          <div className={`kn-grid ${sel.length ? "picking" : ""}`}>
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
        <BulkBar n={sel.length} all={sel.length === k.docs.length} onAll={() => { GK.sel = k.docs.map((d) => d.id); render(); }} onClear={() => { unpick(); render(); }}>
          {sel.some((d) => !d.on) ? <BulkBtn onClick={() => setOn(true)}>{t("kb.g.on")}</BulkBtn> : null}
          {sel.some((d) => d.on) ? <BulkBtn onClick={() => setOn(false)}>{t("kb.g.off")}</BulkBtn> : null}
          <BulkBtn icon="trash" danger onClick={delSel}>{t("kb.g.del")}</BulkBtn>
        </BulkBar>
      </div>
    </Shell>
  );
}
