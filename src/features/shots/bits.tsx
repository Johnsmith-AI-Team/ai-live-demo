"use client";

/* 讲解画面在各步里露出来的部分：商品步的提示条和表格单元格、话术步编辑器下面的画面条、演示面板的技术阶段开关 */
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { runAct } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { isClone, prodOf } from "../../lib/model";
import { registerDemoSection } from "../../lib/slots";
import { hostOf, ownHosts, render, save, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { clipProds } from "../builder/data";
import { Room } from "../create/room";
import { undoToast } from "../library/kb-ui";
import { AI_HOLD, aiClip, canHold, genPct, linesOf, LIPS_AT, refitHold, say, secsOf, staleLines, tech, useTick, wearable, xs } from "./core";
import { applyFit, editsOf, fitOf, fitSt, fitTodo, undoFit } from "./fit";
import { openFit } from "./fit-modal";
import { HoldFrame } from "./hold";
import { ACT_IC, footArt, openShot } from "./shot-modal";

const sty = (o: Record<string, string | number>) => o as CSSProperties;
/** 商品表要不要出「讲解画面」这一列 */
export const showShots = (d: Draft) => !d.sample && !!d.host && !isClone(hostOf(d.host));

/* ---------- 商品步：提示条 ---------- */
/** 小画面：真人视频里，手上的商品一件件换 */
function Demo({ d, pids }: { d: Draft; pids: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => { if (pids.length < 2) return; const x = setInterval(() => setI((v) => v + 1), 2400); return () => clearInterval(x); }, [pids.length]);
  return <span className="sb-pic" aria-hidden="true"><HoldFrame scene="cozy" art={footArt(d)} pid={pids[i % pids.length]} act={i % 2 ? "close" : "lift"} cls="raw" /></span>;
}
export function ShotBand({ d }: { d: Draft }): ReactNode {
  const { t, label } = useTx();
  const h = hostOf(d.host), name = label(h?.name || "");
  if (!h || d.sample) return null;
  // 用的是自己的主播：有片段的商品，话术已经照画面改好，等看一眼
  if (isClone(h)) {
    const todo = fitTodo(d); if (!todo.length) return null;
    return (
      <div className="notice oh-pn sb-fit"><span className="oh-pni">{prodOf(todo[0]!)?.img ? <img src={prodOf(todo[0]!)!.img!} alt="" /> : null}<Icon n="film" /></span>
        <div className="grow"><b>{t("shots.b.fitT", { n: todo.length })}</b><span className="small muted">{t("shots.b.fitD")}</span></div>
        <button className="btn sm" onClick={() => openFit(todo[0]!)}>{t("shots.b.fitB")}</button></div>
    );
  }
  // 自己剪的片段练好了：问一句换不换，不自动换
  const ft = xs().foot, fh = ft && ft.did === d.id ? ownHosts().find((x) => x.id === ft.hid && x.img && x.status === "Ready") : undefined;
  if (ft && fh) {
    const n = ft.pids.filter((p) => d.products.includes(p)).length, fn = label(fh.name), off = () => { delete xs().foot; save(); };
    return (
      <div className="notice oh-pn"><span className="oh-pni"><img src={fh.img!} alt="" /><Icon n="check" /></span>
        <div className="grow"><b>{t("shots.b.readyT", { n })}</b><span className="small muted">{t("shots.b.readyD", { name: fn, was: name })}</span></div>
        <button className="btn sm primary" onClick={() => { off(); runAct("setHost:" + fh.id); setTimeout(() => { if (hostOf(d.host)?.id === fh.id) openFit(ft.pids[0]!); }, 60); }}>{t("shots.cut.swap", { name: fn })}</button>
        <button className="btn sm" onClick={() => { off(); render(); }}>{t("shots.b.stay", { name })}</button></div>
    );
  }
  // 公共主播手上不拿商品：想拿着、穿着讲，就用一段自己的视频做主播。剪过、在训练的不再提
  if (!d.products.length || ft || xs().holdTip) return null;
  const own = ownHosts().find((x) => x.img && x.status === "Ready"), on = own ? d.products.filter((p) => clipProds(own.id).has(p)).length : 0;
  return (
    <section className="sb">
      <Demo d={d} pids={d.products.slice(0, 5)} />
      <div className="grow">
        <b className="sb-t">{own && on ? t("shots.b.own", { n: on, name: label(own.name) }) : t("shots.b.t")}</b>
        <span className="sb-d">{own && on ? t("shots.b.ownD") : t("shots.b.d")}</span>
        <div className="sb-a">{own && on ? <button className="btn sm primary" onClick={() => runAct("setHost:" + own.id)}>{t("shots.cut.swap", { name: label(own.name) })}</button>
          : <><button className="btn sm primary" onClick={() => openShot(d.products[0]!, "cut")}><Icon n="scissors" />{t("shots.o.cut")}</button>
            <button className="link small" onClick={() => openShot(d.products[0]!, "film")}>{t("shots.o.film")}<Icon n="chev" /></button></>}</div>
      </div>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={() => { xs().holdTip = true; save(); render(); }}><Icon n="close" /></button>
    </section>
  );
}

/* ---------- 商品表：讲到它时播什么 ---------- */
export function ShotCell({ d, pid }: { d: Draft; pid: string }) {
  const { t, label } = useTx();
  const c = aiClip(d, pid), wait = !!c && c.st !== "ready", film = xs().film?.[pid]; useTick(wait, 300);
  const ft = xs().foot, own = !!ft && ft.did === d.id && ft.pids.includes(pid) && ownHosts().some((h) => h.id === ft.hid && h.status !== "Ready");
  const pct = c ? genPct(c) : 0, name = label(hostOf(d.host)?.name || "");
  return (
    <button className={`sc ${c ? (wait ? "wait" : "on") : ""}`} onClick={() => openShot(pid)}>
      <span className="sc-p" style={sty({ "--p": pct / 100 })}>{c ? <HoldFrame scene={d.scene} hid={d.host} pid={pid} act={c.ai!.acts[0]} size={c.ai!.size} pose={c.ai!.pose} /> : <Room id={d.scene || "kitchen"} fmt="p" host={d.host} />}{wait ? <i /> : null}</span>
      <span className="sc-t"><b>{c ? t("shots.c.hold", { name }) : t("shots.c.gen")}</b>
        <i>{c ? (wait ? t(c.ai!.tech === 1 && pct >= LIPS_AT ? "shots.c.lips" : "shots.c.making", { n: Math.floor(pct) }) : `AI · ${c.dur}`) : own ? t("shots.c.train") : film ? t("shots.c.film") : t("shots.c.change")}</i></span>
      <Icon n="chev" />
    </button>
  );
}
/** 自己的主播：片段旁边标话术对没对上，只提醒要看的 */
export function FitTag({ d, pid }: { d: Draft; pid: string }) {
  const { t } = useTx();
  const st = fitSt(d, pid); if (st !== "todo") return null;
  return <button className="sc-fit" onClick={() => openFit(pid)}><Icon n="edit" />{t("shots.c.fit", { n: editsOf(fitOf(d, pid)!) })}</button>;
}

/* ---------- 话术步：编辑器下面的画面条 ---------- */
export function ShotStrip({ d, pid }: { d: Draft; pid: string }) {
  const { t, label } = useTx();
  const c = aiClip(d, pid), name = label(hostOf(d.host)?.name || "");
  const stale = c ? staleLines(d, c) : [], key = stale.join(",");
  useTick(!!c && c.st !== "ready", 300);
  // 话术改了：只重做变了的那几句，做完说一声
  useEffect(() => { if (!c || !key) return; const x = setTimeout(() => { refitHold(d, c); say("refit", { n: key.split(",").length }); }, 1800); return () => clearTimeout(x); }, [c, key, d]);
  if (c) {
    const ls = linesOf(d, pid);
    return (
      <div className="ss"><span className="ss-h"><b>{t("shots.strip.t")}</b><i>{c.st !== "ready" ? t("shots.c.making", { n: Math.floor(genPct(c)) }) : stale.length ? t("shots.strip.re", { n: stale.length }) : t("shots.strip.follow")}</i></span>
        <div className="ss-r">{ls.map((l, i) => { const a = c.ai!.acts[i] || "wide", w = stale.includes(i) || c.st !== "ready"; return (
          <button key={i} className={`ss-c ${w ? "wait" : ""}`} style={sty({ flexGrow: secsOf(l), "--i": i })} title={l} onClick={() => openShot(pid, "ai")}><span className="ss-p"><HoldFrame scene={d.scene} hid={d.host} pid={pid} act={a} size={c.ai!.size} pose={c.ai!.pose} /></span><em><Icon n={ACT_IC[a]} />{t("shots.a." + a)}</em></button>); })}</div></div>
    );
  }
  const st = fitSt(d, pid);
  if (st !== "none") {
    const f = fitOf(d, pid)!, n = editsOf(f);
    const back = () => { undoFit(d, [pid]); render(); undoToast(m("shots.strip.back"), () => { applyFit(d, [pid]); render(); }); };
    return (
      <div className={`ss ${st}`}><span className="ss-h"><b>{t("shots.strip.real", { name })}</b><i>{st === "todo" ? t("shots.strip.todo", { n }) : st === "ok" ? t("shots.strip.ok") : t("shots.strip.keep")}</i>
        {st === "todo" ? <button className="btn sm primary" onClick={() => openFit(pid)}>{t("shots.strip.see")}</button> : n ? <button className="link small" onClick={st === "ok" ? back : () => openFit(pid)}>{t(st === "ok" ? "shots.strip.undo" : "shots.strip.see")}</button> : null}</span>
        <div className="ss-r">{f.beats.map((b, i) => (
          <button key={i} className={`ss-c ${st === "todo" && b.st !== "ok" ? "warn" : ""}`} style={sty({ flexGrow: b.secs, "--i": i })} title={b.say} onClick={() => openFit(pid)}><span className="ss-p"><HoldFrame scene="cozy" art={2} pid={pid} act={b.act} cls="raw" /></span><em>{t("shots.see." + b.see)}</em></button>))}
          {f.rest.length ? <span className="ss-c gen" style={sty({ flexGrow: f.rest.reduce((a, l) => a + secsOf(l), 0) })}><em>{t("shots.fit.gen")}</em></span> : null}</div></div>
    );
  }
  if (!showShots(d)) return null;
  return (
    <div className="ss none"><span className="ss-h"><b>{t("shots.strip.t")}</b><i>{t("shots.strip.gen")}</i>
      <button className="btn sm" onClick={() => openShot(pid, canHold(d, pid) && !wearable(pid) ? "ai" : "pick")}>{canHold(d, pid) && !wearable(pid) ? <><Icon n="sparkle" />{t("shots.strip.hold", { name })}</> : t("shots.strip.pick")}</button></span></div>
  );
}

/* ---------- 演示面板：AI 拿着讲的三个阶段，界面一样，等的时间不一样 ---------- */
function TechDemo() {
  useApp();
  const { t } = useTx();
  return (
    <div className="v15-demo-sec"><span className="v15-demo-lbl">{t("shots.tech.t")}</span>
      <div className="v15-demo-chips">{[1, 2, 3].map((k) => <button key={k} className={`v15-chip ${tech() === k ? "on" : ""}`} onClick={() => { xs().tech = k; save(); render(); say("tech.s" + k); }}>{t("shots.tech.k" + k)}</button>)}</div></div>
  );
}
if (AI_HOLD) registerDemoSection("top", 30, TechDemo);
