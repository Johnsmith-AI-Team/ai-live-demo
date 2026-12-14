"use client";

/* 日历（原型 v15-s2：月 / 周视图；点空白日期先选「已有直播内容 / 新建」；两个平台同一个排期弹窗，按到点会怎样区分：Shopee 自动开播，TikTok 提醒你手动开） */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { fmtSlot, Select, SLOTS } from "../../components/select";
import { runAct } from "../../lib/actions";
import { inTz } from "../sections/platform";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { clashOf, failedAt, fmtTime, readiness } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { draftOf, hostOf, hostPic, now, render, S, save, shopeeExpAt, useApp, ymd } from "../../lib/store";
import type { Draft, Session } from "../../lib/types";
import { Shell } from "../shell/shell";
import { createFromDay } from "../create";
import { openConnect } from "../shell/overlays";
import { LiveCell, missed, planned, PLAT_NAME, SetupCell, ShopLine, startedAgo } from "./shared";
import { Outcome, ttCk } from "./plan";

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
/** 已定时、但还有要修改的（敏感词、商品下架……）：到点开不了，和首页、列表一样标「待修改」 */
const fix = (e: Ev) => e.kind === "scheduled" && !readiness(e.d).ready;
const dayStart = (dt: Date | number) => { const x = new Date(dt); x.setHours(0, 0, 0, 0); return x; };
const clock = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });

function EvBtn({ e }: { e: Ev }) {
  return (
    <button className={`cal-ev ${e.kind === "planned" ? `scheduled s2-planned ${missed(e.d) ? "pl-missed" : ""}` : e.kind}${fix(e) ? " cal-fix" : ""}`} onClick={(x) => { x.stopPropagation(); runAct(evAct(e)); }} title={e.d.name}>
      {e.kind === "planned" ? <Icon n="bell" cls="pl-evi" /> : fix(e) ? <Icon n="alert" cls="pl-evi" /> : null}<span className="num">{clock(e.t)}</span>{` ${e.d.name}`}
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
          {list.length > 3 ? <button className="link small cal-more" onClick={(x) => { x.stopPropagation(); openDayList(ymd(dd)); }}>{t("lists.cal.more", { n: list.length - 3 })}</button> : null}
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
    : e.kind === "planned" ? <LiveCell d={e.d} />
    : fix(e) ? <span className="sdot warn"><i />{t("home.needsFix")}</span>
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
                <span className="row" style={{ gap: 6 }}><i className="lg-dot s2-lg-plan" />{t("lists.plannedManual")}</span>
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
let dayCtx: { date: string; sched?: string | null; time?: string } = { date: "" };
function openDay(date: string) { dayCtx = { date }; openModal(() => <DayModal />, "sm"); }

function dayBack() { dayCtx.sched = null; openModal(() => <DayModal />, "sm"); }

/* 「还有 n 个」：当天全部场次 */
function openDayList(date: string) { openModal(() => <DayList date={date} />, "sm"); }
function DayList({ date }: { date: string }) {
  const { t } = useTx();
  const lbl = new Date(date + "T12:00").toLocaleDateString(uiLocale(), { weekday: "short", month: "short", day: "numeric" });
  const list = events().filter((e) => ymd(new Date(e.t)) === date);
  const future = new Date(date + "T23:59") >= new Date();
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{lbl}</h2><p className="small muted" style={{ marginTop: 4 }}>{t("lists.cal.nOnDay", { n: list.length })}</p></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b"><div className="cal-dl">{list.map((e, k) => <EvBtn key={k} e={e} />)}</div></div>
      {future ? <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => openDay(date)}><Icon n="plus" />{t("lists.cal.planMore")}</button></div> : null}
    </>
  );
}

/* Shopee：在弹窗里选时间、跑检查、确认定时，不跳去配置页 */
type CalCk = { tone: "b" | "w"; text: string; act?: () => void; b?: string };
function calChecks(d: Draft, time: string, t: (k: string, v?: Record<string, string | number>) => string, lb_: (s: string) => string): CalCk[] {
  const out: CalCk[] = [];
  const at = new Date(time).getTime();
  if (at < now() + 10 * 60e3) out.push({ tone: "b", text: t("lists.cal.ckPast") });
  if (!S.conn.Shopee) out.push({ tone: "b", text: t("lists.cal.ckConn"), act: () => openConnect("Shopee", () => openModal(() => <DayModal />, "sm")), b: t("lists.cal.ckConnB") });
  const r = readiness(d);
  if (!r.ready && r.first) out.push({ tone: "b", text: t("lists.cal.ckSetup", { n: r.total - r.done, sec: lb_(r.first.s.name) }), act: () => { closeOverlay(); go(`#/builder/${d.id}/${r.first!.s.id}`); }, b: t("lists.cal.ckSetupB") });
  const h = hostOf(d.host);
  if (h && h.status !== "Ready") out.push({ tone: "b", text: t("lists.cal.ckHost", { name: h.name }) });
  const exp = shopeeExpAt();
  if (exp && at > exp) out.push({ tone: "w", text: t("lists.cal.ckExp"), act: () => { S.shopeeRefreshed = true; save(); render(); toast(m("lists.cal.refreshed")); }, b: t("launch.ck.b_refresh") });
  const c = clashOf(d, time);
  if (c) out.push({ tone: "w", text: t("launch.pf.clash", { name: c.name, time: fmtTime(c.time) }) });
  return out;
}
function schedConfirm(d: Draft, time: string) {
  d.timing = "schedule"; d.timingSet = true; d.time = time; d.live = "scheduled";
  d.confirmed = Object.assign({}, d.confirmed, { avatar: true, visuals: true, interact: true });
  d.schedSnap = { at: now(), title: d.roomTitle || d.name, n: d.products.length };
  save(d); closeOverlay(); render();
  toast(m("launch.go.scheduled", { time: inTz(time, d) }));
}
/* TikTok（会议议题 4）：和 Shopee 用同一个弹窗，到点提醒你开，所以只有「时间太近」会拦；桌面端、登录、推流有问题提醒去修 */
function ttCalChecks(d: Draft, time: string, t: (k: string, v?: Record<string, string | number>) => string, lb_: (s: string) => string): CalCk[] {
  const out: CalCk[] = [];
  if (new Date(time).getTime() < now() + 10 * 60e3) out.push({ tone: "b", text: t("lists.cal.ckPast") });
  const r = readiness(d);
  if (!r.ready && r.first) out.push({ tone: "w", text: t("lists.cal.ckSetup", { n: r.total - r.done, sec: lb_(r.first.s.name) }), act: () => { closeOverlay(); go(`#/builder/${d.id}/${r.first!.s.id}`); }, b: t("lists.cal.ckSetupB") });
  const h = hostOf(d.host);
  if (h && h.status !== "Ready") out.push({ tone: "w", text: t("lists.cal.ckHostTt", { name: h.name }) });
  ttCk(d, () => openModal(() => <DayModal />, "sm")).filter((x) => !x.ok).forEach((x) => out.push({ tone: "w", text: t("lists.pl.bad_" + x.k), act: () => { closeOverlay(); x.fix!(); }, b: t("lists.pl.fix_" + x.k) }));
  return out;
}
function SchedStep({ d, lbl }: { d: Draft; lbl: string }) {
  useApp();
  const { t, label } = useTx();
  const [pt, setPt] = useState(dayCtx.time || "20:00");
  const time = `${dayCtx.date}T${pt}`, tt = d.platform === "TikTok";
  const ck = (tt ? ttCalChecks : calChecks)(d, time, t, label), bad = ck.some((x) => x.tone === "b");
  const was = d.live === "scheduled" ? d.time : d.planTime, move = !!was && was !== time;
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("launch.pf.schedStart")}</h2><p className="small muted" style={{ marginTop: 4 }}>{`${d.name} · ${lbl}`}</p></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b stack" style={{ gap: 14 }}>
        <div className="field" style={{ maxWidth: 220 }}><label htmlFor="s2st">{t("launch.pf.starts")}</label><Select id="s2st" value={pt} onChange={(v) => { dayCtx.time = v; setPt(v); }} options={SLOTS.map((s) => ({ v: s, l: fmtSlot(s) }))} /></div>
        <Outcome manual={tt} />
        {move ? <div className="cal-ckr mv"><Icon n="clock" /><span className="grow">{t("lists.cal.moveFrom", { time: fmtTime(was) })}</span></div> : null}
        <div className="cal-ck" key={pt}>
          {ck.length ? ck.map((x, i) => (
            <div key={i} className={`cal-ckr ${x.tone}`} style={{ ["--i" as string]: i }}><Icon n={x.tone === "b" ? "alert" : "info"} /><span className="grow">{x.text}</span>{x.act ? <button className="btn xs" onClick={x.act}>{x.b}</button> : null}</div>
          )) : <div className="cal-ckr ok"><Icon n="check" /><span className="grow">{t("lists.cal.ckOk")}</span></div>}
        </div>
      </div>
      <div className="modal-f"><button className="btn" onClick={dayBack}>{t("lists.cal.back")}</button><button className="btn primary" disabled={bad} onClick={() => (tt ? planSave(d, time) : schedConfirm(d, time))}><Icon n={tt ? "bell" : "calendar"} />{t(tt ? "lists.cal.savePlanned" : ck.length && !bad ? "lists.cal.schedAnyway" : move ? "lists.cal.moveOk" : "lists.cal.schedOk")}</button></div>
    </>
  );
}
function dayPick(id: string) {
  const d = draftOf(id)!;
  // 走查：已定时的也进同一步，确认后改到点的这一天（原来直接跳去汇总页，点的日期就丢了）；默认沿用它原来的钟点
  const was = (d.live === "scheduled" ? d.time : d.planTime) || "";
  if (d.platform) { dayCtx.sched = d.id; dayCtx.time = SLOTS.includes(was.slice(11, 16)) ? was.slice(11, 16) : "20:00"; openModal(() => <DayModal />, "sm"); return; }
  save(d); closeOverlay(); go(`#/builder/${d.id}/platform`);
  toast(m("lists.cal.choosePlatform"));
}
function planSave(d: Draft, time: string) {
  d.planTime = time; save(d); closeOverlay(); render(); toast(m("lists.cal.plannedSaved"));
}
function DayModal() {
  const st = useApp();
  const { t } = useTx();
  const { date, sched } = dayCtx;
  const lbl = new Date(date + "T12:00").toLocaleDateString(uiLocale(), { weekday: "short", month: "short", day: "numeric" });
  if (sched && draftOf(sched)) return <SchedStep d={draftOf(sched)!} lbl={lbl} />;
  const list = st.drafts.filter((d) => d.live !== "live" && d.live !== "preparing");
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("lists.cal.planOn", { date: lbl })}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b stack" style={{ gap: 14 }}>
        <b className="h-card">{t("lists.cal.useExisting")}</b>
        <div className="card s2-daylist">
          {list.length ? list.map((d) => { const hh = hostOf(d.host); return (
            <div key={d.id} className="prod-row s2-dayrow" role="button" tabIndex={0} onClick={() => dayPick(d.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dayPick(d.id); } }}>
              <div className="thumb-xs">{hh && hostPic(hh.id) ? <img src={hostPic(hh.id)!} alt="" /> : null}</div>
              <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block" }}>{d.name}</b><span className="small"><ShopLine d={d} /></span></div>
              {/* 已定时的写出现在定在哪天（待修改的标黄），选它就是改到这一天 */}
              <span>{d.live === "scheduled" && d.time ? <span className={`sdot ${readiness(d).ready ? "s2-sched" : "warn"}`}><i />{fmtTime(d.time)}</span> : planned(d) ? <LiveCell d={d} /> : <SetupCell d={d} />}</span><Icon n="chev" />
            </div>
          ); }) : <p className="small muted" style={{ padding: 16 }}>{t("lists.cal.nothingToPlan")}</p>}
        </div>
      </div>
      <div className="modal-f"><span className="small muted">{t("lists.cal.orNew")}</span><button className="btn primary" onClick={() => { closeOverlay(); createFromDay(date); }}><Icon n="plus" />{t("lists.create")}</button></div>
    </>
  );
}
