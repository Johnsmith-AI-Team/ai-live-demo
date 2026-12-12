"use client";

/* 日历（原型 v15-s2：月 / 周视图；点空白日期先选「已有直播内容 / 新建」；Shopee 进预约设置，TikTok 只记计划时间） */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { fmtSlot, Select, SLOTS } from "../../components/select";
import { runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { failedAt, fmtTime } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { draftOf, hostOf, now, render, S, save, useApp, ymd } from "../../lib/store";
import type { Draft, Session } from "../../lib/types";
import { Shell } from "../shell/shell";
import { createFromDay } from "../create";
import { LiveCell, planned, PLAT_NAME, SetupCell, ShopLine, startedAgo } from "./shared";

let calOffset = 0, weekOffset = 0;
type Ev = { t: number; d: Draft; kind: "scheduled" | "live" | "ended" | "planned" | "error"; s?: Session };
function events(): Ev[] {
  const ev: Ev[] = [];
  S.drafts.forEach((d) => {
    if (d.live === "scheduled" && d.time) ev.push({ t: new Date(d.time).getTime(), d, kind: "scheduled" });
    if (d.live === "live") ev.push({ t: d.liveStart!, d, kind: "live" });
    if (d.live === "error") ev.push({ t: failedAt(d), d, kind: "error" });
    (d.sessions || []).forEach((x) => ev.push({ t: x.start, d, kind: "ended", s: x }));
  });
  S.drafts.filter(planned).forEach((d) => ev.push({ t: new Date(d.planTime!).getTime(), d, kind: "planned" }));
  return ev.sort((a, b) => a.t - b.t);
}
const evAct = (e: Ev) => (e.kind === "live" || e.kind === "error" ? `go:#/control/${e.d.id}` : e.kind === "ended" ? `go:#/result/${e.d.id}/${Math.max(0, (e.d.sessions || []).indexOf(e.s!))}` : `qv:${e.d.id}`);
const dayStart = (dt: Date | number) => { const x = new Date(dt); x.setHours(0, 0, 0, 0); return x; };
const clock = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });

function EvBtn({ e }: { e: Ev }) {
  return (
    <button className={`cal-ev ${e.kind === "planned" ? "scheduled s2-planned" : e.kind}`} onClick={(x) => { x.stopPropagation(); runAct(evAct(e)); }} title={e.d.name}>
      <span className="num">{clock(e.t)}</span>{` ${e.d.name}`}
    </button>
  );
}

export function CalendarPage() {
  const st = useApp();
  const { t, tx } = useTx();
  const view = st.calView === "week" ? "week" : "month";
  const ev = events();
  const today = dayStart(new Date());
  const onDay = (dd: Date) => ev.filter((e) => new Date(e.t).toDateString() === dd.toDateString());
  let grid, title: string, prev: () => void, next: () => void;
  if (view === "month") {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + calOffset);
    const y = base.getFullYear(), mo = base.getMonth(), startDay = new Date(y, mo, 1).getDay();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const dd = new Date(y, mo, 1 - startDay + i);
      const list = onDay(dd), future = dd >= today;
      cells.push(
        <div key={i} className={`cal-cell ${dd.getMonth() !== mo ? "out" : ""} ${dd.getTime() === today.getTime() ? "today" : ""} ${future ? "s2-free" : ""}`} onClick={future ? () => openDay(ymd(dd)) : undefined}>
          <span className="cal-d">{dd.getDate()}</span>
          {list.slice(0, 3).map((e, k) => <EvBtn key={k} e={e} />)}
          {list.length > 3 ? <span className="small muted">{t("lists.cal.more", { n: list.length - 3 })}</span> : null}
          {future ? <span className="s2-add"><Icon n="plus" /></span> : null}
        </div>,
      );
      if (i >= 34 && dd.getMonth() !== mo && dd.getDay() === 6) break;
    }
    grid = <><div className="cal-head">{["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((x) => <span key={x}>{t("lists.cal." + x)}</span>)}</div><div className="cal-grid">{cells}</div></>;
    title = base.toLocaleDateString(uiLocale(), { month: "long", year: "numeric" });
    prev = () => { calOffset -= 1; render(); }; next = () => { calOffset += 1; render(); };
  } else {
    const s = dayStart(new Date()); s.setDate(s.getDate() - s.getDay() + weekOffset * 7);
    const days = [...Array(7)].map((_, i) => { const x = new Date(s); x.setDate(s.getDate() + i); return x; });
    grid = (
      <div className="s2-week">
        {days.map((dd, i) => {
          const list = onDay(dd), future = dd >= today;
          return (
            <div key={i} className={`s2-wd ${dd.getTime() === today.getTime() ? "today" : ""}`}>
              <div className="s2-wd-h"><span>{dd.toLocaleDateString(uiLocale(), { weekday: "short" })}</span><b>{dd.getDate()}</b></div>
              <div className="s2-wd-b">{list.map((e, k) => <EvBtn key={k} e={e} />)}</div>
              {future ? <button className="btn xs ghost s2-wd-add" onClick={() => openDay(ymd(dd))}><Icon n="plus" />{t("lists.cal.add")}</button> : null}
            </div>
          );
        })}
      </div>
    );
    const e = days[6]!;
    title = `${days[0]!.toLocaleDateString(uiLocale(), { month: "short", day: "numeric" })} – ${e.toLocaleDateString(uiLocale(), { month: "short", day: "numeric", year: "numeric" })}`;
    prev = () => { weekOffset -= 1; render(); }; next = () => { weekOffset += 1; render(); };
  }
  const upcoming = ev.filter((e) => e.kind !== "ended" && e.kind !== "error" && e.t >= now() - 6 * 3600e3);
  const upLabel = (e: Ev) => (e.kind === "live" ? <span className="pill dark"><span className="d" />{t("lists.st.live")}</span>
    : e.kind === "planned" ? <span className="sdot s2-plan"><i />{t("lists.plannedManual")}</span>
    : <span className="sdot s2-sched"><i />{t("lists.st.scheduled")}</span>);
  const setView = (v: string) => { S.calView = v; save(); render(); };

  return (
    <Shell active="live" sub="calendar">
      <div className="page">
        <div className="page-head"><div><h1 className="h-page">{t("shell.nav.calendar")}</h1></div><button className="btn primary lg" onClick={() => runAct("create")}><Icon n="plus" />{t("lists.create")}</button></div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 280px", gap: 24, alignItems: "start" }}>
          <div className="card" style={{ overflow: "hidden" }}>
            <div className="between" style={{ padding: "16px 20px", gap: 12, flexWrap: "wrap" }}>
              <div className="row">
                <button className="btn sm icon" aria-label={t(view === "week" ? "lists.cal.prevWeek" : "lists.cal.prevMonth")} onClick={prev} style={{ transform: "rotate(180deg)" }}><Icon n="chev" /></button>
                <button className="btn sm" onClick={() => { weekOffset = 0; calOffset = 0; render(); }}>{t("lists.cal.today")}</button>
                <button className="btn sm icon" aria-label={t(view === "week" ? "lists.cal.nextWeek" : "lists.cal.nextMonth")} onClick={next}><Icon n="chev" /></button>
                <b className="h-sec" style={{ marginLeft: 8 }}>{title}</b>
              </div>
              <div className="row"><div className="seg sm">
                <button aria-pressed={view === "month"} onClick={() => setView("month")}>{t("lists.cal.month")}</button>
                <button aria-pressed={view === "week"} onClick={() => setView("week")}>{t("lists.cal.week")}</button>
              </div></div>
            </div>
            <div className="between s2-calbar">
              <div className="row small muted" style={{ gap: 14 }}>
                <span className="row" style={{ gap: 6 }}><i className="lg-dot lg-live" />{t("lists.st.live")}</span>
                <span className="row" style={{ gap: 6 }}><i className="lg-dot lg-sched" />{t("lists.st.scheduled")}</span>
                <span className="row" style={{ gap: 6 }}><i className="lg-dot s2-lg-plan" />{t("lists.cal.plannedTikTok")}</span>
                <span className="row" style={{ gap: 6 }}><i className="lg-dot" style={{ background: "var(--subtle-2)" }} />{t("lists.st.ended")}</span>
                <span className="row" style={{ gap: 6 }}><i className="lg-dot lg-err" />{t("home.didntStart")}</span>
              </div>
              <span className="tag s2-phase" title={t("lists.cal.phaseTip")}>{t("lists.cal.phase2")}</span>
            </div>
            {grid}
          </div>
          <div className="card">
            <div className="card-h"><h2 className="h-sec">{t("lists.cal.comingUp")}</h2></div>
            <div className="card-b">
              {upcoming.length ? upcoming.map((e, k) => (
                <div key={k} className="session" style={{ gridTemplateColumns: "1fr auto", cursor: "pointer" }} onClick={() => runAct(evAct(e))}>
                  <b className="ellipsis">{e.d.name}</b>{upLabel(e)}
                  <span className="small muted ellipsis" style={{ gridColumn: "1 / -1" }}>{`${e.kind === "live" ? tx(startedAgo(e.t)) : fmtTime(e.t)} · ${PLAT_NAME(e.d.platform)}`}</span>
                </div>
              )) : <p className="muted small">{t("lists.cal.nothingUp")}</p>}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}

/* ---------- 点日期：选已有内容 / 新建；TikTok 记计划时间 ---------- */
let dayCtx: { date: string; tik?: string | null } = { date: "" };
function openDay(date: string) { dayCtx = { date }; openModal(() => <DayModal />, "sm"); }

function dayBack() { dayCtx.tik = null; openModal(() => <DayModal />, "sm"); }
function dayPick(id: string) {
  const d = draftOf(id)!, date = dayCtx.date;
  if (d.live === "scheduled") { closeOverlay(); go(`#/builder/${d.id}/launch`); toast(m("lists.cal.alreadySched", { time: fmtTime(d.time) })); return; }
  if (d.platform === "TikTok") { dayCtx.tik = d.id; openModal(() => <DayModal />, "sm"); return; }
  if (d.platform === "Shopee") { d.timing = "schedule"; d.time = date + "T20:00"; }
  save(d); closeOverlay(); go(`#/builder/${d.id}/platform`);
  toast(d.platform === "Shopee" ? m("lists.cal.startSet", { time: fmtTime(d.time) }) : m("lists.cal.choosePlatform"));
}
function planSave(time: string) {
  const d = draftOf(dayCtx.tik)!;
  d.planTime = `${dayCtx.date}T${time || "20:00"}`; save(d); closeOverlay(); render(); toast(m("lists.cal.plannedSaved"));
}
function DayModal() {
  const st = useApp();
  const { t } = useTx();
  const [pt, setPt] = useState("20:00");
  const { date, tik } = dayCtx;
  const lbl = new Date(date + "T12:00").toLocaleDateString(uiLocale(), { weekday: "short", month: "short", day: "numeric" });
  if (tik) {
    const d = draftOf(tik)!;
    const saveTime = () => planSave(pt);
    return (
      <>
        <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("lists.cal.tikManual")}</h2><p className="small muted" style={{ marginTop: 4 }}>{`${d.name} · ${lbl}`}</p></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
        <div className="modal-b stack" style={{ gap: 16 }}>
          <div className="notice warn"><Icon n="info" /><div>{t("lists.cal.wontStart")}</div></div>
          <div className="field" style={{ maxWidth: 220 }}><label htmlFor="s2pt">{t("lists.cal.plannedTime")}</label><Select id="s2pt" value={pt} onChange={setPt} options={SLOTS.map((s) => ({ v: s, l: fmtSlot(s) }))} /></div>
        </div>
        <div className="modal-f"><button className="btn" onClick={dayBack}>{t("lists.cal.back")}</button><button className="btn primary" onClick={saveTime}>{t("lists.cal.savePlanned")}</button></div>
      </>
    );
  }
  const list = st.drafts.filter((d) => d.live !== "live" && d.live !== "preparing");
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("lists.cal.planOn", { date: lbl })}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b stack" style={{ gap: 14 }}>
        <b className="h-card">{t("lists.cal.useExisting")}</b>
        <div className="card s2-daylist">
          {list.length ? list.map((d) => { const hh = hostOf(d.host); return (
            <div key={d.id} className="prod-row s2-dayrow" onClick={() => dayPick(d.id)}>
              <div className="thumb-xs">{hh && hh.img ? <img src={hh.img} alt="" /> : null}</div>
              <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block" }}>{d.name}</b><span className="small"><ShopLine d={d} /></span></div>
              <span>{d.live === "scheduled" || planned(d) ? <LiveCell d={d} /> : <SetupCell d={d} />}</span><Icon n="chev" />
            </div>
          ); }) : <p className="small muted" style={{ padding: 16 }}>{t("lists.cal.nothingToPlan")}</p>}
        </div>
      </div>
      <div className="modal-f"><span className="small muted">{t("lists.cal.orNew")}</span><button className="btn primary" onClick={() => { closeOverlay(); createFromDay(date); }}><Icon n="plus" />{t("lists.create")}</button></div>
    </>
  );
}
