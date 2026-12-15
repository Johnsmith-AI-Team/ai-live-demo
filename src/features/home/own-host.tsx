"use client";

/* 会议议题 5：用你的直播视频做主播。
   它不是一类主播，是做主播的一种方式：画面和动作用你视频里的，AI 接着讲新话术。
   按 12-13 会议纪要：它是卖点，但不当新商家的第一件事，不放首页（快速开始里留一格）；
   12-14 和李总对过：新客先用通用主播开起来，选主播、画面这两步不再推；商品要拿着、穿着讲时，在商品步「讲解画面」里引导（features/shots）。
   这里只剩首场复盘和主播库两处，说清要什么（一段 3 分钟以上的正脸直播视频），按钮就是上传视频。
   关了不再出；开始上传或已经有自己的主播就不出 */
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { m, uiLocale, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { now, ownHosts, render, S, save } from "../../lib/store";
import type { Platform } from "../../lib/types";
import { Room } from "../create/room";

export type OwnSpot = "result" | "lib";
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
      <span className="oh-mf"><Room id="kitchen" fmt="p" host="jamie" /></span>
      <span className="oh-bub a"><Icon n="video" />{t("home.own.exL")}</span>
      <span className="oh-bub b"><Icon n="sparkle" />{t("home.own.exR")}</span>
    </span>
  );
}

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
            <span className="oh-ph"><Room id="kitchen" fmt="p" host="jamie" /><span className="oh-cap" data-no-i18n="1">This cream sinks in fast, with no greasy feel at all.</span></span></figure>
          <span className="oh-arr" aria-hidden="true"><Icon n="chev" /></span>
          <figure className="oh-fr ai"><figcaption><Icon n="sparkle" />{t("home.own.exR")}</figcaption>
            <span className="oh-ph"><Room id="kitchen" fmt="p" host="jamie" /><span key={i} className="oh-cap" data-no-i18n="1">{LINES[i]}</span></span></figure>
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
