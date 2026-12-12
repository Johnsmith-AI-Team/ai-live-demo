"use client";

/* 直播内容列表（原型 v15-s2 pageLive + Step 7 开播准备中） */
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { runAct } from "../../lib/actions";
import { uiLocale, useTx } from "../../lib/i18n";
import { failedAt, primaryAction, readiness, voiceOf } from "../../lib/model";
import { hostOf, render, S, save, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Shell } from "../shell/shell";
import { fmtMD, LiveCell, moreMenu, nextText, nProd, PLAT_NAME, planned, SetupCell, ShopLine, startedAgo } from "./shared";
import { Select } from "../../components/select";
import { Pager, paged } from "../../components/pager";

let listQuery = "", listPlatform = "all", listConfig = "all";
const clearFilters = () => { listQuery = ""; listPlatform = "all"; listConfig = "all"; render(); };

const TABS: Array<{ id: string; f: (d: Draft) => boolean }> = [
  { id: "all", f: () => true },
  { id: "setup", f: (d) => d.live === "error" || !readiness(d).ready },
  { id: "scheduled", f: (d) => d.live === "scheduled" || planned(d) },
  { id: "live", f: (d) => d.live === "live" || d.live === "preparing" },
];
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
    .sort((a, b) => b.updated - a.updated);
  const filtered = !!listQuery || listPlatform !== "all" || listConfig !== "all";
  const pg = paged("live", rows, [tab.id, listQuery, listPlatform, listConfig, st.listLayout].join("|"));
  const foot = (solo?: boolean) => <Pager pg={pg} solo={solo} info={filtered ? ` · ${t("lists.pgOfAll", { total: st.drafts.length })}` : undefined} />;
  const timeCell = (d: Draft): string => {
    if (d.live === "live") return tx(startedAgo(d.liveStart!));
    if (d.live === "error") return shortT(failedAt(d));
    if (d.live === "scheduled" && d.time) return shortT(d.time);
    if (planned(d)) return shortT(d.planTime!);
    const last = d.sessions && d.sessions[0];
    return last ? t("lists.lastOn", { date: fmtMD(last.start) }) : "—";
  };
  const Act = ({ d }: { d: Draft }) => {
    const a = primaryAction(d);
    return <button className={`btn sm ${a.strong ? "primary" : ""}`} onClick={stop(() => runAct(a.act))}>{tx(a.label)}</button>;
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
              <div className="thumb-sm" style={{ width: 72, height: 72 }}>{hh && hh.img ? <img src={hh.img} alt="" /> : null}</div>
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
            <th>{t("lists.colContent")}</th><th style={{ width: 190 }}>{t("lists.colShopHost")}</th><th style={{ width: 96 }}>{t("lists.colSetup")}</th>
            <th style={{ width: 116 }}>{t("lists.colLive")}</th><th style={{ width: 150 }}>{t("lists.colTime")}</th><th style={{ textAlign: "right", paddingRight: 20 }}>{t("lists.colActions")}</th>
          </tr></thead>
          <tbody className="pg-b" key={pg.page}>
            {pg.rows.map((d) => {
              const hh = hostOf(d.host), tc = timeCell(d);
              return (
                <tr key={d.id} onClick={() => runAct(`qv:${d.id}`)}>
                  <td><div className="name"><div className="thumb-xs">{hh && hh.img ? <img src={hh.img} alt="" /> : null}</div>
                    <div style={{ minWidth: 0 }}><b className="ellipsis" style={{ display: "block", maxWidth: 260 }} title={d.name}>{d.name}</b>
                      <span className="small">{d.platform ? <Plat name={d.platform} size={12} label={PLAT_NAME(d.platform)} /> : <span className="muted">{t("lists.noPlatformYet")}</span>}</span></div></div></td>
                  <td><span className="small ellipsis" style={{ display: "block", maxWidth: 136 }}>{d.shop ? <span data-no-i18n="1">{d.shop}</span> : <span className="muted">{t("lists.noShopYet")}</span>}</span>
                    <span className="small muted">{`${hh ? hh.name : "—"} · ${tx(nProd(d.products.length))}`}</span></td>
                  <td><SetupCell d={d} /></td>
                  <td><LiveCell d={d} /></td>
                  <td><span className={`small num ${tc === "—" ? "muted" : ""}`}>{tc}</span></td>
                  <td><div className="actions"><Act d={d} /><button className="btn sm icon ghost" aria-label={t("lists.moreActions")} onClick={(e) => { e.stopPropagation(); moreMenu(e.currentTarget, d.id, tx); }}><Icon n="more" /></button></div></td>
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
