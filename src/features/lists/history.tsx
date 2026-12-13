"use client";

/* 历史（原型 pages.js pageHistory；整体复查去掉了副标题；行菜单用 result.js 版本） */
import { Icon } from "../../components/icon";
import { runAct } from "../../lib/actions";
import { uiLocale, useTx } from "../../lib/i18n";
import { toast } from "../../lib/overlay";
import { goneDrafts, hostOf, hostPic, isGone, now, render, useApp } from "../../lib/store";
import type { Draft, Session } from "../../lib/types";
import { Shell } from "../shell/shell";
import { hmoreMenu, money0, Removed } from "./shared";
import { Select } from "../../components/select";
import { Pager, paged } from "../../components/pager";

let histPeriod = 30, histQuery = "", histPlatform = "all", histResult = "all", histSort = "newest";
type Row = Session & { d: Draft; key: string };
const allSessions = (drafts: Draft[]): Row[] => drafts.flatMap((d) => (d.sessions || []).map((s, i) => Object.assign({ d, key: d.id + ":" + i }, s) as Row));
const pct = (n: number) => (n * 100).toFixed(1).replace(/\.0$/, "") + "%";
const RESULTS = ["Completed", "Ended early", "Interrupted"];
const RES_KEY: Record<string, string> = { Completed: "lists.st.completed", "Ended early": "lists.st.endedEarly", Interrupted: "lists.st.interrupted" };

/** 导出当前筛选出来的场次（CSV，Excel 能直接打开） */
function exportCsv(rows: Row[], t: (k: string) => string) {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const head = ["lists.colContent", "lists.platform", "lists.h.date", "lists.h.duration", "lists.h.peak", "lists.h.orders", "lists.h.sales", "lists.h.result"].map((k) => q(t(k)));
  const body = rows.map((s) => [s.d.name, s.platform || "", new Date(s.start).toISOString().slice(0, 16).replace("T", " "), s.mins, s.viewers, s.orders, s.sales.toFixed(2), t(RES_KEY[s.end] || "lists.st.completed")].map(q).join(","));
  const blob = new Blob(["\ufeff" + [head.join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `live-history-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function ResultCell({ e }: { e: string }) {
  const { t } = useTx();
  if (e === "Completed") return <span className="sdot ok"><i />{t("lists.st.completed")}</span>;
  if (e === "Interrupted") return <span className="sdot danger"><i />{t("lists.st.interrupted")}</span>;
  return <span className="sdot warn"><i />{t("lists.st.endedEarly")}</span>;
}

export function HistoryPage() {
  const st = useApp();
  const { t, tx } = useTx();
  const loc = uiLocale();
  const all = allSessions([...st.drafts, ...goneDrafts()]);
  const inWin = (s: Row, from: number, to: number) => s.start >= from && s.start < to;
  const tn = now(), span = histPeriod * 86400e3;
  const cur = histPeriod ? all.filter((s) => inWin(s, tn - span, tn + 1)) : all;
  const prev = histPeriod ? all.filter((s) => inWin(s, tn - 2 * span, tn - span)) : [];
  const sum = (arr: Row[], k: "sales" | "orders" | "mins" | "viewers") => arr.reduce((a, s) => a + s[k], 0);
  const kpis = [
    { l: "sales", v: money0(sum(cur, "sales")), c: sum(cur, "sales"), p: sum(prev, "sales") },
    { l: "orders", v: sum(cur, "orders").toLocaleString(loc), c: sum(cur, "orders"), p: sum(prev, "orders") },
    { l: "sessions", v: String(cur.length), c: cur.length, p: prev.length },
    { l: "hours", v: (sum(cur, "mins") / 60).toFixed(1), c: sum(cur, "mins"), p: sum(prev, "mins") },
    { l: "avgPeak", v: cur.length ? Math.round(sum(cur, "viewers") / cur.length).toLocaleString(loc) : "—", c: cur.length ? sum(cur, "viewers") / cur.length : 0, p: prev.length ? sum(prev, "viewers") / prev.length : 0 },
  ];
  const delta = (k: (typeof kpis)[number]) => {
    if (!histPeriod || !k.p) return <span className="small muted">{t(histPeriod ? "lists.h.noEarlier" : "lists.h.allSessions")}</span>;
    const ch = (k.c - k.p) / k.p;
    return <><span className="small" style={{ color: ch >= 0 ? "var(--ok)" : "var(--danger)" }}>{`${ch >= 0 ? "↑" : "↓"} ${pct(Math.abs(ch))}`}</span> <span className="small muted">{t("lists.h.vsPrev", { n: histPeriod })}</span></>;
  };
  const rows = cur.filter((s) => !histQuery || s.d.name.toLowerCase().includes(histQuery.toLowerCase()))
    .filter((s) => histPlatform === "all" || s.platform === histPlatform)
    .filter((s) => histResult === "all" || s.end === histResult);
  const sorters: Record<string, (a: Row, b: Row) => number> = { newest: (a, b) => b.start - a.start, sales: (a, b) => b.sales - a.sales, viewers: (a, b) => b.viewers - a.viewers, conv: (a, b) => b.conv - a.conv };
  rows.sort(sorters[histSort]);
  const filtered = !!histQuery || histPlatform !== "all" || histResult !== "all";
  const clear = () => { histQuery = ""; histPlatform = "all"; histResult = "all"; render(); };
  const pg = paged("hist", rows, [histPeriod, histQuery, histPlatform, histResult, histSort].join("|"));

  const table = !all.length ? (
    <div className="table-wrap"><div className="empty"><Icon n="clock" /><h3 className="h-sec">{t("lists.h.noSessions")}</h3><p className="muted">{t("lists.h.appearAfter")}</p><button className="btn primary" onClick={() => runAct("create")}><Icon n="plus" />{t("lists.create")}</button></div></div>
  ) : !rows.length ? (
    <div className="table-wrap"><div className="empty"><Icon n="search" /><h3 className="h-sec">{t("lists.h.noMatch")}</h3><p className="muted">{t("lists.h.tryAnother")}</p>{filtered ? <button className="btn" onClick={clear}>{t("lists.clearFilters")}</button> : null}</div></div>
  ) : (
    <div className="table-wrap" data-pg="hist">
      <table className="table flat hist-t">
        <thead><tr>
          <th>{t("lists.colContent")}</th><th style={{ width: 92 }}>{t("lists.platform")}</th><th style={{ width: 136 }}>{t("lists.h.date")}</th>
          <th className="r" style={{ width: 80 }}>{t("lists.h.duration")}</th><th className="r" style={{ width: 96 }}>{t("lists.h.peak")}</th><th className="r" style={{ width: 76 }}>{t("lists.h.orders")}</th>
          <th className="r" style={{ width: 100 }}>{t("lists.h.sales")}</th><th style={{ width: 112 }}>{t("lists.h.result")}</th><th style={{ width: 52, textAlign: "right" }} />
        </tr></thead>
        <tbody className="pg-b" key={pg.page}>
          {pg.rows.map((s) => { const hh = hostOf(s.host); return (
            <tr key={s.key} onClick={() => runAct(`report:${s.key}`)}>
              <td><div className="name"><div className="thumb-xs">{hh && hostPic(hh.id) ? <img src={hostPic(hh.id)!} alt="" /> : null}</div><b className="ellipsis" style={{ maxWidth: 240 }} title={s.d.name}>{s.d.name}</b>{isGone(s.d.id) ? <span className="tag h-gone">{t("result.contentGone")}</span> : null}</div></td>
              <td>{s.platform}</td>
              <td className="muted" style={{ whiteSpace: "nowrap" }}>{new Date(s.start).toLocaleString(loc, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td className="num r muted">{/^\d+ min$/.test(s.dur) ? t("lists.h.durMin", { n: parseInt(s.dur) }) : /^\d+h \d+m$/.test(s.dur) ? t("lists.h.durHm", { h: parseInt(s.dur), m: parseInt(s.dur.split(" ")[1]!) }) : s.dur}</td>
              <td className="num r">{s.viewers.toLocaleString(loc)}</td>
              <td className="num r">{s.orders}</td>
              <td className="num r" style={{ fontWeight: 600 }}>{money0(s.sales)}</td>
              <td><ResultCell e={s.end} /></td>
              <td><div className="actions"><button className="btn sm icon ghost" aria-label={t("lists.moreActions")} onClick={(e) => { e.stopPropagation(); hmoreMenu(e.currentTarget, s.key, tx); }}><Icon n="more" /></button></div></td>
            </tr>
          ); })}
        </tbody>
      </table>
      <Pager pg={pg} rangeKey="lists.h.range" allKey="lists.h.allN" info={` · ${t("lists.h.salesSum", { sales: money0(rows.reduce((a, s) => a + s.sales, 0)) })}`} />
    </div>
  );

  return (
    <Shell active="live" sub="history">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.history")}</h1><p className="muted"><Removed /></p></div>
          <div className="row">
            <div className="seg">{([[7, "d7"], [30, "d30"], [0, "all"]] as const).map(([v, l]) => <button key={v} aria-pressed={histPeriod === v} onClick={() => { histPeriod = v; render(); }}>{t("lists.h." + l)}</button>)}</div>
            <button className="btn" disabled={!rows.length} onClick={() => { exportCsv(rows, t); toast(t("lists.h.exportedN", { n: rows.length })); }}><Icon n="download" />{t("lists.h.export")}</button>
          </div>
        </div>
        <div className="kpi-row">{kpis.map((k) => <div className="metric" key={k.l}><span>{t("lists.h.k." + k.l)}</span><b className="num">{k.v}</b>{delta(k)}</div>)}</div>
        <div className="toolbar" style={{ marginTop: 24 }}>
          <div className="search" style={{ width: 280 }}><Icon n="search" /><input className="input" placeholder={t("lists.h.search")} value={histQuery} onChange={(e) => { histQuery = e.target.value; render(); }} aria-label={t("lists.h.searchAria")} /></div>
          <Select style={{ width: 160 }} value={histPlatform} onChange={(v) => { histPlatform = v; render(); }} ariaLabel={t("lists.platform")} options={[{ v: "all", l: t("lists.allPlatforms") }, ...["Shopee", "TikTok"].map((p) => ({ v: p, l: p }))]} />
          {/* 选项不带 value（与原型一致），按序号取结果 */}
          <Select style={{ width: 170 }} value={histResult} onChange={(v) => { histResult = v; render(); }} ariaLabel={t("lists.h.result")} options={[{ v: "all", l: t("lists.h.anyResult") }, ...RESULTS.map((p) => ({ v: p, l: t(RES_KEY[p]!) }))]} />
          {filtered ? <button className="btn ghost sm" onClick={clear}>{t("lists.clear")}</button> : null}
          <span className="grow" />
          <label className="small muted" htmlFor="hsort">{t("lists.h.sortBy")}</label>
          <Select id="hsort" style={{ width: 170 }} value={histSort} onChange={(v) => { histSort = v; render(); }} options={[["newest", "newest"], ["sales", "highest"], ["viewers", "most"], ["conv", "bestConv"]].map(([v, l]) => ({ v: v!, l: t("lists.h.sort." + l) }))} />
        </div>
        {table}
      </div>
    </Shell>
  );
}
