"use client";

/* 中控台（#/control/<id>，原型 v15-s7.js「4. 中控台」）：和配置页同一套外壳；
   准备中 → 分步进度（失败时单步重试）；直播中 → 左栏手机画面、暂停 / 下一品和推流状态，右边一行指标、讲解顺序、评论；自动关播在顶栏时钟旁；其余状态给一张说明卡。 */
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { Plat, PlatMark } from "../../components/plat";
import { brkAfter, stratOf } from "../sections/product-overlays";
import { BREAKS } from "../builder/art";
import { registerAction, runAct } from "../../lib/actions";
import { INTERACTION_MODES } from "../../lib/data";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { defEnd, endAtOf, liveIdOf, money, prodOf } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { registerDemoSection } from "../../lib/slots";
import { byId, chargeMins, draftOf, liveOver, mkSession, now, render, S, save, useApp, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { BuilderFrame } from "../builder";
import { Shell } from "../shell/shell";
import { b2first, Phone, ProdImg } from "./bits";
import { curDraft, PF, stepsOf, subOf, streamOf, usePrep, whyMsg } from "./golive";
import { reply, rulesOf } from "./reply";
import { CT, CTL, END, type FeedItem } from "./state";
import { SETUP_LATE } from "../shell/clock";

export { beginLive } from "./golive";


/* ---------- 小工具 ---------- */
const pad2 = (n: number) => String(n).padStart(2, "0");
export const queueOf = (d: Draft) => d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled !== false);
export const elapsed = (d: Draft) => { const s = Math.max(0, Math.floor((now() - (d.liveStart || now())) / 1000)); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(pad2).join(":"); };
export const hm = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });
export const hms = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit", second: "2-digit" });
const endsOf = (d: Draft) => (d.autoEnd as string) || defEnd();
const endsAt = (d: Draft) => endAtOf(endsOf(d)) ?? (/^\d+$/.test(endsOf(d)) ? (d.liveStart || now()) + Number(endsOf(d)) * 60e3 : null);
const TZS: [string, string][] = [["Singapore", "Asia/Singapore"], ["Malaysia", "Asia/Kuala_Lumpur"], ["Philippines", "Asia/Manila"], ["Taiwan", "Asia/Taipei"], ["Thailand", "Asia/Bangkok"], ["Vietnam", "Asia/Ho_Chi_Minh"], ["Indonesia", "Asia/Jakarta"], ["Brazil", "America/Sao_Paulo"], ["United Kingdom", "Europe/London"], ["US", "America/Los_Angeles"], ["United States", "America/Los_Angeles"]];
const inTz = (t: string, d: Draft) => new Date(t).toLocaleString(uiLocale(), { timeZone: (TZS.find((z) => `${d.region || ""} ${d.shop || ""}`.includes(z[0])) || TZS[0]!)[1], weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const USERS = ["nora.b", "kai_88", "lena.v", "tom_k", "ivy.s", "ray.c", "ana.p", "zoe_m", "mia_lee", "jonny.k"];
const poolOf = (d: Draft): [string, string][] => {
  const ps = d.products.map((p) => (prodOf(p)?.name || "").toLowerCase());
  const qs = ["hello everyone!", "is there a discount today?", "how long does shipping take?", "can I return it if it doesn't fit?", "can I pay cash on delivery?", "who makes these?"];
  ps.slice(0, 4).forEach((n, i) => qs.splice(1 + i * 2, 0, [`does the ${n} come in black?`, `is the ${n} worth it?`, `how much is the ${n}?`, `what is the ${n} made of?`][i % 4]!));
  return qs.map((q, i) => [USERS[i % USERS.length]!, q]);
};
function ctSeed(d: Draft) {
  if (CT.did === d.id) return;
  Object.assign(CT, { did: d.id, feed: [], k: 0, pop: null, t: 0, to: null });
  SAY.v = "";
  poolOf(d).slice(0, 3).forEach(([u, q]) => { const r = reply(d, u, q); CT.feed.unshift(Object.assign({ k: CT.k++, u, q, st: "ok" as const }, r)); });
}
const comments = () => CT.feed.filter((c) => !c.sys);
/** 评论框里还没发出去的那句：暂停、切商品会整页重绘，输入框重新挂载时接着用 */
const SAY = { v: "" };
/** 手机画面右上角的观看人数，和指标条是同一个数 */
const kfmt = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n));
const okCount = () => comments().filter((c) => c.st === "ok" && c.kind !== "none").length;
const SRC: Record<string, string> = { qa: "qa", ai: "ai", talk: "talk", fb: "fb", none: "none", human: "human" };

/* 直播中的每秒刷新：原型直接改 DOM（#elapsed、弹幕列表），不走整页重绘。
   这里用一个独立的小订阅，顶栏时钟和弹幕各自跟着刷新；计时器仍在 LiveView 里，整页重绘时从 0 重新数。 */
let liveVer = 0;
const liveSubs = new Set<() => void>();
const liveEmit = () => { liveVer++; liveSubs.forEach((f) => f()); };
const useLive = () => useSyncExternalStore((f) => { liveSubs.add(f); return () => { liveSubs.delete(f); }; }, () => liveVer, () => liveVer);

/* ---------- 顶栏右侧 ---------- */
function CtlHead({ d }: { d: Draft }) {
  const { t } = useTx();
  useLive();
  const pf = PF(d);
  // 刚开播的那一下：时钟轻轻弹出来（ControlPage 按直播状态给了 key，这里只在挂载时取一次）
  const [enter] = useState(CTL.enter);
  if (d.live === "live") return (
    <>
      <div className={`s7-clk ${enter ? "in" : ""}`}><span className="s7-ld" />{t("control.live")}<b className="num" id="elapsed">{elapsed(d)}</b>{d.testLive ? <i className="s7-tst">{t("control.testLive")}</i> : null}</div>
      <button className="s7-endc" onClick={() => runAct("s7Ends")} title={t("control.change")}><Icon n="clock" /><span>{t("control.autoEnd")}</span><b data-no-i18n="1"><EndsText d={d} /></b><Icon n="chevd" /></button>
      <button className="btn" onClick={() => runAct("s7View")}><Icon n="external" />{t("control.viewOn", { pf })}</button>
      <button className="btn s7-endb" onClick={() => runAct("s7End")}><Icon n="power" />{t("control.endLive")}</button>
    </>
  );
  if (d.live === "preparing") return <div className="s7-clk prep"><span className="s7-spin" />{t("control.starting")}</div>;
  if (d.live === "error" && d.prep) return <div className="s7-clk bad"><Icon n="alert" />{t("control.didntStart")}</div>;
  return null;
}

/* ---------- 直播中 ---------- */
function FeedRow({ c, now: cutNow }: { c: FeedItem; now?: boolean }) {
  const { t } = useTx();
  // 原型 paintFeed 画完就把 fresh 清掉：入场动画只播一次，之后重绘不再重播
  useEffect(() => { c.fresh = false; }, [c]);
  if (c.sys) return (
    <div className={`s7-cm say ${c.fresh ? "in" : ""}`}><div className="av"><Icon n="mic" /></div><div className="grow">
      <div className="s7-cr say"><span className="s7-src say">{t("control.src.say")}</span><span data-no-i18n="1">{c.a}</span></div>
      <span className={`s7-sayst ${c.st === "wait" ? "q" : c.said ? "" : "on"}`}>{c.st === "wait" ? <><span className="s7-dots"><i /><i /><i /></span>{t("control.say.queued")}</> : c.said ? <><Icon n="check" />{t("control.say.done")}</> : <><span className="s7-ld" />{t("control.say.now")}</>}</span>
    </div></div>
  );
  const pick = () => { CT.to = CT.to === c.k ? null : c.k; liveEmit(); setTimeout(() => (document.getElementById("s7say") as HTMLInputElement | null)?.focus()); };
  return (
    <div className={`s7-cm ${c.fresh ? "in" : ""} ${CT.to === c.k ? "to" : ""} ${c.kind === "none" && c.st === "ok" ? "miss" : ""}`}><div className="av">{c.u[0]!.toUpperCase()}</div><div className="grow"><div className="s7-cq"><b data-no-i18n="1">{c.u}</b> <span data-no-i18n="1">{c.q}</span>{c.st === "ok" ? <button className="s7-rpl" onClick={pick}>{t("control.say.reply")}</button> : null}</div>
      {c.st === "wait" ? <div className="s7-cr wait"><span className="s7-dots"><i /><i /><i /></span>{t(cutNow ? "control.replying" : "control.replyNext")}</div>
        : c.kind === "none" ? <div className="s7-cr none"><span className="s7-src none">{t("control.src.none")}</span>{c.why ? t("control.noneWhy." + (c.why.startsWith("Replies") ? "off" : "qa")) : ""}</div>
          : <div className="s7-cr"><span className={`s7-src ${c.kind}`}>{t("control.src." + (c.kind === "ai" && c.src ? c.src : SRC[c.kind || "fb"] || "fb"))}</span><span data-no-i18n="1">{c.a}</span></div>}
      {c.st === "ok" && c.clip ? <div className="s7-cfoot"><Icon n="film" /><span>{t("control.clipTo")}</span><b data-no-i18n="1">{c.clip}</b><i data-no-i18n="1">{c.cw}</i></div> : null}
      {c.st === "ok" && c.pub ? <div className="s7-cr pub"><span className="s7-src pub"><Icon n="chat" />{t("scripts.ia.pubChip")}</span><span data-no-i18n="1">{c.pub}</span></div> : null}
    </div></div>
  );
}

/** 评论区底部：人工回复某条评论，或者让主播临时插播一句。都排在当前这句之后（规则设成「马上打断」时立刻播） */
function SayBox({ d }: { d: Draft }) {
  const { t } = useTx();
  const [v, setV0] = useState(SAY.v);
  const setV = (x: string) => { SAY.v = x; setV0(x); };
  const to = CT.to === null ? null : CT.feed.find((c) => c.k === CT.to) || null;
  const cutNow = rulesOf(d).cut === "now";
  const send = () => {
    const a = v.trim();
    if (!a) { toast(m("control.say.empty")); return; }
    const delay = cutNow ? 700 : 2400;
    if (to) {
      Object.assign(to, { kind: "human", a, st: "wait", why: undefined });
      CT.to = null; setV(""); liveEmit();
      setTimeout(() => { to.st = "ok"; liveEmit(); }, delay);
      toast(m("control.say.toastReply", { u: { l: to.u } }));
      return;
    }
    const c: FeedItem = { k: CT.k++, u: "", q: "", sys: true, kind: "say", a, st: "wait", fresh: true };
    CT.feed.unshift(c); setV(""); liveEmit();
    setTimeout(() => { c.st = "ok"; liveEmit(); }, delay);
    setTimeout(() => { c.said = true; liveEmit(); }, delay + 3200);
    if (!cutNow) toast(m("control.say.toastSay"));
  };
  return (
    <div className={`s7-say ${to ? "to" : ""}`}>
      {to ? <div className="s7-sayto"><span className="grow ellipsis">{t("control.say.to", { u: to.u })}<em data-no-i18n="1">{to.q}</em></span><button className="btn xs icon ghost" aria-label={t("common.cancel")} onClick={() => { CT.to = null; liveEmit(); }}><Icon n="close" /></button></div> : null}
      <div className="s7-sayr">
        <Icon n={to ? "chat" : "mic"} />
        <input id="s7say" className="grow" value={v} maxLength={140} placeholder={t(to ? "control.say.phTo" : "control.say.ph")} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) send(); if (e.key === "Escape" && to) { CT.to = null; liveEmit(); } }} />
        <button className="btn sm primary" disabled={!v.trim()} onClick={send}>{t(to ? "control.say.send" : "control.say.go")}</button>
      </div>
    </div>
  );
}

/** 指标数字：值变了才播一次上浮，整页重绘（重新挂载）时不播 */
function Tick({ v, attr }: { v: ReactNode; attr?: Record<string, string> }) {
  const prev = useRef(v);
  const ch = prev.current !== v;
  useEffect(() => { prev.current = v; });
  return <b key={String(v)} className={`num ${ch ? "tk" : ""}`} {...attr}>{v}</b>;
}

/** 讲解顺序列表的滚动位置：整页重绘会重新挂载，这里记住位置；切了商品再把当前那一行带进视野 */
const VIEW = { ol: 0, idx: -1 };

function LiveView({ d }: { d: Draft }) {
  const { t, label } = useTx();
  const [tk, setTk] = useState(0);
  useLive();
  const [phoneC, setPhoneC] = useState<{ u: string; q: string } | null>(null);
  // 入场只在这次挂载里播：之后每秒的刷新不会把动画掐掉
  const [enter] = useState(CTL.enter);
  const olRef = useRef<HTMLDivElement>(null);
  ctSeed(d);
  useLayoutEffect(() => {
    const ol = olRef.current;
    if (ol) {
      ol.scrollTop = VIEW.ol;
      const n = ol.querySelector<HTMLElement>(".s7-or.now");
      if (n && VIEW.idx !== CTL.idx) {
        const top = n.offsetTop, bot = top + n.offsetHeight;
        if (top < ol.scrollTop) ol.scrollTop = top - 8;
        else if (bot > ol.scrollTop + ol.clientHeight) ol.scrollTop = bot - ol.clientHeight + 8;
      }
      VIEW.ol = ol.scrollTop; VIEW.idx = CTL.idx;
    }
    // 刚开播：手机从开播页的位置滑到中控左栏，同一台手机亮起来
    const from = CTL.from; CTL.from = null;
    const el = document.getElementById("phone");
    if (!enter || !from || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = el.getBoundingClientRect();
    if (!to.width) return;
    el.animate([
      { transform: `translate(${from.x + from.w / 2 - (to.left + to.width / 2)}px, ${from.y + from.h / 2 - (to.top + to.height / 2)}px) scale(${from.w / to.width})` },
      { transform: "none" },
    ], { duration: 780, easing: "cubic-bezier(.22,.8,.2,1)" });
  }, [enter]);
  // 原型 startControlLoop：每秒走一次；每次整页重绘都从 0 重新数
  useEffect(() => {
    const id = d.id; let n = 0;
    const timer = setInterval(() => {
      const x = draftOf(id);
      if (!x || x.live !== "live") { clearInterval(timer); return; }
      n++;
      if (n % 3 === 0) CT.v = Math.max(300, CT.v + Math.round((Math.random() - 0.35) * 40));
      if (n % 4 === 1) CT.likes += Math.floor(Math.random() * 7);
      if (n % 6 === 3) {
        const pool = poolOf(x), [u, q] = pool[CT.k % pool.length]!;
        const c: FeedItem = { k: CT.k++, u, q, st: "wait", fresh: true }; CT.feed.unshift(c);
        setPhoneC({ u, q });
        setTimeout(() => { Object.assign(c, reply(x, u, q), { st: "ok" }); liveEmit(); }, rulesOf(x).cut === "now" ? 900 : 2200);
      }
      setTk(n); liveEmit();
    }, 1000);
    return () => clearInterval(timer);
  }, [d.id]);
  const pf = PF(d), q = queueOf(d);
  if (CTL.idx >= q.length) CTL.idx = 0;
  const pid = q[CTL.idx]!, bagOff = d.bag === false && pf === "Shopee";
  const ok = okCount();
  // 没回复上的评论（只用匹配问答、或者关了回复时会有）：最早的排最后
  const miss = CT.feed.slice(0, 30).filter((c) => !c.sys && c.st === "ok" && c.kind === "none");
  // 观看和点赞是平台报的数，标签旁带平台图标；评论和回复率是这边自己数的
  const metric = (l: string, v: ReactNode, fromPf: boolean, attr?: Record<string, string>) => <div className="s7-mt"><span>{t("control.m." + l)}{fromPf ? <PlatMark name={pf} size={12} /> : null}</span><Tick v={v} attr={attr} /></div>;
  const kv = (k: ReactNode, v: ReactNode, cls = "", key?: string) => <div key={key} className={`s7-kv ${cls}`}><span>{k}</span><b>{v}</b></div>;
  const ago = (n: number) => (n ? t("control.sAgo", { n }) : t("control.justNow"));
  const loc = uiLocale();
  const mode = byId(INTERACTION_MODES, d.interaction);
  return (
    <div className={`s7-ctl ${enter ? "enter" : ""}`}>
      {liveOver(d) > 0 ? <div className="notice warn s7-over"><Icon n="clock" /><div className="grow"><b>{t("control.overTitle")}</b><span className="small">{t("control.overSub", { n: liveOver(d) })}</span></div></div> : null}
      <div className="s7-cg">
        <div className={`card pad s7-vw ${CTL.paused ? "paused" : ""}`}>
          <div className="s7-ph"><Phone d={d} pid={pid} live id="phone" comment={phoneC} watching={t("control.phone.watchingN", { n: kfmt(CT.v) })} />{CTL.paused ? <div className="s7-pz"><Icon n="pause" />{t("control.pausedTag")}</div> : null}</div>
          <div className="grid-2 s7-pn">
            <button className="btn" onClick={() => runAct("ctrlPause")}><Icon n={CTL.paused ? "play" : "pause"} />{t(CTL.paused ? "control.resume" : "control.pause")}</button>
            <button className="btn" onClick={() => runAct("ctrlNext")}>{t("control.next")}<Icon n="chev" /></button>
          </div>
          {/* 推流和平台状态：平时只是两行小字，出问题才需要看 */}
          <div className="s7-hl">
            {pf === "TikTok"
              ? kv(<>{t("control.heartbeat")}<i>{t("control.every5")}</i></>, <><span className="s7-hb" /><span data-s7hb="1">{ago(tk % 5)}</span></>, "ok")
              : kv(t("control.cloud"), <><span className="s7-hb" />{`${t("control.stable")} · 1080p`}</>, "ok")}
            {kv(<Plat name={pf} size={12} label={t(pf === "TikTok" ? "control.liveRoom" : "control.liveSession")} />, <><span className="num" data-no-i18n="1">{liveIdOf(d)}</span><em className="s7-popt">{t("control.synced")} <span data-s7sy="1">{ago(tk % 3)}</span></em></>)}
          </div>
        </div>
        <div className="s7-mid">
          <div className="s7-mts">
            {metric("watching", CT.v.toLocaleString(loc), true, { "data-s7v": "1" })}
            {metric("likes", CT.likes.toLocaleString(loc), true)}
            {metric("comments", comments().length, false, { "data-s7c": "1" })}
            {metric("answered", `${comments().length ? Math.round((ok / comments().length) * 100) : 0}%`, false, { "data-s7a": "1" })}
          </div>
          <div className="card s7-ord">
            <div className="s7-ch pad2"><b className="h-card">{t("control.order")}</b><span className="small muted">{roundTxt(d, t)}</span></div>
            <div className="s7-ol" ref={olRef} onScroll={(e) => { VIEW.ol = e.currentTarget.scrollTop; }}>{q.map((x, i) => {
              const ins = brkAfter(d, i, q.length);
              const pp = prodOf(x)!, isNow = i === CTL.idx, stt = i < CTL.idx ? "presented" : i === CTL.idx + 1 ? "upNext" : "";
              return (
                <Fragment key={x}>
                <div className={`s7-or ${isNow ? "now" : ""} ${i < CTL.idx ? "done" : ""}`} style={{ "--k": i } as React.CSSProperties}><span className="s7-on num">{isNow && !CTL.paused ? <span className="s7-eq"><i /><i /><i /></span> : pad2(i + 1)}</span><ProdImg p={pp} /><div className="grow"><b className="ellipsis" data-no-i18n="1">{pp.name}</b>{isNow ? <span className={`s7-ont ${CTL.paused ? "pz" : ""}`}>{t(CTL.paused ? "control.pausedRow" : "control.presentingNow")}</span> : <span>{money(pp.price)}{stt ? ` · ${t("control.st." + stt)}` : ""}</span>}</div>
                  <div className="s7-oa">
                    {isNow ? null : <button className="btn xs" onClick={() => runAct(`s7Cur:${x}`)}>{t("control.presentNow")}</button>}
                    <button className={`btn xs s7-popb ${CT.pop && CT.pop.pid === x ? "on" : ""}`} disabled={bagOff} title={bagOff ? t("control.notInBag") : undefined} onClick={() => runAct(`s7Pop:${x}`)}><Icon n="bag" />{t("control.popShort")}</button>
                  </div>
                </div>
                {ins.length ? <div className="s7-ins">{ins.map((k) => <span key={k}><Icon n="sparkle" />{label(BREAKS.find((b) => b.id === k)?.name || "")}</span>)}</div> : null}
                </Fragment>
              );
            })}</div>
            {CT.pop && !bagOff ? <div className="s7-bagl"><Icon n="bag" /><span>{t("control.bagPop")}</span><b><span data-s7pop="1" data-no-i18n="1">{prodOf(CT.pop.pid)!.name}</span><em className="s7-popt">{ago(Math.round((now() - CT.pop.at) / 1000))}</em></b></div> : null}
          </div>
          <div className="card s7-cmc">
            <div className="s7-ch pad2"><span className="s7-cht"><b className="h-card">{t("control.comments")}</b>{mode ? <span className="s7-mode">{label(mode.name)}</span> : null}</span>{miss.length
              ? <button className="s7-missb" data-s7cn="1" onClick={() => { CT.to = miss[miss.length - 1]!.k; liveEmit(); setTimeout(() => { document.querySelector(".s7-cm.to")?.scrollIntoView({ block: "nearest" }); (document.getElementById("s7say") as HTMLInputElement | null)?.focus(); }); }}>{t("control.unanswered", { n: miss.length })}<Icon n="chev" /></button>
              : <span className="small muted" data-s7cn="1">{t("control.answeredOf", { ok, n: comments().length })}</span>}</div>
            <div className="s7-feed" id="s7feed">{CT.feed.slice(0, 30).map((c) => <FeedRow key={c.k} c={c} now={rulesOf(d).cut === "now"} />)}</div>
            <SayBox d={d} />
          </div>
        </div>
      </div>
    </div>
  );
}
function EndsText({ d }: { d: Draft }) {
  const { t } = useTx();
  const e = endsOf(d);
  if (e === "never") return <>{t("control.noAutoEnd")}</>;
  if (e === "all3") return <>{t("control.ends.all3")}</>;
  return <>{t("control.endsAt", { time: hm(endsAt(d)!) })}</>;
}

/* ---------- 开播中 / 没开起来 ---------- */
function PrepView({ d }: { d: Draft }) {
  usePrep();
  const { t, tx } = useTx();
  const P = d.prep!, st = stepsOf(d), pf = PF(d), failed = d.live === "error";
  // 进度：走完的步数，加上当前这一步走了多少；手机画面跟着一点点亮起来
  const pr = Math.min(1, (P.i + (failed ? 0 : Math.min(P.n, 2) * 0.3)) / st.length);
  return (
    <div className={`s7-prep ${failed ? "bad" : ""}`}>
      <div className="s7-pc">
        <i className="s7-pg" /><i className="s7-pg wave" />
        <div className="s7-ph dim" style={{ "--p": pr } as React.CSSProperties}><Phone d={d} pid={d.products[0]} id="phone" />
          <span className="s7-pov">{failed ? <Icon n="alert" /> : <span className="s7-ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32" /><circle className="v" cx="36" cy="36" r="32" style={{ strokeDashoffset: 201.1 * (1 - pr) }} /></svg><b className="num">{Math.round(pr * 100)}<i>%</i></b></span>}</span>
        </div>
      </div>
      <div className="s7-pm">
        <div className="s7-pmh"><div className="grow"><span className="eyebrow"><Plat name={pf} size={13} />{d.shop ? <> · <span data-no-i18n="1">{d.shop}</span></> : null}</span><h2>{t(failed ? "control.didntStart" : "control.startingLive")}</h2></div><span className="s7-pn num" data-s7pn="1">{t("control.nOf", { i: Math.min(P.i + 1, st.length), n: st.length })}</span></div>
        <div className="s7-pl" data-s7prep="1">{st.map((s, k) => {
          const c = k < P.i ? "ok" : k === P.i ? (failed ? "bad" : "run") : "wait";
          return (
            <div key={s.id} className={`s7-pr ${c}`} style={{ "--k": k } as React.CSSProperties}>
              <span className="s7-pi"><i className="sp" /><Icon n="check" /><b>!</b><em>{k + 1}</em></span>
              <div className="grow"><b>{tx(s.t(d))}</b><span className="s7-ps">{tx(subOf(d, s, k))}</span>
                {c === "bad" ? <div className="s7-pf"><div className="row"><button className="btn sm primary" onClick={() => runAct(s.fail!.act)}><Icon n="refresh" />{tx(s.fail!.fix)}</button><button className="btn sm ghost" onClick={() => runAct("s7Cancel")}>{t("control.cancelStart")}</button></div></div> : null}
              </div>
              <span className="s7-pt num">{k < P.i && P.at[k] ? hms(P.at[k]!) : ""}</span>
            </div>
          );
        })}</div>
        <div className="s7-pfoot">{failed ? null : <span className="small muted">{t(pf === "TikTok" ? "control.keepOpen" : "control.runsCloud")}</span>}<span className="grow" />
          <a className="btn ghost" href="#/live">{t("control.backList")}</a>{failed ? null : <button className="btn" onClick={() => runAct("s7Cancel")}>{t("control.cancelStart")}</button>}</div>
      </div>
    </div>
  );
}

function StateView({ d }: { d: Draft }) {
  const { t, tx } = useTx();
  const box = (ic: string, cls: string, title: ReactNode, s: ReactNode, btns: ReactNode) => <div className={`s7-empty ${cls}`}><span className="s7-ei"><Icon n={ic} /></span><h2>{title}</h2>{s ? <p data-no-i18n="1">{s}</p> : null}<div className="row">{btns}</div></div>;
  if (d.live === "error") return box("alert", "bad", t("control.didntStartLive"), d.error ? tx(whyMsg(d.error)) : "", <>{d.platform && d.error !== SETUP_LATE ? <button className="btn" onClick={() => runAct(d.platform === "TikTok" ? `relogin:${d.id}` : `connectFor:${d.id}`)}>{t(d.platform === "TikTok" ? "home.needs.relogin" : "control.reconnect", { pf: PF(d) })}</button> : null}<button className="btn primary" onClick={() => runAct("s7Recheck")}><Icon n="refresh" />{t("control.recheck")}</button></>);
  if (d.live === "ended") return box("clock", "", t("control.ended"), "", <a className="btn primary" href={`#/result/${d.id}/0`}>{t("control.seeReview")}</a>);
  if (d.live === "scheduled") return box("calendar", "", t("control.notYet"), t("control.startsAt", { time: d.time ? inTz(d.time, d) : "" }), <a className="btn" href={`#/builder/${d.id}/review`}>{t("control.viewSchedule")}</a>);
  return box("video", "", t("control.notYet"), "", <a className="btn primary" href={`#/builder/${d.id}/${b2first(d)}`}>{t("control.goSetup")}</a>);
}

/* ---------- 页面 ---------- */
export function ControlPage({ id }: { id: string }) {
  useApp();
  const ver = useVersion();
  const { t } = useTx();
  const d = draftOf(id);
  // 入场动画只在开播成功后的第一次绘制出现
  useEffect(() => { CTL.enter = false; });
  if (!d) return <Shell active="live" sub="content"><div className="page"><div className="empty"><h3 className="h-sec">{t("control.gone")}</h3><a className="btn" href="#/live">{t("control.backContent")}</a></div></div></Shell>;
  const body = d.live === "live" && queueOf(d).length ? <LiveView key={ver} d={d} /> : d.prep && (d.live === "preparing" || d.live === "error") ? <PrepView d={d} /> : <StateView d={d} />;
  return (
    <BuilderFrame d={d} active={b2first(d)} control head={<CtlHead key={d.live} d={d} />}>
      <main className="m4 s7-m"><div className="in4 s7-in">{body}</div></main>
    </BuilderFrame>
  );
}

/* ---------- 关播 ---------- */
function EndModal() {
  const { t } = useTx();
  const d = curDraft()!; const pf = PF(d);
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 19 }}>{t("control.end.title")}</h2></div>
      <div className="modal-b"><p className="muted">{t("control.end.sub", { pf })}</p></div>
      <div className="modal-f"><span className="grow" /><button className="btn" disabled={END.busy} onClick={() => closeOverlay()}>{t("control.end.keep")}</button>
        <button className="btn s7-endb solid" disabled={END.busy} onClick={() => runAct("s7EndGo")}>{END.busy ? <><span className="s7-spin w" />{t("control.end.ending", { pf })}</> : <><Icon n="power" />{t("control.endLive")}</>}</button></div>
    </>
  );
}
function EndFail() {
  const { t } = useTx();
  const pf = PF(curDraft()!);
  return (
    <div className="s7-ef"><span className="s7-efi"><Icon n="alert" /></span><h2>{t("control.end.failTitle", { pf })}</h2><p>{t("control.end.failSub", { pf })}</p>
      <div className="row"><button className="btn" onClick={() => runAct("s7View")}><Icon n="external" />{t("control.end.open", { pf })}</button><button className="btn s7-endb solid" onClick={() => runAct("s7EndGo")}><Icon n="refresh" />{t("control.end.again")}</button></div></div>
  );
}
function finish(d: Draft) {
  const mins = Math.max(1, Math.round((now() - (d.liveStart || now())) / 60e3));
  const s = mkSession(d, d.liveStart || now(), mins, Math.max(CT.v, 900), 0.27, "Completed");
  s.fresh = now(); s.exact = { a: d.liveStart, b: now() };
  s.sid = liveIdOf(d);
  d.sessions = [s, ...(d.sessions || [])];
  chargeMins(mins);
  d.live = "ended"; d.prep = undefined; CT.did = null;
  save(d); closeOverlay(true); go(`#/result/${d.id}/0`); toast(m("control.end.done"));
}

/* ---------- 演示面板：开播 / 关播是否失败一次 ---------- */
function DemoGoLive() {
  const st = useApp();
  const { t } = useTx();
  return (
    <div className="v15-demo-sec"><span className="v15-demo-lbl">{t("control.demo.title")}</span><div className="v15-demo-chips">
      <button className={`v15-chip ${!st.s7fail ? "on" : ""}`} onClick={() => runAct("s7Fail:0")}>{t("control.demo.smooth")}</button>
      <button className={`v15-chip ${st.s7fail ? "on" : ""}`} onClick={() => runAct("s7Fail:1")}>{t("control.demo.fail")}</button>
    </div></div>
  );
}
registerDemoSection("bottom", 10, DemoGoLive);

/* ---------- actions（自动关播弹窗 s7Ends 与直播中锁定提示 s7Locked 由 sections / builder 登记） ---------- */
registerAction("ctrlPause", () => { CTL.paused = !CTL.paused; render(); toast(m(CTL.paused ? "control.paused" : "control.resumed")); });
registerAction("ctrlNext", () => { const d = curDraft(); CTL.idx++; if (d && CTL.idx >= queueOf(d).length) { CTL.idx = 0; CTL.round++; toast(m("control.roundN", { n: CTL.round })); } render(); });
registerAction("s7Cur", (pid) => { const d = curDraft(); if (!d) return; const i = queueOf(d).indexOf(pid); if (i < 0) return; CTL.idx = i; render(); toast(m("control.switching", { name: prodOf(pid)!.name })); });
registerAction("s7Pop", (pid) => { CT.pop = { pid, at: now() }; render(); toast(m("control.poppedIn", { name: prodOf(pid)!.name })); });
registerAction("s7View", () => { const d = curDraft(); if (d) toast(m("control.opens", { pf: PF(d) })); });
registerAction("s7End", () => { END.busy = false; openModal(() => <EndModal />, "sm s7-endm"); });
registerAction("s7EndGo", () => {
  const d = curDraft(); if (!d || END.busy) return;
  END.busy = true; openModal(() => <EndModal />, "sm s7-endm");
  setTimeout(() => { END.busy = false; if (S.s7fail && !END.tried) { END.tried = true; openModal(() => <EndFail />, "sm s7-efm"); return; } END.tried = false; finish(d); }, 1300);
});
registerAction("s7Fail", (f) => { S.s7fail = f === "1"; END.tried = false; save(); render(); });
// 原型 streamOf 也给开播弹窗用
export { streamOf };

/** 讲解顺序标题：按顺序 · 第 1 / 2 轮 · 3 个商品 */
function roundTxt(d: Draft, t: (k: string, v?: Record<string, string | number>) => string) {
  const g = stratOf(d), k = queueOf(d).length;
  const o = t(g.order === "weighted" ? "scripts.st.weighted" : g.order === "random" ? "scripts.st.random" : "scripts.st.inOrder");
  const r = g.loops === "end" ? t("control.round", { n: CTL.round }) : t("control.roundOf", { n: Math.min(CTL.round, Number(g.loops)), total: g.loops });
  return `${o} · ${r} · ${t("control.nProds", { n: k })}`;
}
