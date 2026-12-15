"use client";

/* 定时和开播设置（原型 builder3 B2.platform → v15-s2 直播语言 / 计划时间 → v15-s3 精简 → v15-s7 开播设置，tidy 改短说明）
   平台、店铺、语言在左上卡片里（s3Pf 抽屉），这一节只留排期和平台开播设置；直播中换成锁定后的只读信息 */
import { flushSync } from "react-dom";
import { Fragment } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { bagCount, bagExtra, clashOf, defEnd, endAtOf, fmtTime, liveIdOf, prodOf } from "../../lib/model";
import { closeOverlay, currentOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { localISO, now, onBeforeRender, render, repaint, S, save, useApp, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { openDesktopHandoff } from "../shell/overlays";
import { connectFor } from "./products";
import { cur, defStart, isLive, PF, PLAT_LABEL, shopProds } from "./core";
import { CloseX, Head, PImg, Sw } from "./ui";
import { DateTimeField, Select } from "../../components/select";
import { Outcome, PlanCk } from "../lists/plan";

/** 直播话题、谁能看：原型里只记住选了什么 */
let pfTopic = "home";
let pfAud = "all";

// 「沿用上次」的闪烁类：原型下一次重绘换成新节点就没了
onBeforeRender("platform", () => document.querySelectorAll(".s7-fl").forEach((e) => e.classList.remove("s7-fl")));

/* ---------- 时区、结束方式 ---------- */
const TZS: Array<[string, string, string]> = [["Singapore", "Asia/Singapore", "GMT+8"], ["Malaysia", "Asia/Kuala_Lumpur", "GMT+8"], ["Philippines", "Asia/Manila", "GMT+8"], ["Taiwan", "Asia/Taipei", "GMT+8"],
  ["Thailand", "Asia/Bangkok", "GMT+7"], ["Vietnam", "Asia/Ho_Chi_Minh", "GMT+7"], ["Indonesia", "Asia/Jakarta", "GMT+7"], ["Brazil", "America/Sao_Paulo", "GMT-3"],
  ["United Kingdom", "Europe/London", "GMT+0"], ["US", "America/Los_Angeles", "GMT-8"], ["United States", "America/Los_Angeles", "GMT-8"]];
export const tzOf = (d: Draft) => TZS.find((z) => `${d.region || ""} ${d.shop || ""}`.includes(z[0])) || TZS[0]!;
export const inTz = (t: string | number, d: Draft) => new Date(t).toLocaleString(uiLocale(), { timeZone: tzOf(d)[1], weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** 店铺时区和本机时区不一样时才有值：用来在只写了本机时间的地方补一句店铺时间 */
export const shopTimeIfDiff = (t: string | number, d: Draft) => { const s = inTz(t, d), l = new Date(t).toLocaleString(uiLocale(), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); return s === l ? "" : s; };
const hm = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" });
const hms = (t: number) => new Date(t).toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit", second: "2-digit" });
export const ENDS: Array<[string, string]> = [["30", "end30"], ["60", "end60"], ["120", "end120"], ["240", "end240"], ["all3", "endAll3"], ["never", "endNever"]];
export const endsOf = (d: Draft) => (d.autoEnd as string) || defEnd();
type Stream = { mode: "obs" | "rtmp"; url: string; key: string };
export const streamOf = (d: Draft) => (d.stream = Object.assign({ mode: "obs", url: "", key: "" }, d.stream as Stream)) as Stream;
export const S7 = { adv: false, show: false, keyErr: false, endPick: "" };
/* 购物袋按商品 ID 批量加：和选品弹窗「按商品 ID」同一套规则（每行一个或用逗号隔开，按 ID / SKU 匹配店铺商品） */
const BX = { open: false, all: false, ids: "", k: 0, res: null as null | { ok: number; dup: number; miss: string[] } };

/** 什么时候开播：定时就是定的时间，否则按现在算 */
const startOf = (d: Draft) => (d.timing === "schedule" && d.time ? new Date(d.time).getTime() : d.liveStart || now());
/** 选「指定时间」时先给一个：开播后 2 小时，取整到 15 分钟 */
const atDefault = (d: Draft) => { const q = 15 * 60e3; return "at:" + localISO(Math.ceil((startOf(d) + 2 * 3600e3) / q) * q); };
export function EndsField({ d }: { d: Draft }) {
  const { t } = useTx();
  const e = endsOf(d), at = endAtOf(e), from = startOf(d), early = at !== null && at < from + 10 * 60e3;
  return (
    <div className="field s7-endf"><label>{t("launch.pf.ends")}</label>
      <div className={`s7-endr ${at !== null ? "at" : ""}`}>
        <Select value={at !== null ? "at" : e} onChange={(v) => { d.autoEnd = v === "at" ? (at !== null ? e : atDefault(d)) : v; save(d); repaint(); }} options={[...ENDS.map(([k, n]) => ({ v: k, l: t("launch.pf." + n) })), { v: "at", l: t("launch.pf.endAtPick") }]} />
        {at !== null ? <DateTimeField className={early ? "bad" : ""} value={e.slice(3)} min={localISO(from + 10 * 60e3)} onChange={(v) => { d.autoEnd = "at:" + v; save(d); repaint(); }} /> : null}
      </div>
      {early ? <span className="s7-endw"><Icon n="alert" />{t("launch.pf.endAtEarly")}</span> : null}
    </div>
  );
}
export function StreamFields({ d }: { d: Draft }) {
  useVersion();
  const { t } = useTx();
  const s = streamOf(d);
  const set = (k: "url" | "key", v: string) => { s[k] = v.trim(); S7.keyErr = false; save(d); repaint(); };
  // r2 s7Sm：在推流弹窗里只换弹窗里这块，在页面上才整页重绘
  const mode = (k: Stream["mode"]) => { s.mode = k; save(d); if (currentOverlay()?.cls === "sm s7-stm") redrawOverlay(); else render(); };
  return (
    <>
      <div className="seg full s7-sm">{([["obs", "obs"], ["rtmp", "rtmp"]] as const).map(([k, n]) => <button key={k} aria-pressed={s.mode === k} onClick={() => mode(k)}>{t("launch.pf." + n)}</button>)}</div>
      {s.mode === "obs" ? <p className="small muted s7-smn">{t("launch.pf.obsNote")}</p> : (
        <>
          <div className="grid-2 s7-smn">
            <div className="field"><label>{t("launch.pf.serverUrl")}</label><input className="input" value={s.url} placeholder="rtmp://…" data-no-i18n="1" onChange={(e) => set("url", e.target.value)} /></div>
            <div className="field"><label>{t("launch.pf.streamKey")}</label><div className="s7-key"><input className="input" type={S7.show ? "text" : "password"} value={s.key} autoComplete="off" data-no-i18n="1" onChange={(e) => set("key", e.target.value)} /><button className="btn sm icon ghost" aria-label={t("launch.pf.show")} onClick={() => { S7.show = !S7.show; repaint(); }}><Icon n="eye" /></button></div>
              {S7.keyErr ? <span className="s7-ser">{t("launch.pf.keyFirst")}</span> : null}</div>
          </div>
          <p className="small muted">{t("launch.pf.copyBoth")}</p>
        </>
      )}
    </>
  );
}

export function PlatformSection({ d }: { d: Draft; view?: string }) {
  useApp();
  const { t, label } = useTx();
  const head = <Head title={label("Schedule & live settings")} desc={t("launch.pf.desc")} />;
  if (d.platform && isLive(d)) return <>{head}<div className="b3stack"><Locked d={d} /></div></>;
  const conn = d.platform && S.conn[d.platform];
  // 走查：没选平台时不再只给一个按钮，两个平台直接摆出来，各写一句「怎么开播」，点了就选好
  const top = !d.platform ? (
    <div className="card pad pf-pk"><b className="h-card">{t("launch.pf.choosePf")}</b>
      <div className="s3-pfs pf-pks">{(["Shopee", "TikTok"] as const).map((p, i) => (
        <button key={p} className="option b3pf pf-pko" style={{ ["--i" as string]: i }} onClick={() => runAct("s3PfPick:" + p)}>
          <div className="grow"><b><Plat name={p} label={PLAT_LABEL(p)} size={18} /></b>
            <div className="small muted">{`${S.conn[p] ? S.conn[p]!.shop : t("builder.pf.notConnected")} · ${t(p === "Shopee" ? "launch.pf.pickShopee" : "launch.pf.pickTikTok")}`}</div></div>
          <Icon n="chev" />
        </button>
      ))}</div>
    </div>
  ) : conn && d.shop ? null : conn ? (
    <div className="card pad b3conn"><div className="grow"><b className="h-card">{t("launch.pf.noShop")}</b></div><button className="btn primary" onClick={() => runAct("s3Pf")}>{t("launch.pf.pfShop")}</button></div>
  ) : (
    <div className="card pad b3conn"><div className="grow"><b className="h-card">{t("launch.pf.connectShop", { platform: d.platform })}</b></div><button className="btn primary" onClick={() => connectFor(d)}>{t("launch.pf.connect")}</button></div>
  );
  if (!d.platform) return <>{head}<div className="b3stack">{top}</div></>;
  const timing = (v: "now" | "schedule") => {
    if (isLive(d)) { toast(m("launch.lock.pf")); return; }
    d.timingSet = true; d.timing = v; if (v === "schedule" && !d.time) d.time = defStart(d); save(d); render();
  };
  const plan = !!d.planTime;
  const setPlan = (on: boolean) => {
    if (isLive(d)) { toast(m("launch.lock.pf")); return; }
    if (on) d.planTime = d.planTime || defStart(d); else delete d.planTime;
    d.timingSet = true; save(d); render();
  };
  if (d.platform === "TikTok") {
    return (
      <>
        {head}
        <div className="b3stack">
          {top}
          {/* 会议议题 4：和 Shopee 同一个控件；TikTok 定的是计划时间，到点提醒你在桌面端开 */}
          <div className="card pad"><b className="h-card">{t("launch.pf.whenTitle")}</b>
            <div className="grid-2" style={{ marginTop: 14 }}>
              <button className="option" role="radio" aria-checked={!plan} onClick={() => setPlan(false)}><span className="radio" /><b>{t("launch.pf.whenReady")}</b></button>
              <button className="option" role="radio" aria-checked={plan} onClick={() => setPlan(true)}><span className="radio" /><b>{t("launch.pf.schedStart")}</b></button>
            </div>
            {plan ? (
              <div className="pl-when">
                <div className="grid-2" style={{ marginTop: 14 }}><div className="field"><label htmlFor="when">{t("launch.pf.starts")}</label><DateTimeField id="when" min={localISO(now() + 10 * 60e3)} value={d.planTime || ""} onChange={(v) => { d.planTime = v; save(d); repaint(); }} /></div></div>
                <Outcome manual />
                <div className="s7-tz"><Icon n="globe" /><span>{`${t("launch.pf.shopTime")} · ${tzOf(d)[0]} (${tzOf(d)[2]})`}</span><b data-no-i18n="1">{d.planTime ? inTz(d.planTime, d) : ""}</b></div>
                <PlanCk d={d} />
              </div>
            ) : <p className="small muted" style={{ marginTop: 10 }}>{t(S.runtime !== "electron" ? "launch.pf.nowSubTk" : "launch.pf.nowSub")}</p>}
          </div>
          <div className="card pad"><b className="h-card">{t("launch.pf.settingsOf", { pf: PLAT_LABEL(d.platform) })}</b>
            <div className="grid-2" style={{ marginTop: 14 }}>
              <div className="field"><label>{t("launch.pf.titleSee")}</label><input className="input" maxLength={40} value={(d.roomTitle as string) ?? d.name} onChange={(e) => { d.roomTitle = e.target.value; save(d); repaint(); }} /></div>
              <div className="field"><label>{t("launch.pf.topic")}</label><Select value={pfTopic} onChange={(v) => { pfTopic = v; repaint(); }} options={[{ v: "home", l: t("launch.pf.tHome") }, { v: "beauty", l: t("launch.pf.tBeauty") }, { v: "elec", l: t("launch.pf.tElec") }]} /></div>
              <div className="field"><label>{t("launch.pf.whoComment")}</label><Select value={pfAud} onChange={(v) => { pfAud = v; repaint(); }} options={[{ v: "all", l: t("launch.pf.everyone") }, { v: "fans", l: t("launch.pf.followers") }]} /></div>
            </div></div>
        {S.runtime !== "electron" ? (
          <div className="card pad s7-st web"><span className="s7-sti"><Icon n="laptop" /></span><div className="grow"><b className="h-card">{t("launch.pf.streamDesk")}</b><p className="small muted">{t("launch.pf.goesDesk")}</p></div>
            <button className="btn" onClick={() => openDesktopHandoff("tiktok_live", () => render())}><Icon n="external" />{t("launch.pf.openDesk")}</button></div>
        ) : (
          <div className="card pad s7-st"><div className="s7-ch"><b className="h-card">{t("launch.pf.stream")}</b><span className="pill"><Icon n="laptop" />{t("launch.pf.desktopApp")}</span></div><StreamFields d={d} /></div>
        )}
        <div className="card pad s7-endc"><div className="s7-ch"><b className="h-card">{t("launch.pf.autoEnd")}</b></div><EndsField d={d} /></div>
        </div>
      </>
    );
  }
  const sched = d.timing === "schedule";
  return (
    <>
      {head}
      <div className="b3stack">
        {top}
        <div className="card pad"><b className="h-card">{t("launch.pf.whenTitle")}</b>
          <div className="grid-2" style={{ marginTop: 14 }}>
            <button className="option" role="radio" aria-checked={!sched} onClick={() => timing("now")}><span className="radio" /><b>{t("launch.pf.whenReady")}</b></button>
            <button className="option" role="radio" aria-checked={sched} onClick={() => timing("schedule")}><span className="radio" /><b>{t("launch.pf.schedStart")}</b></button>
          </div>
          <div className="grid-2" style={{ marginTop: 14 }}>
            {sched ? <div className="field"><label htmlFor="when">{t("launch.pf.starts")}</label><DateTimeField id="when" min={localISO(now() + 10 * 60e3)} value={d.time || ""} onChange={(v) => { d.time = v; save(d); repaint(); }} /></div> : null}
            <EndsField d={d} />
          </div>
          {sched && clashOf(d, d.time) ? <div className="notice warn pf-clash"><Icon n="alert" /><div>{t("launch.pf.clash", { name: clashOf(d, d.time)!.name, time: fmtTime(clashOf(d, d.time)!.time) })}</div></div> : null}
          {sched ? (
            <>
              <Outcome manual={false} />
              <div className="s7-tz"><Icon n="globe" /><span>{`${t("launch.pf.shopTime")} · ${tzOf(d)[0]} (${tzOf(d)[2]})`}</span><b data-no-i18n="1">{d.time ? inTz(d.time, d) : ""}</b></div>
            </>
          ) : <p className="small muted" style={{ marginTop: 10 }}>{t("launch.pf.nowSub")}</p>}
        </div>
        <ShopeeCard d={d} />
      </div>
    </>
  );
}

function ShopeeCard({ d }: { d: Draft }) {
  const { t } = useTx();
  const last = (d.sessions || [])[0], bagOn = d.bag !== false, n = d.products.length;
  const cover = d.cover as string | undefined;
  const tog = (k: "bag" | "testLive" | "webview") => { d[k] = k === "bag" ? d.bag === false : !d[k]; save(d); render(); };
  const fill = () => {
    const s = (d.sessions || [])[0]; if (!s) return;
    d.roomTitle = (s.title as string) || d.roomTitle || d.name; d.roomDesc = d.roomDesc || "Weekend picks for slow mornings. Live-only prices on every item.";
    d.cover = d.cover || d.products[0]; d.bag = true; save(d); flushSync(render);
    // 原型每次重绘都是新节点，闪一下每次都播；React 复用节点，先摘掉、强制回流再加
    document.querySelectorAll<HTMLElement>(".s7-sc .input, .s7-cv").forEach((e) => { e.classList.remove("s7-fl"); void e.offsetWidth; e.classList.add("s7-fl"); });
    toast(m("launch.pf.filled", { date: new Date(s.start).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" }) }));
  };
  return (
    <div className="card pad s7-sc">
      <div className="s7-ch"><b className="h-card">{t("launch.pf.settingsOf", { pf: "Shopee" })}</b>{last ? <button className="btn sm" onClick={fill}><Icon n="copy" />{t("launch.pf.fill")}</button> : null}</div>
      <div className="s7-sg">
        <div className="s7-cov"><button className={`s7-cv ${cover ? "on" : ""}`} aria-label={t("launch.pf.changeCover")} onClick={() => { const i = d.products.indexOf(cover || ""); d.cover = d.products[(i + 1) % Math.max(1, d.products.length)]; save(d); render(); toast(m("launch.pf.coverDone")); }}>
          {cover && prodOf(cover) ? <span className="s7-cvi"><PImg p={prodOf(cover)} /></span> : <span className="s7-cve"><Icon n="upload" /><b>{t("launch.pf.cover")}</b></span>}</button>
          <span className="small muted">{t("launch.pf.coverSpec")}</span></div>
        <div className="stack" style={{ gap: 12 }}>
          <div className="field"><label>{t("launch.pf.titleSee")}</label><input className="input" maxLength={40} value={(d.roomTitle as string) || d.name} data-no-i18n="1" onChange={(e) => { d.roomTitle = e.target.value; save(d); repaint(); }} /></div>
          <div className="field"><label>{t("launch.pf.description")}</label><textarea className="input" rows={2} maxLength={200} placeholder={t("launch.pf.descPh")} data-no-i18n="1" value={(d.roomDesc as string) || ""} onChange={(e) => { d.roomDesc = e.target.value; save(d); repaint(); }} /></div>
        </div>
      </div>
      <div className="s7-rows">
        <div className={`s7-row ${bagOn ? "s7-bagr" : ""}`}><div className="grow"><b>{t("launch.pf.bag")}</b><span>{bagOn ? (bagExtra(d).length ? t("launch.pf.bagNX", { n, x: bagExtra(d).length }) : t("launch.pf.bagN", { n })) : t("launch.pf.bagOff")}</span></div><Sw on={bagOn} onClick={() => tog("bag")} /></div>
        {bagOn ? <BagIds d={d} /> : null}
        <div className="s7-row"><div className="grow"><b>{t("launch.pf.testLive")}</b><span>{t("launch.pf.testSub")}</span></div><Sw on={!!d.testLive} onClick={() => tog("testLive")} /></div>
      </div>
      <div className={`s7-adv ${S7.adv ? "open" : ""}`}><button className="s7-advh" onClick={() => { S7.adv = !S7.adv; repaint(); }}>{t("launch.pf.more")}<Icon n="chevd" /></button>
        <div className="s7-advb"><div className="s7-advi">
          <div className="field"><label>{`${t("launch.pf.sid")} `}<span className="muted">{`· ${t("launch.pf.optional")}`}</span></label><input className="input" value={(d.sessionId as string) || ""} placeholder="2418…" data-no-i18n="1" onChange={(e) => { d.sessionId = e.target.value; save(d); repaint(); }} /><span className="small muted">{t("launch.pf.sidSub")}</span></div>
          <div className="s7-row"><div className="grow"><b>{t("launch.pf.webview")}</b><span>{t("launch.pf.webviewSub")}</span></div><Sw on={!!d.webview} onClick={() => tog("webview")} /></div>
        </div></div></div>
    </div>
  );
}

/* ---------- 购物袋：按商品 ID 批量加 ---------- */
function BagIds({ d }: { d: Draft }) {
  const { t } = useTx();
  const ex = bagExtra(d), r = BX.res;
  const add = () => {
    const ta = document.querySelector<HTMLTextAreaElement>(".s7-bx textarea"); BX.ids = ta ? ta.value : BX.ids;
    const ok: string[] = [], miss: string[] = []; let dup = 0;
    BX.ids.split(/[\s,，]+/).filter(Boolean).forEach((x) => {
      const p = shopProds().find((q) => q.sku.toLowerCase() === x.toLowerCase() || q.id === x.toLowerCase());
      if (!p) miss.push(x); else if (d.products.includes(p.id) || ex.includes(p.id) || ok.includes(p.id)) dup++; else ok.push(p.id);
    });
    // 加好的从输入框里拿掉，只留没找到的，方便改了再加
    d.bagExtra = [...ex, ...ok]; BX.res = { ok: ok.length, dup, miss }; BX.ids = miss.join("\n"); BX.k++; save(d); repaint();
  };
  const rm = (id: string) => { d.bagExtra = ex.filter((x) => x !== id); save(d); repaint(); };
  return (
    <div className={`s7-bx ${BX.open ? "open" : ""}`}>
      <div className="s7-bxh">
        <div className="s7-bxl">{(BX.all || ex.length <= 8 ? ex : ex.slice(0, 7)).map((id) => { const p = prodOf(id); return <span key={id} className="s7-bxc" data-no-i18n="1"><PImg p={p} cls="pp-i sm" />{p?.name}<button aria-label={t("scripts.remove")} onClick={() => rm(id)}><Icon n="close" /></button></span>; })}
          {ex.length > 8 ? <button className="s7-bxc s7-bxm" onClick={() => { BX.all = !BX.all; repaint(); }}>{BX.all ? t("launch.pf.bagLess") : t("scripts.pp.more", { n: ex.length - 7 })}</button> : null}</div>
        <button className="btn sm" aria-expanded={BX.open} onClick={() => { BX.open = !BX.open; BX.res = null; repaint(); if (BX.open) setTimeout(() => document.querySelector<HTMLTextAreaElement>(".s7-bx textarea")?.focus(), 60); }}><Icon n="plus" />{t("launch.pf.bagIds")}</button>
      </div>
      <div className="s7-bxb"><div className="s7-bxi">
        <textarea className="input s5-ids num" rows={3} placeholder={t("launch.pf.bagIdsPh")} data-no-i18n="1" defaultValue={BX.ids} key={BX.k} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add(); }} />
        <div className="s7-bxf">
          {r ? <div className="s5-res"><span className="s5-ok"><Icon n="check" />{t("launch.pf.bagAdded", { n: r.ok })}</span>{r.dup ? <span className="muted">{t("launch.pf.bagDup", { n: r.dup })}</span> : null}{r.miss.length ? <span className="s5-miss"><Icon n="alert" />{`${t("scripts.pk.notFound", { n: r.miss.length })} · `}<span data-no-i18n="1">{r.miss.join(", ")}</span></span> : null}</div> : <span className="small muted">{t("launch.pf.bagIdsSub")}</span>}
          <span className="grow" /><button className="btn sm ghost" onClick={() => { BX.open = false; BX.res = null; repaint(); }}>{r ? t("scripts.ba.doneBtn") : t("common.cancel")}</button><button className="btn sm primary" onClick={add}>{t("launch.pf.bagAdd")}</button>
        </div>
      </div></div>
    </div>
  );
}

/* ---------- 直播中：锁定的开播设置 + 自动结束 ---------- */
function Locked({ d }: { d: Draft }) {
  const { t } = useTx();
  const tt = PF(d) === "TikTok";
  const rows: Array<[string, string]> = [[t("launch.pf.started"), d.liveStart ? hms(d.liveStart) : "—"], [t("launch.pf.titleSee"), (d.roomTitle as string) || d.name],
    [tt ? t("launch.pf.liveRoom") : t("launch.pf.liveSession"), liveIdOf(d)]];
  if (!tt) rows.push([t("launch.pf.inBag"), d.bag === false ? t("launch.pf.skipped") : String(bagCount(d))]);
  return (
    <>
      <div className="card pad s7-lkc"><div className="s7-ch"><b className="h-card">{t("launch.pf.settingsOf", { pf: PF(d) })}</b><span className="pill"><Icon n="lock" />{t("launch.pf.lockedLive")}</span></div>
        <dl className="s7-dl">{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd data-no-i18n="1">{v}</dd></Fragment>)}</dl></div>
      <div className="card pad s7-endc"><div className="s7-ch"><b className="h-card">{t("launch.pf.autoEnd")}</b><span className="small muted" data-no-i18n="1">{endsText(d, t)}</span></div><button className="btn" onClick={() => openEnds(d)}><Icon n="clock" />{t("launch.pf.changeEnd")}</button></div>
    </>
  );
}
/** 汇总页用：关播设置的原话（1 小时后 / 所有商品讲完 3 遍后 / 指定的时间） */
export function endsLabel(d: Draft, t: ReturnType<typeof useTx>["t"]) {
  const e = endsOf(d), at = endAtOf(e);
  if (at !== null) return fmtTime(at);
  return t("launch.pf." + (ENDS.find(([k]) => k === e) || ENDS[ENDS.length - 1]!)[1]);
}
export function endsText(d: Draft, t: ReturnType<typeof useTx>["t"]) {
  const e = endsOf(d);
  if (e === "never") return t("launch.pf.noAutoEnd");
  if (e === "all3") return t("launch.pf.endAll3");
  const at = endAtOf(e); if (at !== null) return t("launch.pf.endsAt", { time: fmtTime(at) });
  return t("launch.pf.endsAt", { time: hm((d.liveStart || now()) + Number(e) * 60e3) });
}
/** 中控台也用（原型 s7Ends） */
export function openEnds(d: Draft) { S7.endPick = endsOf(d); openModal(() => <EndsM />, "sm s7-eom"); void d; }
function EndsM() {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("launch.pf.changeEnd")}</h2><p className="small muted" style={{ marginTop: 4 }}>{d.liveStart && isLive(d) ? t("launch.pf.endNowLive", { time: hm(d.liveStart as number) }) : t("launch.pf.endNow")}</p></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b stack" style={{ gap: 8 }}>{ENDS.map(([k, n]) => {
        // 直播中：已经过了的时间点不能再选
        const at = /^\d+$/.test(k) && d.liveStart ? d.liveStart + Number(k) * 60e3 : null, past = at !== null && at <= now() + 60e3;
        return <button key={k} className="option s7-eo" role="radio" disabled={past} aria-checked={S7.endPick === k} onClick={() => { S7.endPick = k; repaint(); }}><span className="radio" /><b className="grow">{t("launch.pf." + n)}</b>{at !== null ? <span className="small muted num">{past ? t("launch.pf.passed") : hm(at)}</span> : null}</button>;
      })}
        <button className="option s7-eo" role="radio" aria-checked={endAtOf(S7.endPick) !== null} onClick={() => { if (endAtOf(S7.endPick) === null) S7.endPick = endAtOf(endsOf(d)) !== null && endAtOf(endsOf(d))! > now() + 5 * 60e3 ? endsOf(d) : atDefault(d); repaint(); }}><span className="radio" /><b className="grow">{t("launch.pf.endAtPick")}</b></button>
        {endAtOf(S7.endPick) !== null ? <div className="s7-eoat"><DateTimeField value={S7.endPick!.slice(3)} min={localISO(now() + 5 * 60e3)} onChange={(v) => { S7.endPick = "at:" + v; repaint(); }} /></div> : null}
      </div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={() => { d.autoEnd = S7.endPick || endsOf(d); save(d); closeOverlay(); render(); toast(m("launch.pf.endChanged")); }}>{t("launch.pf.save")}</button></div>
    </>
  );
}
