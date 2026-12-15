/* 中控与复盘共用的小部件：商品图、手机画面（原型 pages.js phoneHTML）、金额与百分比格式 */
import type { CSSProperties } from "react";
import { Icon } from "../../components/icon";
import { uiLocale, useTx } from "../../lib/i18n";
import { clipOfP, openSt, PROD_BG, secState, type Product } from "../../lib/model";
import { Stage, vis } from "../builder/art";
import type { BD } from "../builder/data";
import { aiClip, linesOf, totalOf } from "../shots/core";
import { hostOf } from "../../lib/store";
import type { Draft } from "../../lib/types";

export const pct = (n: number) => (n * 100).toFixed(1).replace(/\.0$/, "") + "%";
export const money0 = (n: number) => "$" + Math.round(n).toLocaleString(uiLocale());
export const num = (n: number) => n.toLocaleString(uiLocale());

export function ProdImg({ p, cls = "prod-img" }: { p: Product | undefined; cls?: string }) {
  if (!p) return null;
  return (
    <span className={`${cls} ${p.img ? "ph" : ""}`} style={{ background: PROD_BG[p.theme] || "rgb(240 240 237)" }}>
      {p.img ? <img className="pimg" src={p.img} alt="" /> : <Icon n={p.icon} />}
    </span>
  );
}

/** 手机竖屏画面：和画室里配的是同一个直播间（背景、主播、贴片、横幅、商品卡样式都一样），外面再加平台自己的角标、评论和字幕。
    comment 为直播中最新一条弹幕；watching 为观看人数（不传就用示例文案） */
export function Phone({ d, pid: pidIn, live, id, comment, caption: capIn, watching }: { d: Draft; pid?: string; live?: boolean; id?: string; comment?: { u: string; q: string } | null; caption?: string; watching?: string }) {
  const { t } = useTx();
  const h = hostOf(d.host), pid = pidIn || d.products[0];
  const s = pid ? d.scripts[pid] : undefined;
  const caption = capIn ?? (s ? s.open : t("control.phone.choose"));
  const v = vis(d as BD), layers = (pid && v.product[pid]?.rounds[0]?.layers) || v.general.layers;
  // 这件商品有讲解画面（AI 拿着讲、真人片段）就放那一段，讲到哪句就是哪句的动作
  const hc = pid ? aiClip(d, pid) : undefined, c = hc?.st === "ready" ? hc : pid ? clipOfP(d, pid) : undefined;
  const ls = pid ? linesOf(d, pid) : [], li = Math.max(0, ls.indexOf(caption));
  // 主播还在训练：先用剪影占位，片段也等练好再放，进度放在小标签里
  const tr = !!h && !h.img, clip = !tr && c && c.st === "ready" ? { c, t: totalOf(ls.slice(0, li)) + 0.1 } : null;
  const card = layers.find((l) => l.kind === "card" && !l.hidden), low = card && card.y > 50 ? card : undefined;
  // 商品卡在下半屏：旁边放得下字幕就放旁边（左右都行），放不下就放到卡片上面
  const gapL = low ? low.x : 0, gapR = low ? 100 - low.x - low.w : 0, side = !!low && Math.max(gapL, gapR) >= 45;
  const say: Record<string, string> = { "--cb": low && !side ? `${100 - low.y}%` : "4%", ...(side ? (gapL > gapR ? { "--cr": `${100 - low.x + 3}%` } : { "--cl": `${low.x + low.w + 3}%` }) : {}) };
  return (
    <div className={`phone lr-ph${side ? " say-by" : ""}`} id={id} data-room="hero" style={say as CSSProperties}>
      <Stage d={d as BD} layers={layers} o={{ pid, clip, plain: true, host: tr ? "you" : d.host }} />
      {tr ? <span className="ph-trp" data-train=""><i />{t("control.phone.training", { n: (h as { progress?: number }).progress ?? 0 })}</span> : h ? null : <span className="ph-trp no">{t("control.phone.noAvatar")}</span>}
      <div className="frame-top"><span className={`live-badge ${live ? "" : "prev"}`}>{t(live ? "control.phone.live" : "control.phone.preview")}</span><span className="viewer">{live ? watching ?? t("control.phone.watching") : d.platform || t("control.phone.noPlatform")}</span></div>
      <div className="lr-say">
        <div className="comments" data-comments="">{comment ? <div key={comment.u + comment.q}><b>{comment.u}</b>{` ${comment.q}`}</div> : null}</div>
        <div className="caption" data-caption="">{caption}</div>
      </div>
    </div>
  );
}

/** 原型直接写 style 属性（如 flex:none、flex:28）；React 的 style 对象会展开成 0 0 auto / 28 1 0%，这里原样写回 */
export const rawStyle = (css: string) => ({ ref: (el: HTMLElement | null) => { if (el && el.getAttribute("style") !== css) el.setAttribute("style", css); } });

/** 进编辑页时落到的第一节（builder2 的 b2first，清单顺序 主播 → 画面 → 商品 → 互动 → 定时） */
const ORDER = ["avatar", "visuals", "products", "scripts", "interact", "platform"] as const;
export const b2first = (d: Draft) => ORDER.find((x) => openSt(secState(d, x).st)) || "review";
