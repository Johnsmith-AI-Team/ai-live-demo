"use client";

/* 直播内容列表（原型 v15-s2 pageLive + Step 7 开播准备中） */
import type { CSSProperties } from "react";
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { runAct } from "../../lib/actions";
import { uiLocale, useTx } from "../../lib/i18n";
import { failedAt, primaryAction, prodOf, readiness } from "../../lib/model";
import { hostOf, hostPic, render, S, save, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { hostVars } from "../builder/host-at";
import { Room } from "../create/room";
import { Shell } from "../shell/shell";
import { fmtMD, missed, moreMenu, PLAT_NAME, planned, startedAgo, StatusCell, upcoming, urgency } from "./shared";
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
  const { t, tx } = useTx();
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
        <div className="row"><button className="btn primary" onClick={() => runAct("create")}><Icon n="plus" />{t("lists.create")}</button></div></div></div>
    );
  } else if (!rows.length) {
    table = (
      <div className="table-wrap"><div className="empty"><Icon n="search" /><h3 className="h-sec">{t("lists.noResults")}</h3><p className="muted">{t("lists.nothingMatches")}</p>
        {filtered ? <button className="btn" onClick={clearFilters}>{t("lists.clearFilters")}</button> : null}</div></div>
    );
  } else if (st.listLayout === "cards") {
    table = (
      <div data-pg="live">
      {/* 竖屏直播间排成一面墙：一眼认出是哪一场，悬停出主操作 */}
      <div className="lc-g" key={pg.page}>
        {pg.rows.map((d, i) => {
          const hh = hostOf(d.host), tc = timeCell(d), u = urgency(d), ps = d.products.slice(0, 3).map((x) => prodOf(x)).filter((p) => p?.img);
          return (
            <div className={`lc${u === 0 ? " live" : ""}`} key={d.id} style={{ "--k": Math.min(i, 11) } as CSSProperties} data-roomcard="" onClick={() => runAct(`qv:${d.id}`)}>
              <div className="lc-i" data-room="card" data-roomid={d.id}>
                <Room id={d.scene || "blank"} fmt="p" host={hh ? (hh.img ? hh.id : "you") : null} at={hostVars(d)} />
                <span className="lc-st"><StatusCell d={d} /></span>
                {ps.length ? <span className="lc-ps" aria-hidden="true">{ps.map((p) => <img key={p!.id} src={p!.img!} alt="" />)}{d.products.length > ps.length ? <i className="num">{`+${d.products.length - ps.length}`}</i> : null}</span> : null}
                <span className="lc-a"><Act d={d} /></span>
                <button className="lc-m" aria-label={t("lists.more")} onClick={(e) => { e.stopPropagation(); moreMenu(e.currentTarget, d.id, tx); }}><Icon n="more" /></button>
              </div>
              <button className="lc-n" title={d.name} onClick={stop(() => runAct(`qv:${d.id}`))}>{d.name}</button>
              <span className="lc-s">{d.platform ? <PlatMark name={d.platform} size={13} /> : null}<span className={`num${missed(d) ? " pl-late" : ""}`}>{tc === "—" ? t("lists.noTimeYet") : tc}</span></span>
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
