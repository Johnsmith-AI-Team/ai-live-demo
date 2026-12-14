"use client";

/* 会议议题 5：用你的直播视频做主播。
   它不是一类主播，是做主播的一种方式：画面和动作用你视频里的，AI 接着讲新话术。
   按 12-13 会议纪要：它是卖点，但不当新商家的第一件事，不放首页（快速开始里留一格）；
   在选主播、商品、画面、首场复盘这几步顺手提一句，说清要什么（一段 3 分钟以上的正脸直播视频），按钮就是上传视频。
   每处单独记，关了不再出；开始上传或已经有自己的主播，推广位都不出（商品步有片段没用上那条是提醒，另算） */
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { isClone } from "../../lib/model";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { hostOf, now, ownHosts, render, S, save } from "../../lib/store";
import type { Draft, Platform } from "../../lib/types";
import { Room } from "../create/room";
import { clipProds } from "../builder/data";

export type OwnSpot = "host" | "result" | "prod" | "prodUp" | "vis" | "lib";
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
/** fixed：主播库「我的主播」是正经入口，不给关 */
export function OwnCard({ spot, head, fixed }: { spot: OwnSpot; head?: ReactNode; fixed?: boolean }) {
  const { t } = useTx();
  return (
    <section className={`oh-card oh-${spot}`}>
      <Mini />
      <div className="grow oh-m">
        {head ? <span className="eyebrow">{head}</span> : null}
        <b>{t("home.own.title")}</b>
        <OwnLine />
        <div className="oh-act">
          <button className="btn sm primary" onClick={() => runAct("trainAvatar")}><Icon n="upload" />{t("home.own.up")}</button>
          <span className="oh-need"><Icon n="video" />{t("home.own.need")}</span>
        </div>
      </div>
      {fixed ? null : <button className="he-x" aria-label={t("home.dismiss")} onClick={() => hideOwn(spot)}><Icon n="close" /></button>}
    </section>
  );
}

/** 第一场播完才算首场复盘 */
export const firstResult = () => S.drafts.reduce((a, d) => a + (d.sessions || []).length, 0) === 1;

/** 商品步：还没有自己的主播——讲到商品时可以播你自己的讲解，要先上传视频（选了商品才提） */
function ProdPitch() {
  const { t } = useTx();
  return (
    <div className="notice oh-pn oh-up">
      <span className="oh-pni"><Icon n="film" /></span>
      <div className="grow"><b>{t("home.own.prodUpT")}</b><span className="small muted">{t("home.own.prodUpD")}</span></div>
      <button className="btn sm" onClick={() => runAct("trainAvatar")}><Icon n="upload" />{t("home.own.up")}</button>
      <button className="he-x" aria-label={t("home.dismiss")} onClick={() => hideOwn("prodUp")}><Icon n="close" /></button>
    </div>
  );
}

/** 画面步：背景和动作想用自己直播间的，要先上传视频 */
export function OwnVisHint({ d }: { d: Draft }) {
  const { t } = useTx();
  if (d.sample || !pitchOn("vis")) return null;
  return (
    <div className="oh-vis">
      <button type="button" className="oh-vb" onClick={() => runAct("trainAvatar")}>
        <span className="oh-vi"><Icon n="upload" /></span>
        <span className="grow"><b>{t("home.own.visT")}</b><i>{t("home.own.visD")}</i></span>
      </button>
      <button type="button" className="he-x" aria-label={t("home.dismiss")} onClick={() => hideOwn("vis")}><Icon n="close" /></button>
    </div>
  );
}

/** 商品步：用的是公共主播，这场却有几件商品已经有你主播的讲解片段 */
export function OwnClipHint({ d }: { d: Draft }) {
  const { t, label } = useTx();
  if (d.products.length && pitchOn("prodUp")) return <ProdPitch />;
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
      <div className="modal-f">
        <span className="oh-need">{t("home.own.need")}</span><span className="grow" />
        <button className="btn primary" onClick={() => { closeOverlay(); runAct("trainAvatar"); }}><Icon n="upload" />{t("home.own.up")}</button>
      </div>
    </>
  );
}
registerAction("ownExample", () => openModal(() => <Example />, "sm oh-exm"));
