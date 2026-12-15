"use client";

/* 复刻创建流程方向 2：复刻直播（d.mode === "fk"）在配置页里的不同
   - 主播：锁定，由视频决定；只能换声音。
   - 商品：主按钮「从这位主播的视频里加」，次按钮「加其他商品」（用这位主播当 AI 主播）。
   - 画面：和视频冲突的设置锁住并写明原因，每件商品能进它自己的画面设置。 */
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { fkOf, fkProds, prodOf } from "../../lib/model";
import { hostOf } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { ClipThumb } from "../builder/art";
import { ProdImg } from "../library/common";
import { videosHref } from "../library/videos";
import { fkLock, LockTag } from "./index";

export const isFkLive = (d: Draft) => d.mode === "fk";
const bare = (n: string) => n.replace(/\.(mp4|mov)$/i, "");

export function ModePill() {
  const { t } = useTx();
  return <span className="pill fkc-pill"><Icon n="film" />{t("fkc.pill")}</span>;
}

/** 主播步：主播锁定 */
export function AvLocked({ d, onNewAi }: { d: Draft; onNewAi: () => void }) {
  const { t, label } = useTx();
  const name = label(hostOf(d.host)?.name || "");
  const l = fkProds(d);
  return (
    <div className="fkc-avl">
      <div className="fkc-avlh"><span className="fkc-avli"><Icon n="lock" /></span>
        <div className="grow"><b>{t("fkc.av.lockT", { name })}</b><p>{t("fkc.av.lockD", { name })}</p></div>
      </div>
      <div className="fkc-avlv">
        <div className="small muted between"><span>{t("fkc.av.vids")}</span><a className="link small" href={videosHref({ avatar: d.host })}>{t("fk.prod.inLib")}</a></div>
        <div className="fkc-avlg">{l.map((p) => { const c = fkOf(d, p)!; return (
          <div key={p} className="fkc-avlc"><ClipThumb d={d} c={c} pid={p} /><span className="grow"><b data-no-i18n="1">{prodOf(p)?.name}</b><i data-no-i18n="1">{`${bare(c.name)} · ${c.dur}`}</i></span><LockTag k={fkLock(d, p)} short /></div>
        ); })}</div>
      </div>
      <button className="btn sm ghost fkc-newai" onClick={onNewAi}><Icon n="plus" />{t("fkc.av.newAi")}</button>
    </div>
  );
}

/** 商品步：顶上一行说明 */
export function ProdModeBar({ d }: { d: Draft }) {
  const { t, label } = useTx();
  const name = label(hostOf(d.host)?.name || "");
  return <div className="fkc-pb"><Icon n="film" /><div className="grow"><b>{t("fkc.pr.banner", { name })}</b><span>{t("fkc.pr.bannerD", { name })}</span></div></div>;
}
export function ProdModeBtns({ d, add }: { d: Draft; add: (fkOnly: boolean) => void }) {
  const { t, label } = useTx();
  const name = label(hostOf(d.host)?.name || "");
  return <><button className="btn" onClick={() => add(false)}><Icon n="plus" />{t("fkc.pr.addAi")}</button><button className="btn primary" onClick={() => add(true)}><Icon n="film" />{t("fkc.pr.addFk", { name })}</button></>;
}

/** 画面步：锁住的设置和原因 */
export function RoomLocks({ d }: { d: Draft }) {
  const { t, label } = useTx();
  const l = fkProds(d), locked = l.filter((p) => fkLock(d, p) === "locked").length;
  const sceneN = d.products.length - locked;
  const row = (ic: string, k: string, v: string, lock: boolean) => (
    <div className={`fkc-lr ${lock ? "lk" : ""}`}><Icon n={lock ? "lock" : ic} /><span>{t("fkc.room." + k)}</span><b>{v}</b></div>
  );
  return (
    <div className="fkc-locks">
      {row("user", "host", t("fkc.room.hostV", { name: label(hostOf(d.host)?.name || "") }), true)}
      {row("image", "bg", locked ? t("fkc.room.bgV", { n: locked }) : t("fkc.room.bgNone"), locked > 0)}
      {row("layers", "scene", t("fkc.room.sceneV", { n: sceneN }), false)}
      {row("sticker", "ovl", t("fkc.room.ovlV"), false)}
    </div>
  );
}
export { ProdImg };
