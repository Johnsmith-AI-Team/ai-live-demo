"use client";

/* 开播链路（原型 v15-s6 第 4–5 节三档播前检查 + 额度闭环，v15-s0 / s7 的 startLive 决策）
   顶栏「开播」→ 检查弹窗（必须处理 / 提醒 / 已通过）→ 开播：时长不足先补；TikTok 网页端先切桌面客户端；
   Shopee 定时 → 预约；TikTok → 选推流方式；其余进中控（D 子任务的 s7Begin）。 */
import { Fragment, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { runAct } from "../../lib/actions";
import { PAIR } from "../../lib/data";
import { lb, m, type Msg, useTx } from "../../lib/i18n";
import { endMins } from "../shell/clock";
import { clashOf, endAtOf, flagged, fmtTime, plain, prodOf, SECS, secState, scriptText, textOf, voiceOf } from "../../lib/model";
import { closeMenu, closeOverlay, currentOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { hostOf, now, render, repaint, requestTemp, S, save, shopeeExpAt, TEMP_MINS, topUp, useVersion } from "../../lib/store";
import { swapToPublic } from "../builder/avatar";
import type { Draft } from "../../lib/types";
import { openConnect, openDesktopHandoff } from "../shell/overlays";
import { clipsFor, cloneOn, cur, isLocal, PLAT_LABEL, pvQueue, reduceM } from "./core";
import { linksOf } from "../../lib/model";
import { qaOf } from "./interact";
import { ENDS, EndsField, inTz, S7, streamOf, StreamFields } from "./platform";
import { doAllow, doFix, skuClash } from "./product-overlays";
import { ttCk } from "../lists/plan";
import { kFull, setLocal } from "../library/kb-data";
import { pvPause } from "./preview";
import { CloseX, PImg } from "./ui";

/** 本场预计要用的时长：跟着自动关播走，不自动关播按 2 小时估 */
const need = (d: Draft) => endMins(d) ?? 120;
/** 已定时的场次改成立即开播：检查通过、真正开播时才取消预约，中途退出预约不变 */
const GO = { now: "" };
const isSched = (d: Draft) => d.platform === "Shopee" && d.timing === "schedule" && GO.now !== d.id;
const STEP_ICON: Record<string, string> = { platform: "store", products: "box", scripts: "edit", avatar: "user", visuals: "layers", script: "edit", interact: "chat", review: "eye", launch: "video" };
const ovCls = () => currentOverlay()?.cls || "";

/** 检查通过时记下的内容签名：之后改了内容，汇总页显示「待重检」 */
export function ckSig(d: Draft) {
  const s = JSON.stringify([d.products, d.scripts, d.host, d.voice, d.platform, d.shop, d.interaction, d.qa, d.rules, d.vis, d.layout, d.banner, d.scene, d.time, d.timing, S.allow]);
  let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return h;
}
function flagHits(d: Draft) { const out: Array<{ pid: string; w: string }> = []; d.products.forEach((pid) => { const s = d.scripts[pid]; if (s && s.enabled) flagged(scriptText(s)).forEach((w) => out.push({ pid, w })); }); return out; }
function flagOnly(d: Draft) {
  // 没有商品时不算「只剩敏感词」，商品这一节要照常拦下
  if (d.sample || !d.products.length) return false;
  const fails = cloneOn(d) ? clipsFor(d.host!).filter((c) => c.st === "failed").flatMap((c) => linksOf(c).filter((k) => k.startsWith("p:")).map((k) => k.slice(2))) : [];
  return d.products.every((pid) => { const s = d.scripts[pid]; if (!s || !s.enabled) return true; const fl = flagged(scriptText(s)).length; return !!plain(textOf(s)) && !(s as { changed?: string }).changed && !fails.includes(pid) && (s.ready !== false || !!fl); });
}

/** soft：只提醒，不用勾「我已了解」；done：已经在这里处理好了，留在原位打勾 */
type Row = { kind?: "quota" | "flag" | "ids"; ids?: string[]; soft?: boolean; done?: boolean; ic?: string; act2?: () => void; b2?: string; t?: string; tv?: Record<string, string | number>; tl?: string; s?: string; sm?: Msg; sv?: Record<string, string | number>; sRaw?: string; act?: () => void; b?: string; hits?: Array<{ pid: string; w: string }> };
type Pass = { k: string; v?: Record<string, string | number> };
function runChecks(d: Draft) {
  const B: Row[] = [], W: Row[] = [], P: Pass[] = [];
  const secs = SECS.filter((s) => { const st = secState(d, s.id).st; return st === "warn" || st === "todo"; });
  const fo = flagOnly(d);
  // 店铺没连时只列一条「未连接」，不再把开播设置这一节重复算一次
  const unconn = !!d.platform && !S.conn[d.platform];
  secs.forEach((s) => { if (s.id === "scripts" && fo) return; if (s.id === "platform" && unconn) return; B.push({ ic: STEP_ICON[s.id] || "edit", tl: s.name, sRaw: "@sec:" + s.id, act: () => secGo(s.id), b: "open" }); });
  if (!B.length) P.push({ k: "pAllSecs" });
  if (d.platform && !S.conn[d.platform]) B.push({ ic: "store", t: "notConn", tv: { pf: PLAT_LABEL(d.platform) }, s: "connAgain", act: () => openConnect(d.platform!, () => openChecks(true)), b: "connect" });
  else if (d.platform) P.push({ k: "pConnected", v: { shop: d.shop || PLAT_LABEL(d.platform) } });
  const other = d.platform && S.drafts.find((x) => x.id !== d.id && x.live === "live" && x.platform === d.platform && x.shop === d.shop);
  if (other) B.push({ ic: "video", t: "shopLive", sRaw: other.name, s: "oneShop", act: () => go(`#/control/${other.id}`), b: "openCtl" });
  else P.push({ k: "pNoOther" });
  // 走查：定时页上提示了「同店铺这个时段已有一场」，检查里也要列出来——到点只能开一场，不拦，但要看见，能直接去改时间
  const clash = isSched(d) ? clashOf(d, d.time) : undefined;
  if (clash) W.push({ ic: "calendar", t: "clash", sm: m("launch.pf.clash", { name: clash.name, time: fmtTime(clash.time) }), act: () => secGo("platform"), b: "changeTime" });
  const pres = pvQueue(d);
  if (!pres.length && !secs.find((s) => s.id === "products" || s.id === "scripts")) B.push({ ic: "box", t: "noPresent", s: "addScript", act: () => secGo("products"), b: "open" });
  else if (pres.length) P.push({ k: "pReady", v: { n: pres.length } });
  // 没填商品 ID 的：只提醒不拦，就在这里填；这一轮检查里填好的留在原位
  const ids = CK.ids.filter((p) => d.products.includes(p));
  if (ids.length) W.push({ kind: "ids", ids, soft: true, done: !ids.some(noId) }); else if (d.products.length && !d.sample) P.push({ k: "pIds" });
  // 库存和商品知识都不进开播检查：不显示没库存，知识偏少也不提醒、不用勾「我已了解」（在互动步和话术依据里补）
  const aiOn = d.interaction === "qa_ai" || d.interaction === "ai";
  if (aiOn && d.products.length && !d.sample && d.products.every((p) => kFull(p))) P.push({ k: "pKnow" });
  const h = hostOf(d.host), v = voiceOf(d.voice);
  if (h && h.status !== "Ready") B.push({ ic: "clock", t: "training", sm: m("launch.ck.trainingSub", { name: lb(h.name), n: (h as { progress?: number }).progress ?? 0 }), act: () => secGo("avatar"), b: "open", act2: () => { swapToPublic(d); refresh(); }, b2: "usePublic" }); else if (h) P.push({ k: "pAvatar" });
  // Shopee 授权快过期：定时开播的时间在过期之后，到点会开不了
  const exp = d.platform === "Shopee" ? shopeeExpAt() : null, at = isSched(d) && d.time ? new Date(d.time).getTime() : now();
  if (exp && at >= exp) W.push({ ic: "store", t: "authExp", sm: m("launch.ck.authExpSub", { time: fmtTime(exp) }), act: () => { S.shopeeRefreshed = true; save(); refresh(); toast(m("library.conn.refreshed")); }, b: "refresh" });
  else if (d.platform && S.conn[d.platform]) P.push({ k: "pAuth" });
  // 会议议题 4：TikTok 开播要用的三样——桌面端、TikTok 登录、推流
  if (d.platform === "TikTok" && S.conn.TikTok) ttCk(d, () => openChecks(true)).forEach((x) => {
    if (x.ok) { P.push({ k: "pTt_" + x.k }); return; }
    const row: Row = { ic: x.k === "desk" ? "laptop" : x.k === "sign" ? "lock" : "video", t: "tt_" + x.k, sm: m("lists.pl.badSub_" + x.k), act: () => { if (x.k !== "stream") closeOverlay(); x.fix!(); }, b: "tt_" + x.k };
    if (x.k === "desk") W.push(row); else B.push(row);
  });
  if (h && v && h.gender !== v.gender) B.push({ ic: "alert", t: "mismatch", sm: [lb(h.name), " · ", lb(v.name)], act: () => { d.voice = PAIR[d.host!] || d.voice; d.voiceManual = false; save(d); render(); refresh(); }, b: "usePaired" }); else if (h && v) P.push({ k: "pVoice" });
  const fh = flagHits(d); if (fh.length) W.push({ kind: "flag", hits: fh }); else P.push({ k: "pNoFlag" });
  const left = S.quotaMins, nd = need(d);
  if (left <= 0) B.unshift({ kind: "quota" }); else if (left < nd) W.push({ kind: "quota" }); else P.push({ k: "pTime", v: { n: nd, left } });
  // TikTok 长时间直播可能被平台结束：只在超过 2 小时或不自动关播时提醒
  const em = endMins(d);
  const endAt = endAtOf(d.autoEnd as string);
  if (d.platform === "TikTok" && (em === null || em > 120)) { const e = (ENDS.find(([k]) => k === ((d.autoEnd as string) || "")) || ENDS.find(([k]) => k === "never")!)[1]; W.push({ ic: "clock", t: "ttLong", sm: m("launch.ck.ttLongSub", { end: endAt !== null ? m("launch.pf.endsAt", { time: fmtTime(endAt) }) : m("launch.pf." + e) }) }); }
  // 指定的关播时间已经过了（或者早于定时开播）：开起来马上就会关
  if (endAt !== null && endAt < (isSched(d) && d.time ? new Date(d.time).getTime() : now()) + 5 * 60e3) B.push({ ic: "clock", t: "endPast", sm: m("launch.ck.endPastSub", { time: fmtTime(endAt) }), act: () => secGo("platform"), b: "open" });
  const qa = qaOf(d).length; P.push(d.interaction === "off" ? { k: "pRepliesOff" } : { k: "pAnswers", v: { n: qa } });
  return { B, W, P };
}
function secGo(id: string) { const d = cur(); if (!d) return; closeOverlay(); go(`#/builder/${d.id}/${id}`); }

/** 自己建的商品没填商品 ID */
const noId = (pid: string) => { const p = prodOf(pid); return isLocal(p) && !p!.sku; };
/** 还没处理的提醒有几条 */
const openW = (r: ReturnType<typeof runChecks>) => r.W.filter((x) => !x.done).length;
const CK = { ids: [] as string[], i: 0, res: null as ReturnType<typeof runChecks> | null, ack: false, passOpen: false, draw: 0 };
const CKS0 = ["sections", "shop", "other", "products", "avatar", "flagged", "time"];
let CKS = CKS0;
/** 顶栏 / 汇总页「开播」：先停掉试播小窗，再逐项检查 */
export function openChecks(fast = false, nowId = "") {
  const d = cur(); if (!d) return;
  if (!fast) GO.now = nowId;
  closeMenu();
  if (pvPause()) toast(m("launch.pv.paused"));
  Object.assign(CK, { ids: d.products.filter(noId), i: 0, res: null, ack: false, passOpen: false });
  CKS = d.platform === "TikTok" ? ["sections", "shop", "tiktok", ...CKS0.slice(2)] : CKS0;
  CK.draw++; openModal(() => <Checks />, "s6-ckm");
  const step = () => {
    if (ovCls() !== "s6-ckm") return;
    CK.i++;
    if (CK.i >= CKS.length) { recheck(d); ckDraw(); return; }
    ckDraw(); setTimeout(step, reduceM() ? 0 : fast ? 70 : 160);
  };
  setTimeout(step, reduceM() ? 0 : fast ? 70 : 200);
}
function refresh() {
  const d = cur(); if (!d || ovCls() !== "s6-ckm" || !CK.res) return;
  recheck(d); ckDraw();
}
function recheck(d: Draft) { CK.res = runChecks(d); if (!CK.res.B.length) { d.ck = { sig: ckSig(d), at: Date.now(), w: openW(CK.res) }; save(d); } }
/** 原型 ckDraw 每次都 openModal 整块重画：完成项的勾、汇总、分组的入场动画都会重播；展开「已通过」是原地切类，不算 */
function ckDraw() { CK.draw++; redrawOverlay(); }

function QuotaCard({ warn }: { warn: boolean }) {
  const { t } = useTx();
  const d = cur(), nd = d ? need(d) : 120, left = Math.max(0, S.quotaMins), short = nd - left, admin = S.persona === "new_admin", trial = S.persona === "new_self";
  return (
    <div className={`s6-qc ${warn ? "w" : ""}`}>
      <div className="s6-qhd"><span className="s6-qi"><Icon n="clock" /></span><div className="grow"><b>{t(warn ? "launch.ck.notEnough" : trial ? "launch.ck.trialUsed" : "launch.ck.noTime")}</b><span className="small muted">{t(warn ? "launch.ck.stops" : "launch.ck.saved")}</span></div></div>
      <div className="s6-qg"><div><span>{t("launch.ck.needs")}</span><b className="num">{`~${nd} min`}</b></div><div><span>{t("launch.ck.have")}</span><b className="num">{`${left} min`}</b></div><div className="sh"><span>{t("launch.ck.short")}</span><b className="num">{`${short} min`}</b></div></div>
      <div className="s6-qbar"><i style={{ ["--w" as string]: Math.max(2, (left / nd) * 100) + "%" }} /></div>
      <div className="s6-qa">{admin ? <><TempBtn sm /><button className="btn sm" onClick={advisor}><Icon n="chat" />{t("launch.ck.renew")}</button></> : (
        <><button className="btn sm primary" onClick={openBuy}><Icon n="plus" />{t("launch.ck.addTime")}</button><button className="btn sm" onClick={advisor}>{t(trial ? "launch.ck.askTrial" : "launch.ck.contact")}</button></>
      )}</div>
    </div>
  );
}
/** 一件商品填商品 ID：离开或回车时存，回车跳到下一件没填的 */
function IdFill({ pid }: { pid: string }) {
  const { t } = useTx();
  const p = prodOf(pid)!;
  const [v, setV] = useState(p.sku || "");
  const put = () => {
    const x = v.trim(), d = cur(); if (!d || x === (p.sku || "")) return;
    setLocal(p, { sku: x });
    if (d.platform && S.conn[d.platform] && skuClash(() => openChecks(true))) return;
    recheck(d); repaint(); // 只刷新：不重播入场动画，光标和底下的按钮都不动
  };
  const next = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    const me = e.currentTarget, to = [...document.querySelectorAll<HTMLInputElement>("[data-ckid]")].find((n) => n !== me && !n.value.trim());
    if (to) to.focus(); else me.blur();
  };
  return (
    <div className="s6-fw"><span className="row" style={{ gap: 8, minWidth: 0 }}><PImg p={p} cls="s5-pi sm" /><span className="ellipsis small" data-no-i18n="1">{p.name}</span></span>
      <span className={`s6-idf ${p.sku ? "ok" : ""}`}><input className="input num" data-ckid={pid} data-no-i18n="1" aria-label={`${p.name} · ${t("scripts.pk.fId")}`} placeholder={t("scripts.pk.fId")} value={v} onChange={(e) => setV(e.target.value)} onBlur={put} onKeyDown={next} /><Icon n="check" /></span></div>
  );
}
function CkRow({ x, tone }: { x: Row; tone: string }) {
  const { t, tx, label } = useTx();
  const d = cur()!;
  if (x.kind === "quota") return <QuotaCard warn={tone === "w"} />;
  if (x.kind === "flag") return (
    <div className={`s6-cr ${tone} fl`}><span className="s6-cx"><Icon n="alert" /></span><div className="grow"><b>{t("launch.ck.flaggedN", { n: x.hits!.length })}</b>
      <div className="s6-fh2">{x.hits!.map((h, i) => (
        <div key={i} className="s6-fw"><span className="row" style={{ gap: 8, minWidth: 0 }}><PImg p={prodOf(h.pid)} cls="s5-pi sm" /><span className="ellipsis small" data-no-i18n="1">{prodOf(h.pid)?.name}</span><mark data-no-i18n="1">{h.w}</mark></span>
          <span className="row" style={{ gap: 6 }}><button className="btn xs" onClick={() => { doFix(h.pid, h.w); refresh(); }}>{t("launch.ck.replace")}</button><button className="btn xs ghost" onClick={() => { doAllow(h.w); refresh(); }}>{t("launch.ck.allow")}</button></span></div>
      ))}</div></div></div>
  );
  if (x.kind === "ids") return (
    <div className={`s6-cr ${x.done ? "ok" : tone} fl`}><span className="s6-cx"><Icon n={x.done ? "check" : "box"} /></span><div className="grow"><b>{x.done ? t("launch.ck.idsDone") : t("launch.ck.idsN", { n: x.ids!.filter(noId).length })}</b><span>{t("launch.ck.idsSub")}</span>
      <div className="s6-fh2">{x.ids!.map((pid) => <IdFill key={pid} pid={pid} />)}</div></div></div>
  );
  const title = x.tl ? label(x.tl) : t("launch.ck." + x.t, x.tv);
  const sub = x.sm ? tx(x.sm) : x.sRaw?.startsWith("@sec:") ? tx(secState(d, x.sRaw.slice(5)).val) : x.sRaw && x.s ? `${x.sRaw} · ${t("launch.ck." + x.s)}` : x.sRaw || (x.s ? t("launch.ck." + x.s, x.sv) : "");
  return (
    <div className={`s6-cr ${tone}`}><span className="s6-cx"><Icon n={x.ic || "alert"} /></span><div className="grow"><b>{title}</b>{sub ? <span>{sub}</span> : null}</div>
      {x.act2 ? <button className="btn sm primary" onClick={x.act2}>{t("launch.ck.b_" + x.b2)}</button> : null}
      {x.act ? <button className="btn sm" onClick={x.act}>{t("launch.ck.b_" + x.b)}</button> : null}</div>
  );
}
function Checks() {
  useVersion();
  const [, bump] = useState(0);
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  const sched = isSched(d);
  const head = (
    <div className="modal-h"><div><span className="eyebrow">{t(sched ? "launch.ck.beforeSched" : "launch.ck.beforeGo")}</span><h2 style={{ fontSize: 19, marginTop: 2 }} data-no-i18n="1">{d.name}</h2></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
  );
  if (!CK.res) {
    return (
      <Fragment key={CK.draw}>{head}
        <div className="modal-b"><div className="s6-run">{CKS.map((n, i) => <div key={n} className={`s6-rr ${i < CK.i ? "ok" : i === CK.i ? "on" : ""}`}><span className="s6-rd">{i < CK.i ? <Icon n="check" /> : i === CK.i ? <span className="s5-spin" /> : null}</span><b>{t("launch.ck.run_" + n)}</b></div>)}</div></div>
        <div className="modal-f"><span className="small muted" style={{ marginRight: "auto" }}>{t("launch.ck.checking")}</span><button className="btn primary" disabled>{t(sched ? "launch.ck.schedLive" : "launch.ck.goNow")}</button></div>
      </Fragment>
    );
  }
  const { B, W, P } = CK.res, wn = openW(CK.res), must = W.some((x) => !x.soft);
  const tone = B.length ? "b" : wn ? "w" : "ok";
  const sum = B.length ? (B.length === 1 ? t("launch.ck.fix1") : t("launch.ck.fixN", { n: B.length })) : wn ? (wn === 1 ? t(sched ? "launch.ck.warn1Sched" : "launch.ck.warn1") : t(sched ? "launch.ck.warnNSched" : "launch.ck.warnN", { n: wn })) : t("launch.ck.allPassed");
  const grp = (cls: string, title: string, list: Row[], n = list.length) => (list.length ? <section className={`s6-grp ${cls}`}><h4>{t("launch.ck." + title)}{n ? <i className="num">{n}</i> : null}</h4>{list.map((x, i) => <CkRow key={i} x={x} tone={cls} />)}</section> : null);
  const warnOnly = must && !B.length;
  const btn = sched ? (warnOnly ? "schedAnyway" : "schedLive") : warnOnly ? "goAnyway" : "goNow";
  const can = !B.length && (!must || CK.ack);
  return (
    <Fragment key={CK.draw}>{head}
      <div className="modal-b s6-ckb">
        <div className={`s6-sum ${tone}`}><span className="s6-si"><Icon n={tone === "ok" ? "check" : "alert"} /></span><b>{sum}</b></div>
        {grp("b", "mustFix", B)}{grp("w", "warnings", W, wn)}
        <section className={`s6-grp ok ${CK.passOpen ? "open" : ""}`}><button className="s6-ph2" onClick={() => { CK.passOpen = !CK.passOpen; bump((n) => n + 1); }}><span className="s6-cx"><Icon n="check" /></span><b>{t("launch.ck.passedN", { n: P.length })}</b><span className="grow" /><Icon n="chevd" /></button>
          <div className="s6-pl2"><div>{P.map((p, i) => <div key={i} className="s6-pr"><Icon n="check" /><span>{t("launch.ck." + p.k, p.v)}</span></div>)}</div></div></section>
      </div>
      <div className="modal-f">
        {warnOnly ? <label className="row small s6-ack" onClick={() => { CK.ack = !CK.ack; ckDraw(); }}><span className={`s5-cb ${CK.ack ? "on" : ""}`}><Icon n="check" /></span>{t("launch.ck.ack")}</label> : <span className="small muted" style={{ marginRight: "auto" }}>{t("launch.ck.free")}</span>}
        <button className="btn ghost" onClick={() => openChecks(true)}><Icon n="refresh" />{t("launch.ck.recheck")}</button>
        <button className="btn primary" disabled={!can} onClick={() => { if (!CK.res || CK.res.B.length) return; closeOverlay(); startLive(d); }}><Icon n={sched ? "calendar" : "video"} />{t("launch.ck." + btn)}</button>
      </div>
    </Fragment>
  );
}

/* ================= 额度：购买时长包 / 联系顾问 ================= */
const PACKS = [{ m: 300, p: 29 }, { m: 1000, p: 89, rec: 1 }, { m: 3000, p: 239 }];
const BUY = { sel: 1, st: 0 };
const fmtN = (n: number) => n.toLocaleString("en-US");
export function openBuy() { BUY.st = 0; BUY.sel = 1; openModal(() => <Buy />, "sm s6-buym"); }
function back() { if (CK.res) { CK.res = runChecks(cur()!); CK.draw++; openModal(() => <Checks />, "s6-ckm"); } else closeOverlay(); }
function Buy() {
  useVersion();
  const { t } = useTx();
  const k = PACKS[BUY.sel]!;
  if (BUY.st === 2) return <div className="modal-b s6-ok"><span className="s6-okc"><Icon n="check" /></span><h2 style={{ fontSize: 20 }}>{t("launch.buy.added", { n: fmtN(k.m) })}</h2><p className="small muted">{t("launch.buy.nowHave", { n: fmtN(S.quotaMins) })}</p></div>;
  const pay = () => {
    BUY.st = 1; redrawOverlay();
    setTimeout(() => {
      topUp(k.m, { kind: "buy", price: k.p }); S.quotaTotal = (S.quotaTotal || 0) + k.m; save(); BUY.st = 2; render();
      setTimeout(() => {
        if (!ovCls().includes("s6-buym")) return;
        const f = quotaRetry; quotaRetry = null;
        if (f) { closeOverlay(); f(); } else if (cur()) openChecks(true); else closeOverlay();
      }, reduceM() ? 300 : 1300);
    }, reduceM() ? 100 : 1100);
  };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("launch.ck.addTime")}</h2><p className="small muted" style={{ marginTop: 4 }}>{t("launch.buy.sub")}</p></div><CloseX onClick={back} label={t("common.close")} /></div>
      <div className="modal-b">
        <div className="s6-packs">{PACKS.map((x, i) => <button key={i} className={`s6-pk ${BUY.sel === i ? "on" : ""}`} onClick={() => { BUY.sel = i; redrawOverlay(); }}>{x.rec ? <span className="s6-rec">{t("scripts.ia.recommended")}</span> : null}<b className="num">{fmtN(x.m)}</b><span>{t("launch.buy.min")}</span><i>{t("launch.buy.hours", { n: Math.round(x.m / 60) })}</i><em className="num">{`$${x.p}`}</em><small>{t("launch.buy.samplePrice")}</small></button>)}</div>
        <div className="s6-pay"><Icon n="shield" /><span className="grow">{`${t("launch.buy.card")} · `}<span data-no-i18n="1">Visa •••• 4242</span></span><span className="small muted">{t("launch.buy.demo")}</span></div>
        <p className="small muted" style={{ marginTop: 10 }}>{t("launch.buy.samplePrices")}</p>
      </div>
      <div className="modal-f"><button className="btn" onClick={back}>{t(cur() ? "launch.buy.backChecks" : "common.cancel")}</button>
        <button className="btn primary" disabled={BUY.st === 1} onClick={pay}>{BUY.st === 1 ? <><span className="s5-spin" />{t("launch.buy.processing")}</> : t("launch.buy.pay", { n: k.p })}</button></div>
    </>
  );
}
/** 顾问开户的客户：申请临时加时（不付款补满的入口去掉了） */
function TempBtn({ sm, then }: { sm?: boolean; then?: () => void }) {
  const { t } = useTx();
  const wait = !!S.tempReq;
  return <button className={`btn ${sm ? "sm " : ""}primary`} disabled={wait} onClick={() => { if (requestTemp(() => { toast(m("launch.ck.tempAdded", { n: TEMP_MINS })); then?.(); })) { toast(m("launch.ck.tempSent")); render(); } }}>{wait ? <><span className="s5-spin" />{t("launch.ck.tempWait")}</> : <><Icon n="clock" />{t("launch.ck.askTemp", { n: TEMP_MINS })}</>}</button>;
}
export { TempBtn };
export function openAdvisor() { advisor(); }
function advisor() { openModal(() => <Advisor />, "sm s6-advm"); }
function Advisor() {
  const { t } = useTx();
  return <><div className="modal-b s6-ok"><span className="s6-okc"><Icon n="chat" /></span><h2 style={{ fontSize: 19 }}>{t("launch.buy.advTitle")}</h2><p className="small muted">{t("launch.buy.advSub")}</p></div><div className="modal-f"><button className="btn primary" onClick={back}>{t("launch.buy.backChecks")}</button></div></>;
}

/* ================= 开播决策 ================= */
let quotaRetry: (() => void) | null = null;
export function startLive(d: Draft) {
  if (S.quotaMins <= 0) { quotaRetry = () => startLive(d); openModal(() => <NoQuota />, "sm s6-nqm"); return; }
  if (d.platform === "TikTok" && S.runtime === "web") { openDesktopHandoff("tiktok_live", () => startLive(d)); return; }
  d.confirmed = Object.assign({}, d.confirmed, { avatar: true, visuals: true, interact: true });
  if (isSched(d)) { schedule(d); return; }
  if (GO.now === d.id) { d.timing = "now"; d.timingSet = true; d.live = "none"; GO.now = ""; save(d); }
  if (d.platform === "TikTok") { S7.keyErr = false; openModal(() => <StreamM />, "sm s7-stm"); return; }
  runAct(`s7Begin:${d.id}`);
}
function NoQuota() {
  useVersion();
  const { t } = useTx();
  const trial = S.persona === "new_self" && !S.paid, admin = S.persona === "new_admin";
  const retry = () => { closeOverlay(); const f = quotaRetry; quotaRetry = null; if (f) f(); };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t(trial ? "launch.ck.trialUsed" : "launch.ck.noTime")}</h2></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b"><p className="small muted">{admin ? t("launch.ck.tempHint", { n: TEMP_MINS }) : t("launch.ck.saved")}</p></div>
      <div className="modal-f">
        {admin ? <><button className="btn" onClick={advisor}><Icon n="chat" />{t("launch.ck.contact")}</button><TempBtn then={() => { if (ovCls().includes("s6-nqm")) retry(); }} /></>
          : <><button className="btn" onClick={() => closeOverlay()}>{t("launch.buy.notNow")}</button><button className="btn primary" onClick={openBuy}><Icon n="plus" />{t("launch.ck.addTime")}</button></>}
      </div>
    </>
  );
}
function schedule(d: Draft) {
  const tt = d.time;
  if (!tt || new Date(tt) < new Date()) { closeOverlay(); go(`#/builder/${d.id}/platform`); toast(m("launch.go.future")); return; }
  d.time = tt; d.live = "scheduled"; d.schedSnap = { at: now(), title: d.roomTitle || d.name, n: d.products.length };
  save(d); closeOverlay();
  if (location.hash === `#/builder/${d.id}/review`) render(); else go(`#/builder/${d.id}/review`);
  toast(m("launch.go.scheduled", { time: inTz(tt, d) }));
}
function StreamM() {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  const goNow = () => { const s = streamOf(d); if (s.mode === "rtmp" && !s.key) { S7.keyErr = true; render(); return; } runAct(`s7Begin:${d.id}`); };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("launch.go.howStream")}</h2><p className="small muted" style={{ marginTop: 4 }} data-no-i18n="1">{d.name}</p></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b stack" style={{ gap: 14 }}><div className="s7-smb"><StreamFields d={d} /></div><EndsField d={d} /></div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={goNow}><Icon n="video" />{t("launch.go.start")}</button></div>
    </>
  );
}

/* 已预约改成现在开播 */
export function openNowInstead(d: Draft) { openModal(() => <NowInstead id={d.id} />, "sm"); }
function NowInstead({ id }: { id: string }) {
  const { t } = useTx();
  const d = S.drafts.find((x) => x.id === id); if (!d) return null;
  const ok = () => { closeOverlay(); setTimeout(() => openChecks(false, d.id), 200); };
  return (
    <>
      <div className="modal-h"><h2>{t("launch.go.nowTitle")}</h2></div>
      <div className="modal-b"><p className="muted">{t("launch.go.nowSub", { time: d.time ? fmtTime(d.time) : "" })}</p></div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("launch.go.keep")}</button><button className="btn primary" onClick={ok}>{t("launch.go.cancelAndGo")}</button></div>
    </>
  );
}
/** 取消定时：和列表一样先确认，取消后回到「准备好就开播」 */
export function cancelSchedule(d: Draft) { runAct(`unsched:${d.id}`); }

/** 顶栏「开播」 */
export function openGoLive(d: Draft) { void d; openChecks(); }
export { route };
export function useNoop() { useEffect(() => {}, []); }
