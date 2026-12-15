"use client";

/* 弹窗「话术跟着画面走」：左边播真人片段，右边一段画面对一句话；改掉的那句划掉、写上新的 */
import { type CSSProperties, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { prodOf } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { hostOf, render } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Room } from "../create/room";
import { cur } from "../sections/core";
import { PImg } from "../sections/ui";
import { secsOf } from "./core";
import { applyFit, editsOf, fitOf, fitSt, fitTodo, keepBase, undoFit } from "./fit";
import { HoldFrame } from "./hold";

const sty = (o: Record<string, string | number>) => o as CSSProperties;
export function openFit(pid: string) {
  const d = cur(); if (!d || fitSt(d, pid) === "none") return;
  const todo = fitTodo(d), list = todo.includes(pid) ? [pid, ...todo.filter((x) => x !== pid)] : [pid];
  openModal(() => <FitModal key={pid} d={d} list={list} />, "sh-mod ft-mod");
}
registerAction("openFit", (p) => openFit(p));

function FitModal({ d, list }: { d: Draft; list: string[] }) {
  const { t, label } = useTx();
  const [pid, setPid] = useState(list[0]!);
  const f = fitOf(d, pid)!, name = label(hostOf(d.host)?.name || ""), p = prodOf(pid)!;
  const all = [...f.beats.map((b) => b.say), ...f.rest], tot = all.reduce((a, l) => a + secsOf(l), 0);
  const [tm, setTm] = useState(0);
  useEffect(() => { const x = setInterval(() => setTm((v) => (v + 0.14) % tot), 140); return () => clearInterval(x); }, [tot, pid]);
  let i = 0, u = tm; while (i < all.length - 1 && u >= secsOf(all[i]!)) { u -= secsOf(all[i]!); i++; }
  const jump = (k: number) => setTm(all.slice(0, k).reduce((a, l) => a + secsOf(l), 0) + 0.01);
  const beat = f.beats[i], n = editsOf(f);
  const undo = (pids: string[]) => ({ label: m("shots.fit.undo"), on: () => { undoFit(d, pids); render(); } });
  const use = () => { applyFit(d, list); closeOverlay(); render(); toast(m("shots.fit.used", { n: list.length }), undo(list)); };
  const keep = () => { keepBase(d, list); closeOverlay(); render(); toast(m("shots.fit.kept"), undo(list)); };
  return (
    <>
      <div className="sh-h"><PImg p={p} cls="sh-hp" /><div className="grow"><h2>{t("shots.fit.title")}</h2><span className="small muted">{t("shots.fit.sub", { name })}</span></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="sh-b">
        <div className={`sh-stage ${beat ? "l-foot" : "l-gen"}`}>
          <div className={`sh-l ${beat ? "" : "on"}`}><Room id={d.scene === "own" ? "cozy" : d.scene || "cozy"} fmt="p" host="jamie" /></div>
          <div className={`sh-l ${beat ? "on" : ""}`}><HoldFrame scene="cozy" art={2} pid={pid} act={beat?.act || "wide"} cls="raw" /></div>
          <span className="sh-who" key={beat ? "a" : "b"}><i><Icon n={beat ? "video" : "user"} /></i>{beat ? t("shots.see." + beat.see) : t("shots.fit.gen")}</span>
          <span className="sh-pb" aria-hidden="true">{all.map((l, k) => <i key={k} className={k >= f.beats.length ? "g" : ""} style={{ flex: secsOf(l) }}><u style={{ transform: `scaleX(${k < i ? 1 : k === i ? Math.min(1, u / secsOf(l)) : 0})` }} /></i>)}</span>
          <span className="sh-cap" key={pid + i} data-no-i18n="1">{all[i]}</span>
        </div>
        <div className="sh-r" key={pid}>
          <div className="grow sh-rs">
            {list.length > 1 ? <div className="sh-strip tabs">{list.map((x, k) => <span key={x} className={`sh-si in ${x === pid ? "cur" : ""}`} style={sty({ "--i": k })}><button title={prodOf(x)?.name} onClick={() => { setPid(x); setTm(0); }}><img src={prodOf(x)?.img} alt={prodOf(x)?.name || ""} /></button></span>)}</div> : null}
            <h3 className="ft-sum">{n ? t("shots.fit.sum", { n }) : t("shots.fit.same")}</h3>
            <div className="ft-rows">
              {f.beats.map((b, k) => (
                <button key={k} className={`ft-row ${b.st} ${k === i ? "on" : ""}`} style={sty({ "--i": k })} onClick={() => jump(k)}>
                  <span className="ft-pic"><HoldFrame scene="cozy" art={2} pid={pid} act={b.act} cls="raw" /></span>
                  <span className="ft-see">{t("shots.see." + b.see)}<i className="num">{t("shots.secs", { n: Math.round(b.secs) })}</i></span>
                  <span className="ft-ln" aria-hidden="true"><i /><b><Icon n="check" /></b></span>
                  <span className="grow ft-tx" data-no-i18n="1">{b.st === "new" ? <s>{b.old}</s> : null}<span>{b.st === "ok" ? b.say : b.say.split(" ").map((w, j) => <span key={j} className="ft-w" style={sty({ "--j": j })}>{w} </span>)}</span></span>
                  {b.st !== "ok" ? <em>{t("shots.fit.t." + b.st)}</em> : null}
                </button>
              ))}
              {f.rest.length ? (
                <button className={`ft-row rest ${i >= f.beats.length ? "on" : ""}`} style={sty({ "--i": f.beats.length })} onClick={() => jump(f.beats.length)}>
                  <span className="ft-pic"><Room id="cozy" fmt="p" host="jamie" /></span><span className="ft-see">{t("shots.fit.gen")}</span>
                  <span className="ft-ln" aria-hidden="true"><i /><b><Icon n="check" /></b></span>
                  <span className="grow ft-tx" data-no-i18n="1">{f.rest.join(" ")}</span><em>{t("shots.fit.t.rest")}</em>
                </button>
              ) : null}
            </div>
          </div>
          <div className="sh-f"><button className="btn ghost" onClick={keep}>{t("shots.fit.keep")}</button><button className="btn primary" onClick={use}>{t(list.length > 1 ? "shots.fit.useN" : "shots.fit.use", { n: list.length })}</button></div>
        </div>
      </div>
    </>
  );
}
