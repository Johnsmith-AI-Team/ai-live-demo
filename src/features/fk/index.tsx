"use client";

/* 复刻视频进创建流程（方向 1：复刻是某些商品的加购项，Jason 2026-12-15）
   - 主播：能筛出「有复刻视频的主播」；换主播时，用了复刻视频的商品会变回 AI 主播，先问一句。
   - 商品：自己的主播下有复刻视频的商品，默认用最新那段，能换另一段或改回 AI 主播；加商品时能只看有复刻视频的。
   - 话术：用复刻视频的商品默认是视频里的原话术；显示话术时长和视频时长；声音默认用视频里主播自己的声音。
   - 画面（挪到话术后面）：一条横幅说清哪些商品用复刻视频、画面哪些改不了，确认一次；画布里每件商品标出能改多少。
   能改多少：full 全部能改（AI 主播）/ partial 绿幕拍的，背景跟着这场的场景 / locked 实景拍的，主播和背景都是视频里的。 */
import type { ReactNode } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { type Clip, clipSecs, customVis, fkMap, fkOf, fkProdIds, fkProds, fkSig, fkVids, hasFk, plain, prodOf, setFk, textOf, voiceOf } from "../../lib/model";
import { closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { hostOf, render, save, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { ClipThumb } from "../builder/art";
import { ProdImg } from "../library/common";
import { greenOf, videosHref } from "../library/videos";

export { fkOf, fkProds, fkProdIds, hasFk };

/* ---------- 能改多少 ---------- */
export type Lock = "full" | "partial" | "locked";
export function fkLock(d: Draft, pid: string): Lock {
  const c = fkOf(d, pid);
  if (!c) return "full";
  return greenOf(d.host!, c) ? "partial" : "locked";
}
const LOCK_IC: Record<Lock, string> = { full: "check", partial: "layers", locked: "lock" };
export function LockTag({ k, short }: { k: Lock; short?: boolean }) {
  const { t } = useTx();
  return <span className={`fk-lk ${k}`} title={t("fk.lock." + k + "Tip")}><Icon n={LOCK_IC[k]} />{t("fk.lock." + k + (short ? "S" : ""))}</span>;
}
const hostName = (d: Draft) => hostOf(d.host)?.name || "";
const bare = (n: string) => n.replace(/\.(mp4|mov)$/i, "");

/* ---------- 商品表：这件商品用哪段复刻视频 ---------- */
export function fkMenu(el: Element, d: Draft, pid: string, t: (k: string, v?: Record<string, string | number>) => string) {
  const l = fkVids(d.host, pid), cur = fkOf(d, pid);
  const pick = (v: string) => { setFk(d, pid, v); save(d); render(); };
  openMenu(el, [
    ...l.map((c, i) => ({ on2: cur?.id === c.id, on: () => { pick(c.id); toast(m("fk.prod.switched", { name: bare(c.name) })); },
      label: <span className="fk-vm"><ClipThumb d={d} c={c} pid={pid} /><span className="grow"><b data-no-i18n="1">{bare(c.name)}</b><i className="num">{`${c.dur}${i === 0 ? " · " + t("fk.prod.newest") : ""}`}</i></span>{cur?.id === c.id ? <Icon n="check" /> : null}</span> })),
    "-" as const,
    { on2: !cur, on: () => { pick("ai"); toast(m("fk.prod.toAi", { name: prodOf(pid)?.name || "" })); },
      label: <span className="fk-vm"><span className="fk-aii"><Icon n="user" /></span><span className="grow"><b>{t("fk.prod.useAi")}</b><i>{t("fk.prod.useAiSub")}</i></span>{!cur ? <Icon n="check" /> : null}</span> },
    { on: () => go(videosHref({ avatar: d.host, product: pid })), label: <span className="fk-vm"><span className="fk-aii"><Icon n="film" /></span><span className="grow"><b>{t("fk.prod.inLib")}</b></span><Icon n="external" /></span> },
  ], { start: true, cls: "fk-vmenu" });
}
export function FkCell({ d, pid }: { d: Draft; pid: string }) {
  const { t, label } = useTx();
  const l = fkVids(d.host, pid), c = fkOf(d, pid);
  // 没有选真人讲解：写清楚这件商品的画面由 AI 用这位主播的形象按话术生成
  const name = label(hostName(d));
  if (!l.length) return <span className="fk-cell none gen" title={t("fk.prod.genTip", { name })}><span className="fk-aii sm gen"><Icon n="sparkle" /></span><span><b>{t("fk.prod.gen")}</b><i>{t("fk.prod.genSub", { name })}</i></span></span>;
  if (!c) {
    return (
      <button className="fk-cell off gen" title={t("fk.prod.genTip", { name })} onClick={(e) => fkMenu(e.currentTarget, d, pid, t)}>
        <span className="fk-aii sm gen"><Icon n="sparkle" /></span><span className="grow"><b>{t("fk.prod.gen")}</b><i className="fk-avail">{t("fk.prod.availN", { n: l.length })}</i></span><Icon n="chevd" />
      </button>
    );
  }
  const k = fkLock(d, pid);
  return (
    <button className="fk-cell on" onClick={(e) => fkMenu(e.currentTarget, d, pid, t)}>
      <ClipThumb d={d} c={c} pid={pid} />
      <span className="grow"><b className="ellipsis" data-no-i18n="1">{bare(c.name)}</b><i><span className="num">{c.dur}</span>{l.length > 1 ? <em className="fk-of">{t("fk.prod.oneOf", { n: l.length })}</em> : null}</i></span>
      <LockTag k={k} short /><Icon n="chevd" />
    </button>
  );
}
/** 商品表上方：这位主播还有几件有复刻视频的商品没加进来 */
export function fkMissing(d: Draft) { return fkProdIds(d.host).filter((p) => !d.products.includes(p)); }

/* ---------- 换主播：用了复刻视频的商品会变回 AI 主播 ---------- */
/** 换到 to 会失去复刻视频的商品 */
export const fkLost = (d: Draft, to: string) => fkProds(d).filter((p) => !fkVids(to, p).length);
let SW: { d: Draft; to: string; go: () => void } | null = null;
/** 有商品会失去复刻视频：先弹窗问，返回 true；没有就直接返回 false */
export function fkConfirmSwitch(d: Draft, to: string, goOn: () => void) {
  if (!fkLost(d, to).length) return false;
  SW = { d, to, go: goOn };
  openModal(() => <SwitchModal />, "sm");
  return true;
}
/** 换完以后：失去复刻视频的商品，原话术换回 AI 草稿，等用户再核对 */
export function fkAfterSwitch(d: Draft, lost: string[]) {
  lost.forEach((p) => {
    const s = d.scripts[p] as (Draft["scripts"][string] & { fkInit?: string; text?: string }) | undefined;
    if (s && s.fkInit) delete d.scripts[p];
  });
}
function SwitchModal() {
  useVersion();
  const { t, label } = useTx();
  if (!SW) return null;
  const { d, to } = SW, lost = fkLost(d, to);
  const from = label(hostName(d)), toN = label(hostOf(to)?.name || "");
  const go2 = () => { const s = SW; SW = null; closeOverlay(); if (!s) return; s.go(); fkAfterSwitch(s.d, lost); save(s.d); render(); };
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("fk.sw.title", { to: toN })}</h2><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b stack" style={{ gap: 12 }}>
        <p className="small" style={{ lineHeight: 1.6 }}>{t("fk.sw.body", { n: lost.length, from, to: toN })}</p>
        <div className="fk-swl">{lost.map((p) => { const x = prodOf(p)!, c = fkOf(d, p)!; return (
          <div key={p} className="fk-swr"><ProdImg p={x} cls="fk-swi" /><span className="grow"><b data-no-i18n="1">{x.name}</b><i data-no-i18n="1">{bare(c.name)}</i></span><span className="fk-swa"><Icon n="film" /><Icon n="chev" /><Icon n="user" /></span></div>
        ); })}</div>
        <p className="small muted">{t("fk.sw.note", { from })}</p>
      </div>
      <div className="modal-f"><button className="btn" onClick={() => { SW = null; closeOverlay(); }}>{t("fk.sw.keep", { from })}</button><button className="btn primary" onClick={go2}>{t("fk.sw.go", { to: toN })}</button></div>
    </>
  );
}

/* ---------- 话术：原话术、时长对比、声音 ---------- */
type Sc = Draft["scripts"][string] & { text?: string; fkInit?: string };
/** 视频里主播原本说的话（原型里按商品名拼一段，长度和视频差不多） */
export function origScript(pid: string) {
  const n = (prodOf(pid)?.name || "this").toLowerCase();
  return `Okay, so this is our ${n}. I use it every single day, so let me show you up close. Look at the finish here, it feels really nice in the hand. If you want one, tap the cart below.`;
}
const secsOf = (text: string) => Math.max(1, Math.round(plain(text).split(/\s+/).filter(Boolean).length / 2.6));
/** 第一次用复刻视频时，把话术换成视频里的原话术（只换一次；用户改过就不动） */
export function fkEnsureScript(d: Draft, pid: string, setText: (s: Sc, t: string) => void) {
  const c = fkOf(d, pid), s = d.scripts[pid] as Sc | undefined;
  if (!c || !s || s.fkInit) return;
  setText(s, origScript(pid)); s.fkInit = c.id; s.ready = false;
}
export const fkVoice = (d: Draft, pid: string) => (((d.fkVoice as Record<string, string> | undefined) || {})[pid] || "orig") as "orig" | "live";
function setVoice(d: Draft, pid: string, v: "orig" | "live") { d.fkVoice = { ...((d.fkVoice as Record<string, string> | undefined) || {}), [pid]: v }; save(d); render(); }
export function ScriptFit({ d, pid, onRestore, onAi }: { d: Draft; pid: string; onRestore: () => void; onAi: () => void }) {
  const { t, label } = useTx();
  const c = fkOf(d, pid); if (!c) return null;
  const s = d.scripts[pid] as Sc | undefined, text = textOf(s);
  const sec = secsOf(text), clip = clipSecs(c), over = sec - clip;
  const orig = plain(text).trim() === plain(origScript(pid)).trim();
  const v = fkVoice(d, pid), lv = voiceOf(d.voice);
  const vName = v === "orig" ? t("fk.sc.ownVoice", { name: label(hostName(d)) }) : label(lv?.name || "");
  const pct = Math.min(100, Math.round((sec / Math.max(sec, clip)) * 100)), cpct = Math.min(100, Math.round((clip / Math.max(sec, clip)) * 100));
  const vMenu = (el: Element) => openMenu(el, [
    { on2: v === "orig", on: () => setVoice(d, pid, "orig"), label: <span className="fk-vm"><span className="fk-aii"><Icon n="mic" /></span><span className="grow"><b>{t("fk.sc.ownVoice", { name: label(hostName(d)) })}</b><i>{t("fk.sc.ownVoiceSub")}</i></span>{v === "orig" ? <Icon n="check" /> : null}</span> },
    { on2: v === "live", on: () => setVoice(d, pid, "live"), label: <span className="fk-vm"><span className="fk-aii"><Icon n="volume" /></span><span className="grow"><b>{label(lv?.name || "")}</b><i>{t("fk.sc.liveVoiceSub")}</i></span>{v === "live" ? <Icon n="check" /> : null}</span> },
  ], { start: true, cls: "fk-vmenu" });
  return (
    <div className={`fk-sf ${over > 0 ? "fill" : ""}`}>
      <div className="fk-sfh">
        <span className="fk-sft"><Icon n="film" />{t("fk.sc.uses")}<b data-no-i18n="1">{bare(c.name)}</b></span>
        <span className="grow" />
        <span className="fk-sfs">{orig ? <span className="fk-tag"><Icon n="check" />{t("fk.sc.orig")}</span> : <><span className="fk-tag ed"><Icon n="edit" />{t("fk.sc.edited")}</span><button className="link small" onClick={onRestore}>{t("fk.sc.restore")}</button></>}
          <button className="link small" onClick={onAi}><Icon n="sparkle" />{t("fk.sc.rewrite")}</button></span>
        <button className="fk-vb" onClick={(e) => vMenu(e.currentTarget)}><Icon n={v === "orig" ? "mic" : "volume"} /><span>{vName}</span><Icon n="chevd" /></button>
      </div>
      <div className="fk-bars" aria-label={t("fk.sc.fitAria")}>
        <div className="fk-bar"><span>{t("fk.sc.script")}</span><i><b style={{ width: pct + "%" }} /></i><em className="num">{`${sec}s`}</em></div>
        <div className="fk-bar"><span>{t("fk.sc.footage")}</span><i className="fk-bari"><b className="clip" style={{ width: cpct + "%" }} />{over > 0 ? <b className="gen" title={t("fk.sc.aiFill")} style={{ width: 100 - cpct + "%" }} /> : null}</i><em className="num">{over > 0 ? `${clip}+${over}s` : `${clip}s`}</em></div>
      </div>
      <p className="fk-sfn">{over > 0 ? <><Icon n="sparkle" />{t("fk.sc.over", { n: over })}</> : <><Icon n="check" />{t("fk.sc.fits")}</>}</p>
    </div>
  );
}

/* ---------- 画面：一条横幅 + 画布里每件商品的标签 ---------- */
export function RoomBanner({ d, open, title, extra }: { d: Draft; open: (pid: string) => void; title?: string; extra?: ReactNode }) {
  const { t } = useTx();
  const l = fkProds(d); if (!l.length) return null;
  const ok = d.fkOk === fkSig(d);
  const n = { locked: l.filter((p) => fkLock(d, p) === "locked").length, partial: l.filter((p) => fkLock(d, p) === "partial").length };
  const confirm = () => { d.fkOk = fkSig(d); save(d); render(); toast(m("fk.room.done")); };
  if (ok) {
    return (
      <div className="fk-rb ok"><span className="fk-rbi"><Icon n="check" /></span>
        <div className="grow"><b>{t("fk.room.okT", { n: l.length })}</b></div>
        <div className="fk-rbps">{l.map((p) => <button key={p} className="fk-rbm" onClick={() => open(p)} title={prodOf(p)?.name}><ProdImg p={prodOf(p)!} cls="fk-rbmi" /><LockTag k={fkLock(d, p)} short /></button>)}</div>
      </div>
    );
  }
  return (
    <div className="fk-rb">
      <div className="fk-rbh"><span className="fk-rbi"><Icon n="lock" /></span>
        <div className="grow"><b>{t(title || "fk.room.t", { n: l.length })}</b><span>{[n.locked ? t("fk.room.nLocked", { n: n.locked }) : "", n.partial ? t("fk.room.nPartial", { n: n.partial }) : ""].filter(Boolean).join(" · ")}</span></div>
        <button className="btn sm" onClick={confirm}><Icon n="check" />{t("fk.room.confirm")}</button><button className="btn sm primary" onClick={() => open((l.find((p) => fkLock(d, p) === "locked") || l[0])!)}><Icon n="wand" />{t("fk.room.edit")}</button>
      </div>
      {extra}
      <div className="fk-rbl">
        {l.map((p) => { const x = prodOf(p)!, k = fkLock(d, p); return (
          <button key={p} className="fk-rbp" onClick={() => open(p)}>
            <ProdImg p={x} cls="fk-rbpi" />
            <span className="grow"><b className="ellipsis" data-no-i18n="1">{x.name}</b><LockTag k={k} /></span>
            <span className="fk-rbx">{t("fk.room.what." + k)}</span>
            <Icon n="chev" />
          </button>
        ); })}
      </div>
      <p className="fk-rbn"><Icon n="info" />{t("fk.room.still")}</p>
    </div>
  );
}
/** 画布里选中一件商品时，标题行旁边说清这件商品能改多少 */
export function StudioNote({ d, pid }: { d: Draft; pid: string }) {
  const { t } = useTx();
  const k = fkLock(d, pid); if (k === "full") return null;
  return <span className={`fk-sn ${k}`}><Icon n={LOCK_IC[k]} /><b>{t("fk.lock." + k)}</b><span>{t("fk.lock." + k + "Tip")}</span></span>;
}

/* ---------- 主播步：只看有复刻视频的主播 ---------- */
export const AVF = { on: false };
export function AvFilter({ n }: { n: number }) {
  const { t } = useTx();
  return (
    <button className={`fk-avf ${AVF.on ? "on" : ""}`} role="switch" aria-checked={AVF.on} onClick={() => { AVF.on = !AVF.on; render(); }}>
      <span className="switch" aria-hidden="true" aria-checked={AVF.on} /><Icon n="film" />{t("fk.av.only")}<em className="num">{n}</em>
    </button>
  );
}
/** 主播的真人讲解按背景分：绿幕几件、保留原背景几件（每件商品看最新那段） */
export function footSplit(hid: string) {
  const ids = fkProdIds(hid), r = { partial: 0, locked: 0 };
  ids.forEach((p) => { const c = fkVids(hid, p)[0]; if (c) r[greenOf(hid, c) ? "partial" : "locked"]++; });
  return r;
}
/** 一排叠起来的商品小图：前几件 + 「+N」 */
export function FootThumbs({ ids, max = 4, cls = "", noMore }: { ids: string[]; max?: number; cls?: string; noMore?: boolean }) {
  const more = noMore ? 0 : ids.length - max;
  return (
    <span className={`fk-th ${cls}`}>
      {ids.slice(0, max).map((p) => { const x = prodOf(p); return x ? <ProdImg key={p} p={x} cls="fk-thi" /> : null; })}
      {more > 0 ? <i className="num">{`+${more}`}</i> : null}
    </span>
  );
}
/** 主播卡片：有真人讲解的商品（小图叠一排 + 件数），悬停看绿幕 / 原背景各几件 */
export function AvCap({ hid }: { hid: string }): ReactNode {
  const { t } = useTx();
  const ids = fkProdIds(hid), n = ids.length; if (!n) return null;
  const sp = footSplit(hid);
  const tip = [sp.partial ? t("fk.room.nPartial", { n: sp.partial }) : "", sp.locked ? t("fk.room.nLocked", { n: sp.locked }) : ""].filter(Boolean).join(" · ");
  return <span className="fk-avc" title={tip}><FootThumbs ids={ids} max={3} noMore /><span className="fk-avct">{t("fk.av.cap", { n })}</span></span>;
}
/** 主播卡片照片角上：真人讲解的小标 */
export function AvBadge({ hid }: { hid: string }) {
  const { t } = useTx();
  if (!fkProdIds(hid).length) return null;
  return <span className="fk-avb"><Icon n="film" />{t("fk.prod.col")}</span>;
}
/** 主播步右侧「N 件商品有真人讲解」下面：商品小图 + 绿幕 / 原背景各几件 */
export function HostFoot({ hid }: { hid: string }) {
  const { t } = useTx();
  const ids = fkProdIds(hid); if (!ids.length) return null;
  const sp = footSplit(hid);
  return (
    <span className="fk-hcf">
      <FootThumbs ids={ids} max={3} cls="lg" />
      <span className="fk-hcs">{sp.partial ? <span className="fk-lk partial" title={t("fk.lock.partialTip")}><Icon n="layers" />{t("fk.av.nGs", { n: sp.partial })}</span> : null}{sp.locked ? <span className="fk-lk locked" title={t("fk.lock.lockedTip")}><Icon n="lock" />{t("fk.av.nKept", { n: sp.locked })}</span> : null}</span>
    </span>
  );
}

/** 选品弹窗搜索框旁：只看这位主播有真人讲解的商品。带主播头像和开关，开着时写明「只看」，一眼看出是筛选 */
export const PKF = { on: false };
export function PickFilter({ d, onToggle }: { d: Draft; onToggle: () => void }) {
  const { t, label } = useTx();
  const n = fkProdIds(d.host).length; if (!n) return null;
  const h = hostOf(d.host), name = label(hostName(d));
  return (
    <button className={`fk-pkf ${PKF.on ? "on" : ""}`} role="switch" aria-checked={PKF.on} title={t("fk.pk.tip", { name })} onClick={() => { PKF.on = !PKF.on; onToggle(); }}>
      <span className="switch" aria-hidden="true" aria-checked={PKF.on} />
      <span className="fk-pkav">{h?.img ? <img src={h.img} alt="" /> : <Icon n="user" />}<i><Icon n="film" /></i></span>
      <span className="fk-pkl">{t(PKF.on ? "fk.pk.onlyOn" : "fk.pk.only", { name })}</span>
      <em className="num">{n}</em>
    </button>
  );
}
export function PickTag({ d, pid }: { d: Draft; pid: string }) {
  const { t } = useTx();
  const n = fkVids(d.host, pid).length; if (!n) return null;
  return <span className="fk-pkt"><Icon n="film" />{t(n > 1 ? "fk.pk.tagN" : "fk.pk.tag1", { n })}</span>;
}

export type { Clip };
export const fkChoice = (d: Draft, pid: string) => fkMap(d)[pid];

/* ---------- 左侧清单「画面和贴片」：有单独改过的画面时，卡片撑高，列出改了什么 ---------- */
type VisAll = { product?: Record<string, { rounds: unknown[] }>; qa?: Record<string, unknown>; gd?: Record<string, unknown> };
/** 有没有要在清单卡片里摘要的自定义（单品画面、真人讲解、问答 / 互动卡） */
export function visSumOf(d: Draft) {
  const v = (d.vis as VisAll | undefined) || {};
  const own = customVis(d), fk = fkProds(d);
  const qa = Object.keys(v.qa || {}).length, gd = Object.keys(v.gd || {}).length;
  return { own, fk, qa, gd, any: own.length + fk.length + qa + gd > 0, rounds: own.reduce((a, p) => a + Math.max(0, (v.product?.[p]?.rounds.length || 1) - 1), 0) };
}
export function RailVisSum({ d, open }: { d: Draft; open: (view: string, pid?: string) => void }) {
  const { t } = useTx();
  const x = visSumOf(d); if (!x.any) return null;
  const sp = { locked: x.fk.filter((p) => fkLock(d, p) === "locked"), partial: x.fk.filter((p) => fkLock(d, p) === "partial") };
  const row = (k: string, ic: string, title: ReactNode, sub: ReactNode, ids: string[] | null, go2: () => void) => (
    <button key={k} className="fk-vs" onClick={(e) => { e.stopPropagation(); go2(); }}>
      <span className={`fk-vsi ${k}`}><Icon n={ic} /></span>
      <span className="grow"><b>{title}</b>{sub ? <i>{sub}</i> : null}</span>
      {ids ? <FootThumbs ids={ids} max={3} /> : null}
    </button>
  );
  return (
    <div className="fk-vsl">
      {x.own.length ? row("own", "layers", t("fk.rail.own", { n: x.own.length }), x.rounds ? t("fk.rail.rounds", { n: x.rounds }) : t("fk.rail.ownSub"), x.own, () => open("product", x.own[0])) : null}
      {x.fk.length ? row("fk", "film", t("fk.rail.fk", { n: x.fk.length }),
        [sp.locked.length ? t("fk.av.nKept", { n: sp.locked.length }) : "", sp.partial.length ? t("fk.av.nGs", { n: sp.partial.length }) : ""].filter(Boolean).join(" · "),
        x.fk, () => open("product", (sp.locked[0] || sp.partial[0] || x.fk[0])!)) : null}
      {x.qa ? row("qa", "chat", t("fk.rail.qa", { n: x.qa }), null, null, () => open("qa")) : null}
      {x.gd ? row("gd", "sparkle", t("fk.rail.gd", { n: x.gd }), null, null, () => open("guide")) : null}
    </div>
  );
}
