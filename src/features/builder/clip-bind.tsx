"use client";

/* 绑定主播片段：商品、插播共用一个窗口（主动互动不换画面，不绑）。
   一个元素可以绑多段，按片段库顺序排进讲解；一段片段也可以绑到多处。没绑时播通用片段。
   问答不直接绑（会议 6.4）：默认按问题自动挑；这里「换一段」只选一段，把这个问法记到那段片段上，以后这么问都播它。 */
import { useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { askedClip, type Clip, clipSecs, clipsFor, clipsOfEl, clipUsable, idleClips, linksOf, pickClip, prodOf, setAsk, setClipLinks, whatOf } from "../../lib/model";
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

const CB = { key: "", sel: [] as string[], q: "", pv: "" as string, sug: [] as string[], top: [] as string[], d: null as Draft | null, back: null as (() => void) | null };
/** ctx：从片段库打开时带上草稿（主播页没有直播）和关掉后回到片段库 */
export function openClipBind(key: string, ctx?: { d?: Draft; back?: () => void }) {
  const d = ctx?.d || cur(); if (!d || !d.host) return;
  CB.d = ctx?.d || null; CB.back = ctx?.back || null;
  if (key.startsWith("q:")) {
    const qa = qaOf(d).find((x) => x.id === key.slice(2)); if (!qa) return;
    const mine = askedClip(d, qa.q), auto = qaAuto(d, key).c, pid = qa.prods?.[0];
    const top = pid ? pool(d).filter((c) => linksOf(c).includes("p:" + pid)).map((c) => c.id) : [];
    Object.assign(CB, { key, sel: mine ? [mine.id] : [], q: "", pv: mine?.id || auto?.id || top[0] || pool(d).find(clipUsable)?.id || "", sug: [], top });
    openModal(() => <ClipBind />, "cb-modal");
    return;
  }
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
/** 不算手动指定时，按问题会挑到哪段 */
const qaAuto = (d: Draft, key: string) => { const qa = qaOf(d).find((x) => x.id === key.slice(2)); return qa ? pickClip(d, [qa.q, ...qa.sim], qa.prods?.[0], true) : { c: null, how: "keep" as const, pid: null }; };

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
  const d = CB.d || cur(); if (!d) return null;
  const all = pool(d), q = CB.q.trim().toLowerCase();
  const done = () => { closeOverlay(); const b = CB.back; CB.back = null; CB.d = null; if (b) b(); };
  const rk = (c: Clip) => (CB.top.includes(c.id) ? 0 : c.st === "ready" ? 1 : clipUsable(c) ? 2 : 3);
  const list = all.filter((c) => !q || c.name.toLowerCase().includes(q)).sort((a, b) => rk(a) - rk(b));
  // 不绑时播什么：问答接着播当前商品（它关联的第一个商品）的片段，商品、插播播通用片段
  const reply = CB.key.startsWith("q:"), qp = reply ? qaOf(d).find((x) => x.id === CB.key.slice(2))?.prods?.[0] : null;
  const gen = idleClips(d, CB.key, qp)[0], pv = all.find((c) => c.id === CB.pv);
  const tog = (c: Clip) => { if (!clipUsable(c)) return; CB.sel = reply ? (CB.sel[0] === c.id ? [] : [c.id]) : CB.sel.includes(c.id) ? CB.sel.filter((x) => x !== c.id) : [...CB.sel, c.id]; CB.pv = c.id; redrawOverlay(); };
  const others = (c: Clip) => linksOf(c).filter((k) => k !== CB.key).length;
  const nm = (c: Clip) => c.name.replace(/\.(mp4|mov)$/i, "");
  const qa = reply ? qaOf(d).find((x) => x.id === CB.key.slice(2)) : undefined, auto = reply ? qaAuto(d, CB.key) : null;
  const ok = () => {
    if (reply) {
      if (qa) setAsk(d, qa.q, CB.sel[0] || null);
      const c = all.find((x) => x.id === CB.sel[0]);
      save(d); done(); render(); toast(c ? m("studio.cb.askSaved", { name: nm(c) }) : m("studio.cb.askCleared"));
      return;
    }
    setClipLinks(d, CB.key, CB.sel); save(d); done(); render();
    toast(CB.sel.length ? m("studio.cb.saved", { n: CB.sel.length }) : m("studio.cb.useGeneral"));
  };
  // 问答：每段写上属于哪件商品、拍的是什么，方便挑
  const meta = (c: Clip) => { const p = linksOf(c).find((k) => k.startsWith("p:")); return [p ? prodOf(p.slice(2))?.name || "" : "", whatOf(c)].filter(Boolean).join(" · "); };
  return (
    <>
      <div className="modal-h"><div style={{ minWidth: 0 }}><h2 style={{ fontSize: 18 }}>{t(reply ? "studio.cb.qTitle" : "studio.cb.title")}</h2><p className="small muted ellipsis" data-no-i18n="1" style={{ marginTop: 4 }}>{elName(d, CB.key, t, label)}</p>{reply ? null : <p className="small muted cb-all"><Icon n="info" />{t("studio.cb.allLives")}</p>}</div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b cb-b">
        <Preview key={pv ? pv.id : "none"} d={d} c={pv} />
        <div className="cb-r">
          <div className="search"><Icon n="search" /><input className="input" placeholder={t("studio.cb.search")} value={CB.q} onChange={(e) => { CB.q = e.target.value; redrawOverlay(); }} /></div>
          <div className="cb-l">
            {reply ? (
              <div className={`cb-row cb-auto ${CB.sel.length ? "" : "on"}`} role="radio" aria-checked={!CB.sel.length} onClick={() => { CB.sel = []; CB.pv = auto?.c?.id || gen?.id || CB.pv; redrawOverlay(); }}>
                <span className={`s5-cb cb-rd ${CB.sel.length ? "" : "on"}`}><Icon n="check" /></span>
                <span className="cb-th cb-ai"><Icon n="wand" /></span>
                <span className="grow cb-m"><b>{t("studio.cb.auto")}</b>
                  <i data-no-i18n="1">{auto?.c ? t("studio.cb.autoNow", { name: nm(auto.c), what: whatOf(auto.c) }) : gen ? t("studio.cb.autoKeep", { name: nm(gen) }) : t("studio.noClipHost")}</i></span>
              </div>
            ) : null}
            {list.length ? list.map((c) => {
              const on = CB.sel.includes(c.id), n = others(c), dis = !clipUsable(c), wt = c.st !== "ready" && !dis;
              return (
                <div key={c.id} className={`cb-row ${on ? "on" : ""} ${dis ? "dis" : ""} ${CB.pv === c.id ? "pv" : ""}`} role={reply ? "radio" : "checkbox"} aria-checked={on} onClick={() => (dis ? (CB.pv = c.id, redrawOverlay()) : tog(c))}>
                  <span className={`s5-cb ${reply ? "cb-rd" : ""} ${on ? "on" : ""}`}><Icon n="check" /></span>
                  <span className="cb-th" onClick={(e) => { e.stopPropagation(); CB.pv = c.id; redrawOverlay(); }}><ClipThumb d={d} c={c} pid={CB.key.startsWith("p:") ? CB.key.slice(2) : c.pid} /><i className="num">{c.dur}</i></span>
                  <span className="grow cb-m"><b className="ellipsis" data-no-i18n="1">{c.name.replace(/\.(mp4|mov)$/i, "")}</b>
                    <i data-no-i18n={reply ? "1" : undefined}>{dis ? t("builder.clips.f." + c.st) : reply ? [wt ? t("builder.clips.f.training") : "", meta(c)].filter(Boolean).join(" · ") : [wt ? t("builder.clips.f.training") : "", n ? t("studio.cb.usedN", { n }) : t("studio.cb.unused")].filter(Boolean).join(" · ")}</i></span>
                  {reply && CB.top.includes(c.id) ? <span className="cb-sug">{t("studio.cb.thisProd")}</span> : null}
                  {CB.sug.includes(c.id) ? <span className="cb-sug">{t("studio.cb.suggested")}</span> : null}
                </div>
              );
            }) : <p className="small muted" style={{ padding: 12 }}>{t("studio.cb.none")}</p>}
          </div>
        </div>
      </div>
      <div className="modal-f">
        <span className="small muted grow">{reply ? t(CB.sel.length ? "studio.cb.askHint" : "studio.cb.autoHint") : CB.sel.length > 1 ? t("studio.cb.selN", { n: CB.sel.length }) : CB.sel.length ? t("studio.cb.sel1") : gen ? t("studio.cb.selNone", { name: gen.name.replace(/\.(mp4|mov)$/i, "") }) : t("studio.cb.selNoneX")}</span>
        <button className="btn" onClick={done}>{t("common.cancel")}</button>
        <button className="btn primary" onClick={ok}>{t("common.done")}</button>
      </div>
    </>
  );
}
registerAction("clipBind", (k) => openClipBind(k));
