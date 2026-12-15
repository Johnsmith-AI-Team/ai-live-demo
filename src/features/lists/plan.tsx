"use client";

/* 计划时间（会议议题 4）：计划时间和自动开播拆开。
   定时间是为了排计划、到点有人或系统去开、开播前留出检查的时间；自动开播只是「到点去开」的一种做法。
   Shopee 定了时间到点自动开；TikTok 只记计划时间，不会自己开，所以要有人兜底：
   提前 15 分钟、到点各提醒一次（带上检查结果），过了 30 分钟还没开算错过，进「需处理」。 */
import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { runAct } from "../../lib/actions";
import { useTx } from "../../lib/i18n";
import { go } from "../../lib/router";
import { registerRoot } from "../../lib/slots";
import { draftOf, now, render, S, save, ttExpired } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { deskInstalled, openDesktopHandoff, relogin } from "../shell/overlays";
import { LATE, planAt, planned } from "./shared";
import { every } from "../../lib/mount";

const SOON = 15 * 60e3;

/* ---------- TikTok 到点要用的三样：桌面端、TikTok 登录、推流 ---------- */
export type TtCk = { k: "desk" | "sign" | "stream"; ok: boolean; fix?: () => void };
export function ttCk(d: Draft, then?: () => void): TtCk[] {
  const st = (d.stream || {}) as { mode?: string; key?: string };
  return [
    { k: "desk", ok: S.runtime === "electron" || deskInstalled(), fix: () => openDesktopHandoff("tiktok_live", then) },
    { k: "sign", ok: !ttExpired(), fix: () => relogin(then) },
    { k: "stream", ok: !(st.mode === "rtmp" && !st.key), fix: () => go(`#/builder/${d.id}/platform`) },
  ];
}
/** 设时间时就查一次：有问题列出来、能直接去修，都好就一句话 */
export function PlanCk({ d }: { d: Draft }) {
  const { t } = useTx();
  const ck = ttCk(d, () => render()), bad = ck.filter((x) => !x.ok);
  return (
    <div className="pl-ck">
      {bad.length ? bad.map((x, i) => (
        <div key={x.k} className="pl-ckr w" style={{ ["--i" as string]: i }}><Icon n={x.k === "desk" ? "laptop" : x.k === "sign" ? "lock" : "video"} />
          <span className="grow"><b>{t("lists.pl.bad_" + x.k)}</b><i>{t("lists.pl.badSub_" + x.k)}</i></span>
          <button className="btn xs" onClick={x.fix}>{t("lists.pl.fix_" + x.k)}</button></div>
      )) : <div className="pl-ckr ok"><Icon n="check" /><span className="grow"><b>{t("lists.pl.allOk")}</b></span></div>}
    </div>
  );
}
/** 选了时间后说清到点会怎样：自动开播 / 提醒你手动开 */
export function Outcome({ manual }: { manual: boolean }) {
  const { t } = useTx();
  return (
    <div className={`pl-out ${manual ? "man" : "auto"}`} key={manual ? "m" : "a"}>
      <span className="pl-oi"><Icon n={manual ? "bell" : "play"} /></span>
      <span className="grow"><b>{t(manual ? "lists.pl.manual" : "lists.pl.auto")}</b><i>{t(manual ? "lists.pl.manualSub" : "lists.pl.autoSub")}</i></span>
    </div>
  );
}

/* ---------- 提醒：提前 15 分钟、到点、错过各一次；写进通知，另外右上角弹一张卡 ---------- */
type Rmd = { at: number; soon?: boolean; due?: boolean; miss?: boolean };
type Card = { id: string; did: string; k: "soon" | "due" | "miss"; out?: boolean } | null;
let card: Card = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
let hide: ReturnType<typeof setTimeout> | undefined;
const TXT = {
  soon: { en: "Going live in 15 min", zh: "15 分钟后开播", dEn: "TikTok Shop won’t start on its own. Press Go live in the desktop app.", dZh: "TikTok 不会自己开播，到点在桌面端点开播。" },
  due: { en: "Time to go live", zh: "到开播时间了", dEn: "Press Go live in the desktop app.", dZh: "在桌面端点开播。" },
  miss: { en: "Planned time passed", zh: "过了计划时间还没开播", dEn: "Go live now, or pick a new time.", dZh: "现在开播，或者改个时间。" },
};
function fire(d: Draft, k: "soon" | "due" | "miss") {
  const x = TXT[k];
  S.notifications = S.notifications || [];
  S.notifications.unshift({ id: "n_" + Math.random().toString(36).slice(2, 7), type: `plan_${k}` as const, read: false, time: "Just now", titleEn: `${x.en} · ${d.name}`, titleZh: `${x.zh} · ${d.name}`, descEn: x.dEn, descZh: x.dZh, target: `#/builder/${d.id}/launch` });
  card = { id: Math.random().toString(36), did: d.id, k }; emit();
  clearTimeout(hide);
  const id = card.id;
  hide = setTimeout(() => close(id), 12000);
}
function close(id?: string) {
  if (!card || (id && card.id !== id)) return;
  const cid = card.id; card = { ...card, out: true }; emit();
  setTimeout(() => { if (card && card.id === cid) { card = null; emit(); } }, 260);
}
/** 每 15 秒看一遍：到了哪个时间点就提醒一次（改了计划时间重新算） */
function tick() {
  let dirty = false, miss = false;
  S.drafts.filter(planned).forEach((d) => {
    const at = planAt(d), t = now();
    let r = d.rmd as Rmd | undefined;
    if (!r || r.at !== at) { r = { at }; d.rmd = r; dirty = true; }
    // 刚设的时间已经在窗口里的，不补发前面的提醒
    if (t >= at + LATE) { if (!r.miss) { r.miss = r.due = r.soon = true; dirty = miss = true; fire(d, "miss"); } return; }
    if (t >= at) { if (!r.due) { r.due = r.soon = true; dirty = true; fire(d, "due"); } return; }
    if (t >= at - SOON && !r.soon) { r.soon = true; dirty = true; fire(d, "soon"); }
  });
  if (dirty) save();
  if (miss) render();
}

function PlanCard() {
  const c = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => card, () => null);
  const { t } = useTx();
  useEffect(() => { every("plan", 15000, tick); const a = setTimeout(tick, 1200); return () => clearTimeout(a); }, []);
  if (!c) return null;
  const d = draftOf(c.did); if (!d) return null;
  const bad = ttCk(d).filter((x) => !x.ok);
  const goLive = () => { close(); (S.notifications || []).forEach((n) => { if (n.target === `#/builder/${d.id}/launch`) n.read = true; }); save(); go(`#/builder/${d.id}/launch`); setTimeout(() => runAct("s6Check"), 350); };
  return (
    <div className={`s7-nt pl-nt ${c.k === "miss" ? "bad" : "ok"} ${c.out ? "out" : ""}`}>
      <span className="s7-nti"><Icon n={c.k === "miss" ? "clock" : "bell"} /></span>
      <div className="grow"><b>{t("lists.pl.card_" + c.k)}</b><span data-no-i18n="1">{d.name}</span>
        {c.k !== "miss" ? <em className={bad.length ? "w" : "ok"}><Icon n={bad.length ? "alert" : "check"} />{bad.length ? t("lists.pl.bad_" + bad[0]!.k) : t("lists.pl.allOk")}</em> : null}</div>
      {c.k === "miss" ? <button className="btn sm" onClick={() => { close(); go(`#/builder/${d.id}/platform`); }}>{t("lists.pl.newTime")}</button> : null}
      <button className="btn sm primary" onClick={goLive}>{t("lists.pl.goNow")}</button>
      <button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => close()}><Icon n="close" /></button>
    </div>
  );
}
registerRoot(21, PlanCard);
