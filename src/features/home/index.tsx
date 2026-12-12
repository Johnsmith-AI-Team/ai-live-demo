"use client";

/* 首页。
   老客（首播过）：原型 home.js（本周、待办、最近结果、下一场）+ Step 4 精简推荐卡 + 整体复查（本周只列真实场次）+ Step 1 首播完成卡
   新客（首播前）：Step 1 欢迎页（开始使用引导、待办、直播内容、帮助） */
import { type ReactNode } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { PRESETS } from "../../lib/data";
import { registerAction, runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { failedAt, firstStep, readiness, voiceOf } from "../../lib/model";
import { toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { byId, hostOf, now, render, S, save, useApp } from "../../lib/store";
import type { Draft, Session } from "../../lib/types";
import { Shell } from "../shell/shell";
import { homeNeeds, type NeedRow } from "./needs";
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

function NeedsCard({ rows }: { rows: NeedRow[] }) {
  const { t, tx } = useTx();
  if (!rows.length) return null;
  return (
    <section className="card">
      <div className="card-h"><div className="row"><h2 className="h-sec">{t("home.needsYou")}</h2><span className="count-b">{rows.length}</span></div></div>
      <div className="card-b" style={{ paddingTop: 8 }}>
        {rows.map((n, i) => (
          <div className="hc-row" key={i}>
            <span className={`hc-ic ${n.tone}`}><Icon n={n.ic} /></span>
            <div style={{ minWidth: 0 }}>
              <b className="ellipsis" style={{ display: "block", fontWeight: 600 }}>{tx(n.t)}</b>
              <span className="small muted ellipsis" style={{ display: "block" }}>{tx(n.s)}</span>
            </div>
            <button className={`btn sm ${n.p ? "primary" : ""}`} onClick={act(n.act)}>{tx(n.b)}</button>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- 老客首页 ---------- */
type Ag = { d: Draft; when: number; st: "live" | "preparing" | "error" | "ready" | "attn" | "planned"; act: string };
function agenda(): Ag[] {
  const t = now(), wk = t + 7 * 86400e3;
  const rank: Record<string, number> = { live: 0, preparing: 0, error: 1 };
  const ag: Ag[] = [];
  S.drafts.forEach((d) => {
    const t0 = (d.prep && d.prep.t0) || t;
    if (d.live === "live") ag.push({ d, when: d.liveStart || t, st: "live", act: `go:#/control/${d.id}` });
    else if (d.live === "preparing") ag.push({ d, when: t0, st: "preparing", act: `go:#/control/${d.id}` });
    else if (d.live === "error") ag.push({ d, when: failedAt(d), st: "error", act: `go:#/control/${d.id}` });
    else if (d.live === "scheduled" && d.time) { const w = new Date(d.time).getTime(); if (w <= wk) ag.push({ d, when: w, st: readiness(d).ready ? "ready" : "attn", act: `qv:${d.id}` }); }
    else if (d.planTime && d.platform === "TikTok") { const w = new Date(d.planTime).getTime(); if (w >= t - 3600e3 && w <= wk) ag.push({ d, when: w, st: "planned", act: `qv:${d.id}` }); }
  });
  return ag.sort((a, b) => (rank[a.st] ?? 2) - (rank[b.st] ?? 2) || a.when - b.when);
}

function ResultCell({ end }: { end: string }) {
  const { label } = useTx();
  if (end === "Completed") return <span className="sdot ok"><i />{label("Completed")}</span>;
  if (end === "Interrupted") return <span className="sdot danger"><i />{label("Interrupted")}</span>;
  return <span className="sdot warn"><i />{label("Ended early")}</span>;
}

function ReturningHome() {
  const st = useApp();
  const { t, label } = useTx();
  const tn = now();
  const fmtD = (ms: number) => (new Date(ms).toDateString() === new Date(tn).toDateString() ? t("home.today") : new Date(ms).toLocaleDateString(uiLocale(), { weekday: "short" }));
  const ag = agenda();
  const ends = (d: Draft) => { const mn = endMins(d); return mn == null ? null : fmtT((d.liveStart || tn) + mn * 60e3); };
  const cell = (a: Ag): ReactNode =>
    a.st === "live" ? <span className="sdot"><i style={{ background: "rgb(231 50 59)" }} />{ends(a.d) ? t("home.liveEnds", { time: ends(a.d)! }) : t("home.liveNow")}</span>
    : a.st === "preparing" ? <span className="sdot v15t-prep"><i />{t("home.starting")}</span>
    : a.st === "error" ? <span className="sdot v15t-err"><i />{t("home.didntStart")}</span>
    : a.st === "attn" ? <span className="sdot warn"><i />{t("home.needsFix")}</span>
    : a.st === "planned" ? <span className="small muted">{t("home.planned")}</span>
    : <span className="small muted">{label("Ready")}</span>;
  const week = (
    <section className="card">
      <div className="card-h"><div><h2 className="h-sec">{t("home.thisWeek")}</h2></div><a className="link small" href="#/calendar">{t("shell.nav.calendar")}</a></div>
      <div className="card-b" style={{ paddingTop: 4 }}>
        {ag.length ? ag.map((a) => (
          <div className="hc-ag" role="button" key={a.d.id + a.st} onClick={act(a.act)}>
            <span className="hc-when">{t(new Date(a.when).toDateString() === new Date(tn).toDateString() ? "home.whenToday" : "home.when", { d: fmtD(a.when), t: fmtT(a.when) })}</span>
            <span className="ellipsis"><b style={{ fontWeight: 600 }} data-no-i18n="1">{a.d.name}</b><span className="muted">{` · ${a.d.platform === "TikTok" ? "TikTok Shop" : a.d.platform || t("home.noPlatform")}`}</span></span>
            {cell(a)}<Icon n="chev" />
          </div>
        )) : (
          <p className="muted small" style={{ padding: "12px 0" }}>{`${t("home.nothingThisWeek")} · `}<a className="link" onClick={act("create")}>{t("home.create")}</a></p>
        )}
      </div>
    </section>
  );

  const needs = homeNeeds();
  const needsCard = needs.length ? <NeedsCard rows={needs} /> : (
    <section className="card"><div className="card-b" style={{ padding: "20px 24px" }}><div className="row"><span className="hc-ic ok"><Icon n="check" /></span><div><b style={{ display: "block" }}>{t("home.nothingNeeds")}</b><span className="small muted">{t("home.startOnOwn")}</span></div></div></div></section>
  );

  const sess = allSessions().sort((a, b) => b.start - a.start).slice(0, 4);
  const res = sess.length ? (
    <section className="card">
      <div className="card-h"><div><h2 className="h-sec">{t("home.latestResults")}</h2><p className="small muted" style={{ marginTop: 2 }}>{t("home.sinceChecked", { n: sess.length })}</p></div><a className="link small" href="#/history">{t("shell.nav.history")}</a></div>
      <div className="card-b" style={{ paddingTop: 8 }}>
        {sess.map((s) => { const h = hostOf(s.host || s.d.host); return (
          <div className="hc-res" role="button" key={s.key} onClick={act(`report:${s.key}`)}>
            <Thumb cls="thumb-xs" img={h?.img} /><b className="ellipsis">{s.d.name}</b><span className="muted small">{fmtMD(s.start)}</span><ResultCell end={s.end} /><b className="num" style={{ textAlign: "right" }}>{money0(s.sales)}</b><Icon n="chev" />
          </div>
        ); })}
      </div>
    </section>
  ) : null;

  const again = st.drafts.filter((d) => d.live === "ended" || (d.live !== "live" && d.live !== "scheduled" && d.live !== "error" && (d.sessions || []).length && readiness(d).ready)).slice(0, 2);
  const quick = (
    <section className="card">
      <div className="card-h"><h2 className="h-sec">{t("home.planNext")}</h2></div>
      <div className="card-b">
        {again.length ? <>
          <span className="eyebrow">{t("home.readyAgain")}</span>
          {again.map((d) => { const h = hostOf(d.host); const last = d.sessions && d.sessions[0]; return (
            <div className="hc-row" style={{ gridTemplateColumns: "28px 1fr auto" }} key={d.id}>
              <Thumb cls="thumb-xs" img={h?.img} />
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

  const spot = st.spotHidden ? null : (
    <section className="he-spot">
      <div className="he-img"><img src={hostOf("mia")!.img!} alt="" /></div>
      <div className="grow"><span className="eyebrow">{t("home.suggested")}</span><b>{t("home.cloneBest")}</b></div>
      <button className="btn primary" onClick={act("trainAvatar")}><Icon n="upload" />{t("home.uploadRec")}</button>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={act("spotHide")}><Icon n="close" /></button>
    </section>
  );

  const hour = new Date().getHours();
  const hello = t(hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening");
  const sub = [
    t(ag.length === 1 ? "home.livesWeek1" : "home.livesWeekN", { n: ag.length }),
    needs.length ? t(needs.length === 1 ? "home.thingsNeed1" : "home.thingsNeedN", { n: needs.length }) : t("home.nothingNeedsYou"),
    sess.length ? t("home.newResults", { n: sess.length }) : "",
  ].filter(Boolean).join(" · ");

  return (
    <Shell active="home">
      <div className="page">
        <div className="page-head"><div><h1 className="h-page">{hello}</h1><p className="muted">{sub}</p></div><button className="btn primary lg" onClick={act("create")}><Icon n="plus" />{t("home.create")}</button></div>
        {spot}
        <GradCard />
        <div className="hc-grid"><div className="stack">{week}{res}</div><div className="stack">{needsCard}{quick}</div></div>
        <div className="hc-foot">
          <span className="row"><Icon n="user" />{t("home.footAvatars")}</span><a className="link" href="#/avatars/looks">{t("home.manage")}</a><span className="grow" />
          <a className="link" href="#/connections">{t("home.prepareShop")}</a><a className="link" onClick={() => toast(t("home.reqToast"))}>{t("home.avatarReq")}</a><a className="link" onClick={() => toast(t("home.guideToast"))}>{t("home.gsGuide")}</a>
        </div>
      </div>
    </Shell>
  );
}

/** Step 1：首播完成后给一次「下一步可以试试」 */
function GradCard() {
  const st = useApp();
  const { t } = useTx();
  const ob = st.onboard as { via?: string } | undefined;
  if (!st.firstLive || !ob || ob.via === "existing" || st.s1GradSeen) return null;
  if (st.drafts.some((x) => x.live === "live") || !st.drafts.some((x) => (x.sessions || []).length)) return null;
  const d = st.drafts.find((x) => (x.sessions || []).length);
  return (
    <section className="he-spot s1-grad">
      <div className="he-img s1-grad-ic"><Icon n="check" /></div>
      <div className="grow"><span className="eyebrow">{t("home.getStarted")}</span><b>{t("home.firstDone")}</b></div>
      <button className="btn" onClick={act("trainAvatar")}>{t("home.cloneHost")}</button>
      {d ? <button className="btn primary" onClick={act(`s2Reuse:${d.id}`)}>{t("home.reuse")}</button> : null}
      <button className="he-x" aria-label={t("home.gotIt")} onClick={act("s1GradSeen")}><Icon n="close" /></button>
    </section>
  );
}

/* ---------- 新客首页（首播前） ---------- */
const firstDraft = () => S.drafts.filter((d) => d.live !== "live" && d.live !== "ended").sort((a, b) => b.updated - a.updated)[0];

const GOAL_IC: Record<string, string> = { quick: "video", clone: "copy", assets: "user" };
/** 新手第一步：直接挑一个热门模板 */
function Tpls() {
  const { t, label } = useTx();
  const l = ["kitchen", "tech", "beauty"].map((id) => byId(PRESETS, id)!);
  return (
    <div className="hg-tpls">
      {l.map((p, i) => (
        <button key={p.id} className="hg-tpl" style={{ ["--k" as string]: i }} onClick={act(`tpl:${p.id}`)}>
          <span className="hg-tpl-i"><Room id={p.scene} fmt="p" host={p.host} /></span>
          <span className="hg-tpl-t"><b>{label(p.name)}</b><span>{label(p.theme)}</span></span>
        </button>
      ))}
      <button className="hg-tpl more" style={{ ["--k" as string]: 3 }} onClick={act("create")}><span className="hg-tpl-i"><Icon n="layers" /><b>{t("home.g.moreTpl")}</b></span></button>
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
  type Task = { t: string; s?: ReactNode; dyn?: boolean; done: boolean; act: string; btn: string };
  const next = d && r!.first ? tx(r!.first.st.msg) : "";
  const tasksBy: Record<string, Task[]> = {
    quick: [
      { t: t("home.g.chooseTemplate"), done: !!d, act: "create", btn: t("home.g.browseTemplates") },
      { t: t("home.g.finishContent"), dyn: !!d, s: d ? t("home.g.progress", { done: r!.done, total: r!.total, next }) : "", done: !!(d && r!.ready), act: d ? `go:#/builder/${d.id}/${firstStep(d)}` : "create", btn: t("common.pa.continueSetup") },
      { t: t("home.g.previewRoom"), done: !!(d && d.reviewed), act: d ? `go:#/builder/${d.id}/review` : "create", btn: t("home.g.preview") },
      st.persona === "new_admin"
        ? { t: t("common.pa.goLive"), done: !!st.firstLive, act: d ? `go:#/builder/${d.id}/launch` : "create", btn: t("common.pa.goLive") }
        : { t: t("home.g.goLiveTrial"), done: !!st.firstLive, act: d ? `go:#/builder/${d.id}/launch` : "create", btn: t("common.pa.goLive") },
    ],
    clone: [
      { t: t("home.g.checkReq"), done: false, act: "toast:req", btn: t("home.g.start") },
      { t: t("home.g.uploadPast"), done: false, act: "go:#/avatars/looks", btn: t("home.g.start") },
      { t: t("home.g.keepSetting"), done: false, act: "create", btn: t("home.g.start") },
      { t: t("home.g.previewAvatar"), done: false, act: "create", btn: t("home.g.start") },
    ],
    assets: [
      { t: t("home.g.chooseAvatar"), done: false, act: "go:#/avatars/looks", btn: t("home.g.start") },
      { t: t("home.g.chooseVoice"), done: false, act: "go:#/avatars/voices", btn: t("home.g.start") },
      { t: t("home.g.useInLive"), done: !!d, act: "create", btn: t("home.g.start") },
    ],
  };
  const goal = goals.some((g) => g.id === st.goal) ? st.goal : "quick";
  const tasks = tasksBy[goal]!;
  const cur = tasks.findIndex((x) => !x.done);
  const run = (a: string) => (a === "toast:req" ? toast(t("home.g.reqOpens")) : runAct(a));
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
              {i === cur ? <button className={`btn ${goal === "quick" ? "primary" : ""}`} onClick={() => run(x.act)}>{x.btn}</button> : x.done ? <span className="small muted hg-ok">{t("home.g.done")}</span> : null}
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
        {list.length ? list.map((d) => { const r = readiness(d); const h = hostOf(d.host); return (
          <div className="draft-row" key={d.id}>
            <Thumb cls="thumb-sm" img={h?.img} />
            <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block" }}>{d.name}</b><div className="small muted"><Plat name={d.platform} empty={t("home.noPlatformYet")} size={14} />{` · ${t("home.ofReady", { done: r.done, total: r.total })}`}</div></div>
            <a className="btn sm" href={`#/builder/${d.id}/${firstStep(d)}`}>{t("common.pa.continueSetup")}</a>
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
  return (
    <Shell active="home">
      <div className="page">
        <div className="page-head hg-head"><div><h1 className="h-page">{st.brandName ? t("home.welcomeBrand", { brand: st.brandName }) : t("home.welcome")}</h1><p className="muted">{t("home.firstOnAir")}{st.quotaMins > 0 ? <span className="s1-pill hg-pill"><Icon n="sparkle" />{t("home.trialLeft", { n: st.quotaMins })}</span> : null}</p></div><button className="btn primary lg" onClick={act("create")}><Icon n="plus" />{t("home.create")}</button></div>
        <AdminBanner />
        {st.dismissedGuide ? null : <GuideCard />}
        <div className="home-grid s1-grid2"><div className="stack"><NeedsCard rows={homeNeeds()} /><ContentList /></div><div className="stack"><HelpCard /></div></div>
      </div>
    </Shell>
  );
}

export function HomePage() {
  const st = useApp();
  return st.firstLive ? <ReturningHome /> : <NewHome />;
}
