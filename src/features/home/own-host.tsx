"use client";

/* 会议议题 5：用你的直播视频做主播。
   它不是一类主播，是做主播的一种方式：画面和动作用你视频里的，AI 接着讲新话术。
   只在有素材（能拉到店铺往期回放）或刚感觉到差距（首场用公共主播播完、商品有片段却没用上）的地方露；
   每处单独记，关了不再出；开始上传或已经有自己的主播，推广位都不出（商品步那条是提醒，有片段没用上才出） */
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { registerAction, runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { isClone } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { hostOf, now, ownHosts, render, S, save } from "../../lib/store";
import type { Draft, Platform } from "../../lib/types";
import { Room } from "../create/room";
import { clipProds } from "../builder/data";

export type OwnSpot = "host" | "result" | "home" | "prod";
type Tips = Partial<Record<OwnSpot, boolean>>;
const tips = (): Tips => (S as unknown as { ownTip?: Tips }).ownTip || {};
export const ownSeen = (k: OwnSpot) => !!tips()[k];
export function hideOwn(k: OwnSpot) {
  (S as unknown as { ownTip: Tips }).ownTip = { ...tips(), [k]: true };
  save(); render(); toast(m("home.own.hidden"));
}
/** 推广位：还没有自己的主播、也没开始上传，且这处没关过 */
export const pitchOn = (k: OwnSpot) => !ownHosts().length && !ownSeen(k);

/** 能拉到往期回放的店铺：授权了店铺就当能拉到（真能不能拉，周二技术确认） */
export const replayPf = (): Platform | null => (S.conn.TikTok ? "TikTok" : S.conn.Shopee ? "Shopee" : null);
export const pfName = (pf: Platform) => (pf === "TikTok" ? "TikTok Shop" : pf);
/** 店铺里的往期直播：cut 是从整场回放里截出来能用的单人正脸片段（秒） */
export type Replay = { id: string; title: string; ago: number; mins: number; sales: number; cut: number; k: number };
export const REPLAYS: Replay[] = [
  { id: "rp1", title: "Holiday gift picks", ago: 6, mins: 118, sales: 6380, cut: 412, k: 0 },
  { id: "rp2", title: "Weekend kitchen restock", ago: 9, mins: 92, sales: 4120, cut: 338, k: 1 },
  { id: "rp3", title: "New linen drop", ago: 14, mins: 75, sales: 3540, cut: 296, k: 3 },
  { id: "rp4", title: "Morning coffee setup", ago: 20, mins: 64, sales: 2210, cut: 251, k: 4 },
  { id: "rp5", title: "Ceramics Q&A", ago: 27, mins: 58, sales: 1680, cut: 188, k: 5 },
  { id: "rp6", title: "Flash sale Friday", ago: 33, mins: 47, sales: 1240, cut: 164, k: 1 },
];
export const topReplays = () => REPLAYS.slice().sort((a, b) => b.sales - a.sales);
export const replayDate = (r: Replay) => new Date(now() - r.ago * 864e5).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" });
export const money0 = (n: number) => "$" + Math.round(n).toLocaleString(uiLocale());

/** 一句话说清结果 + 看个例子 */
export function OwnLine() {
  const { t } = useTx();
  return <span className="oh-line">{t("home.own.line")}<button type="button" className="oh-exl" onClick={() => runAct("ownExample")}><Icon n="play" />{t("home.own.ex")}</button></span>;
}

/** 小样：同一帧画面，气泡在「你的视频」和「AI 接着讲」之间来回换 */
function Mini() {
  const { t } = useTx();
  return (
    <span className="oh-mini" aria-hidden="true">
      <span className="oh-mf"><Room id="kitchen" fmt="p" host="sofia" /></span>
      <span className="oh-bub a"><Icon n="video" />{t("home.own.exL")}</span>
      <span className="oh-bub b"><Icon n="sparkle" />{t("home.own.exR")}</span>
    </span>
  );
}

/** 主播步、首场复盘用的卡 */
export function OwnCard({ spot, head }: { spot: OwnSpot; head?: ReactNode }) {
  const { t } = useTx();
  const pf = replayPf();
  return (
    <section className={`oh-card oh-${spot}`}>
      <Mini />
      <div className="grow oh-m">
        {head ? <span className="eyebrow">{head}</span> : null}
        <b>{t("home.own.title")}</b>
        <OwnLine />
        <div className="oh-act">
          <button className="btn sm primary" onClick={() => runAct("trainAvatar")}><Icon n={pf ? "video" : "upload"} />{t(pf ? "home.own.pickRp" : "home.own.up")}</button>
        </div>
      </div>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={() => hideOwn(spot)}><Icon n="close" /></button>
    </section>
  );
}

/** 首页：能拉到店铺往期回放时才出，直接摆出卖得最好的几场，点哪场就用哪场 */
export function ReplayBanner() {
  const { t } = useTx();
  const pf = replayPf();
  if (!pf || !pitchOn("home")) return null;
  const l = topReplays().slice(0, 3);
  return (
    <section className="oh-home">
      <div className="oh-hm">
        <span className="eyebrow oh-pf"><PlatMark name={pf} size={14} />{t("home.own.found", { n: REPLAYS.length, pf: pfName(pf) })}</span>
        <b>{t("home.own.homeT")}</b>
        <OwnLine />
      </div>
      <div className="oh-rps">
        {l.map((r, i) => (
          <button key={r.id} className="oh-rp" style={{ "--i": i } as CSSProperties} onClick={() => runAct("trainReplay:" + r.id)}>
            <span className="oh-rpi"><img src="assets/host-clone.svg" alt="" className={`k${r.k}`} /><em className="num">{t("home.own.mins", { n: r.mins })}</em>{i === 0 ? <i className="oh-best"><Icon n="sparkle" />{t("home.own.best")}</i> : null}</span>
            <b className="ellipsis" data-no-i18n="1">{r.title}</b>
            <span className="small muted"><span>{replayDate(r)}</span><b className="num">{money0(r.sales)}</b></span>
          </button>
        ))}
      </div>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={() => hideOwn("home")}><Icon n="close" /></button>
    </section>
  );
}

/** 第一场播完才算首场复盘 */
export const firstResult = () => S.drafts.reduce((a, d) => a + (d.sessions || []).length, 0) === 1;

/** 商品步：用的是公共主播，这场却有几件商品已经有你主播的讲解片段 */
export function OwnClipHint({ d }: { d: Draft }) {
  const { t, label } = useTx();
  if (ownSeen("prod") || isClone(hostOf(d.host))) return null;
  const best = ownHosts().filter((h) => h.img && h.status === "Ready")
    .map((h) => { const cp = clipProds(h.id); return { h, n: d.products.filter((p) => cp.has(p)).length }; })
    .sort((a, b) => b.n - a.n)[0];
  if (!best || !best.n) return null;
  const name = label(best.h.name);
  return (
    <div className="notice oh-pn">
      <span className="oh-pni"><img src={best.h.img!} alt="" /><Icon n="film" /></span>
      <div className="grow"><b>{t("home.own.prodT", { n: best.n, name })}</b><span className="small muted">{t("home.own.prodD", { name })}</span></div>
      <button className="btn sm" onClick={() => runAct("setHost:" + best.h.id)}>{t("home.own.swap", { name })}</button>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={() => hideOwn("prod")}><Icon n="close" /></button>
    </div>
  );
}

/* 看个例子：同一段画面，左边是你原来说的，右边 AI 接着讲新话术（真实案例视频到了再换） */
const LINES = ["It’s $32 today, and you get a travel size free.", "Tell me your skin type and I’ll say if it suits you.", "Only 20 left at this price, so grab yours now."];
function Example() {
  const { t } = useTx();
  const [i, setI] = useState(0);
  useEffect(() => { const x = setInterval(() => setI((n) => (n + 1) % LINES.length), 2600); return () => clearInterval(x); }, []);
  const pf = replayPf();
  return (
    <>
      <div className="modal-h">
        <div className="row" style={{ gap: 8 }}><h2 style={{ fontSize: 19 }}>{t("home.own.ex")}</h2><span className="tag">{t("home.own.exTag")}</span></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b">
        <div className="oh-ex2">
          <figure className="oh-fr"><figcaption><Icon n="video" />{t("home.own.exL")}</figcaption>
            <span className="oh-ph"><Room id="kitchen" fmt="p" host="sofia" /><span className="oh-cap" data-no-i18n="1">This cream sinks in fast, with no greasy feel at all.</span></span></figure>
          <span className="oh-arr" aria-hidden="true"><Icon n="chev" /></span>
          <figure className="oh-fr ai"><figcaption><Icon n="sparkle" />{t("home.own.exR")}</figcaption>
            <span className="oh-ph"><Room id="kitchen" fmt="p" host="sofia" /><span key={i} className="oh-cap" data-no-i18n="1">{LINES[i]}</span></span></figure>
        </div>
        <ul className="oh-exk">
          {([["image", "ex1"], ["user", "ex2"], ["sparkle", "ex3"]] as const).map(([ic, k], j) => <li key={k} style={{ "--i": j } as CSSProperties}><Icon n={ic} />{t("home.own." + k)}</li>)}
        </ul>
      </div>
      <div className="modal-f"><span className="grow" />
        <button className="btn primary" onClick={() => { closeOverlay(); runAct("trainAvatar"); }}><Icon n={pf ? "video" : "upload"} />{t(pf ? "home.own.pickRp" : "home.own.up")}</button>
      </div>
    </>
  );
}
registerAction("ownExample", () => openModal(() => <Example />, "sm oh-exm"));
