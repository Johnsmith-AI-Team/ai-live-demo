/* 中控与复盘共用的小部件：商品图、手机画面（原型 pages.js phoneHTML）、金额与百分比格式 */
import { Icon } from "../../components/icon";
import { SCENES } from "../../lib/data";
import { uiLocale, useTx } from "../../lib/i18n";
import { money, openSt, PROD_BG, prodOf, secState, type Product } from "../../lib/model";
import { hostOf, sceneOf } from "../../lib/store";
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

/** 手机竖屏画面；comment 为直播中最新一条弹幕；watching 为右上角的观看人数（不传就用示例文案） */
export function Phone({ d, pid: pidIn, live, id, comment, caption: capIn, watching }: { d: Draft; pid?: string; live?: boolean; id?: string; comment?: { u: string; q: string } | null; caption?: string; watching?: string }) {
  const { t } = useTx();
  const h = hostOf(d.host), sc = sceneOf(d.scene) || SCENES[4]!;
  const pid = pidIn || d.products[0];
  const p = pid ? prodOf(pid) : undefined;
  const s = pid ? d.scripts[pid] : undefined;
  const caption = capIn ?? (s ? s.open : t("control.phone.choose"));
  return (
    <div className="phone" id={id}>
      <div className="scene" style={{ background: sc.tint }} />
      {h && h.img ? <img className="host" src={h.img} alt={h.name} /> : h && h.kind === "Custom" ? (
        // 复刻主播还在训练：先用剪影占位，进度放在底部小标签里，画面别整块变灰
        <><img className="host ph-clone" src="assets/host-clone-p.svg" alt="" /><span className="ph-trp" data-train=""><i />{t("control.phone.training", { n: (h as { progress?: number }).progress ?? 0 })}</span></>
      ) : (
        <div className="training"><div style={{ textAlign: "center", color: "rgb(255 255 255)" }}><div className="pill" style={{ background: "rgba(255,255,255,.9)" }}>{h ? t("control.phone.training", { n: (h as { progress?: number }).progress ?? 0 }) : t("control.phone.noAvatar")}</div></div></div>
      )}
      <div className="tint" {...rawStyle(`background:${sc.tint};opacity:.35`)} />
      <div className="frame-top"><span className={`live-badge ${live ? "" : "prev"}`}>{t(live ? "control.phone.live" : "control.phone.preview")}</span><span className="viewer">{live ? watching ?? t("control.phone.watching") : d.platform || t("control.phone.noPlatform")}</span></div>
      {d.banner ? <div className="banner">{d.banner}</div> : null}
      <div className="comments" data-comments="">{comment ? <div><b>{comment.u}</b>{` ${comment.q}`}</div> : null}</div>
      <div className="caption" data-caption="">{caption}</div>
      {p ? (
        <div className="pcard">
          <ProdImg p={p} cls="pimg" />
          <div className="grow"><b className="ellipsis">{p.name}</b><div className="row"><span className="price">{money(p.price)}</span>{d.sample ? <span className="tag" style={{ height: 18, fontSize: 10 }}>{t("control.phone.sample")}</span> : <span className="link-no">{t("control.phone.link", { n: d.products.indexOf(pid!) + 1 })}</span>}</div></div>
        </div>
      ) : null}
    </div>
  );
}

/** 原型直接写 style 属性（如 flex:none、flex:28）；React 的 style 对象会展开成 0 0 auto / 28 1 0%，这里原样写回 */
export const rawStyle = (css: string) => ({ ref: (el: HTMLElement | null) => { if (el && el.getAttribute("style") !== css) el.setAttribute("style", css); } });

/** 进编辑页时落到的第一节（builder2 的 b2first，清单顺序 主播 → 画面 → 商品 → 互动 → 定时） */
const ORDER = ["avatar", "visuals", "products", "scripts", "interact", "platform"] as const;
export const b2first = (d: Draft) => ORDER.find((x) => openSt(secState(d, x).st)) || "review";
