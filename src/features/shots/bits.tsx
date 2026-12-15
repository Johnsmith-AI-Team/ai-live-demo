"use client";

/* 讲解画面在各步里露出来的部分：默认不说话，有事才出（商品步的入口和状态、话术步的一行提示、演示面板的技术阶段开关） */
import { type CSSProperties, type ReactNode, useEffect } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { clipsOfEl, cloneOn, isClone } from "../../lib/model";
import { registerDemoSection } from "../../lib/slots";
import { hostOf, ownHosts, render, save, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { AI_HOLD, aiClip, genPct, linesOf, refitHold, say, secsOf, staleLines, tech, useTick, xs } from "./core";
import { editsOf, fitOf, fitSt } from "./fit";
import { openFit } from "./fit-modal";
import { HoldFrame } from "./hold";
import { ACT_IC, openShot, swapHost } from "./shot-modal";

const sty = (o: Record<string, string | number>) => o as CSSProperties;
/* ---------- 商品步 ----------
   默认（播通用画面）什么都不说：换成真人片段就得换主播，是整场的事，不按商品一件件问。
   只留三处：工具栏一个入口、片段练好了问一句换不换、在训练或等对方拍的商品多几个字。 */
/** 片段剪好了、还在训练 */
const footOn = (d: Draft) => { const ft = xs().foot; return ft && ft.did === d.id ? ft : undefined; };
/** 工具栏入口：这场还没有真人片段时才出 */
export function ShotEntry({ d }: { d: Draft }) {
  const { t } = useTx();
  if (d.sample || !d.host || !d.products.length || footOn(d) || (cloneOn(d) && d.products.some((p) => clipsOfEl(d, "p:" + p).length))) return null;
  return <button className="btn sm ghost sh-in" onClick={() => openShot(d.products[0]!, "pick", true)}><Icon n="film" />{t("shots.entry")}</button>;
}
/** 自己剪的片段练好了：问一句换不换，不自动换 */
export function ShotReady({ d }: { d: Draft }): ReactNode {
  const { t, label } = useTx();
  const h = hostOf(d.host), ft = footOn(d), fh = ft ? ownHosts().find((x) => x.id === ft.hid && x.img && x.status === "Ready") : undefined;
  if (!h || d.sample || isClone(h) || !ft || !fh) return null;
  const pids = ft.pids.filter((p) => d.products.includes(p)), fn = label(fh.name), name = label(h.name), off = () => { delete xs().foot; save(); };
  return (
    <div className="notice oh-pn"><span className="oh-pni"><img src={fh.img!} alt="" /><Icon n="check" /></span>
      <div className="grow"><b>{t("shots.b.readyT", { n: pids.length })}</b><span className="small muted">{t("shots.b.readyD", { name: fn, was: name })}</span></div>
      <button className="btn sm primary" onClick={() => { off(); swapHost(d, fh.id, pids); }}>{t("shots.cut.swap", { name: fn })}</button>
      <button className="btn sm" onClick={() => { off(); render(); }}>{t("shots.b.stay", { name })}</button></div>
  );
}
/** 商品名下面多几个字：只有片段在训练、在等对方拍的商品才有 */
export function ShotTag({ d, pid }: { d: Draft; pid: string }) {
  const { t } = useTx();
  if (d.sample || cloneOn(d)) return null;
  const ft = footOn(d);
  if (ft?.pids.includes(pid) && ownHosts().some((h) => h.id === ft.hid && h.status !== "Ready")) return <em className="sh-tag"><i />{t("shots.c.train")}</em>;
  if (xs().film?.[pid]) return <button className="sh-tag" onClick={() => openShot(pid, "film")}><i />{t("shots.c.film")}</button>;
  return null;
}

/* ---------- 话术步 ---------- */
export function ShotStrip({ d, pid }: { d: Draft; pid: string }) {
  const { t } = useTx();
  const c = aiClip(d, pid);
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
  // 真人片段：话术和画面对不上、还没处理时出一行，处理完就收起
  if (fitSt(d, pid) !== "todo") return null;
  return <button className="ss-fit" onClick={() => openFit(pid)}><Icon n="film" /><span>{t("shots.strip.todo", { n: editsOf(fitOf(d, pid)!) })}</span><b>{t("shots.strip.see")}<Icon n="chev" /></b></button>;
}
/** 话术清单里的小点：这件还没处理 */
export const FitDot = ({ d, pid }: { d: Draft; pid: string }) => { const { t } = useTx(); return fitSt(d, pid) === "todo" ? <i className="ss-dot" title={t("shots.strip.dot")} /> : null; };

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
