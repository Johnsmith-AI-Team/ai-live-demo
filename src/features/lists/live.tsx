"use client";

/* 直播内容列表（原型 v15-s2 pageLive + Step 7 开播准备中） */
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { runAct } from "../../lib/actions";
import { uiLocale, useTx } from "../../lib/i18n";
import { failedAt, primaryAction, readiness, voiceOf } from "../../lib/model";
import { hostOf, hostPic, render, S, save, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Shell } from "../shell/shell";
import { fmtMD, LiveCell, missed, moreMenu, nextText, nProd, PLAT_NAME, planned, SetupCell, ShopLine, startedAgo, StatusCell, upcoming, urgency } from "./shared";
import { Select } from "../../components/select";
import { Pager, paged } from "../../components/pager";

let listQuery = "", listPlatform = "all", listConfig = "all";
const clearFilters = () => { listQuery = ""; listPlatform = "all"; listConfig = "all"; render(); };

const TABS: Array<{ id: string; f: (d: Draft) => boolean }> = [
  { id: "all", f: () => true },
  // 会议议题 4：按用户关心的状态分。需处理 = 没配好、开播失败、过了计划时间没开；待开播 = 配好了的，有时间的排前面
  { id: "setup", f: (d) => d.live === "error" || missed(d) || (d.live !== "live" && d.live !== "preparing" && !readiness(d).ready) },
  { id: "scheduled", f: upcoming },
  { id: "live", f: (d) => d.live === "live" || d.live === "preparing" },
];
/** 待开播按时间排：有时间的（自动、手动混在一起）按先后，没定时间的排后面 */
const whenOf = (d: Draft) => (d.live === "scheduled" && d.time ? +new Date(d.time) : planned(d) ? +new Date(d.planTime!) : Infinity);
const byWhen = (a: Draft, b: Draft) => whenOf(a) - whenOf(b) || b.updated - a.updated;
const shortT = (t: string | number) => new Date(t).toLocaleString(uiLocale(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const stop = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };

export function LivePage() {
  const st = useApp();
  const { t, tx, label } = useTx();
  const tab = TABS.find((x) => x.id === st.listTab) || TABS[0]!;
  const rows = st.drafts.filter(tab.f)
    .filter((d) => !listQuery || d.name.toLowerCase().includes(listQuery.toLowerCase()))
    .filter((d) => listPlatform === "all" || d.platform === listPlatform)
    .filter((d) => listConfig === "all" || (listConfig === "ready") === readiness(d).ready)
    .sort(tab.id === "scheduled" ? byWhen : (a, b) => urgency(a) - urgency(b) || (urgency(a) === 4 && a.time && b.time ? +new Date(a.time) - +new Date(b.time) : b.updated - a.updated));
  const filtered = !!listQuery || listPlatform !== "all" || listConfig !== "all";
  const pg = paged("live", rows, [tab.id, listQuery, listPlatform, listConfig, st.listLayout].join("|"));
  const foot = (solo?: boolean) => <Pager pg={pg} solo={solo} info={filtered ? ` · ${t("lists.pgOfAll", { total: st.drafts.length })}` : undefined} />;
  const timeCell = (d: Draft): string => {
    if (d.live === "live") return tx(startedAgo(d.liveStart!));
    if (d.live === "error") return shortT(failedAt(d));
    if (d.live === "scheduled" && d.time) return shortT(d.time);
    if (planned(d)) return shortT(d.planTime!);
    const last = d.sessions && d.sessions[0];
    return last ? t("lists.lastOn", { date: fmtMD(last.start) }) : readiness(d).ready ? t("lists.noTimeYet") : "—";
  };
  // 只有真要做的动作才是实心按钮；「查看定时」这类只是去看看，用轻按钮
  const Act = ({ d, lite }: { d: Draft; lite?: boolean }) => {
    const a = primaryAction(d), look = lite && !a.strong && d.live === "scheduled" && readiness(d).ready;
    return <button className={`btn sm ${a.strong ? "primary" : look ? "ghost" : ""}`} onClick={stop(() => runAct(a.act))}>{tx(a.label)}</button>;
  };

  let table;
  if (!st.drafts.length) {
    table = (
      <div className="table-wrap"><div className="empty"><Icon n="video" /><h3 className="h-sec">{t("lists.noContent")}</h3>
        <div className="row"><button className="btn primary" onClick={() => runAct("create")}><Icon n="plus" />{t("lists.create")}</button><button className="btn" onClick={() => runAct("goal:clone")}>{t("lists.recreate")}</button></div></div></div>
    );
  } else if (!rows.length) {
    table = (
      <div className="table-wrap"><div className="empty"><Icon n="search" /><h3 className="h-sec">{t("lists.noResults")}</h3><p className="muted">{t("lists.nothingMatches")}</p>
        {filtered ? <button className="btn" onClick={clearFilters}>{t("lists.clearFilters")}</button> : null}</div></div>
    );
  } else if (st.listLayout === "cards") {
    table = (
      <div data-pg="live">
      <div className="stack s2-cards" key={pg.page} style={{ gap: 12 }}>
        {pg.rows.map((d) => {
          const r = readiness(d), hh = hostOf(d.host), v = voiceOf(d.voice);
          return (
            <div className="card s2-card" key={d.id} onClick={() => runAct(`qv:${d.id}`)}>
              <div className="thumb-sm" style={{ width: 72, height: 72 }}>{hh && hostPic(hh.id) ? <img src={hostPic(hh.id)!} alt="" /> : null}</div>
              <div style={{ minWidth: 0 }}>
                <b className="ellipsis" style={{ display: "block", fontSize: 15 }} title={d.name}>{d.name}</b>
                <div className="small" style={{ marginTop: 4 }}><ShopLine d={d} /></div>
                <div className="row small" style={{ marginTop: 8, color: "var(--fg-2)" }}>{`${hh ? hh.name : t("lists.noAvatar")} · ${v ? label(v.name) : t("lists.noVoice")} · ${tx(nProd(d.products.length))}`}</div>
              </div>
              <div>
                <div className="row" style={{ gap: 14 }}><SetupCell d={d} /><LiveCell d={d} /></div>
                <div className="small muted" style={{ marginTop: 6 }}>{r.ready ? tx(nextText(d)) : t("lists.nextMsg", { msg: tx(r.first.st.msg) })}</div>
              </div>
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <Act d={d} />
                <button className="btn sm icon ghost" aria-label={t("lists.more")} onClick={(e) => { e.stopPropagation(); moreMenu(e.currentTarget, d.id, tx); }}><Icon n="more" /></button>
              </div>
            </div>
          );
        })}
      </div>
      {foot(true)}
      </div>
    );
  } else {
    table = (
      <div className="table-wrap" data-pg="live">
        <table className="table flat s2-table">
          <thead><tr>
            <th>{t("lists.colContent")}</th><th className="c-st">{t("lists.colStatus")}</th><th className="c-tm">{t("lists.colTime")}</th>
            <th className="c-sh">{t("lists.colShopHost")}</th><th className="c-ac">{t("lists.colActions")}</th>
          </tr></thead>
          <tbody className="pg-b" key={pg.page}>
            {pg.rows.map((d) => {
              const hh = hostOf(d.host), tc = timeCell(d), u = urgency(d);
              return (
                <tr key={d.id} className={u === 0 ? "u-live" : u === 1 ? "u-err" : u === 2 ? "u-fix" : ""} onClick={() => runAct(`qv:${d.id}`)}>
                  <td><div className="name"><div className="thumb-xs">{hh && hostPic(hh.id) ? <img src={hostPic(hh.id)!} alt="" /> : null}</div>
                    <b className="ellipsis" title={d.name}>{d.name}</b>
                    {d.platform ? <span className="s2-pf" title={PLAT_NAME(d.platform)}><PlatMark name={d.platform} size={14} /></span> : null}</div></td>
                  <td><StatusCell d={d} /></td>
                  <td><span className={`small num ${tc === "—" || tc === t("lists.noTimeYet") ? "muted" : ""} ${missed(d) ? "pl-late" : ""}`}>{tc}</span></td>
                  <td><span className="small muted ellipsis s2-sh">{d.shop ? <span data-no-i18n="1">{d.shop}</span> : t("lists.noShopYet")}{` · ${hh ? hh.name : t("lists.noAvatar")}`}</span></td>
                  <td><div className="actions"><Act d={d} lite /><button className="btn sm icon ghost" aria-label={t("lists.moreActions")} onClick={(e) => { e.stopPropagation(); moreMenu(e.currentTarget, d.id, tx); }}><Icon n="more" /></button></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {foot()}
      </div>
    );
  }

  return (
    <Shell active="live" sub="content">
      <div className="page">
        <div className="page-head"><div><h1 className="h-page">{t("lists.title")}</h1></div><button className="btn primary lg" onClick={() => runAct("create")}><Icon n="plus" />{t("lists.create")}</button></div>
        <div className="tabs" role="tablist">
          {TABS.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === tab.id} onClick={() => { S.listTab = x.id; save(); render(); }}>{t("lists.tab." + x.id)}<span className="count">{st.drafts.filter(x.f).length}</span></button>
          ))}
        </div>
        <div className="toolbar">
          <div className="search" style={{ width: 280 }}><Icon n="search" /><input className="input" placeholder={t("lists.searchByName")} value={listQuery} onChange={(e) => { listQuery = e.target.value; render(); }} aria-label={t("lists.searchAria")} /></div>
          <Select style={{ width: 160 }} value={listPlatform} onChange={(v) => { listPlatform = v; render(); }} ariaLabel={t("lists.platform")} options={[{ v: "all", l: t("lists.allPlatforms") }, ...["Shopee", "TikTok"].map((p) => ({ v: p, l: PLAT_NAME(p) }))]} />
          <Select style={{ width: 170 }} value={listConfig} onChange={(v) => { listConfig = v; render(); }} ariaLabel={t("lists.colSetup")} options={[{ v: "all", l: t("lists.anySetup") }, { v: "ready", l: t("lists.st.ready") }, { v: "setup", l: t("lists.st.setup") }]} />
          {filtered ? <button className="btn ghost sm" onClick={clearFilters}>{t("lists.clear")}</button> : null}
          <span className="grow" />
          {tab.id === "scheduled" ? <a className="link small" href="#/calendar"><Icon n="calendar" />{t("lists.viewInCal")}</a> : null}
          <div className="seg">
            <button aria-pressed={st.listLayout !== "cards"} onClick={() => { S.listLayout = "table"; save(); render(); }}>{t("lists.table")}</button>
            <button aria-pressed={st.listLayout === "cards"} onClick={() => { S.listLayout = "cards"; save(); render(); }}>{t("lists.cards")}</button>
          </div>
        </div>
        {table}
      </div>
    </Shell>
  );
}
