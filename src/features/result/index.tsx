"use client";

/* 播后复盘（#/result/<id>/<n>[/tab]，原型 result.js + v15-s7.js「复盘页：保底 + 官方数据」）
   不带 tab：单页记录（抬头 → 保底指标 → 平台官方数据 → 未答问题置顶 → 商品结果 → 评论与回复 → 回放；右侧是开播时的配置）
   带 tab：旧版分页（概览 / 商品与话术 / 评论与问答 / 所用配置） */
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { registerAction, runAct } from "../../lib/actions";
import { INTERACTION_MODES, samplesOf } from "../../lib/data";
import { m as msg, uiLocale, useTx } from "../../lib/i18n";
import { customVis, flagged, fmtTime, isClone, money, prodOf, voiceOf } from "../../lib/model";
import { closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { anyDraft, byId, hostOf, isGone, now, render, S, save, sceneOf, useApp, useVersion } from "../../lib/store";
import type { Draft, Platform, Session } from "../../lib/types";
import { PF } from "../control/golive";
import { hms } from "../control";
import { b2first, money0, num, pct, ProdImg, rawStyle } from "../control/bits";
import { qaOf } from "../control/reply";
import { pullReview } from "../library/kb-data";
import { atVars } from "../builder/host-at";
import { Room } from "../create/room";
import { firstResult, OwnCard, pitchOn } from "../home/own-host";
import { setTips } from "../builder/tips";
import { Shell } from "../shell/shell";
import { openConnect, relogin } from "../shell/overlays";
import { aiDraft, applySnap, type Change, LIGHT, type Model, type Q, resChanges, resModel, resQuestions, type Snap, snapOf } from "./model";

/* ---------- 页面状态（原型模块变量） ---------- */
const R = { k: "", at: null as number | null, metric: "viewers", open: null as string | null, cmp: {} as Record<string, boolean>, qf: "none", exp: new Set<string>(), edit: null as number | null, pg: 0, pOpen: null as string | null };
const RQ = { scope: "live", warn: null as { i: number; w: string; a: string } | null, text: "" };
const SYNC: Record<string, number> = {};
const tf = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });
/** 场次时长：「46 min」这种按分钟的写法跟着界面语言走，「1h 52m」原样 */
const durTx = (dur: string, r: (k: string, v?: Record<string, string | number>) => string) => (/^\d+ min$/.test(dur) ? r("mins", { n: parseInt(dur, 10) }) : /^\d+h \d+m$/.test(dur) ? r("hm", { h: parseInt(dur, 10), m: parseInt(dur.split(" ")[1]!, 10) }) : dur);
// 刚播完的场次沿用开播时平台给的场次 ID / 直播间号，和中控里看到的一致
// 过去场次没有存 ID 时按开播时间算一个稳定的号：TikTok 是直播间号，Shopee 是场次 ID
const sid = (s: Session, pf?: string) => {
  if (s.sid) return s.sid as string;
  const n = String(((Math.floor(Number(s.start) / 6e4) * 2654435761) >>> 0) % 1e10).padStart(10, "0");
  return pf === "TikTok" ? `7314 ${n.slice(0, 4)} ${n.slice(4, 8)}` : `LS-${n.slice(-6)}`;
};

function useT() {
  const { t, tx, label } = useTx();
  return { t, tx, label, r: (k: string, v?: Record<string, string | number>) => t("result." + k, v) };
}

export function ResultPill({ end }: { end: string }) {
  const { label } = useTx();
  return end === "Completed" ? <span className="pill ok"><Icon n="check" />{label("Completed")}</span> : end === "Interrupted" ? <span className="pill danger">{label("Interrupted")}</span> : <span className="pill warn">{label("Ended early")}</span>;
}

/* ---------- 回放时间轴 ---------- */
function Chart({ m, H = 240 }: { m: Model; H?: number }) {
  const W = 1000, ser = m.series[R.metric]!, mx = Math.max(1, ...ser), n = ser.length;
  const y = (v: number) => H - 10 - (v / mx) * (H - 34), x = (i: number) => (i / (n - 1)) * W;
  const pts = ser.map((v, i) => [x(i), y(v)] as const);
  const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const sx = (mm: number) => (mm / m.s.mins) * W;
  const i = R.at == null ? m.peakI : R.at;
  return (
    <>
      <svg className="rch" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => { const yy = (H - 10 - f * (H - 34)).toFixed(1); return <line key={f} x1="0" x2={W} y1={yy} y2={yy} stroke="#ecece8" />; })}
        <path d={`${line} L${W} ${H - 10} L0 ${H - 10}Z`} fill="#111" opacity=".06" />
        <path d={line} fill="none" stroke="#111" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {m.events.map((e, k) => <line key={k} x1={sx(e.m)} x2={sx(e.m)} y1="14" y2={H - 10} stroke="#c4c4bd" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
        <line x1={x(i)} x2={x(i)} y1="0" y2={H - 10} stroke="#111" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="rdot" {...rawStyle(`left:${((i / (n - 1)) * 100).toFixed(2)}%;top:${pts[i]![1]}px`)} />
    </>
  );
}
const evText = (t: (k: string, v?: Record<string, string | number>) => string, e: { t: string; n?: number }) => (e.t === "Q&A spike" ? t("result.ev.spike", { n: e.n ?? 0 }) : t("result.ev." + ({ "“NEW” sticker on": "new", "Stream stopped": "stopped", "Flash deal banner": "flash" } as Record<string, string>)[e.t]!));

function Timeline({ m, snap, flat }: { m: Model; snap: Snap; flat?: boolean }) {
  const { t, r } = useT();
  const i = R.at == null ? m.peakI : R.at, mm = m.minAt(i), seg = m.segAt(mm), q = prodOf(seg.pid)!;
  const ser = m.series;
  const sc = snap.scripts[seg.pid] || { open: "", points: "", use: "" };
  const segIdx = m.seg.indexOf(seg);
  const inSeg = (k: string) => ser[k]!.filter((_, j) => { const tt = m.minAt(j); return tt >= seg.a && tt < seg.b; }).reduce((a, b) => a + b, 0);
  const qs = resQuestions(m).filter((x) => x.q.toLowerCase().includes(q.name.split(" ").pop()!.toLowerCase())).slice(0, 2);
  const line = [sc.open, sc.points, sc.use][segIdx % 3] || sc.points || "";
  const pr = m.s.products.find((p) => p.pid === seg.pid) || { orders: 0 }, onS = m.seg.filter((x) => x.pid === seg.pid).reduce((a, x) => a + x.b - x.a, 0) || 1;
  const segOrders = Math.round((pr.orders * (seg.b - seg.a)) / onS);
  const near = m.events.find((e) => Math.abs(e.m - mm) <= m.s.mins / 30);
  const loc = uiLocale();
  const head = (
    <div className="card-h">
      {flat ? <div><p className="small muted" style={{ marginTop: 2 }}><i className="v15x" /></p></div> : <div><h2 className="h-sec">{r("replayLive")}</h2><p className="small muted" style={{ marginTop: 2 }}><i className="v15x" /></p></div>}
      <div className="seg">{(["viewers", "orders", "comments"] as const).map((k) => <button key={k} aria-pressed={R.metric === k} onClick={() => { R.metric = k; render(); }}>{r("metric." + k)}</button>)}</div>
    </div>
  );
  const inner = (
    <>
      {head}
      <div className="card-b">
        <div className="rtl-ch">
          <Chart m={m} />
          <div className={`rtip ${i > m.N * 0.7 ? "l" : ""}`} {...rawStyle(`left:${((i / (m.N - 1)) * 100).toFixed(2)}%`)}><b>{`${r("minAt", { n: mm })}${i === m.peakI && R.metric === "viewers" ? r("peakSuffix") : ""}`}</b><span>{r("unit." + R.metric, { n: ser[R.metric]![i]!.toLocaleString(loc) })}</span></div>
          {m.events.map((e, k) => <span key={k} className="rev" {...rawStyle(`left:${((e.m / m.s.mins) * 100).toFixed(2)}%`)} title={evText(t, e)}><Icon n={e.ic} /></span>)}
          <div className="rhit">{ser.viewers!.map((_, j) => <button key={j} aria-label={r("minAt", { n: m.minAt(j) })} className={j === i ? "on" : ""} onClick={() => { R.at = j; render(); }} />)}</div>
        </div>
        <div className="rlane"><span>{r("lane.product")}</span><Band m={m} /></div>
        <div className="rlane"><span>{r("lane.events")}</span><div className="revl">{m.events.map((e, k) => <em key={k} {...rawStyle(`left:${((e.m / m.s.mins) * 100).toFixed(2)}%`)} className={e.m / m.s.mins > 0.8 ? "l" : undefined}><Icon n={e.ic} />{evText(t, e)}</em>)}</div></div>
        <div className="rlane"><span /><div className="raxis">{[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f}>{r("minAt", { n: Math.round(f * m.s.mins) })}</span>)}</div></div>
      </div>
      <div className="rmom">
        <div className="rmom-v"><Room id={snap.scene || m.d.scene} fmt="p" host={snap.host} at={atVars(snap)} /></div>
        <div className="rmom-b">
          <div className="between"><span className="eyebrow">{`${r("atMin", { n: mm })}${near ? " · " + evText(t, near) : ""}`}</span><span className="small muted">{r("segOn", { a: seg.a, b: seg.b })}</span></div>
          <div className="row" style={{ marginTop: 8 }}><ProdImg p={q} /><div><b>{q.name}</b><span className="small muted" style={{ display: "block" }}>{`${q.variant} · ${money(q.price)}`}</span></div></div>
          <div className="rline"><span>{r("saying")}</span><p>{`“${line}”`}</p><button className="link small" onClick={() => openP(seg.pid)}>{r("fullScript")}</button></div>
        </div>
        <div className="rmom-s">
          <div className="rkv"><span>{r("metric.viewers")}</span><b>{ser.viewers![i]!.toLocaleString(loc)}</b><span>{r("ordersPart")}</span><b>{segOrders}</b><span>{r("commentsPart")}</span><b>{inSeg("comments")}</b></div>
          <div className="rcm">{(qs.length ? qs.map((x) => x.q) : [samplesOf(m.d.products)[(segIdx + 3) % 5]!.q, samplesOf(m.d.products)[(segIdx + 4) % 5]!.q]).map((x, k) => <span key={k}>{`“${x}”`}</span>)}</div>
        </div>
      </div>
    </>
  );
  return flat ? <div className="rtl">{inner}</div> : <section className="card rtl">{inner}</section>;
}
function Band({ m, labels = true }: { m: Model; labels?: boolean }) {
  const { r } = useT();
  return (
    <div className="rband">{m.seg.map((x, k) => { const q = prodOf(x.pid)!; const light = LIGHT.has(m.shade[x.pid]); return <i key={k} {...rawStyle(`flex:${Math.max(1, x.b - x.a)};background:${m.shade[x.pid]};color:${light ? "rgb(17 17 17)" : "rgb(255 255 255)"}`)} title={r("bandTitle", { name: q.name, a: x.a, b: x.b })}>{labels && (x.b - x.a) / m.s.mins >= 0.15 ? q.name : ""}</i>; })}</div>
  );
}

function openP(p: string) {
  R.open = p === "-" ? "__none" : p;
  const [, id, idx, tb] = route();
  if (!tb) { R.exp.add("setup"); R.exp.add("s-products"); render(); setTimeout(() => { const el = document.querySelector(".rsr-i.open"); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); }); }
  else if (tb !== "products") go(`#/result/${id}/${idx}/products`);
  else render();
}

/* ---------- 单页记录 ---------- */
function Section({ title, meta, side, act, children, id, cls = "" }: { title: ReactNode; meta?: ReactNode; side?: ReactNode; act?: ReactNode; children: ReactNode; id?: string; cls?: string }) {
  return (
    <section id={id} className={`rx open ${cls}`}>
      <div className="rx-h"><h2 className="h-sec">{title}</h2>{side}{meta ? <span className="rx-m">{meta}</span> : null}<span className="grow" />{act}</div>
      <div className="rx-b">{children}</div>
    </section>
  );
}

function QRow({ x }: { x: Q }) {
  const { t, r } = useT();
  const editing = R.edit === x.i;
  const [, bump] = useState(0);
  return (
    <div className={`rqx ${editing ? "ed" : ""}`}><div className="rqx-q"><b>{x.q}</b><span>{r("asked", { n: x.n })}</span></div>
      {x.added ? <span className="pill ok"><Icon n="check" />{r("addedQa")}</span> : editing ? null : <button className="btn sm" onClick={() => { RQ.warn = null; RQ.text = ""; R.edit = x.i; render(); setTimeout(() => (document.getElementById("resAns") as HTMLTextAreaElement | null)?.focus()); }}><Icon n="plus" />{r("addAnswer")}</button>}
      {editing ? (
        <div className="rqx-e">
          {RQ.warn ? <div className="notice warn s7-qw"><Icon n="alert" /><div className="grow"><b>{r("flaggedWord", { w: RQ.warn.w })}</b>{` ${r("editOrSave")}`}</div><button className="btn sm" onClick={() => saveQa(x.i, true)}>{r("saveAnyway")}</button></div> : null}
          <textarea className="input" rows={2} id="resAns" placeholder={r("ansPh")} autoFocus defaultValue={RQ.text} onChange={(e) => (RQ.text = e.target.value)} />
          <div className="row">
            <span className="s7-scope"><span className="small muted">{r("whereSave")}</span><span className="seg sm">{([["live", "scopeLive"], ["lib", "scopeLib"]] as const).map(([k, n]) => <button key={k} aria-pressed={RQ.scope === k} onClick={() => { RQ.scope = k; bump((v) => v + 1); }}>{r(n)}</button>)}</span></span><span className="grow" />
            <button className="btn sm ghost" onClick={() => { RQ.warn = null; RQ.text = ""; R.edit = null; render(); }}>{t("common.cancel")}</button><button className="btn sm primary" onClick={() => saveQa(x.i, false)}>{r("saveAnswer")}</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
type AaRow = { i: number; q: string; n: number; a: string; on: boolean; ai: boolean };
function AiAnsView({ qs }: { qs: Q[] }) {
  const { t, r } = useT();
  const [gen, setGen] = useState(true), [warn, setWarn] = useState(false), [scope, setScope] = useState(RQ.scope);
  const [rows, setRows] = useState<AaRow[]>(() => qs.map((x) => ({ i: x.i, q: x.q, n: x.n, a: "", on: false, ai: false })));
  useEffect(() => {
    const tm = setTimeout(() => { setRows((l) => l.map((x) => { const a = aiDraft(x.q); return { ...x, a: a || "", on: !!a, ai: !!a }; })); setGen(false); }, 1300);
    return () => clearTimeout(tm);
  }, []);
  const set = (i: number, p: Partial<AaRow>) => { setWarn(false); setRows((l) => l.map((x) => (x.i === i ? { ...x, ...p } : x))); };
  const pick = rows.filter((x) => x.on && x.a.trim()), bad = pick.filter((x) => flagged(x.a).length).length;
  const add = (force: boolean) => {
    if (!pick.length) return;
    if (bad && !force) { setWarn(true); return; }
    const [, id, idx] = route(), d = anyDraft(id)!, s = d.sessions[Number(idx)]!;
    pick.forEach((x, k) => qaOf(d).push({ id: "qr" + Date.now().toString(36) + k, q: x.q, sim: [], a: x.a.trim(), prods: [], bag: "" }));
    s.qaAdded = [...new Set([...((s.qaAdded as number[]) || []), ...pick.map((x) => x.i)])];
    if (scope === "lib") { s.qaLib = [...new Set([...((s.qaLib as number[]) || []), ...pick.map((x) => x.i)])]; save(d); pullReview(); }
    RQ.scope = scope; d.ck = null; R.edit = null;
    save(d); closeOverlay(); render();
    toast(msg(scope === "lib" ? "result.ai.addedLib" : "result.ai.added", { n: pick.length }));
  };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{r("ai.title")}</h2><p className="small muted" style={{ marginTop: 4 }}>{r("ai.sub", { n: qs.length })}</p></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b aa-b">
        {warn ? <div className="notice warn aa-w"><Icon n="alert" /><div className="grow"><b>{r("ai.flagged", { n: bad })}</b></div><button className="btn sm" onClick={() => add(true)}>{r("saveAnyway")}</button></div> : null}
        {rows.map((x, k) => { const fw = flagged(x.a); return (
          <div key={x.i} className={`aa-r ${x.on ? "on" : ""}`} style={{ "--k": k } as React.CSSProperties}>
            <span className={`s5-cb ${x.on ? "on" : ""}`} role="checkbox" aria-checked={x.on} tabIndex={0} onClick={() => { if (!gen) set(x.i, { on: !x.on }); }}><Icon n="check" /></span>
            <div className="grow">
              <div className="aa-q"><b data-no-i18n="1">{x.q}</b><span>{r("asked", { n: x.n })}</span></div>
              {gen ? <div className="aa-sk"><i /><i /></div> : (
                <>
                  {x.ai ? null : <div className="aa-no"><Icon n="info" />{r("ai.unsure")}</div>}
                  <textarea className="input" rows={2} value={x.a} data-no-i18n="1" placeholder={r("ansPh")} onChange={(e) => set(x.i, { a: e.target.value, on: !!e.target.value.trim() })} />
                  {fw.length ? <span className="aa-fw"><Icon n="alert" />{r("flaggedWord", { w: fw[0]! })}</span> : null}
                </>
              )}
            </div>
          </div>
        ); })}
      </div>
      <div className="modal-f">
        <span className="seg sm aa-scope" role="group" aria-label={r("whereSave")}>{([["live", "scopeLive"], ["lib", "scopeLib"]] as const).map(([k, n]) => <button key={k} aria-pressed={scope === k} onClick={() => setScope(k)}>{r(n)}</button>)}</span>
        <span className="grow" />
        <button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button>
        <button className="btn primary" disabled={gen || !pick.length} onClick={() => add(false)}>{gen ? <><span className="s7-spin w" />{r("ai.writing")}</> : r("ai.add", { n: pick.length })}</button>
      </div>
    </>
  );
}
function openAiAns(qs: Q[]) { if (qs.length) openModal(() => <AiAnsView qs={qs} />, "aa-modal"); }
function saveQa(i: number, any: boolean) {
  const [, id, idx] = route(), d = anyDraft(id)!, s = d.sessions[Number(idx)]!;
  const ta = document.getElementById("resAns") as HTMLTextAreaElement | null, a = ((ta && ta.value) || RQ.text || "").trim();
  if (!a) { toast(msg("result.typeFirst")); return; }
  const hit = flagged(a);
  if (hit.length && !any) { RQ.warn = { i, w: hit[0]!, a }; RQ.text = a; render(); setTimeout(() => (document.getElementById("resAns") as HTMLTextAreaElement | null)?.focus()); return; }
  const qtext = (document.querySelector(".rqx.ed .rqx-q b")?.textContent || "").trim();
  if (qtext) qaOf(d).push({ id: "qr" + Date.now().toString(36), q: qtext, sim: [], a, prods: [], bag: "" });
  s.qaAdded = [...new Set([...((s.qaAdded as number[]) || []), i])];
  if (RQ.scope === "lib") { s.qaLib = [...new Set([...((s.qaLib as number[]) || []), i])]; save(d); pullReview(); }
  d.ck = null; RQ.warn = null; RQ.text = ""; R.edit = null;
  save(d); render();
  toast(msg(RQ.scope === "lib" ? "result.savedLib" : "result.savedLive"));
}

function FlatPage({ d, idx }: { d: Draft; idx: number }) {
  const { label, r } = useT();
  const loc = uiLocale();
  const m = resModel(d, idx), snap = snapOf(d, idx, false), s = m.s, live = d.live === "live", gone = isGone(d.id);
  const end = s.start + s.mins * 60e3, prev = d.sessions[idx + 1];
  const qs = resQuestions(m), un = qs.filter((x) => x.how === "none"), unLeft = un.filter((x) => !x.added).length;
  const pf = s.platform || PF(d);
  const dl = (cur: number, p?: number) => { if (!p) return null; const c = (cur - p) / p; return <i className={c >= 0 ? "up" : "dn"}>{`${c >= 0 ? "↑" : "↓"}${pct(Math.abs(c))}`}</i>; };

  const head = (
    <div className="rh">
      <a className="rback" href="#/history"><Icon n="back" />{r("history")}</a>
      <div className="rh-row">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 10 }}><h1 className="h-page ellipsis">{d.name}</h1><ResultPill end={s.end} /></div>
          <div className="rmeta"><span>{`${new Date(s.start).toLocaleDateString(loc, { weekday: "short", month: "short", day: "numeric" })} ${tf(s.start)}–${tf(end)}`}</span><span>{durTx(s.dur, r)}</span><span><Plat name={s.platform} />{` · ${(s.shop) ?? ""}`}</span>
            {d.sessions.length > 1 ? <button className="rsw" aria-haspopup="menu" onClick={(e) => resSw(e.currentTarget)}><Icon n="clock" />{r("sessionAofN", { a: d.sessions.length - idx, n: d.sessions.length })}<Icon n="chevd" /></button> : null}</div>
        </div>
        {gone ? <div className="row" {...rawStyle("flex:none")}><span className="pill outline"><Icon n="trash" />{r("contentGone")}</span></div> : (
        <div className="row" {...rawStyle("flex:none")}><a className="btn" href={`#/builder/${d.id}/${b2first(d)}`}><Icon n="edit" />{r("openContent")}</a>
          <button className="btn primary" disabled={live} title={live ? r("liveNow") : undefined} onClick={resRun}><Icon n="refresh" />{r("goAgain")}</button></div>)}
      </div>
      <div className="rid"><span>{`${r(pf === "TikTok" ? "roomId" : "sessionId")} `}<b>{sid(s, pf)}</b></span><span>{`${r("room")} `}<b>{(d.roomTitle as string || d.name).slice(0, 40)}</b></span></div>
    </div>
  );
  const fail = s.end === "Interrupted"
    ? <div className="notice danger rnotice"><Icon n="alert" /><div><b>{r("stoppedAt", { n: Math.round(s.mins * 0.62) })}</b>{r("expired", { pf: String(s.platform) })}<div className="row" style={{ marginTop: 10 }}><button className="btn sm" onClick={() => (s.platform === "TikTok" ? relogin(() => render()) : openConnect((s.platform || "Shopee") as Platform, () => render()))}>{r("reconnect", { pf: String(s.platform) })}</button></div></div></div>
    : s.end === "Ended early" ? <div className="notice warn rnotice"><Icon n="info" /><div><b>{r("endedEarly", { n: Math.max(5, Math.round(s.mins * 0.4)) })}</b>{r("endedFrom")}</div></div> : null;

  // 保底指标
  const a = s.exact ? (s.exact as { a: number }).a : s.start, b = s.exact ? (s.exact as { b: number }).b : end;
  const rate = s.comments ? Math.round((s.answered / s.comments) * 100) : 0;
  const cell = (l: string, v: ReactNode, act?: () => void) => act
    ? <button className="s7-bc" onClick={act}><span>{r("base." + l)}</span><b className="num" data-no-i18n="1">{v}</b></button>
    : <div className="s7-bc"><span>{r("base." + l)}</span><b className="num" data-no-i18n="1">{v}</b></div>;
  const base = (
    <div className="s7-base"><div className="s7-bh"><Icon n="shield" /><span>{r("base.head")}</span></div><div className="s7-bg">
      {cell("started", hms(a))}{cell("endedAt", hms(b))}{cell("status", <span className="s7-flow">{r("base.flow")}</span>)}{cell("comments", s.comments.toLocaleString(loc))}{cell("rate", rate + "%")}
      {cell("unanswered", String(s.comments - s.answered), () => document.getElementById("s7un")?.scrollIntoView({ behavior: "smooth", block: "start" }))}
    </div></div>
  );

  // 官方数据
  const key = `${d.id}:${idx}`, syncing = !!s.fresh && !SYNC[key] && now() - (s.fresh as number) < 60e3;
  let off: ReactNode = null;
  if (!S.officialAnalytics) off = <div className="s7-off"><span><Icon n="lock" /></span><div className="grow"><b>{r("off.title")}</b><p>{r("off.sub", { pf })}</p></div></div>;
  else if (syncing) off = <div className="s7-off sync"><span className="s7-spin" /><div className="grow"><b>{r("off.getting", { pf })}</b><p>{r("off.usually")}</p></div><div className="s7-shim"><i /><i /><i /><i /></div></div>;
  const rnd = (n: number, f: number) => Math.round(n * f).toLocaleString(loc);
  const extra: [string, ReactNode][] = pf === "TikTok"
    ? [["gmv", money0(s.sales * 1.08)], ["orders", s.orders], ["aov", money(s.orders ? s.sales / s.orders : 0)], ["mbm", <span key="p2" className="s7-p2">{r("phase2")}</span>]]
    : [["views", rnd(s.viewers, 3.4)], ["likes", rnd(s.viewers, 1.7)], ["comments", s.comments], ["shares", rnd(s.viewers, 0.06)], ["clicks", rnd(s.viewers, 0.21)], ["cart", rnd(s.orders, 1.9)], ["units", rnd(s.orders, 1.15)]];
  const strip = (
    <div className="rstrip">
      {([["peak", s.viewers.toLocaleString(loc), dl(s.viewers, prev?.viewers)], ["orders", s.orders, dl(s.orders, prev?.orders)], ["sales", money0(s.sales), dl(s.sales, prev?.sales)]] as const).map(([l, v, x]) => <div key={l}><span>{r("strip." + l)}</span><b className="num">{v}</b>{x}</div>)}
      <em>{r("stripEm", { lead: r(prev ? "cmpPrev" : "firstLive"), pf: String(s.platform) })}</em>
    </div>
  );
  const official = off || (
    <div className="s7-ofw"><div className="s7-ofh"><Plat name={pf} size={13} /><span>{r("officialFrom", { pf })}</span></div>{strip}
      <div className="s7-ofx">{extra.map(([l, v]) => <div key={l}><span>{r("ofx." + l)}</span><b className="num">{v}</b></div>)}</div></div>
  );

  // 未答问题：有没补的就置顶
  const pinned = unLeft > 0;
  const unSec = (
    <Section id={pinned ? "s7un" : undefined} cls={pinned ? "s7-pin" : ""} title={pinned ? <><Icon n="pin" />{r("unTitle")}</> : r("unTitle")} side={null} meta={unLeft ? r("left", { n: unLeft }) : ""}
      act={unLeft ? <button className="btn sm s7-aib" onClick={() => openAiAns(un.filter((x) => !x.added))}><Icon n="sparkle" />{r("ai.btn")}</button> : null}>
      {un.length ? un.map((x) => <QRow key={x.i} x={x} />) : <p className="muted">{r("allAnswered")}</p>}
    </Section>
  );

  const how: Record<string, string> = { prepared: r("how.prepared"), ai: r("how.ai"), none: r("how.none") };
  const prep = Math.round(s.answered * 0.58);
  const repSec = (
    <Section title={r("repTitle")} meta={r("repMeta", { c: s.comments, a: s.answered, p: prep, ai: s.answered - prep, n: s.comments - s.answered })}>
      <table className="table flat"><thead><tr><th>{r("th.q")}</th><th className="r" style={{ width: 80 }}>{r("th.asked")}</th><th style={{ width: 150 }}>{r("th.reply")}</th></tr></thead><tbody>
        {[...qs].sort((x, y) => Number(x.how === "none") - Number(y.how === "none") || y.n - x.n).reverse().map((x) => (
          <tr key={x.i} style={{ cursor: "default" }}><td>{x.q}{x.a ? <span className="sub" style={{ display: "block" }}>{`“${x.a}”`}</span> : null}</td><td className="num r">{`${x.n}×`}</td><td><span className={`sdot ${x.how === "none" ? "warn" : x.how === "prepared" ? "ok" : ""}`}><i />{how[x.how]}</span></td></tr>
        ))}
      </tbody></table>
    </Section>
  );
  const replay = (
    <Section title={r("replay")} meta={pf === "TikTok" ? <><span className="s7-p2">{r("phase2")}</span>{` ${r("sampleChart")}`}</> : undefined}>
      <Timeline m={m} snap={snap} flat />
    </Section>
  );

  // 商品结果
  const onS = (pid: string) => m.seg.filter((x) => x.pid === pid).reduce((acc, x) => acc + x.b - x.a, 0);
  const PG = 5, list = m.bySales, pages = Math.max(1, Math.ceil(list.length / PG)), pg = Math.min(R.pg, pages - 1);
  const rows = list.slice(pg * PG, pg * PG + PG).map((p) => {
    const q = prodOf(p.pid)!, was = snap.scripts[p.pid] || { open: "", points: "", use: "" };
    const op = R.pOpen === p.pid, conv = p.clicks ? p.orders / p.clicks : 0;
    return (
      <div key={p.pid} className={`fp ${op ? "open" : ""}`}>
        <button className="fp-r" onClick={() => { R.pOpen = op ? null : p.pid; render(); }}><ProdImg p={q} /><span className="fp-n"><b className="ellipsis">{q.name}</b><i>{money(q.price)}</i></span><span>{r("mins", { n: onS(p.pid) })}</span><span>{p.clicks}</span><span>{p.orders}</span><span>{pct(conv)}</span><b className="num">{money0(p.sales)}</b><Icon n={op ? "chevd" : "chev"} /></button>
        {op ? <div className="fp-d"><b>{r("scriptUsed")}</b>{([["open", "open"], ["points", "points"], ["use", "use"]] as const).map(([l, k]) => <div key={k} className="rsp"><span>{r("part." + l)}</span><p>{was[k] || ""}</p></div>)}
          {/* 会议议题 3.3：复盘时觉得这件商品画面不够，直接去给它定制（下一场用） */}
          {d.products.includes(p.pid) && d.live !== "live" && d.live !== "preparing" ? <button className={`rvis ${customVis(d).includes(p.pid) ? "on" : ""}`} onClick={() => runAct("s4Open:product:" + p.pid)}><Icon n="layers" /><span>{r(customVis(d).includes(p.pid) ? "pt.visOn" : "pt.visCta")}</span><Icon n="chev" /></button> : null}</div> : null}
      </div>
    );
  });
  const pin = pinned ? unSec : null;
  // 原型用正则把置顶区插在保底指标之后第一个「三层连续闭合」处：中断场次落在异常提示后，关掉官方数据时落在商品表后，否则落在官方数据后
  // 置顶区固定放在平台数据块下面：数据拉回来前后位置不变，不会跳
  const pinAt = s.end === "Interrupted" ? "fail" : "ofw";
  const prodSec = (
    <section className="rx"><div className="rx-h"><h2 className="h-sec">{r("prodTitle")}</h2>{off ? <span className="rx-m">{r("needPf")}</span> : null}</div>
      <div className="fpt"><div className="fp-hd"><span>{r("fp.product")}</span><span>{r("fp.onScreen")}</span><span>{r("fp.clicks")}</span><span>{r("fp.orders")}</span><span>{r("fp.conv")}</span><span>{r("fp.sales")}</span><span /></div>{rows}
        <div className="fp-f"><span>{r("showing", { n: list.length, a: pg * PG + 1, b: Math.min(list.length, pg * PG + PG) })}</span><div className="pager">
          <button aria-label={r("prevPage")} disabled={pg === 0} onClick={() => { R.pg = Math.max(0, pg - 1); render(); }}><Icon n="back" /></button>
          {Array.from({ length: pages }, (_, i) => <button key={i} aria-current={i === pg ? "true" : undefined} onClick={() => { R.pg = i; render(); }}>{i + 1}</button>)}
          <button aria-label={r("nextPage")} disabled={pg >= pages - 1} onClick={() => { R.pg = pg + 1; render(); }}><Icon n="chev" /></button>
        </div></div>
      </div>
    </section>
  );

  // 右栏：开播时的配置
  const hh = hostOf(snap.host), vv = voiceOf(snap.voice), mode = byId(INTERACTION_MODES, snap.interaction);
  const sceneName = label(sceneOf(snap.scene)?.name || "Room");
  const det: Record<string, [string, ReactNode][]> = {
    visuals: [["scene", sceneName], ["banner", `“${snap.banner}”`], ["overlays", r("det.overlaysV")], ["card", label((snap.layout || "").split("·").pop()!.trim() || "Bottom")]],
    avatar: [["avatar", hh?.name || "—"], ["voice", vv ? `${label(vv.name)} · ${label(vv.accent)}` : "—"], ["speed", r("det.normal")]],
    products: [["products", `${snap.products.length}`], ["scripts", r("det.scriptsV", { n: snap.products.length })], ["order", r("det.orderV")]],
    interact: [["replies", label(mode?.name || "—")], ["prepQa", r("det.prepQaV")], ["used", r("det.usedV", { n: s.answered })]],
    platform: [["platform", <Plat key="p" name={snap.platform} />], ["shop", snap.shop || ""], ["format", r("mobile")]],
  };
  const rrow = (k: string, n: string, v: ReactNode) => {
    const op = R.exp.has("r-" + k);
    return (
      <div key={k} className={`fr ${op ? "open" : ""}`}><button className="fr-r" onClick={() => { op ? R.exp.delete("r-" + k) : R.exp.add("r-" + k); render(); }}><span className="fr-k">{r("rail." + n)}</span><i /><Icon n={op ? "chevd" : "chev"} /><span className="fr-v">{v}</span></button>
        {op ? <div className="fr-d">{det[k]!.map(([x, y]) => <div key={x}><span>{r("det." + x)}</span><b>{y}</b></div>)}</div> : null}</div>
    );
  };
  const rail = (
    <aside className="rrail"><div className="rrail-c">
      <button className="rrail-v" title={r("openReplay")} onClick={() => { R.exp.add("replay"); render(); }}><Room id={snap.scene} fmt="p" host={snap.host} at={atVars(snap)} /><span className="rpl-play"><Icon n="play" /></span></button>
      <div className="fr-h"><b>{r("setupUsed")}</b><span className="small muted">{r("asRan")}</span></div>
      {rrow("visuals", "room", <>{`${sceneName} · “${snap.banner}”`}</>)}
      {rrow("avatar", "avatar", `${hh?.name || "—"} · ${vv ? label(vv.name) : "—"}`)}
      {rrow("products", "products", r("rail.prodV", { n: snap.products.length }))}
      {rrow("interact", "interact", label(mode?.name || "—"))}
      {rrow("platform", "platform", <><Plat name={snap.platform} />{` ${r("rail.pfV", { region: label((snap.shop || "").split("·").pop()!.trim()) })}`}</>)}
    </div></aside>
  );

  // 会议议题 5：第一场用公共主播播完，复盘时提一次换成自己的主播
  const own = firstResult() && pitchOn("result") && !isClone(hh) ? <OwnCard spot="result" head={r("ownHead", { name: hh?.name || "" })} /> : null;
  return (
    <div className={`page ${off ? "s7-noff" : ""} rp rp3`}>
      {head}{base}{fail}{pinAt === "fail" ? pin : null}
      <div className="rgrid"><div style={{ minWidth: 0 }}>{official}{pinAt === "ofw" ? pin : null}{own}{prodSec}{pinned ? null : unSec}{repSec}{replay}</div>{rail}</div>
    </div>
  );
}

/* ---------- 分页版（旧入口，带 tab） ---------- */
function Delta({ cur, avg }: { cur: number; avg: number }) {
  if (!avg) return null;
  const ch = (cur - avg) / avg, up = ch >= 0;
  return <span className={`rd ${up ? "up" : "dn"}`}>{`${up ? "↑" : "↓"} ${pct(Math.abs(ch))}`}</span>;
}
function Kpis({ m, cls = "" }: { m: Model; cls?: string }) {
  const { r } = useT();
  const { s } = m, a = m.avg, loc = uiLocale();
  const k: [string, ReactNode, ReactNode][] = [["sales", money0(s.sales), <Delta key="d" cur={s.sales} avg={a("sales")} />], ["orders", s.orders, <Delta key="d" cur={s.orders} avg={a("orders")} />], ["conv", pct(s.conv), <Delta key="d" cur={s.conv} avg={a("conv")} />],
    ["peak", s.viewers.toLocaleString(loc), <Delta key="d" cur={s.viewers} avg={a("viewers")} />], ["avg", s.avg.toLocaleString(loc), <Delta key="d" cur={s.avg} avg={a("avg")} />], ["answered", pct(s.comments ? s.answered / s.comments : 0), null]];
  const hasD = (l: string) => l !== "answered" && !!m.avg(({ sales: "sales", orders: "orders", conv: "conv", peak: "viewers", avg: "avg" } as Record<string, keyof Session>)[l]!);
  const note = m.others.length ? r("vsAvg", { n: m.others.length }) : r("firstLiveShort");
  return <div className={`rk ${cls}`}>{k.map(([l, v, d]) => <div key={l}><span>{r("kpi." + l)}</span><b className="num">{v}</b><em>{hasD(l) ? <>{d} <i>{note}</i></> : <i>{l === "answered" ? r("ofN", { a: s.answered, n: s.comments }) : note}</i>}</em></div>)}</div>;
}
function TabsPage({ d, idx, tab }: { d: Draft; idx: number; tab: string }) {
  const { t, label, r } = useT();
  const loc = uiLocale();
  const m = resModel(d, idx), snap = snapOf(d, idx, false), s = m.s, live = d.live === "live";
  const qsAll = resQuestions(m);
  const nq = qsAll.filter((x) => x.how === "none" && !x.added).length, ch = resChanges(d, snap), nch = ch.length;
  const head = (
    <div className="rh">
      <a className="rback" href="#/history"><Icon n="back" />{r("history")}</a>
      <div className="rh-row">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 10 }}><h1 className="h-page ellipsis">{d.name}</h1><ResultPill end={s.end} /></div>
          <div className="rmeta"><span>{fmtTime(s.start)}</span><span>{durTx(s.dur, r)}</span><span><Plat name={s.platform} />{` · ${(s.shop) ?? ""}`}</span></div>
          <button className="rsw" aria-haspopup="menu" onClick={(e) => resSw(e.currentTarget)}><Icon n="clock" />{r("sessionNofN", { a: m.num, n: m.total, date: new Date(s.start).toLocaleDateString(loc, { month: "short", day: "numeric" }) })}<Icon n="chevd" /></button>
        </div>
        <div className="row" {...rawStyle("flex:none")}><a className="btn" href={`#/builder/${d.id}/${b2first(d)}`}><Icon n="edit" />{r("openContent")}</a>
          <button className="btn primary" disabled={live} title={live ? r("liveNow") : undefined} onClick={resRun}><Icon n="refresh" />{r("runAgain")}</button></div>
      </div>
    </div>
  );
  const summary = () => {
    const tp = m.bySales[0]!, q = prodOf(tp.pid)!, share = s.sales ? tp.sales / s.sales : 0, pm = m.minAt(m.peakI);
    if (s.end === "Interrupted") return <div className="notice danger rnotice"><Icon n="alert" /><div><b>{r("sum.stopped", { n: Math.round(s.mins * 0.62) })}</b>{` ${r("sum.expired", { pf: String(s.platform) })}`}</div></div>;
    const lead = m.total < 2 ? r("sum.first") : m.rank === 1 ? r("sum.best", { n: m.total }) : r("sum.rank", { a: m.rank, n: m.total });
    return <div className="rsum"><Icon n="sparkle" /><div><b>{lead}</b>{` ${r("sum.body", { name: q.name, share: pct(share), pm, seg: prodOf(m.segAt(pm).pid)!.name.toLowerCase() })}${s.end === "Ended early" ? r("sum.early") : ""}`}</div></div>;
  };
  const tabs = (
    <div className="tabs rtabs" role="tablist">{([["overview", "overview"], ["products", "products"], ["comments", "comments", nq], ["setup", "setup", nch]] as [string, string, number?][]).map(([v, l, c]) => <button key={v} role="tab" aria-selected={v === tab} onClick={() => go(`#/result/${d.id}/${idx}/${v}`)}>{r("tab." + l)}{c ? <span className="count">{c}</span> : null}</button>)}</div>
  );
  let body: ReactNode;
  if (tab === "overview") {
    const qs = qsAll.filter((x) => x.how === "none");
    const tp = m.bySales[0]!, low = m.bySales[m.bySales.length - 1]!;
    const viewShare = (pid: string) => m.seg.filter((x) => x.pid === pid).reduce((a, x) => a + x.b - x.a, 0);
    const max = Math.max(1, tp.sales);
    body = (
      <>
        <Timeline m={m} snap={snap} />
        <div className="rg3">
          <section className="card"><div className="card-h"><h2 className="h-sec">{r("ov.products")}</h2><a className="link small" href={`#/result/${d.id}/${idx}/products`}>{r("tab.products")}</a></div><div className="card-b" style={{ paddingTop: 8 }}>
            {m.bySales.map((p) => <div key={p.pid} className="rbar"><span className="sw" style={{ background: m.shade[p.pid] }} /><b className="grow ellipsis">{prodOf(p.pid)!.name}</b><div className="rtrack" style={{ width: 70 }}><i style={{ width: `${((p.sales / max) * 100).toFixed(0)}%` }} /></div><span className="num muted" style={{ width: 72, textAlign: "right" }}>{r("nOrders", { n: p.orders })}</span><b className="num" style={{ width: 64, textAlign: "right" }}>{money0(p.sales)}</b></div>)}
          </div></section>
          <section className="card"><div className="card-h"><h2 className="h-sec">{r("how.none")}</h2><a className="link small" href={`#/result/${d.id}/${idx}/comments`}>{r("seeAll")}</a></div><div className="card-b rq">
            {qs.map((x) => <div key={x.i}><span>{`${x.q} `}<i className="muted">{`· ${x.n}×`}</i></span>{x.added ? <span className="pill ok"><Icon n="check" />{r("added")}</span> : <button className="btn sm" onClick={() => resQa(x.i)}><Icon n="plus" />{r("addToQa")}</button>}</div>)}
          </div></section>
          <section className="card"><div className="card-h"><h2 className="h-sec">{r("ov.worth")}</h2></div><div className="card-b rlist">
            <div><Icon n="check" /><span><b>{r("ov.soldBest", { name: prodOf(tp.pid)!.name })}</b>{` ${r("ov.soldBestSub", { o: tp.orders, c: tp.clicks, p: pct(tp.clicks ? tp.orders / tp.clicks : 0) })}`}</span></div>
            <div><Icon n="check" /><span><b>{r("ov.kept")}</b>{` ${r("ov.keptSub", { p: pct(s.comments ? s.answered / s.comments : 0) })}`}</span></div>
            {m.bySales.length > 1 ? <div className="w"><Icon n="alert" /><span><b>{r("ov.low", { name: prodOf(low.pid)!.name, n: viewShare(low.pid), o: low.orders })}</b>{` ${r("ov.lowSub", { name: prodOf(tp.pid)!.name.toLowerCase() })}`}</span></div> : null}
          </div></section>
        </div>
      </>
    );
  } else if (tab === "products") body = <ProductsTab m={m} snap={snap} />;
  else if (tab === "comments") {
    const how: Record<string, ReactNode> = { none: <span className="sdot warn"><i />{r("how.none")}</span>, prepared: <span className="sdot ok"><i />{r("how.prepared")}</span>, ai: <span className="sdot"><i />{r("how.ai")}</span> };
    const f: Record<string, (x: Q) => boolean> = { none: (x) => x.how === "none", all: () => true, prepared: (x) => x.how === "prepared", ai: (x) => x.how === "ai" };
    const list = qsAll.filter(f[R.qf]!).sort((a, b) => b.n - a.n);
    const nNone = qsAll.filter((x) => x.how === "none").length;
    body = (
      <>
        <div className="rk sm r3"><div><span>{r("cm.comments")}</span><b className="num">{s.comments}</b><em><i>{r("cm.perMin", { n: (s.comments / s.mins).toFixed(1) })}</i></em></div><div><span>{r("cm.answered")}</span><b className="num">{s.answered}</b><em><i>{pct(s.comments ? s.answered / s.comments : 0)}</i></em></div><div><span>{r("cm.noAns")}</span><b className="num">{nNone}</b><em><i>{r("cm.addSo")}</i></em></div></div>
        <div className="toolbar"><div className="seg">{([["none", "how.none"], ["all", "cm.all"], ["prepared", "how.prepared"], ["ai", "how.ai"]] as const).map(([k, l]) => <button key={k} aria-pressed={R.qf === k} onClick={() => { R.qf = k; render(); }}>{r(l)}</button>)}</div><span className="grow" /><a className="btn sm" href="#/kb/faq"><Icon n="book" />{r("cm.openQa")}</a></div>
        <div className="table-wrap"><table className="table flat"><thead><tr><th>{r("cm.thQ")}</th><th className="r" style={{ width: 90 }}>{r("th.asked")}</th><th style={{ width: 170 }}>{r("cm.thReply")}</th><th style={{ width: 170, textAlign: "right", paddingRight: 20 }} /></tr></thead><tbody>
          {list.length ? list.map((x) => (
            <tr key={x.i} style={{ cursor: "default" }}><td><b style={{ fontWeight: 550 }}>{x.q}</b>{x.a ? <span className="sub" style={{ display: "block", whiteSpace: "normal" }}>{`“${x.a}”`}</span> : null}</td><td className="num r">{`${x.n}×`}</td><td>{how[x.how]}</td>
              <td><div className="actions">{x.how === "none" ? (x.added ? <span className="pill ok"><Icon n="check" />{r("addedQa")}</span> : <button className="btn sm" onClick={() => resQa(x.i)}><Icon n="plus" />{r("addToQa")}</button>) : x.how === "ai" ? <button className="btn sm ghost" onClick={() => resQa(x.i)}>{r(x.added ? "cm.saved" : "cm.saveAsPrep")}</button> : null}</div></td></tr>
          )) : <tr style={{ cursor: "default" }}><td colSpan={4}><div className="empty" style={{ padding: 28 }}><Icon n="check" /><h3 className="h-sec">{r("cm.every")}</h3></div></td></tr>}
        </tbody></table></div>
      </>
    );
  } else body = <SetupTab m={m} snap={snap} ch={ch} />;
  void t; void label;
  return <div className="page rp">{head}{tab === "overview" ? summary() : null}<Kpis m={m} cls={tab === "overview" ? "" : "sm"} />{tabs}{body}</div>;
}

function ProductsTab({ m, snap }: { m: Model; snap: Snap }) {
  const { r } = useT();
  const { d } = m;
  const onScreen = (pid: string) => m.seg.filter((x) => x.pid === pid).reduce((a, x) => a + x.b - x.a, 0);
  const open = R.open || m.bySales[0]!.pid;
  const isLiveD = d.live === "live" || d.live === "preparing";
  const parts = [["open", "open"], ["points", "points"], ["use", "use"]] as const;
  return (
    <>
      <div className="table-wrap"><table className="table flat rpt"><thead><tr><th>{r("fp.product")}</th><th className="r">{r("fp.onScreen")}</th><th className="r">{r("fp.clicks")}</th><th className="r">{r("fp.orders")}</th><th className="r">{r("fp.conv")}</th><th className="r">{r("fp.sales")}</th><th style={{ width: 150 }}>{r("pt.script")}</th><th style={{ width: 40 }} /></tr></thead><tbody>
        {m.bySales.map((p) => {
          const q = prodOf(p.pid)!, conv = p.clicks ? p.orders / p.clicks : 0, was = snap.scripts[p.pid] || { open: "", points: "", use: "" }, nw = d.scripts[p.pid];
          const stillIn = d.products.includes(p.pid);
          const changed = !stillIn || !nw || was.open !== nw.open || was.points !== nw.points || was.use !== nw.use;
          const isOpen = open === p.pid, cmp = R.cmp[p.pid];
          const segs = m.seg.filter((x) => x.pid === p.pid);
          const vin = (x: { a: number; b: number }) => m.series.viewers!.filter((_, j) => { const tt = m.minAt(j); return tt >= x.a && tt < x.b; });
          const segV = segs.length ? Math.round(segs.reduce((a, x) => a + vin(x).reduce((u, v) => u + v, 0), 0) / Math.max(1, segs.reduce((a, x) => a + vin(x).length, 0))) : 0;
          const vd = m.s.avg ? (segV - m.s.avg) / m.s.avg : 0;
          return (
            <Fragment key={p.pid}>
              <tr className={isOpen ? "open" : ""} onClick={() => openP(isOpen ? "-" : p.pid)}><td><div className="row"><ProdImg p={q} /><span><b style={{ fontWeight: 600 }}>{q.name}</b><span className="sub" style={{ display: "block" }}>{money(q.price)}</span></span></div></td>
                <td className="num r muted">{r("mins", { n: onScreen(p.pid) })}</td><td className="num r">{p.clicks}</td><td className="num r">{p.orders}</td><td className="num r">{pct(conv)}</td><td className="num r" style={{ fontWeight: 600 }}>{money0(p.sales)}</td>
                <td>{!stillIn ? <span className="tag">{r("pt.removed")}</span> : changed ? <span className="tag rchg">{r("changedSince")}</span> : <span className="small muted">{r("sameNow")}</span>}</td><td><Icon n={isOpen ? "chevd" : "chev"} /></td></tr>
              {isOpen ? (
                <tr className="rexp"><td colSpan={8}><div className="rscr">
                  <div className="rscr-t"><div className="between"><b>{r(cmp ? "pt.thenNow" : "scriptUsed")}</b>{changed && stillIn ? <div className="seg sm"><button aria-pressed={!cmp} onClick={(e) => { e.stopPropagation(); R.cmp[p.pid] = false; render(); }}>{r("pt.asUsed")}</button><button aria-pressed={!!cmp} onClick={(e) => { e.stopPropagation(); R.cmp[p.pid] = true; render(); }}>{r("pt.cmpNow")}</button></div> : <span className="small muted">{r("pt.spoken", { n: segs.length })}</span>}</div>
                    {parts.map(([l, k]) => { const diff = nw && was[k] !== nw[k];
                      return cmp ? <div key={k} className="rsp cmp"><span>{r("part." + l)}</span><div><p className={diff ? "was" : undefined}>{was[k] || ""}</p>{diff ? <p className="now">{nw![k] || ""}</p> : null}</div></div> : <div key={k} className="rsp"><span>{r("part." + l)}</span><p>{was[k] || ""}</p></div>; })}</div>
                  <div className="rscr-s"><b>{r("pt.while")}</b>
                    <div className="rkv"><span>{r("metric.viewers")}</span><b>{r("pt.vsAvg", { v: `${vd >= 0 ? "+" : "−"}${pct(Math.abs(vd))}` })}</b><span>{r("fp.onScreen")}</span><b>{r("pt.onS", { n: onScreen(p.pid), k: segs.length })}</b><span>{r("pt.c2o")}</span><b>{pct(conv)}</b></div>
                    {changed && stillIn ? <><button className="btn sm" onClick={(e) => { e.stopPropagation(); resUseScript(p.pid); }}><Icon n="copy" />{r("pt.useAgain")}</button><p className="small muted" style={{ marginTop: 8 }}>{r("pt.replaces")}</p></>
                      : stillIn ? <a className="btn sm" href={`#/builder/${d.id}/scripts`} onClick={(e) => e.stopPropagation()}><Icon n="edit" />{r("pt.edit")}</a> : <span className="small muted">{r("pt.gone")}</span>}
                    {/* 会议议题 3.3：复盘时觉得这件商品画面不够，直接去给它定制（下一场用） */}
                    {stillIn && !isLiveD ? <button className={`rvis ${customVis(d).includes(p.pid) ? "on" : ""}`} onClick={(e) => { e.stopPropagation(); runAct("s4Open:product:" + p.pid); }}><Icon n="layers" /><span>{r(customVis(d).includes(p.pid) ? "pt.visOn" : "pt.visCta")}</span><Icon n="chev" /></button> : null}</div>
                </div></td></tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody></table></div>
      <p className="small muted" style={{ marginTop: 10 }}>{r("pt.note")}</p>
    </>
  );
}

function SetupTab({ m, snap, ch }: { m: Model; snap: Snap; ch: Change[] }) {
  const { r, label } = useT();
  const { d, s } = m, live = d.live === "live", loc = uiLocale();
  const chFor = (sec: string) => ch.filter((c) => c.sec === sec);
  const hh = hostOf(snap.host), v = voiceOf(snap.voice);
  const nowOf = (sec: string, k: string) => ch.find((x) => x.sec === sec && x.k === k)?.now || "";
  const card = (sec: string, name: string, vis: ReactNode, rows: [string, ReactNode, string?][]) => {
    const n = chFor(sec).length;
    return (
      <section className="card rset"><div className="rset-v">{vis}</div><div className="rset-b"><div className="between"><b className="h-card">{r("set." + name)}</b>{n ? <span className="tag rchg">{r("changedSince")}</span> : null}</div>
        <dl className="rdl">{rows.map(([k, x, nw]) => <Fragment key={k}><dt>{r("det." + k)}</dt><dd>{x}{nw ? <em>{r("nowV", { v: nw })}</em> : null}</dd></Fragment>)}</dl>
        {sec !== "platform" ? <a className="link small rset-l" href={`#/builder/${d.id}/${sec}`}>{r("set.openIn")}</a> : null}</div></section>
    );
  };
  const scriptCh = ch.filter((c) => c.k === "Script");
  const day = new Date(s.start).toLocaleDateString(loc, { month: "short", day: "numeric" });
  return (
    <>
      <div className="rnote"><Icon n="info" /><span>{r("set.note", { day, rest: ch.length ? r("set.changes", { n: ch.length }) : r("set.matches") })}</span><span className="grow" />
        {ch.length && !live ? <button className="btn sm primary" onClick={resRun}><Icon n="refresh" />{r("runAgain")}</button> : null}</div>
      <div className="rsets">
        {card("platform", "platform", <div className="rcal"><b>{new Date(s.start).toLocaleDateString(loc, { month: "short" }).toUpperCase()}</b><span>{new Date(s.start).getDate()}</span></div>, [["platform", <><Plat name={snap.platform} />{` · ${(snap.shop) ?? ""}`}</>], ["started", fmtTime(s.start)], ["ranFor", durTx(s.dur, r)], ["format", r("mobile")]])}
        {card("products", "products", <div className="rprods">{snap.products.slice(0, 4).map((p) => <ProdImg key={p} p={prodOf(p)} />)}</div>, [["products", `${snap.products.length} · ${snap.products.map((p) => prodOf(p)!.name).join(", ")}`, nowOf("products", "Products")], ["scripts", r("set.nScripts", { n: snap.products.length }), scriptCh.length ? r("set.edited", { n: scriptCh.length, list: scriptCh.map((c) => c.was).join(", ") }) : ""], ["order", snap.products.map((p) => prodOf(p)!.name.split(" ").pop()!.toLowerCase()).join(", ") + r("set.thenRepeat")]])}
        {card("avatar", "avatar", <div className="rav">{hh && hh.img ? <img src={hh.img} alt="" /> : null}</div>, [["avatar", hh ? hh.name : "—", nowOf("avatar", "Avatar")], ["voice", v ? `${label(v.name)} · ${label(v.accent)}` : "—", nowOf("avatar", "Voice")], ["speed", r("det.normal")]])}
        {card("visuals", "visuals", <div className="rroom"><Room id={snap.scene} fmt="p" host={snap.host} at={atVars(snap)} /></div>, [["scene", label(sceneOf(snap.scene)?.name || "—"), nowOf("visuals", "Scene")], ["banner", `“${snap.banner}”`, nowOf("visuals", "Banner")], ["overlays", r("det.overlaysV")], ["card", label((snap.layout || "").split("·").pop()!.trim() || "Bottom")]])}
        {card("interact", "interact", <div className="rqa"><span>Is it dishwasher safe?</span><span className="a">Yes, top rack is fine.</span></div>, [["replies", label(byId(INTERACTION_MODES, snap.interaction)?.name || "—"), nowOf("interact", "Replies")], ["prepQa", r("det.prepQaV")], ["used", r("det.usedV", { n: s.answered })]])}
      </div>
    </>
  );
}

/* ---------- 动作 ---------- */
function resQa(i: number) { const [, id, idx] = route(); const s = anyDraft(id)!.sessions[Number(idx)]!; s.qaAdded = [...new Set([...((s.qaAdded as number[]) || []), Number(i)])]; s.qaLib = [...new Set([...((s.qaLib as number[]) || []), Number(i)])]; save(); pullReview(); render(); toast(msg("result.addedGeneral")); }
function resUseScript(p: string) { const [, id, idx] = route(); const d = anyDraft(id)!; const snap = snapOf(d, Number(idx)); d.scripts[p] = Object.assign({}, d.scripts[p], snap.scripts[p], { ready: true }); save(d); render(); toast(msg("result.restoredScript", { name: prodOf(p)!.name })); }
function resSw(el: Element) {
  const [, id, idx] = route(); const d = anyDraft(id)!; const tab = route()[3] || "overview";
  openMenu(el, d.sessions.map((s, i) => ({ label: <SwLabel on={i === Number(idx)} n={d.sessions.length - i} s={s} />, on: () => go(route()[3] ? `#/result/${id}/${i}/${tab}` : `#/result/${id}/${i}`) })));
}
function SwLabel({ on, n, s }: { on: boolean; n: number; s: Session }) {
  const { r } = useT();
  return <>{`${on ? "✓ " : ""}${r("swItem", { n, date: new Date(s.start).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" }), sales: money0(s.sales) })}`}</>;
}
function RunModal() {
  const { r, t } = useT();
  const [, id, idx] = route(); const d = anyDraft(id)!, snap = snapOf(d, Number(idx)), ch = resChanges(d, snap);
  const [, , , tb] = route();
  const miss = tb ? [] : (snap.products || []).filter((p) => !d.products.includes(p));
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 20, letterSpacing: "-.3px" }}>{r("runAgain")}</h2>
        <p className="muted" style={{ marginTop: 6 }}>{r("run.sub", { n: ch.length })}</p></div><button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => closeOverlay()}><Icon n="close" /></button></div>
      <div className="modal-b"><div className="rchl">{ch.map((c, k) => <div key={k}><span>{`${r("chk." + c.k)}${c.pid ? " · " + c.was : ""}`}</span><span className="muted">{c.pid ? r("edited") : r("nowSp", { v: c.now })}</span><Icon n="back" /><b>{c.pid ? r("run.asUsed") : c.was || "—"}</b></div>)}</div></div>
      {miss.length ? <div className="s7-miss"><b><Icon n="alert" />{r("run.missing")}</b>{miss.map((p) => <div key={p}><ProdImg p={prodOf(p)} /><span className="grow ellipsis" data-no-i18n="1">{prodOf(p)!.name}</span><i>{r("run.skipped")}</i></div>)}</div> : null}
      <div className="modal-f"><button className="btn" onClick={resRunCopy}><Icon n="copy" />{r("run.copy")}</button><button className="btn primary" onClick={resRunRestore}>{r("run.restore")}</button></div>
    </>
  );
}
function resRun() {
  const [, id, idx] = route(); const d = anyDraft(id)!, snap = snapOf(d, Number(idx)), ch = resChanges(d, snap);
  if (!ch.length) { setTips(d, d.id, Number(idx)); save(d); go(`#/builder/${d.id}/review`); toast(d.live === "scheduled" && d.time ? msg("result.run.already", { time: fmtTime(d.time) }) : msg("result.run.same")); return; }
  openModal(() => <RunModal />, "rmodal");
}
function resRunRestore() { const [, id, idx] = route(); const d = anyDraft(id)!; applySnap(d, snapOf(d, Number(idx))); setTips(d, d.id, Number(idx)); save(d); closeOverlay(true); go(`#/builder/${d.id}/review`); toast(msg("result.run.restored")); }
function resRunCopy() {
  const [, id, idx] = route(); const d = anyDraft(id)!; const snap = snapOf(d, Number(idx)); const c = JSON.parse(JSON.stringify(d)) as Draft;
  Object.assign(c, { id: "d" + Math.random().toString(36).slice(2, 8), name: (d.name + " (rerun)").slice(0, 40), live: "none", sessions: [], created: now(), updated: now(), time: "", timing: "now" });
  applySnap(c, snap); setTips(c, d.id, Number(idx)); S.drafts.unshift(c); save(); closeOverlay(true); go(`#/builder/${c.id}/review`); toast(msg("result.run.copied"));
}
registerAction("resRun", resRun);
registerAction("resRunRestore", resRunRestore);
registerAction("resRunCopy", resRunCopy);
registerAction("resQa", (i) => resQa(Number(i)));
registerAction("resUseScript", resUseScript);
registerAction("resAt", (i) => { R.at = Number(i); render(); });
registerAction("resMetric", (k) => { R.metric = k; render(); });
registerAction("resOpenP", openP);
registerAction("resCmp", (a) => { const [p, v] = a.split(":"); R.cmp[p!] = v === "1"; render(); });
registerAction("resQf", (k) => { R.qf = k; render(); });
registerAction("resSw", (_, el) => { if (el) resSw(el); });
registerAction("s7Un", () => document.getElementById("s7un")?.scrollIntoView({ behavior: "smooth", block: "start" }));

/* ---------- 页面 ---------- */
export function ResultPage({ id, n, extra }: { id: string; n?: string; extra?: string }) {
  useApp(); useVersion();
  const { r } = useT();
  const d = anyDraft(id), idx = Number(n) || 0;
  const k = id + ":" + idx;
  if (R.k !== k) { Object.assign(R, { k, at: null, open: extra ? null : "__none", cmp: {}, exp: new Set(), edit: null, pg: 0, pOpen: null }); RQ.warn = null; RQ.text = ""; }
  const s = d?.sessions?.[idx];
  // 第一次打开时冻结开播配置；刚结束的场次过 2.6 秒再显示官方数据
  useEffect(() => { if (d && s && !s.snap) snapOf(d, idx); }, [d, s, idx]);
  // 原型只在复盘主页（非页签页）第一次画出「正在获取」时起一次计时，离开页面也不取消
  useEffect(() => {
    if (extra || !s || !s.fresh) return;
    const key = `${id}:${idx}`;
    if (SYNC[key] || SYNC["t" + key] || now() - (s.fresh as number) >= 60e3) return;
    SYNC["t" + key] = 1;
    setTimeout(() => { SYNC[key] = 1; if (route()[0] === "result") render(); }, 2600);
  }, [s, id, idx, extra]);
  if (!d || !s) return <Shell active="live" sub="history"><div className="page"><div className="empty"><Icon n="clock" /><h3 className="h-sec">{r("gone")}</h3><a className="btn" href="#/history">{r("backHistory")}</a></div></div></Shell>;
  const tab = extra ? (["overview", "products", "comments", "setup"].includes(extra) ? extra : "overview") : "";
  return <Shell active="live" sub="history">{tab ? <TabsPage d={d} idx={idx} tab={tab} /> : <FlatPage d={d} idx={idx} />}</Shell>;
}
export { num };
