"use client";

/* 首页。
   老客（首播过）：原型 home.js（本周、待办、最近结果、下一场）+ Step 4 精简推荐卡 + 整体复查（本周只列真实场次）+ Step 1 首播完成卡
   新客（首播前）：Step 1 欢迎页（开始使用引导、待办、直播内容、帮助） */
import { type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { PRESETS } from "../../lib/data";
import { registerAction, runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { failedAt, firstStep, readiness, secState, voiceOf } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { byId, hostOf, hostPic, now, render, S, save, useApp } from "../../lib/store";
import type { Draft, Session } from "../../lib/types";
import { Shell } from "../shell/shell";
import { homeNeeds, type NeedRow } from "./needs";
import { missed } from "../lists/shared";
import { endMins } from "../shell/clock";
import { Room } from "../create/room";

registerAction("report", (k) => { const [id, i] = k.split(":"); go(`#/result/${id}/${i}`); });
registerAction("spotHide", () => { S.spotHidden = true; save(); render(); toast(m("home.spotHidden")); });
registerAction("goal", (g) => { S.goal = g; S.dismissedGuide = false; save(); go("#/home"); render(); });
registerAction("s1HideGuide", () => { S.dismissedGuide = true; save(); render(); toast(m("home.guideHidden")); });
registerAction("s1ShowGuide", () => { S.dismissedGuide = false; save(); render(); });
registerAction("s1AdminSeen", () => { S.s1AdminSeen = true; save(); render(); });
registerAction("s1GradSeen", () => { S.s1GradSeen = true; save(); render(); });

const act = (a: string) => (e: React.MouseEvent) => { e.preventDefault(); runAct(a, e.currentTarget); };
export const allSessions = () => S.drafts.flatMap((d) => (d.sessions || []).map((s, i) => Object.assign({ d, key: d.id + ":" + i }, s) as Session & { d: Draft; key: string }));
const money0 = (n: number) => "$" + Math.round(n).toLocaleString(uiLocale());
const fmtT = (ms: number) => new Date(ms).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });
const fmtMD = (ms: number) => new Date(ms).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" });

function Thumb({ cls, img }: { cls: string; img?: string | null }) {
  return <div className={cls}>{img ? <img src={img} alt="" /> : null}</div>;
}

const NEEDS_MAX = 4;
function NeedsCard({ rows }: { rows: NeedRow[] }) {
  const { t, tx } = useTx();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  const show = all ? rows : rows.slice(0, NEEDS_MAX);
  return (
    <section className="card">
      <div className="card-h"><div className="row"><h2 className="h-sec">{t("home.needsYou")}</h2><span className="count-b">{rows.length}</span></div></div>
      <div className="card-b" style={{ paddingTop: 8 }}>
        {show.map((n, i) => (
          <div className="hc-row" key={i}>
            <span className={`hc-ic ${n.tone}`}><Icon n={n.ic} /></span>
            <div style={{ minWidth: 0 }}>
              <b className="ellipsis" style={{ display: "block", fontWeight: 600 }}>{tx(n.t)}</b>
              <span className="small muted ellipsis" style={{ display: "block" }}>{tx(n.s)}</span>
            </div>
            <button className={`btn sm ${n.p ? "primary" : ""}`} onClick={act(n.act)}>{tx(n.b)}</button>
          </div>
        ))}
        {rows.length > NEEDS_MAX ? <button className="hh-more" onClick={() => setAll(!all)}>{all ? t("home.hh.less") : t("home.hh.moreNeeds", { n: rows.length - NEEDS_MAX })}<Icon n={all ? "up" : "down"} /></button> : null}
      </div>
    </section>
  );
}

/* ---------- 老客首页 ---------- */
type Ag = { d: Draft; when: number; st: "live" | "preparing" | "error" | "ready" | "attn" | "planned" | "missed"; act: string };
function agenda(): Ag[] {
  const t = now(), wk = t + 7 * 86400e3;
  const rank: Record<string, number> = { live: 0, preparing: 0, error: 1, missed: 1 };
  const ag: Ag[] = [];
  S.drafts.forEach((d) => {
    const t0 = (d.prep && d.prep.t0) || t;
    if (d.live === "live") ag.push({ d, when: d.liveStart || t, st: "live", act: `go:#/control/${d.id}` });
    else if (d.live === "preparing") ag.push({ d, when: t0, st: "preparing", act: `go:#/control/${d.id}` });
    else if (d.live === "error") ag.push({ d, when: failedAt(d), st: "error", act: `go:#/control/${d.id}` });
    else if (d.live === "scheduled" && d.time) { const w = new Date(d.time).getTime(); if (w <= wk) ag.push({ d, when: w, st: readiness(d).ready ? "ready" : "attn", act: `qv:${d.id}` }); }
    else if (d.planTime && d.platform === "TikTok") { const w = new Date(d.planTime).getTime(); if (w >= t - 3600e3 && w <= wk) ag.push({ d, when: w, st: missed(d) ? "missed" : "planned", act: `qv:${d.id}` }); }
  });
  return ag.sort((a, b) => (rank[a.st] ?? 2) - (rank[b.st] ?? 2) || a.when - b.when);
}

function ResultCell({ end }: { end: string }) {
  const { label } = useTx();
  if (end === "Completed") return <span className="sdot ok"><i />{label("Completed")}</span>;
  if (end === "Interrupted") return <span className="sdot danger"><i />{label("Interrupted")}</span>;
  return <span className="sdot warn"><i />{label("Ended early")}</span>;
}

/* 正在直播 / 正在开播：放在最上面，不再只是本周列表里的一行 */
function useTick(ms: number) {
  const [, f] = useState(0);
  useEffect(() => { const id = setInterval(() => f((x) => x + 1), ms); return () => clearInterval(id); }, [ms]);
}
const clockOf = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return `${h ? h + ":" : ""}${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
};
function LiveHero({ d }: { d: Draft }) {
  const { t } = useTx();
  useTick(1000);
  const live = d.live === "live", mn = endMins(d), tn = now(), st0 = d.liveStart || tn;
  const pf = d.platform === "TikTok" ? "TikTok Shop" : d.platform || "";
  return (
    <section className={`hh-live ${live ? "" : "prep"}`}>
      <div className="hh-lv-img">{hostPic(d.host) ? <img src={hostPic(d.host)!} alt="" /> : null}<span className="hh-lv-b"><i />{live ? t("home.liveNow") : t("home.hh.starting")}</span></div>
      <div className="grow hh-lv-m">
        <span className="eyebrow" data-no-i18n="1">{[pf, d.shop].filter(Boolean).join(" · ")}</span>
        <b className="hh-lv-t" data-no-i18n="1">{d.name}</b>
        <span className="hh-lv-s">{live ? <><span className="num">{t("home.hh.elapsed", { t: clockOf(tn - st0) })}</span>{mn != null ? <span>{t("home.hh.endsAt", { time: fmtT(st0 + mn * 60e3) })}</span> : null}</> : <span>{t("home.hh.prepSub")}</span>}</span>
      </div>
      <button className="btn primary lg" onClick={act(`go:#/control/${d.id}`)}>{t(live ? "home.hh.openControl" : "home.hh.seeProgress")}<Icon n="chev" /></button>
    </section>
  );
}

/* 刚结束的一场：给结果和下一步（首播结束时就是「第一场直播播完了」） */
type Sx = Session & { d: Draft; key: string };
function LastLive({ s, first }: { s: Sx; first: boolean }) {
  const { t } = useTx();
  const kpi: Array<[string, string]> = [
    [t("home.hh.viewers"), s.viewers.toLocaleString(uiLocale())], [t("home.hh.comments"), String(s.comments)],
    [t("home.hh.answered"), s.comments ? `${Math.round((s.answered / s.comments) * 100)}%` : "—"], [t("home.hh.orders"), String(s.orders)], [t("home.hh.sales"), s.sales ? money0(s.sales) : "—"],
  ];
  const hide = () => { S.lastSeen = s.key; if (first) S.s1GradSeen = true; save(); render(); };
  const pf = s.d.platform === "TikTok" ? "TikTok Shop" : s.d.platform;
  return (
    <section className="card hh-last">
      <div className="hh-last-h">
        <Thumb cls="thumb-sm" img={hostPic(s.host || s.d.host)} />
        <div className="grow hh-lv-m"><span className="eyebrow">{t(first ? "home.firstDone" : "home.hh.lastEnded")}</span><b className="hh-lv-t" data-no-i18n="1">{s.d.name}</b>
          <span className="small muted">{[fmtMD(s.start), t("home.hh.mins", { n: s.mins }), pf].filter(Boolean).join(" · ")}</span></div>
        <button className="he-x" aria-label={t("home.dismiss")} onClick={hide}><Icon n="close" /></button>
      </div>
      <div className="hh-kpi">{kpi.map(([k, v]) => <div key={k}><span>{k}</span><b className="num">{v}</b></div>)}</div>
      <div className="hh-last-f">
        {first ? <button className="btn ghost" onClick={act("trainAvatar")}><Icon n="copy" />{t("home.cloneHost")}</button> : null}
        <span className="grow" />
        <button className="btn" onClick={act(`s2Reuse:${s.d.id}`)}>{t("home.hh.again")}</button>
        <button className="btn primary" onClick={act(`report:${s.key}`)}>{t("home.hh.seeReport")}</button>
      </div>
    </section>
  );
}

const WEEK_MAX = 5, RES_MAX = 4;
function ReturningHome() {
  const st = useApp();
  const { t, label } = useTx();
  const tn = now();
  const fmtD = (ms: number) => (new Date(ms).toDateString() === new Date(tn).toDateString() ? t("home.today") : new Date(ms).toLocaleDateString(uiLocale(), { weekday: "short" }));
  const all = agenda();
  // 正在直播、正在开播的放到顶上（最多两场），其余留在本周列表
  const heroes = all.filter((a) => a.st === "live" || a.st === "preparing").slice(0, 2);
  const ag = all.filter((a) => !heroes.includes(a));
  const ends = (d: Draft) => { const mn = endMins(d); return mn == null ? null : fmtT((d.liveStart || tn) + mn * 60e3); };
  const cell = (a: Ag): ReactNode =>
    a.st === "live" ? <span className="sdot"><i style={{ background: "rgb(231 50 59)" }} />{ends(a.d) ? t("home.liveEnds", { time: ends(a.d)! }) : t("home.liveNow")}</span>
    : a.st === "preparing" ? <span className="sdot v15t-prep"><i />{t("home.starting")}</span>
    : a.st === "error" ? <span className="sdot v15t-err"><i />{t("home.didntStart")}</span>
    : a.st === "attn" ? <span className="sdot warn"><i />{t("home.needsFix")}</span>
    : a.st === "missed" ? <span className="sdot warn"><i />{t("lists.st.missed")}</span>
    : a.st === "planned" ? <span className="sdot s2-plan"><i />{t("lists.plannedManual")}</span>
    : <span className="sdot s2-sched"><i />{t("lists.st.scheduled")}</span>;

  const sessAll = allSessions().sort((a, b) => b.start - a.start);
  const latest = sessAll[0];
  // 刚结束的一场（3 天内、没关掉、现在没在播）单独给一张结果卡
  const fresh = !heroes.length && latest && st.lastSeen !== latest.key && tn - (latest.start + latest.mins * 60e3) < 3 * 86400e3 ? latest : null;
  const first = !!fresh && sessAll.length === 1;
  const again = st.drafts.filter((d) => d.id !== fresh?.d.id && (d.live === "ended" || (d.live !== "live" && d.live !== "scheduled" && d.live !== "error" && (d.sessions || []).length && readiness(d).ready))).slice(0, 2);

  const week = (
    <section className="card">
      <div className="card-h"><div><h2 className="h-sec">{t("home.thisWeek")}</h2></div><a className="link small" href="#/calendar">{t("shell.nav.calendar")}</a></div>
      <div className="card-b" style={{ paddingTop: 4 }}>
        {ag.length ? <>
          {ag.slice(0, WEEK_MAX).map((a) => (
            <div className="hc-ag" role="button" key={a.d.id + a.st} onClick={act(a.act)}>
              <span className="hc-when">{t(new Date(a.when).toDateString() === new Date(tn).toDateString() ? "home.whenToday" : "home.when", { d: fmtD(a.when), t: fmtT(a.when) })}</span>
              <span className="ellipsis"><b style={{ fontWeight: 600 }} data-no-i18n="1">{a.d.name}</b><span className="muted">{` · ${a.d.platform === "TikTok" ? "TikTok Shop" : a.d.platform || t("home.noPlatform")}`}</span></span>
              {cell(a)}<Icon n="chev" />
            </div>
          ))}
          {ag.length > WEEK_MAX ? <a className="hh-more" href="#/calendar">{t("home.hh.moreWeek", { n: ag.length - WEEK_MAX })}<Icon n="chev" /></a> : null}
        </> : (
          <div className="hh-empty"><span className="hh-ei"><Icon n="calendar" /></span>
            <div className="grow"><b>{t(heroes.length ? "home.hh.weekOnlyLive" : "home.nothingThisWeek")}</b><span className="small muted">{t("home.hh.weekEmptySub")}</span></div>
            {again[0] ? <button className="btn sm" onClick={act(`go:#/builder/${again[0].id}/launch`)}>{t("home.schedule")}</button> : <button className="btn sm" onClick={act("create")}>{t("home.create")}</button>}
          </div>
        )}
      </div>
    </section>
  );

  const needs = homeNeeds();
  const needsCard = needs.length ? <NeedsCard rows={needs} /> : null;

  const sess = sessAll.filter((s) => s !== fresh);
  const res = sess.length ? (
    <section className="card">
      <div className="card-h"><div><h2 className="h-sec">{t("home.latestResults")}</h2><p className="small muted" style={{ marginTop: 2 }}>{t("home.hh.recentSub", { n: sessAll.length, sales: money0(sessAll.reduce((a, s) => a + s.sales, 0)) })}</p></div><a className="link small" href="#/history">{t("home.hh.allLives")}</a></div>
      <div className="card-b" style={{ paddingTop: 8 }}>
        {sess.slice(0, RES_MAX).map((s) => { return (
          <div className="hc-res" role="button" key={s.key} onClick={act(`report:${s.key}`)}>
            <Thumb cls="thumb-xs" img={hostPic(s.host || s.d.host)} /><b className="ellipsis">{s.d.name}</b><span className="muted small">{fmtMD(s.start)}</span><ResultCell end={s.end} /><b className={`num ${s.sales ? "" : "muted"}`} style={{ textAlign: "right" }}>{s.sales ? money0(s.sales) : "—"}</b><Icon n="chev" />
          </div>
        ); })}
      </div>
    </section>
  ) : null;

  const quick = (
    <section className="card">
      <div className="card-h"><h2 className="h-sec">{t("home.planNext")}</h2></div>
      <div className="card-b">
        {again.length ? <>
          <span className="eyebrow">{t("home.readyAgain")}</span>
          {again.map((d) => { const last = d.sessions && d.sessions[0]; return (
            <div className="hc-row" style={{ gridTemplateColumns: "28px 1fr auto" }} key={d.id}>
              <Thumb cls="thumb-xs" img={hostPic(d.host)} />
              <div><b style={{ fontWeight: 600 }}>{d.name}</b><span className="small muted" style={{ display: "block" }}>{d.platform ? <Plat name={d.platform} size={14} /> : null}{last ? " · " + t("home.lastLive", { date: fmtMD(last.start) }) : ""}</span></div>
              <button className="btn sm" onClick={act(`go:#/builder/${d.id}/launch`)}>{t("home.schedule")}</button>
            </div>
          ); })}
          <div className="divider" />
        </> : null}
        <span className="eyebrow">{t(again.length ? "home.orPreset" : "home.fromPreset")}</span>
        <div className="hc-quick" style={{ marginTop: 10 }}>
          {["kitchen", "tech", "beauty"].map((id) => { const p = byId(PRESETS, id)!, h = hostOf(p.host)!; return (
            <button className="hc-preset" key={id} onClick={act("create")}><div className="img"><img src={h.img!} alt="" /></div><b>{p.name}</b><span className="small muted">{`${h.name} · ${label(voiceOf(p.voice)!.name)}`}</span></button>
          ); })}
        </div>
      </div>
    </section>
  );

  // 推荐复刻：顶上已经有直播或结果卡时不再叠一条横幅
  const spot = st.spotHidden || heroes.length || fresh ? null : (
    <section className="he-spot">
      <div className="he-img"><img src={hostOf("mia")!.img!} alt="" /></div>
      <div className="grow"><span className="eyebrow">{t("home.suggested")}</span><b>{t("home.cloneBest")}</b></div>
      <button className="btn primary" onClick={act("trainAvatar")}><Icon n="upload" />{t("home.uploadRec")}</button>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={act("spotHide")}><Icon n="close" /></button>
    </section>
  );

  const hour = new Date().getHours();
  const hello = t(hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening");
  const liveD = heroes.find((a) => a.st === "live");
  const sub = [
    liveD ? t("home.hh.subLive", { name: liveD.d.name }) : all.length ? t(all.length === 1 ? "home.livesWeek1" : "home.livesWeekN", { n: all.length }) : "",
    needs.length ? t(needs.length === 1 ? "home.thingsNeed1" : "home.thingsNeedN", { n: needs.length }) : "",
  ].filter(Boolean).join(" · ");

  return (
    <Shell active="home">
      <div className="page">
        <div className="page-head"><div><h1 className="h-page">{hello}</h1>{sub ? <p className="muted">{sub}</p> : null}</div><button className="btn primary lg" onClick={act("create")}><Icon n="plus" />{t("home.create")}</button></div>
        {heroes.length ? <div className="hh-heroes">{heroes.map((a) => <LiveHero key={a.d.id} d={a.d} />)}</div> : null}
        {fresh ? <LastLive s={fresh} first={first} /> : null}
        {spot}
        <div className="hc-grid"><div className="stack">{week}{res}</div><div className="stack">{needsCard}{quick}</div></div>
        <div className="hc-foot">
          <span className="row"><Icon n="user" />{t("home.footAvatars")}</span><a className="link" href="#/avatars/looks">{t("home.manage")}</a><span className="grow" />
          <a className="link" href="#/connections">{t("home.prepareShop")}</a><a className="link" onClick={() => runAct("homeReq")}>{t("home.avatarReq")}</a><a className="link" onClick={() => toast(t("home.guideToast"))}>{t("home.gsGuide")}</a>
        </div>
      </div>
    </Shell>
  );
}

/* ---------- 新客首页（首播前） ---------- */
const firstDraft = () => S.drafts.filter((d) => d.live !== "live" && d.live !== "ended").sort((a, b) => b.updated - a.updated)[0];

const GOAL_IC: Record<string, string> = { quick: "video", clone: "copy", assets: "user" };
/** 新手第一步：直接挑一个热门模板；最后一格是其余模板叠成一摞，悬停散开，点开看全部 */
const TOP = ["kitchen", "tech", "beauty"];
function Tpls() {
  const { t, label } = useTx();
  const l = TOP.map((id) => byId(PRESETS, id)!), rest = PRESETS.filter((p) => !TOP.includes(p.id));
  return (
    <div className="hg-tpls">
      {l.map((p, i) => (
        <button key={p.id} className="hg-tpl" style={{ ["--k" as string]: i }} onClick={act(`tpl:${p.id}`)}>
          <span className="hg-tpl-i"><Room id={p.scene} fmt="p" host={p.host} /></span>
          <span className="hg-tpl-t"><b>{label(p.name)}</b><span>{label(p.theme)}</span></span>
        </button>
      ))}
      <button className="hg-tpl more" style={{ ["--k" as string]: 3 }} onClick={act("create")}>
        <span className="hg-tpl-i"><span className="hg-fan" aria-hidden="true">{rest.slice(0, 3).map((p, i) => <span key={p.id} className="hg-fan-c" style={{ ["--i" as string]: i - 1 }}><Room id={p.scene} fmt="p" host={p.host} /></span>)}</span></span>
        <span className="hg-tpl-t"><b>{t("home.g.moreTpl")}</b><span>{t("home.g.moreN", { n: rest.length })}</span></span>
      </button>
    </div>
  );
}

function GuideCard() {
  const st = useApp();
  const { t, tx } = useTx();
  const d = firstDraft();
  const r = d ? readiness(d) : null;
  const g1 = d
    ? { id: "quick", t: t("home.g.continueFirst"), s: r!.ready ? t("home.g.readyToGo", { name: d.name }) : t("home.g.itemsLeft", { name: d.name, n: r!.total - r!.done }) }
    : { id: "quick", t: t("home.g.startFirst"), s: t("home.g.startFirstSub") };
  const goals = [g1, { id: "clone", t: t("home.g.recreate"), s: "" }, { id: "assets", t: t("home.g.assetsFirst"), s: "" }];
  type Task = { t: string; s?: ReactNode; dyn?: boolean; done: boolean; act: string; btn?: string; wait?: number };
  const next = d && r!.first ? tx(r!.first.st.msg) : "";
  const trained = !!st.trainStarted || st.kind === "returning";
  // 复刻：用复刻主播的那一场；除了等训练，别的都配好了就算「训练期间继续配置」完成
  const cd = st.drafts.filter((x) => x.host === "you" && x.live !== "ended").sort((a, b) => b.updated - a.updated)[0];
  const cr = cd ? readiness(cd) : null, cfgOk = !!cr && (cr.ready || secState(cd!, cr.first!.s.id).st === "wait");
  const tp = (hostOf("you") as { progress?: number } | undefined)?.progress ?? 0;
  const tasksBy: Record<string, Task[]> = {
    quick: [
      // 模板直接摊在这一步里（最后一格「更多模板」看全部），右边不再放按钮
      { t: t("home.g.chooseTemplate"), done: !!d, act: "create" },
      { t: t("home.g.finishContent"), dyn: !!d, s: d ? t("home.g.progress", { done: r!.done, total: r!.total, next }) : "", done: !!(d && r!.ready), act: d ? `go:#/builder/${d.id}/${firstStep(d)}` : "create", btn: t("common.pa.continueSetup") },
      { t: t("home.g.previewRoom"), done: !!(d && d.reviewed), act: d ? `go:#/builder/${d.id}/review` : "create", btn: t("home.g.preview") },
      st.persona === "new_admin"
        ? { t: t("common.pa.goLive"), done: !!st.firstLive, act: d ? `go:#/builder/${d.id}/launch` : "create", btn: t("common.pa.goLive") }
        : { t: t("home.g.goLiveTrial"), done: !!st.firstLive, act: d ? `go:#/builder/${d.id}/launch` : "create", btn: t("common.pa.goLive") },
    ],
    clone: [
      { t: t("home.g.checkReq"), done: !!st.seenReq || trained, act: "homeReq", btn: t("home.g.start") },
      { t: t("home.g.uploadPast"), done: trained, act: "trainAvatar", btn: t("home.g.start") },
      { t: t("home.g.keepSetting"), dyn: trained, s: cd ? t("home.g.progress", { done: cr!.done, total: cr!.total, next: cfgOk ? t("home.g.waitTrain") : tx(cr!.first!.st.msg) }) : t("home.g.trainingN", { n: tp }),
        done: cfgOk, act: cd ? `go:#/builder/${cd.id}/${firstStep(cd)}` : "useHost:you", btn: t(cd ? "common.pa.continueSetup" : "home.g.start") },
      { t: t("home.g.previewAvatar"), dyn: cfgOk && !st.trainDone, s: t("home.g.readySoon"), done: !!st.firstLive, act: cd ? `go:#/builder/${cd.id}/review` : "useHost:you", btn: t("home.g.preview"), wait: st.trainDone ? undefined : tp },
    ],
    assets: [
      { t: t("home.g.chooseAvatar"), done: st.drafts.some((x) => !!x.host), act: "go:#/avatars/looks", btn: t("home.g.start") },
      { t: t("home.g.chooseVoice"), done: st.drafts.some((x) => !!x.voice) || !!(st.favVoices as string[] | undefined)?.length, act: "go:#/avatars/voices", btn: t("home.g.start") },
      { t: t("home.g.useInLive"), done: !!d, act: "create", btn: t("home.g.start") },
    ],
  };
  const goal = goals.some((g) => g.id === st.goal) ? st.goal : "quick";
  const tasks = tasksBy[goal]!;
  const cur = tasks.findIndex((x) => !x.done);
  const run = (a: string) => runAct(a);
  const doneN = tasks.filter((x) => x.done).length;
  return (
    <section className="card s1-guide hg">
      <div className="card-h hg-h">
        <h2 className="h-sec">{t("home.getStarted")}</h2>
        <span className="hg-p"><span className="hg-bar"><i style={{ width: `${(doneN / tasks.length) * 100}%` }} /></span><span className="num">{`${doneN}/${tasks.length}`}</span></span>
        <span className="grow" />
        <button className="btn sm ghost" onClick={act("s1HideGuide")}>{t("home.hide")}</button>
      </div>
      <div className="card-b">
        <div className="goal-tabs hg-goals">
          {goals.map((g, i) => (
            <button key={g.id} className={`goal hg-goal ${i === 0 && d ? "s1-cont" : ""}`} aria-pressed={goal === g.id} onClick={act(`goal:${g.id}`)}>
              <span className="hg-gi"><Icon n={GOAL_IC[g.id]!} /></span><span className="hg-gt"><b>{g.t}</b>{i === 0 && d ? <span>{g.s}</span> : null}</span>
            </button>
          ))}
        </div>
        <div className="tasks hg-tasks" key={goal}>
          {tasks.map((x, i) => (
            <div key={i} className={`task hg-task ${x.done ? "done" : ""} ${i === cur ? "current" : ""}`}>
              <span className="task-n">{x.done ? <Icon n="check" /> : i + 1}</span>
              <div className="hg-body">
                <b className="t">{x.t}</b>{x.dyn ? <div className="small muted">{x.s}</div> : null}
                {i === cur && goal === "quick" && i === 0 ? <Tpls /> : null}
              </div>
              {i === cur && x.wait !== undefined ? <span className="hg-wait" data-train=""><i className="hg-wb"><i style={{ width: `${x.wait}%` }} /></i><span className="num">{t("home.g.trainingN", { n: x.wait })}</span></span>
                : i === cur && x.btn ? <button className={`btn ${goal === "quick" || (goal === "clone" && i > 1) ? "primary" : ""}`} onClick={() => run(x.act)}>{x.btn}</button> : x.done ? <span className="small muted hg-ok">{t("home.g.done")}</span> : null}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ContentList() {
  const st = useApp();
  const { t } = useTx();
  const list = st.drafts.slice().sort((a, b) => b.updated - a.updated).slice(0, 4);
  return (
    <section className="card">
      <div className="card-h"><h2 className="h-sec">{t("home.yourContent")}</h2>{st.drafts.length ? <a className="link small" href="#/live">{t("home.allContent")}</a> : null}</div>
      <div className="card-b">
        {list.length ? list.map((d) => { const r = readiness(d); const on = d.live === "live" || d.live === "preparing"; return (
          <div className="draft-row" key={d.id}>
            <Thumb cls="thumb-sm" img={hostPic(d.host)} />
            <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block" }}>{d.name}</b><div className="small muted"><Plat name={d.platform} empty={t("home.noPlatformYet")} size={14} />{` · ${on ? t(d.live === "live" ? "home.liveNow" : "home.hh.starting") : t("home.ofReady", { done: r.done, total: r.total })}`}</div></div>
            {on ? <a className="btn sm" href={`#/control/${d.id}`}>{t("home.hh.openControl")}</a> : <a className="btn sm" href={`#/builder/${d.id}/${firstStep(d)}`}>{t("common.pa.continueSetup")}</a>}
          </div>
        ); }) : (
          <div className="hg-empty"><span className="hg-ei"><Icon n="video" /></span><b>{t("home.noContent")}</b><button className="btn sm" onClick={act("create")}><Icon n="plus" />{t("home.create")}</button></div>
        )}
      </div>
    </section>
  );
}

function HelpCard() {
  const st = useApp();
  const { t } = useTx();
  return (
    <section className="card">
      <div className="card-h"><h2 className="h-sec">{t("home.help")}</h2></div>
      <div className="card-b help-list hg-help">
        {st.dismissedGuide && !st.firstLive ? <a href="#" onClick={act("s1ShowGuide")}><span className="hg-hi"><Icon n="sparkle" /></span><span className="grow">{t("home.showGuide")}</span><Icon n="chev" /></a> : null}
        <a href="#/connections"><span className="hg-hi"><Icon n="store" /></span><span className="grow">{t("home.prepareShopLong")}</span><Icon n="chev" /></a>
        <a href="#" onClick={(e) => { e.preventDefault(); toast(t("home.reqGuideToast")); }}><span className="hg-hi"><Icon n="user" /></span><span className="grow">{t("home.reqLong")}</span><Icon n="chev" /></a>
        <a href="#" onClick={(e) => { e.preventDefault(); toast(t("home.videoToast")); }}><span className="hg-hi"><Icon n="play" /></span><span className="grow">{t("home.video3")}</span><Icon n="chev" /></a>
      </div>
    </section>
  );
}

function AdminBanner() {
  const st = useApp();
  const { t } = useTx();
  if (st.persona !== "new_admin" || st.s1AdminSeen) return null;
  const c = st.conn.Shopee;
  return (
    <div className="notice s1-banner">
      <Icon n="check" />
      <div className="grow"><b>{t("home.wsReady")}</b><span className="s1-bmeta">{c ? <><Plat name="Shopee" size={14} /> <span data-no-i18n="1">{c.shop}</span></> : null}<span>{t("home.minLive", { n: st.quotaMins })}</span></span></div>
      <button className="btn xs ghost" onClick={act("s1AdminSeen")}><Icon n="close" /></button>
    </div>
  );
}

function NewHome() {
  const st = useApp();
  const { t } = useTx();
  // 第一场正在开播时顶上直接给进度，不再显示新手引导
  const prepping = st.drafts.filter((d) => d.live === "preparing" || d.live === "live").slice(0, 1);
  return (
    <Shell active="home">
      <div className="page">
        <div className="page-head hg-head"><div><h1 className="h-page">{st.brandName ? t("home.welcomeBrand", { brand: st.brandName }) : t("home.welcome")}</h1><p className="muted">{t("home.firstOnAir")}{st.quotaMins > 0 ? <span className="s1-pill hg-pill"><Icon n="sparkle" />{t(st.persona === "new_self" && !st.paid ? "home.trialLeft" : "home.minsLeft", { n: st.quotaMins })}</span> : null}</p></div><button className="btn primary lg" onClick={act("create")}><Icon n="plus" />{t("home.create")}</button></div>
        <AdminBanner />
        {prepping.length ? <div className="hh-heroes">{prepping.map((d) => <LiveHero key={d.id} d={d} />)}</div> : null}
        {st.dismissedGuide || prepping.length ? null : <GuideCard />}
        <div className="home-grid s1-grid2"><div className="stack"><NeedsCard rows={homeNeeds()} /><ContentList /></div><div className="stack"><HelpCard /></div></div>
      </div>
    </Shell>
  );
}

export function HomePage() {
  const st = useApp();
  return st.firstLive ? <ReturningHome /> : <NewHome />;
}

/* 复刻主播的视频要求 */
function ReqModal() {
  const { t } = useTx();
  const up = () => { closeOverlay(); runAct("trainAvatar"); };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("home.req.title")}</h2><p className="small muted" style={{ marginTop: 4 }}>{t("home.req.sub")}</p></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b"><ul className="hg-req">{(["l1", "l2", "l3", "l4"] as const).map((k, i) => <li key={k} style={{ ["--i" as string]: i }}><Icon n="check" /><span>{t("home.req." + k)}</span></li>)}</ul></div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("home.req.later")}</button><button className="btn primary" onClick={up}><Icon n="upload" />{t("home.req.up")}</button></div>
    </>
  );
}
registerAction("homeReq", () => { S.seenReq = true; save(); render(); openModal(() => <ReqModal />, "sm"); });
