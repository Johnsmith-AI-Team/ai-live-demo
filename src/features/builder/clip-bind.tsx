"use client";

/* 绑定主播片段：商品、问答、插播共用一个窗口（主动互动不换画面，不绑）。
   一个元素可以绑多段，按片段库顺序排进讲解；一段片段也可以绑到多处。
   没绑时：商品、插播播中心片段；问答接着播当前商品的片段。 */
import { useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { type Clip, clipSecs, clipsFor, clipsOfEl, clipUsable, idleClips, linksOf, prodOf, setClipLinks } from "../../lib/model";
import { closeOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { render, save, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { qaOf } from "../sections/interact";
import { score } from "../sections/core";
import { BREAKS, ClipFrame, ClipTag, ClipThumb } from "./art";
import { cur } from "./data";

/** 元素的显示名：p:商品 / q:问答 / g:主动互动 / b:插播 */
export function elName(d: Draft, key: string, t: (k: string) => string, label: (s: string) => string) {
  const [k, id] = [key.slice(0, 1), key.slice(2)];
  if (k === "p") return prodOf(id)?.name || "";
  if (k === "q") return qaOf(d).find((x) => x.id === id)?.q || "";
  if (k === "g") return t("scripts.ia.g_" + id);
  return label(BREAKS.find((x) => x.id === id)?.name || "");
}

const CB = { key: "", sel: [] as string[], q: "", pv: "" as string, sug: [] as string[], top: [] as string[] };
export function openClipBind(key: string) {
  const d = cur(); if (!d || !d.host) return;
  const now = clipsOfEl(d, key).map((c) => c.id);
  let sug: string[] = [];
  // 商品还没绑时，按名字给一段推荐（预先勾上，用户可以取消）
  if (key.startsWith("p:") && !now.length) {
    const p = prodOf(key.slice(2));
    const best = p ? pool(d).filter(clipUsable).map((c) => ({ c, v: score(p, c) })).sort((a, b) => b.v - a.v)[0] : undefined;
    if (best && best.v >= 45) sug = [best.c.id];
  }
  // 已绑的、推荐的排在最前（打开时定一次，勾选过程中不跳动）
  Object.assign(CB, { key, sel: now.length ? now : sug.slice(), q: "", pv: (now[0] || sug[0] || pool(d).find(clipUsable)?.id || ""), sug, top: [...now, ...sug] });
  openModal(() => <ClipBind />, "cb-modal");
}
const pool = (d: Draft) => clipsFor(d.host!).filter((c) => !c.general && c.st !== "notcloned" && c.st !== "uploading");

function Preview({ d, c }: { d: Draft; c: Clip | undefined }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!c) return;
    const dur = clipSecs(c), t0 = performance.now();
    const id = setInterval(() => setT(((performance.now() - t0) / 1000) % dur), 100);
    return () => clearInterval(id);
  }, [c]);
  if (!c) return <div className="cb-pv empty"><Icon n="video" /></div>;
  return <div className="cb-pv"><div className="s4-stage cb-st"><div className="s4-bg"><ClipFrame d={d} c={c} t={t} pid={CB.key.startsWith("p:") ? CB.key.slice(2) : null} /></div><ClipTag c={c} t={t} /></div></div>;
}

function ClipBind() {
  useVersion();
  const { t, label } = useTx();
  const d = cur(); if (!d) return null;
  const all = pool(d), q = CB.q.trim().toLowerCase();
  const rk = (c: Clip) => (CB.top.includes(c.id) ? 0 : c.st === "ready" ? 1 : clipUsable(c) ? 2 : 3);
  const list = all.filter((c) => !q || c.name.toLowerCase().includes(q)).sort((a, b) => rk(a) - rk(b));
  // 不绑时播什么：问答接着播当前商品（它关联的第一个商品）的片段，商品、插播播中心片段
  const reply = CB.key.startsWith("q:"), qp = reply ? qaOf(d).find((x) => x.id === CB.key.slice(2))?.prods?.[0] : null;
  const gen = idleClips(d, CB.key, qp)[0], pv = all.find((c) => c.id === CB.pv);
  const tog = (c: Clip) => { if (!clipUsable(c)) return; CB.sel = CB.sel.includes(c.id) ? CB.sel.filter((x) => x !== c.id) : [...CB.sel, c.id]; CB.pv = c.id; redrawOverlay(); };
  const others = (c: Clip) => linksOf(c).filter((k) => k !== CB.key).length;
  const ok = () => {
    setClipLinks(d, CB.key, CB.sel); save(d); closeOverlay(); render();
    toast(CB.sel.length ? m("studio.cb.saved", { n: CB.sel.length }) : m(CB.key.startsWith("q:") ? "studio.cb.useCurrent" : "studio.cb.useGeneral"));
  };
  return (
    <>
      <div className="modal-h"><div style={{ minWidth: 0 }}><h2 style={{ fontSize: 18 }}>{t("studio.cb.title")}</h2><p className="small muted ellipsis" data-no-i18n="1" style={{ marginTop: 4 }}>{elName(d, CB.key, t, label)}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b cb-b">
        <Preview key={pv ? pv.id : "none"} d={d} c={pv} />
        <div className="cb-r">
          <div className="search"><Icon n="search" /><input className="input" placeholder={t("studio.cb.search")} value={CB.q} onChange={(e) => { CB.q = e.target.value; redrawOverlay(); }} /></div>
          <div className="cb-l">
            {list.length ? list.map((c) => {
              const on = CB.sel.includes(c.id), n = others(c), dis = !clipUsable(c), wt = c.st !== "ready" && !dis;
              return (
                <div key={c.id} className={`cb-row ${on ? "on" : ""} ${dis ? "dis" : ""} ${CB.pv === c.id ? "pv" : ""}`} role="checkbox" aria-checked={on} onClick={() => (dis ? (CB.pv = c.id, redrawOverlay()) : tog(c))}>
                  <span className={`s5-cb ${on ? "on" : ""}`}><Icon n="check" /></span>
                  <span className="cb-th" onClick={(e) => { e.stopPropagation(); CB.pv = c.id; redrawOverlay(); }}><ClipThumb d={d} c={c} pid={CB.key.startsWith("p:") ? CB.key.slice(2) : c.pid} /><i className="num">{c.dur}</i></span>
                  <span className="grow cb-m"><b className="ellipsis" data-no-i18n="1">{c.name.replace(/\.(mp4|mov)$/i, "")}</b>
                    <i>{dis ? t("builder.clips.f." + c.st) : [wt ? t("builder.clips.f.training") : "", n ? t("studio.cb.usedN", { n }) : t("studio.cb.unused")].filter(Boolean).join(" · ")}</i></span>
                  {CB.sug.includes(c.id) ? <span className="cb-sug">{t("studio.cb.suggested")}</span> : null}
                </div>
              );
            }) : <p className="small muted" style={{ padding: 12 }}>{t("studio.cb.none")}</p>}
          </div>
        </div>
      </div>
      <div className="modal-f">
        <span className="small muted grow">{CB.sel.length > 1 ? t("studio.cb.selN", { n: CB.sel.length }) : CB.sel.length ? t("studio.cb.sel1") : gen ? t(reply ? "studio.cb.selKeep" : "studio.cb.selNone", { name: gen.name.replace(/\.(mp4|mov)$/i, "") }) : t("studio.cb.selNoneX")}</span>
        <button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button>
        <button className="btn primary" onClick={ok}>{t("common.done")}</button>
      </div>
    </>
  );
}
registerAction("clipBind", openClipBind);
