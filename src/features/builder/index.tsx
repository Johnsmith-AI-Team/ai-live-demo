"use client";

/* 编辑页外壳（原型 builder2–7 + v15-s3 外壳 + v15-s7 直播中 + polish 切节动效）：
   顶栏（名称、保存状态、预览 / 开播）、左侧清单（平台卡、4 节内容、排期行；可收起成进度环）、底栏（上一节 / 确认 / 下一节）。
   BuilderFrame 同时给中控页用（原型 Step 7：中控和配置页同一套外壳）。 */
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { registerRoot } from "../../lib/slots";
import { samplesOf } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { B2LABEL, fkSig, flagged, fmtClock, fmtTime, openSt, prodOf, scriptText, secState } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { draftOf, now, onAfterSave, onBeforeRender, onSaveState, render, S, save, saveState, useApp, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { HOSTIMG, Room } from "../create/room";
import { InteractSection, LaunchSection, openChecks, openGoLive, openPreview, PlatformSection, ProductsSection, ReviewSection, ScriptsSection } from "../sections";
import { AvatarSection, avatarStats } from "./avatar";
import { A, b2first, b3goLabel, type BD, CONTENT, cur, goLabel, isLive, rv2Ready, rv3Def, rvOpen, SECS5, UI } from "./data";
import { openPf } from "./platform";
import { openStudio, Studio, VisualsSection } from "./visuals";
import { RailVisSum, visSumOf } from "../fk";
import { LastTips } from "./tips";
import { ModePill } from "../fk/mode";

/* ---------- 顶栏 ---------- */
function Saved() {
  const { t } = useTx();
  const [st, setSt] = useState(saveState);
  useEffect(() => { const off = onSaveState(setSt); return () => { off(); }; }, []);
  return (
    <div className="saved" id="saved">
      {st === "saving" ? <><i style={{ background: "var(--faint)" }} />{t("builder.saving")}</> : <><i />{t("builder.saved", { time: fmtClock(now()) })}</>}
    </div>
  );
}

function TopBtns({ d }: { d: Draft }) {
  const { t } = useTx();
  const ctl = `#/control/${d.id}`;
  if (d.live === "preparing") return <a className="btn s7-tbs" href={ctl}><span className="s7-spin" />{t("builder.top.starting")}</a>;
  if (d.live === "error" && d.prep) return <a className="btn s7-tbe" href={ctl}><Icon n="alert" />{t("builder.top.didntStart")}</a>;
  if (d.live === "live") return <a className="btn primary" href={ctl}><span className="s7-ld w" />{t("builder.top.openControl")}</a>;
  const pv = <button className="btn" onClick={() => openPreview(d)}><Icon n="play" />{t("builder.top.preview")}</button>;
  if (d.live === "scheduled") {
    return (
      <>
        {pv}
        {route()[2] !== "review" && <button className="btn" onClick={() => go(`#/builder/${d.id}/review`)}><Icon n="calendar" />{t("builder.top.viewSchedule")}</button>}
        {d.platform === "Shopee" && <button className="btn" onClick={() => nowInstead(d)}><Icon n="video" />{t("builder.top.goLiveNow")}</button>}
      </>
    );
  }
  const l = goLabel(d);
  return <>{pv}<button className="btn primary s3-go" onClick={() => openGoLive(d)}><Icon n={l === "scheduleLive" ? "calendar" : "video"} />{t("builder.top." + l)}</button></>;
}

/* Step 7：预约了的场次改成立即开播 */
function NowInstead({ d }: { d: Draft }) {
  useVersion();
  const { t } = useTx();
  const when = d.time ? fmtTime(d.time) : "";
  return (
    <>
      <div className="modal-h"><h2>{t("builder.now.title")}</h2></div>
      <div className="modal-b"><p className="muted">{t("builder.now.body", { time: when })}</p></div>
      <div className="modal-f">
        <span className="grow" />
        <button className="btn" onClick={() => closeOverlay()}>{t("builder.now.keep")}</button>
        <button className="btn primary" onClick={() => { closeOverlay(); setTimeout(() => openChecks(false, d.id), 200); }}>{t("builder.now.go")}</button>
      </div>
    </>
  );
}
const nowInstead = (d: Draft) => openModal(() => <NowInstead d={d} />, "sm");

/* ---------- 左侧清单 ---------- */
function Vis({ d, id }: { d: Draft; id: string }) {
  const { t } = useTx();
  if (id === "avatar") return <div className="tv av">{d.host && HOSTIMG[d.host] ? <img src={HOSTIMG[d.host]} alt="" /> : <span style={{ alignSelf: "center" }}><Icon n="user" /></span>}</div>;
  if (id === "visuals") return <div className="tv rm"><Room id={d.scene || "blank"} fmt="l" /></div>;
  if (id === "products") {
    return (
      <div className="tv prods">
        {d.products.length ? d.products.slice(0, 3).map((p) => { const x = prodOf(p); return <span key={p} className="ph">{x?.img ? <img className="pimg" src={x.img} alt="" /> : <Icon n={x?.icon || "box"} />}</span>; }) : <span><Icon n="plus" /></span>}
        {d.products.length > 3 && <em>{`+${d.products.length - 3}`}</em>}
      </div>
    );
  }
  if (id === "scripts") {
    // 话术：像一页稿子，有敏感词的那行标出来
    const fl = d.products.some((p) => d.scripts[p]?.enabled && flagged(scriptText(d.scripts[p])).length);
    return <div className={`tv sc ${d.products.length ? "" : "none"}`}>{d.products.length ? <><i /><i className={fl ? "f" : ""} /><i /><i /></> : <Icon n="edit" />}</div>;
  }
  const c = samplesOf(d.products)[0]!;
  return <div className="tv qa"><span>{c.q}</span><span className="a">{d.interaction && d.interaction !== "off" ? c.a : t("builder.rail.repliesOff")}</span></div>;
}
/** 上一场的建议放在它要改的那一步：没答上的问题 → 互动和问答；商品顺序 → 商品 */
const TIPS_AT: Record<string, string[]> = { interact: ["unans"], products: ["top", "weak"] };
const SEC_IC: Record<string, string> = { platform: "calendar", products: "box", scripts: "edit", avatar: "user", visuals: "layers", interact: "chat" };

function PlatCard({ d, live }: { d: BD; live: boolean }) {
  const { t, label } = useTx();
  const open = () => (live ? toast(m("builder.live.lockPf")) : openPf(d));
  if (!d.platform) return <button className="s3-pc empty" onClick={open}><Icon n="store" /><span className="grow">{t("builder.rail.noPlatform")}</span><Icon n="chev" /></button>;
  const conn = S.conn[d.platform];
  const region = d.region || (conn ? conn.region : "");
  return (
    <button className="s3-pc" onClick={open} data-s7l={live ? "1" : undefined}>
      <span className="s3-pc1"><PlatMark name={d.platform} size={16} /><b className="ellipsis">{d.shop ? <span>{d.shop}</span> : <span className="s3-warn">{t(conn ? "builder.rail.shopNotPicked" : "builder.rail.shopNotConnected")}</span>}</b>{live ? <span className="s7-lki" title={t("builder.rail.locked")}><Icon n="lock" /></span> : <Icon n="chev" />}</span>
      <span className="s3-pc2">{region ? <><span>{label(region)}</span><i /></> : null}<span>{label(d.liveLang || "English")}</span></span>
    </button>
  );
}

function Rail({ d, active, control }: { d: BD; active: string; control?: boolean }) {
  const { t, tx, label } = useTx();
  const live = isLive(d), side = control || live || (d.live === "error" && !!d.prep);
  // 开播以后「待确认」没有意义了：按已完成显示
  const all = SECS5.map((s) => { const x = Object.assign({}, s, secState(d, s.id)); if (side && x.st === "pre") x.st = "ok"; return x; });
  const list = all.filter((s) => (CONTENT as readonly string[]).includes(s.id));
  // 已配好 = 完成 + 待确认（模板、往期带过来的）；条上深色是已确认，浅色是待确认
  const ready = list.filter((s) => s.st === "ok" || s.st === "pre" || s.st === "wait").length;
  const okN = list.filter((s) => s.st === "ok").length, preN = list.filter((s) => s.st === "pre").length, warnN = list.filter((s) => s.st === "warn").length;
  const next = !S.firstLive ? list.find((s) => openSt(s.st)) : undefined;
  const lock = <span className="s7-lki" title={t("builder.rail.locked")}><Icon n="lock" /></span>;
  const goSec = (id: string) => go(`#/builder/${d.id}/${id}`);
  if (UI.col) {
    // 收起：一列图标，左边一条进度线串起来；状态用图标右下角的小点表示，悬停弹出名称和进度
    const r = 16, c = 2 * Math.PI * r;
    return (
      <aside className="r4 col b2r rl" aria-label={t("builder.rail.title")}>
        <button className="rl-tgl" onClick={() => { UI.col = false; render(); }} aria-label={t("builder.rail.showTitle")} title={t("builder.rail.showTitle")}><Icon n="panel" /></button>
        <div className="rl-ring" title={t("builder.rail.ready", { n: ready, total: list.length })}>
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r={r} className="bg" />
            {preN ? <circle cx="20" cy="20" r={r} className="pre" strokeDasharray={`${(c * ready) / list.length} ${c}`} transform="rotate(-90 20 20)" /> : null}
            <circle cx="20" cy="20" r={r} className={`fg ${okN === list.length ? "full" : ""}`} strokeDasharray={`${(c * okN) / list.length} ${c}`} transform="rotate(-90 20 20)" />
          </svg>
          <b className="num">{`${ready}/${list.length}`}</b>
        </div>
        <nav className="rl-nav">
          {all.map((s) => (
            <Fragment key={s.id}>
              {s.id === "platform" ? <i className="rl-sep" /> : null}
              <button className={`rl-i ${s.id === active && !control ? "on" : ""}`} onClick={() => goSec(s.id)} aria-label={label(s.name)}>
                <span className="rl-ic"><Icon n={SEC_IC[s.id]!} />{live && s.id === "avatar" ? <span className="rl-st lk"><Icon n="lock" /></span> : <span className={`rl-st ${s.st}`}>{s.st === "ok" ? <Icon n="check" /> : s.st === "warn" ? "!" : s.st === "wait" ? <Icon n="clock" /> : null}</span>}</span>
                <span className="rl-lb">{label(s.short)}</span>
                <span className="b2fly rl-fly"><span className="between"><b>{label(s.name)}</b>{live && s.id === "avatar" ? lock : <span className={`kw ${s.st}`}>{label(B2LABEL[s.st])}</span>}</span><span className="small muted">{tx(s.val)}</span></span>
              </button>
            </Fragment>
          ))}
        </nav>
      </aside>
    );
  }
  const on = (id: string) => !control && id === active;
  const pl = all.find((s) => s.id === "platform")!;
  const ctlSt = d.live === "live" ? <span data-s7el="1">{t("builder.rail.liveNow")}</span> : d.live === "preparing" ? t("builder.rail.starting") : d.live === "error" ? t("builder.rail.didntStart") : "";
  return (
    <aside className="r4 n b2r" aria-label={t("builder.rail.title")}>
      <div className="r4h"><b className="h-card">{t("builder.rail.title")}</b><button className="tgl2" onClick={() => { UI.col = true; render(); }} title={t("builder.rail.hideTitle")}><Icon n="back" /><span>{t("builder.rail.hide")}</span></button></div>
      <PlatCard d={d} live={live} />
      {side && (
        <button className={`n1 n3p s7-cx ${control ? "on" : ""} ${d.live}`} onClick={() => go(`#/control/${d.id}`)}>
          <span className="nth s7-cxi"><Icon n="radio" /></span><span className="grow s3-sched"><b>{t("builder.rail.control")}</b><i>{ctlSt}</i></span>
        </button>
      )}
      <div className="nsum"><span>{t("builder.rail.ready", { n: ready, total: list.length })}</span><span className="muted small">{[preN ? t("builder.rail.toConfirm", { n: preN }) : "", warnN ? t("builder.rail.toFix", { n: warnN }) : ""].filter(Boolean).join(" · ") || t("builder.rail.anyOrder")}</span></div>
      <div className="bar2"><i className="pre" style={{ width: `${(ready / list.length) * 100}%` }} /><i style={{ width: `${(okN / list.length) * 100}%` }} /></div>
      <div className="n3l b3list">
        {list.map((s) => {
          const btn = (
            <button key={s.id} className={`n1 n3p ${on(s.id) ? "on" : ""} ${next && next.id === s.id ? "s3-next" : ""}`} onClick={() => goSec(s.id)}>
              <span className="nth"><Vis d={d} id={s.id} /></span>
              <span className="grow" data-train={s.st === "wait" ? "" : undefined}><b>{label(s.name)}</b><i>{tx(s.val)}</i></span>
              {live && s.id === "avatar" ? lock : next && next.id === s.id && s.id !== active ? <span className="s3-nx">{t("builder.rail.next")}</span> : <span className={`kw ${s.st}`}>{label(B2LABEL[s.st])}</span>}
            </button>
          );
          // 画面和贴片：单独改过画面（单品画面、真人讲解、问答卡）时卡片撑高，下面列出改了什么，点一行直接到那件商品的画面
          if (s.id !== "visuals" || !visSumOf(d).any) return btn;
          const openV = (view: string, pid?: string) => openStudio(pid ? `${view}:${pid}` : view, location.hash);
          return <div key={s.id} className={`fk-vx ${on(s.id) ? "on" : ""}`}>{btn}<RailVisSum d={d} open={openV} /></div>;
        })}
      </div>
      <div className="rvsep" />
      <button className={`n1 n3p ${on("platform") ? "on" : ""}`} onClick={() => goSec("platform")}>
        <span className="nth rvic"><Icon n="calendar" /></span><span className="grow s3-sched"><b>{label(pl.name)}</b><i>{tx(pl.val)}</i></span><span className={`kw ${pl.st}`}>{label(B2LABEL[pl.st])}</span>
      </button>
    </aside>
  );
}

/* ---------- 底栏 ---------- */
function Footer({ d, id }: { d: BD; id: string }) {
  const { t, label } = useTx();
  const i = SECS5.findIndex((s) => s.id === id);
  const prev = SECS5[i - 1], next = SECS5[i + 1];
  const st0 = secState(d, id).st, st = st0 === "pre" && (isLive(d) || (d.live === "error" && !!d.prep)) ? "ok" : st0;
  const to = (x: string) => () => go(`#/builder/${d.id}/${x}`);
  let primary: ReactNode;
  if (st === "pre") primary = <button className="btn primary navb" onClick={() => b2ok(id)}><Icon n="check" />{t("builder.foot.looksGood")}</button>;
  // 走查：这一节还有事没做完（待完成 / 待修改）时「下一步」降成普通按钮，主按钮留给页面里要做的那件事
  else if (next) primary = <button className={`btn navb ${st === "todo" || st === "warn" ? "" : "primary"}`} onClick={to(next.id)}>{t("builder.foot.next", { name: label(next.name) })}<Icon n="chev" /></button>;
  else primary = <button className="btn primary navb" onClick={to("review")}>{rv2Ready(d) && d.live !== "live" && d.live !== "scheduled" ? t("builder.foot." + b3goLabel(d)) : t("builder.foot.review")}<Icon n="chev" /></button>;
  if (!next && st !== "pre") {
    if (d.live !== "live" && d.live !== "scheduled") {
      // polish：最后一节直接给开播，或者指向还没弄好的那一节
      const first = SECS5.find((s) => { const x = secState(d, s.id).st; return openSt(x) && x !== "pre"; });
      const gl = d.platform === "Shopee" && d.timing === "schedule" ? "scheduleLive" : "goLiveNow";
      primary = first && first.id !== id
        ? <button className="btn primary navb" onClick={to(first.id)}>{t("builder.foot.nextCheck", { name: label(first.name) })}<Icon n="chev" /></button>
        : <button className="btn primary navb" onClick={() => openGoLive(d)}><Icon n={gl === "scheduleLive" ? "calendar" : "video"} />{t("builder.top." + gl)}</button>;
    } else if (!rv2Ready(d)) {
      // 已定时但还有没弄好的：先去要修改的那节，其次是待确认的
      const first = SECS5.find((s) => secState(d, s.id).st === "warn") || SECS5.find((s) => openSt(secState(d, s.id).st)) || SECS5.find((s) => secState(d, s.id).st !== "ok")!;
      primary = <button className="btn primary navb" onClick={to(first.id)}>{t("builder.foot.nextCheck", { name: label(first.name) })}<Icon n="chev" /></button>;
    }
  }
  return (
    <footer className="f4 b3f">
      {prev ? <button className="btn navb" onClick={to(prev.id)}><Icon n="back" />{t("builder.foot.back")}</button> : <span />}
      <div className="grow" />
      {st === "pre" && next && <button className="btn ghost navb" onClick={to(next.id)}>{t("builder.foot.skip")}</button>}
      {primary}
    </footer>
  );
}
function b2ok(id: string) {
  const d = cur(); if (!d) return;
  if (d.recheck) delete d.recheck[id];
  d.confirmed = Object.assign({}, d.confirmed, { [id]: true });
  // 复刻 D1：画面这一节点「没问题」也算确认了复刻商品的画面
  if (id === "visuals") d.fkOk = fkSig(d);
  save(d);
  go(`#/builder/${d.id}/${b2first(d)}`);
  toast(m("builder.foot.marked"));
}
registerAction("b2ok", b2ok);

/* 直播中在编辑页顶上的提示：状态和回中控的入口顶栏已经有了，这里只留「改了什么时候生效、哪些锁了」一行小字 */
function LiveBanner() {
  const { t } = useTx();
  return (
    <div className="s7-lb">
      <Icon n="refresh" /><b>{t("builder.live.nextRound")}</b><span className="s7-lbk"><Icon n="lock" />{t("builder.live.locked")}</span>
    </div>
  );
}

/* ---------- 外壳 ---------- */
// polish：切节时内容轻轻上浮淡入；同一节里的重绘不重播。
// 原型包在全局 render 外面，任何页面的重绘都会记下当前路由，所以从首页进编辑页也会淡入；这里挂在根上，每次重绘后跑一次。
let lastKey: string | null = null;
function PzIn() {
  useVersion();
  useEffect(() => {
    const key = location.hash.split("?")[0]!;
    if (key === lastKey) return;
    const first = lastKey === null; lastKey = key;
    if (first || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = document.querySelector("main.m4 > .in4");
    if (!el) return;
    el.classList.remove("pz-in"); void (el as HTMLElement).offsetWidth; el.classList.add("pz-in");
    el.addEventListener("animationend", () => el.classList.remove("pz-in"), { once: true });
  });
  return null;
}
registerRoot(5, PzIn);

/** 编辑页 / 中控页共用外壳。control：中控页（清单里「直播中控」高亮，head 替换顶栏右侧的保存状态和按钮）；children 为 main.m4 */
export function BuilderFrame({ d: d0, active, children, control, head }: { d: Draft; active: string; children: ReactNode; control?: boolean; head?: ReactNode }) {
  const { t } = useTx();
  const d = d0 as BD;
  const live = isLive(d), side = control || live || (d.live === "error" && !!d.prep);
  const rv = active === "review" || active === "launch";
  return (
    <div className={`builder${side ? ` s7-b ${live ? "s7-livem" : ""}` : ""}`}>
      <header className="b-top b3top">
        <a className="btn icon" href="#/live" aria-label={t("builder.backToLive")}><Icon n="back" /></a>
        <div className="b-title grow">
          <div className="name">
            <input defaultValue={d.name} key={d.id} maxLength={40} aria-label={t("builder.nameLabel")} onInput={(e) => { d.name = (e.target as HTMLInputElement).value || "Untitled live"; save(d); }} />
            {d.mode === "fk" ? <ModePill /> : null}
            {d.live === "live" && !rv && !control ? <span className="pill dark"><span className="d" />{t("builder.pillLive")}</span> : d.live === "scheduled" ? <span className="pill">{t("builder.pillScheduled")}</span> : null}
          </div>
        </div>
        {control ? head : <><Saved />{!(rv && d.live === "live") && <TopBtns d={d} />}</>}
      </header>
      <div className={`w4 ${UI.col ? "col" : "kx"}`}>
        <Rail d={d} active={active} control={control} />
        {children}
      </div>
    </div>
  );
}

export function BuilderPage({ id, sec, view }: { id: string; sec: string; view?: string }) {
  useApp();
  const { t } = useTx();
  const d = draftOf(id) as BD | undefined;
  if (!d) return <div className="page"><div className="empty"><h3 className="h-sec">{t("builder.gone")}</h3><a className="btn" href="#/live">{t("builder.backToLive")}</a></div></div>;
  rv3Def(d);
  let s = sec, v = view;
  // 会议议题 1：话术单独一节；旧链接 products/scripts、script 都落到话术节
  if (s === "script" || (s === "products" && (v === "scripts" || v === "script"))) { s = "scripts"; v = undefined; }
  if (s === "visuals" && view === "studio") return <Studio d={d} />;
  if (!SECS5.some((x) => x.id === s) && s !== "review" && s !== "launch") s = b2first(d);
  // 走查：原来有「待确认」的节就进不了汇总页，于是列表点「开播」、汇总页取消定时都会被甩到「主播和声音」；改成只在有待完成 / 待修改时才挡回去
  if ((s === "review" || s === "launch") && !rvOpen(d) && d.live !== "scheduled") s = b2first(d);
  if (s === "review" || s === "launch") {
    // 总览页：main 里的内容和底栏由 sections 模块出（原型 builder4 rv2Page / rv2Foot）
    const Sec = s === "review" ? ReviewSection : LaunchSection;
    return <BuilderFrame d={d} active={s}><main className="m4"><Sec d={d} view={v} /></main></BuilderFrame>;
  }
  const body = s === "avatar" ? <AvatarSection d={d} st={avatarStats(d)} /> : s === "visuals" ? <VisualsSection d={d} />
    : s === "products" ? <ProductsSection d={d} view={v} /> : s === "scripts" ? <ScriptsSection d={d} view={v} /> : s === "interact" ? <InteractSection d={d} view={v} /> : <PlatformSection d={d} view={v} />;
  return (
    <BuilderFrame d={d} active={s}>
      <main className="m4">
        <div className="in4">{isLive(d) ? <LiveBanner /> : <LastTips d={d} only={TIPS_AT[s] || []} />}{body}</div>
        <Footer d={d} id={s} />
      </main>
    </BuilderFrame>
  );
}

/* ---------- 动作与全局行为 ---------- */
registerAction("b2col", () => { UI.col = !UI.col; render(); });
registerAction("s3Preview", () => { const d = cur(); if (d) openPreview(d); });
registerAction("s3Go", () => { const d = cur(); if (d) openGoLive(d); });
registerAction("s7NowInstead", () => { const d = cur(); if (d) nowInstead(d); });
registerAction("s7Locked", () => toast(m("builder.live.lockPf")));

// 离开主播节时收起换声音、调音
let lastSec: string | null = null;
onBeforeRender(() => {
  if (typeof location === "undefined") return;
  const r = route(), sec = r[0] === "builder" ? r[2] ?? null : null;
  if (sec !== lastSec) { A.vopen = false; A.tune = false; lastSec = sec; }
});

// 直播中在编辑页保存：提示一次「下一轮生效」（用户刚操作过才提示，最多 6 秒一次）
let userAt = 0, lastNote = 0;
if (typeof window !== "undefined") ["pointerdown", "keydown", "input"].forEach((e) => window.addEventListener(e, () => { userAt = Date.now(); }, true));
onAfterSave((d) => {
  if (d && d.live === "live" && route()[0] === "builder" && Date.now() - userAt < 1500 && Date.now() - lastNote > 6000) { lastNote = Date.now(); toast(m("builder.live.savedNext")); }
});
