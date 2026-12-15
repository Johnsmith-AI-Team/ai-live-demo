"use client";

/* 速览抽屉（原型 v15-s2 qvHTML；Step 7：准备中 / 直播中 / 开播失败带进度的直接进中控） */
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { firstStep, fmtTime, flagged, primaryAction, whyMsg, scriptText, secState, setupProg, type PAction } from "../../lib/model";
import { SETUP_LATE } from "../shell/clock";
import { closeMenu, closeOverlay, openDrawer } from "../../lib/overlay";
import { go } from "../../lib/router";
import { draftOf, hostOf, useApp } from "../../lib/store";
import { hostVars } from "../builder/host-at";
import { Room } from "../create/room";
import { b2first, dupDraft, fmtMD, LiveCell, missed, money0, planned, SECS_ORDER, SetupCell, ShopLine, whyNoDel } from "./shared";

const dotOf = (st: string) => (st === "ok" || st === "pre" ? "ok" : st === "warn" ? "warn" : "todo");

function QuickView({ id }: { id: string }) {
  useApp();
  const { t, tx, label } = useTx();
  const d = draftOf(id);
  if (!d) return null;
  const hh = hostOf(d.host), busy = d.live === "live" || d.live === "preparing";
  const fl = d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled && flagged(scriptText(d.scripts[p])).length).length;
  const last = d.sessions && d.sessions[0];
  const a: PAction = d.live === "error" ? (d.error === SETUP_LATE ? primaryAction(d) : d.platform === "TikTok" ? { label: m("home.needs.relogin"), act: `relogin:${d.id}`, strong: true } : { label: m("lists.reconnect"), act: `go:#/builder/${d.id}/platform`, strong: true }) : primaryAction(d);
  const isContinue = d.live !== "error" && tx(a.label) === t("common.pa.continueSetup");
  const prog = setupProg(d);
  const delOff = busy || d.live === "scheduled";
  return (
    <>
      <div className="drawer-h">
        <div className="between">
          <div className="row" style={{ gap: 12, minWidth: 0 }}>
            <span className="lr qv-lr" data-room="hero"><Room id={d.scene || "blank"} fmt="p" host={hh ? (hh.img ? hh.id : "you") : null} at={hostVars(d)} /></span>
            <div style={{ minWidth: 0 }}>
              <h2 className="ellipsis" style={{ fontSize: 18 }}>{d.name}</h2>
              <div className="small" style={{ marginTop: 2 }}><ShopLine d={d} /><span className="muted"> · </span><span className="muted">{label(d.liveLang || "English")}</span></div>
              <div className="row" style={{ marginTop: 10, gap: 14 }}><SetupCell d={d} /><LiveCell d={d} /></div>
            </div>
          </div>
          <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
        </div>
      </div>
      <div className="drawer-b stack" style={{ gap: 20 }}>
        {d.live === "error" ? (
          <div className="notice danger"><Icon n="alert" /><div className="grow"><b>{t("lists.st.attn")}</b>{d.error ? tx(whyMsg(d.error)) : ""}</div>{d.error === SETUP_LATE ? <button className="btn sm" onClick={() => go(`#/builder/${d.id}/${firstStep(d)}`)}>{t("common.pa.continueSetup")}</button> : <button className="btn sm" onClick={() => runAct(a.act)}>{tx(a.label)}</button>}</div>
        ) : null}
        {fl ? (
          <div className="notice warn"><Icon n="edit" /><div className="grow">{tx(m(fl > 1 ? "common.sec.flaggedN" : "common.sec.flagged1", { n: fl }))}</div><button className="btn sm" onClick={() => go(`#/builder/${d.id}/scripts`)}>{t("lists.fixScript")}</button></div>
        ) : null}
        {d.live === "scheduled" && d.time ? (
          <div className="notice"><Icon n="calendar" /><div className="grow"><b>{t("lists.starts", { time: fmtTime(d.time) })}</b></div><button className="btn sm ghost" onClick={() => runAct(`unsched:${d.id}:qv`)}>{t("lists.cancelSchedule")}</button></div>
        ) : null}
        {missed(d) ? (
          <div className="notice warn pl-qv"><Icon n="clock" /><div className="grow"><b>{t("lists.missedAt", { time: fmtTime(d.planTime) })}</b><span className="small muted" style={{ display: "block" }}>{t("lists.missedSub")}</span></div>
            <button className="btn sm" onClick={() => { closeOverlay(); go(`#/builder/${d.id}/platform`); }}>{t("lists.pl.newTime")}</button><button className="btn sm ghost" onClick={() => runAct(`s2Unplan:${d.id}`)}>{t("lists.clearPlanned")}</button></div>
        ) : planned(d) ? (
          <div className="notice"><Icon n="calendar" /><div className="grow"><b>{t("lists.plannedAt", { time: fmtTime(d.planTime) })}</b><span className="small muted" style={{ display: "block" }}>{t("lists.goYourself")}</span></div><button className="btn sm ghost" onClick={() => runAct(`s2Unplan:${d.id}`)}>{t("lists.clearPlanned")}</button></div>
        ) : null}
        {last ? (
          <a className="s2-last" href={`#/result/${d.id}/0`}><span className="small muted">{t("lists.lastLive")}</span><b className="num">{`${fmtMD(last.start)} · ${money0(last.sales)}`}</b><span className="link small">{`${t("lists.viewResultsLink")} `}<Icon n="chev" /></span></a>
        ) : null}
        <section>
          <div className="between"><b className="h-card">{t("lists.checklist")}</b><span className="small muted">{`${prog.done}/${prog.total}`}</span></div>
          <div className="s2-cks">
            {SECS_ORDER.map((s) => {
              const st = secState(d, s.id);
              return (
                <div key={s.id} className={`s2-ck ${s.id === "platform" ? "s2-ck-pl" : ""}`}>
                  <span className={`sdot ${dotOf(st.st)}`}><i /></span>
                  <div style={{ minWidth: 0 }}><b>{label(s.name)}</b><span className="small muted ellipsis" style={{ display: "block" }}>{tx(st.val || "")}</span></div>
                  <button className="btn xs ghost" onClick={() => go(`#/builder/${d.id}/${s.id}`)}>{t("lists.edit")}</button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <div className="drawer-f">
        <button className="btn sm ghost" onClick={() => dupDraft(d.id)}><Icon n="copy" />{t("lists.duplicate")}</button>
        <button className="btn sm ghost danger" onClick={() => runAct(`del:${d.id}:qv`)} disabled={delOff} title={delOff ? tx(whyNoDel(busy)) : undefined}><Icon n="trash" />{t("lists.delete")}</button>
        <span className="grow" />
        {isContinue ? null : <button className="btn" onClick={() => go(`#/builder/${d.id}/${b2first(d)}`)}>{t("lists.openBuilder")}</button>}
        <button className={`btn ${a.strong ? "primary" : ""}`} onClick={() => runAct(a.act)}>{tx(a.label)}</button>
      </div>
    </>
  );
}

export function openQuickView(id: string) {
  const d = draftOf(id);
  if (!d) return;
  // Step 7：准备中、直播中、开播失败（有进度）的直接进中控
  if (d.live === "preparing" || d.live === "live" || (d.live === "error" && d.prep)) { go(`#/control/${id}`); return; }
  closeMenu();
  openDrawer(() => <QuickView id={id} />);
}
registerAction("qv", openQuickView);
