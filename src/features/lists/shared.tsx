"use client";

/* 列表、速览、日历共用的小件和动作（原型 pages.js / app.js / result.js / v15-s0 / v15-s2 / v15-s7 叠完后的最终版本） */
import { type ReactNode, useState } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { m, type Msg, uiLocale, useTx } from "../../lib/i18n";
import { ago, fmtTime, openSt, readiness, SECS, secState, setupProg, shopsOf as linkedShops, textOf } from "../../lib/model";
import { closeMenu, closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { anyDraft, draftOf, goneDrafts, isGone, now, render, S, save } from "../../lib/store";
import { runAct } from "../../lib/actions";
import { undoToast } from "../library/kb-ui";
import type { Draft, Platform } from "../../lib/types";
import { Select } from "../../components/select";
import { qaOf } from "../sections/interact";
import { openConfirm, openConnect } from "../shell/overlays";

export const PLAT_NAME = (p: string | null | undefined) => (p === "TikTok" ? "TikTok Shop" : p || "");
/** TikTok 只能记计划时间、到点手动开播 */
export const planned = (d: Draft) => d.platform === "TikTok" && !!d.planTime && d.live !== "live" && d.live !== "error";
export const LATE = 30 * 60e3;
export const planAt = (d: Draft) => (d.planTime ? new Date(d.planTime).getTime() : NaN);
/** 会议议题 4：TikTok 不会自己开播，过了计划时间 30 分钟还没开就算错过，进「需处理」 */
export const missed = (d: Draft) => planned(d) && d.live !== "preparing" && now() > planAt(d) + LATE;
/** 待开播：配好了的，有时间的（定时 / 计划），以及还没播过、没定时间的 */
export const upcoming = (d: Draft) => d.live !== "live" && d.live !== "preparing" && d.live !== "error" && !missed(d) && readiness(d).ready
  && (d.live === "scheduled" || planned(d) || !(d.sessions || []).length);
export const money0 = (n: number) => "$" + Math.round(n).toLocaleString(uiLocale());
export const fmtMD = (t: number | string) => new Date(t).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" });

/** 编辑页各节的实际顺序（原型 builder7 把清单改成 主播 → 画面 → 商品 → 互动 → 定时） */
export const SECS_ORDER = ["avatar", "visuals", "products", "scripts", "interact", "platform"].map((id) => SECS.find((s) => s.id === id)!);
/** 进编辑页时落到的第一节（builder2 的 b2first） */
export const b2first = (d: Draft) => { const s = SECS_ORDER.find((x) => openSt(secState(d, x.id).st)); return s ? s.id : "review"; };

/** 把 Msg 放进菜单、提示等非组件位置时用 */
export function Tx({ m: msg }: { m: Msg }) {
  const { tx } = useTx();
  return <>{tx(msg)}</>;
}

/* ---------- 单元格 ---------- */
export function SetupCell({ d }: { d: Draft }) {
  const { t } = useTx();
  const r = readiness(d), p = setupProg(d);
  if (r.ready) return <span className="sdot ok"><i />{t("lists.st.ready")}</span>;
  return <span className={`sdot ${p.warn || r.first.st.attn ? "warn" : "todo"}`}><i />{t("lists.setupN", { done: p.done, total: p.total })}</span>;
}
/** 列表单行用：配置和开播合成一个状态，只说最要紧的那一件 */
export function StatusCell({ d }: { d: Draft }) {
  const { t } = useTx();
  const r = readiness(d), p = setupProg(d);
  if (d.live === "live" || d.live === "preparing" || d.live === "error") return <LiveCell d={d} />;
  if (d.live === "scheduled") return r.ready ? <LiveCell d={d} /> : <span className="sdot warn"><i />{t("lists.st.schedFix")}</span>;
  if (missed(d)) return <LiveCell d={d} />;
  if (!r.ready) return <span className={`sdot ${p.warn || r.first.st.attn ? "warn" : "todo"}`}><i />{t("lists.setupN", { done: p.done, total: p.total })}</span>;
  if (planned(d) || d.live === "ended") return <LiveCell d={d} />;
  return <span className="sdot ok"><i />{t("lists.readyToGo")}</span>;
}
/** 列表排序：直播中、开播失败、要修改的定时场次排前面，然后按开播时间 */
export function urgency(d: Draft): number {
  if (d.live === "live" || d.live === "preparing") return 0;
  if (d.live === "error") return 1;
  const ok = readiness(d).ready;
  if (d.live === "scheduled") return ok ? 4 : 2;
  if (!ok || missed(d)) return missed(d) ? 2 : 3;
  if (planned(d)) return 5;
  return d.live === "ended" ? 7 : 6;
}
export function LiveCell({ d }: { d: Draft }) {
  const { t } = useTx();
  if (d.live === "live") return <span className="pill dark"><span className="d" />{t("lists.st.live")}</span>;
  if (d.live === "error") return <span className="sdot danger"><i />{t("lists.st.attn")}</span>;
  if (d.live === "scheduled") return <span className="sdot s2-sched"><i />{t("lists.st.scheduled")}</span>;
  if (missed(d)) return <span className="sdot warn pl-miss"><i />{t("lists.st.missed")}</span>;
  if (planned(d)) return <span className="sdot s2-plan"><i />{t("lists.plannedManual")}</span>;
  if (d.live === "ended") return <span className="sdot muted-d"><i />{t("lists.st.ended")}</span>;
  // Step 7：开播准备中
  if (d.live === "preparing") return <span className="pill s7-pill"><span className="s7-spin" />{t("lists.st.starting")}</span>;
  return <span className="small muted">{t("lists.st.notStarted")}</span>;
}
export function ShopLine({ d }: { d: Draft }) {
  const { t } = useTx();
  return (
    <>
      {d.platform ? <Plat name={d.platform} size={14} label={PLAT_NAME(d.platform)} /> : <span className="muted">{t("lists.noPlatformYet")}</span>}
      <span className="muted"> · {d.shop ? <span data-no-i18n="1">{d.shop}</span> : t("lists.noShopYet")}</span>
    </>
  );
}
export const nProd = (n: number): Msg => (n === 1 ? m("lists.oneProduct") : m("lists.nProducts", { n }));

/** 卡片布局里就绪项的说明（pages.js nextText + v15-s2 nextCell） */
export function nextText(d: Draft): Msg {
  if (missed(d)) return m("lists.missedAt", { time: fmtTime(d.planTime) });
  if (planned(d)) return m("lists.plannedYourself", { time: fmtTime(d.planTime) });
  if (d.live === "live") return liveFor(d.liveStart || now());
  if (d.live === "error") return m("lists.shopExpired");
  if (d.live === "scheduled") return m("lists.startsAt", { time: fmtTime(d.time) });
  const r = readiness(d);
  if (!r.ready) return m("lists.nLeft", { n: 7 - r.done, msg: r.first.st.msg! });
  if (d.live === "ended" && d.sessions && d.sessions[0]) return m("lists.lastLiveOn", { date: fmtMD(d.sessions[0].start) });
  return m("lists.readyToGo");
}
// 「Live for 42 min」：1.0 是 ago() 去掉 ago
function liveFor(t: number): Msg {
  const mm = Math.round((now() - t) / 60e3);
  if (mm < 1) return m("common.ago.now");
  if (mm < 60) return m("lists.forMin", { n: mm });
  const h = Math.round(mm / 60); if (h < 24) return m("lists.forHr", { n: h });
  const dd = Math.round(h / 24); return dd === 1 ? m("common.ago.yesterday") : m("lists.forDays", { n: dd });
}
export const startedAgo = (t: number): Msg => m("lists.startedAgo", { ago: ago(t) });

/* ---------- 动作 ---------- */
export function dupDraft(id: string) {
  closeOverlay();
  const d = draftOf(id); if (!d) return;
  const c = JSON.parse(JSON.stringify(d)) as Draft;
  Object.assign(c, { id: "d" + Math.random().toString(36).slice(2, 8), name: (d.name + " (copy)").slice(0, 40), live: "none", sessions: [], created: now(), updated: now(), time: "" });
  S.drafts.unshift(c); save(); closeMenu(); render(); toast(m("lists.duplicated"), { label: m("lists.cl.open"), on: () => runAct("qv:" + c.id) });
  if (c.planTime) { delete c.planTime; save(c); }
}
/* 复制到其他店铺（老版本「克隆直播」）：选目标店铺、确认名称；商品、话术、问答、画面都带过去，开播时间和记录不带 */
type ShopPick = { pf: Platform; shop: string; region: string };
const shopsFor = (d: Draft): ShopPick[] => (["Shopee", "TikTok"] as Platform[])
  .filter((pf) => S.conn[pf])
  .flatMap((pf) => linkedShops(pf).map((o) => ({ pf, shop: o.shop, region: o.region })))
  .filter((o) => !(o.pf === d.platform && o.shop === d.shop));
const cloneName = (d: Draft, o: ShopPick | undefined) => (o ? `${d.name} – ${o.region}` : d.name).slice(0, 40);
function CloneView({ id }: { id: string }) {
  const { t } = useTx();
  const d = draftOf(id);
  const opts = d ? shopsFor(d) : [];
  const [to, setTo] = useState(opts[0] ? `${opts[0].pf}|${opts[0].shop}` : "");
  const pick = opts.find((o) => `${o.pf}|${o.shop}` === to);
  const [name, setName] = useState(() => (d ? cloneName(d, opts[0]) : ""));
  const [touched, setTouched] = useState(false);
  if (!d) return null;
  const prods = d.sample ? [] : d.products, nS = prods.filter((p) => textOf(d.scripts[p]).trim()).length, nQ = prods.length ? qaOf(d).length : 0;
  const rows: [string, ReactNode, ReactNode?][] = [
    ["bag", t("lists.cl.products", { n: prods.length, s: nS }), prods.length ? t("lists.cl.productsSub") : null],
    ["chat", t("lists.cl.qa", { n: nQ })],
    ["user", t("lists.cl.look")],
    ["settings", t("lists.cl.rules")],
  ];
  const ok = () => {
    if (!pick) return;
    const c = JSON.parse(JSON.stringify(d)) as Draft & { recheck?: Record<string, string> };
    Object.assign(c, { id: "d" + Math.random().toString(36).slice(2, 8), name: (name.trim() || cloneName(d, pick)).slice(0, 40), platform: pick.pf, shop: pick.shop, region: pick.region, live: "none", sessions: [], created: now(), updated: now(), time: "", timing: "now" });
    delete c.planTime; delete (c as Draft & { error?: unknown }).error;
    if (prods.length) c.recheck = { ...(c.recheck || {}), products: "Shop changed · check it" };
    S.drafts.unshift(c); save(); closeOverlay(); render();
    toast(m("lists.cl.done", { shop: pick.shop }), { label: m("lists.cl.open"), on: () => runAct("qv:" + c.id) });
  };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("lists.cl.title")}</h2><p className="small muted ellipsis" style={{ marginTop: 4 }} data-no-i18n="1">{d.name}</p></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b cl-b">
        {opts.length ? (
          <>
            <div className="field"><label htmlFor="clTo">{t("lists.cl.to")}</label>
              <Select id="clTo" noI18n value={to} onChange={(v) => { setTo(v); if (!touched) setName(cloneName(d, opts.find((o) => `${o.pf}|${o.shop}` === v))); }} options={opts.map((o) => ({ v: `${o.pf}|${o.shop}`, l: o.shop, sub: PLAT_NAME(o.pf) }))} /></div>
            <div className="field"><label htmlFor="clName">{t("lists.cl.name")}</label>
              <input id="clName" className="input" maxLength={40} value={name} data-no-i18n="1" onChange={(e) => { setName(e.target.value); setTouched(true); }} onKeyDown={(e) => { if (e.key === "Enter") ok(); }} /></div>
            <div className="cl-carry"><span className="eyebrow">{t("lists.cl.carry")}</span>
              {rows.map(([ic, l, sub], i) => <div key={i} className="cl-r"><Icon n={ic} /><div className="grow"><b>{l}</b>{sub ? <span className="small muted">{sub}</span> : null}</div><Icon n="check" cls="cl-ok" /></div>)}
              <div className="cl-r cl-no"><Icon n="calendar" /><div className="grow"><b>{t("lists.cl.not")}</b></div></div>
            </div>
          </>
        ) : (
          <div className="cl-empty"><span className="s8-kb-ic"><Icon n="store" /></span><b>{t("lists.cl.noShop")}</b><button className="btn" onClick={() => openConnect((d.platform || "Shopee") as Platform, () => openClone(d.id))}><Icon n="link" />{t("lists.cl.connect")}</button></div>
        )}
      </div>
      {opts.length ? <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" disabled={!pick} onClick={ok}><Icon n="dup" />{t("lists.cl.ok")}</button></div> : null}
    </>
  );
}
export function openClone(id: string) { closeMenu(); openModal(() => <CloneView id={id} />, "cl-modal"); }
/** 从速览里点的（参数带 :qv）：确认框点取消回到速览 */
const backQv = (arg: string) => { const [id, from] = arg.split(":"); return { id: id!, back: from === "qv" ? () => runAct("qv:" + id) : undefined }; };
function delDraft(arg: string) {
  const { id, back } = backQv(arg);
  const d = draftOf(id); if (!d) return;
  closeMenu();
  openConfirm("del", { name: d.name }, () => {
    // 只删内容：场次和复盘移到 S.gone，直播记录照常显示；5 秒内可以撤销
    const at = S.drafts.indexOf(d);
    S.drafts = S.drafts.filter((x) => x.id !== id);
    if ((d.sessions || []).length) goneDrafts().push(d);
    save(); closeMenu(); render();
    undoToast(m("lists.deletedName", { name: d.name }), () => { S.gone = goneDrafts().filter((x) => x.id !== id); S.drafts.splice(at, 0, d); save(); render(); });
  }, back);
}
function unschedDraft(arg: string) {
  const { id, back } = backQv(arg);
  const d = draftOf(id); if (!d) return;
  closeMenu();
  openConfirm("unsched", { name: d.name }, () => { d.live = "none"; d.timing = "now"; d.time = ""; delete d.schedSnap; save(d); closeMenu(); closeOverlay(); render(); toast(m("lists.schedCancelled")); if (back) back(); }, back);
}
const whyNoDel = (busy: boolean) => m(busy ? "lists.cantDelLive" : "lists.cancelFirst");
/** 列表行「…」菜单（result.js 版本） */
export function moreMenu(el: Element, id: string, tx: (x: Msg) => string) {
  const d = draftOf(id); if (!d) return;
  const busy = d.live === "live" || d.live === "preparing", n = (d.sessions || []).length;
  const items: Parameters<typeof openMenu>[1] = [
    { label: <Tx m={m("lists.openBuilder")} />, on: () => go(`#/builder/${id}/${b2first(d)}`) },
    { label: <Tx m={m("lists.preview")} />, on: () => go(`#/builder/${id}/review`) },
  ];
  if (n) items.push({ label: <Tx m={m(n === 1 ? "lists.viewResults1" : "lists.viewResultsN", { n })} />, on: () => go(`#/result/${id}/0`) });
  items.push("-", { label: <Tx m={m("lists.duplicate")} />, on: () => dupDraft(id) }, { label: <Tx m={m("lists.cl.menu")} />, on: () => openClone(id) });
  if (d.live === "scheduled") items.push({ label: <Tx m={m("lists.cancelSchedule")} />, on: () => unschedDraft(id) });
  items.push({ label: <Tx m={m("lists.delete")} />, on: () => delDraft(id), danger: true, disabled: busy || d.live === "scheduled", why: tx(whyNoDel(busy)) });
  openMenu(el, items);
}
/** 历史行「…」菜单 */
export function hmoreMenu(el: Element, k: string, tx?: (x: Msg) => string) {
  const [id, n] = k.split(":");
  const d = anyDraft(id); if (!d) return;
  // 内容删了：只能看复盘
  const gone = isGone(id), why = gone && tx ? tx(m("result.contentGone")) : undefined;
  openMenu(el, [
    { label: <Tx m={m("lists.viewResults")} />, on: () => go(`#/result/${id}/${n}`) },
    { label: <Tx m={m("lists.openContent")} />, on: () => go(`#/builder/${id}/${b2first(d)}`), disabled: gone, why },
    { label: <Tx m={m("lists.goAgainSetup")} />, on: () => { go(`#/result/${id}/${n}`); setTimeout(() => runAct("resRun"), 320); }, disabled: gone || d.live === "live", why },
    "-",
    { label: <Tx m={m("lists.dupAsNew")} />, on: () => dupDraft(id!), disabled: gone, why },
  ]);
}
export { whyNoDel };

registerAction("dup", dupDraft);
registerAction("del", delDraft);
registerAction("unsched", unschedDraft);
registerAction("s2Unplan", (id) => { const d = draftOf(id); if (!d) return; delete d.planTime; save(d); closeOverlay(); render(); toast(m("lists.planCleared")); });

/** 原型整体复查去掉的说明句留下的占位（CSS 用 :has(> i.v15x:only-child) 把空段落藏掉） */
export const Removed = () => <i className="v15x" />;
export type { ReactNode };
export { Icon };
