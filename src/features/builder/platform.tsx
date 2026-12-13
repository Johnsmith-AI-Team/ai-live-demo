"use client";

/* 平台抽屉（原型 v15-s3 pfHTML）：改平台、店铺、地区、直播语言；改了列出受影响的节并标「待确认」 */
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { m, type Msg, useTx } from "../../lib/i18n";
import { shopsOf, voiceOf } from "../../lib/model";
import { closeOverlay, openDrawer, toast } from "../../lib/overlay";
import { render, S, save, useVersion } from "../../lib/store";
import type { Platform } from "../../lib/types";
import { openConnect } from "../shell/overlays";
import { type BD, cur, isLive, LANGS, PLAT_NAME, REGIONS } from "./data";
import { Select } from "../../components/select";

const NEW = "__new";

let pfNote: Msg[] | null = null;
/** 点了另一个平台、还没确认切换 */
let pfPend: Platform | null = null;
const pfRedraw = (d: BD) => { save(d); render(); };
function markRecheck(d: BD, ids: string[], why: string) { d.recheck = Object.assign({}, d.recheck); ids.forEach((id) => { d.recheck![id] = why; }); }

function pickPlatform(d: BD, p: Platform) {
  if (isLive(d)) return toast(m("builder.live.lockPf"));
  if (d.platform === p) return;
  const c = S.conn[p];
  d.platform = p; d.shop = c ? c.shop : null; d.region = c ? c.region : REGIONS[p]![0]!;
  const aff: Msg[] = [];
  if (d.products.length) { aff.push(m("builder.pf.affProducts", { platform: PLAT_NAME(p) })); markRecheck(d, ["products"], "Platform changed · check it"); }
  // 切平台不删配置：TikTok 不能预约，时间先留着，切回 Shopee 还在
  if (p === "TikTok" && d.timing === "schedule") aff.push(m("builder.pf.affTikTok"));
  pfPend = null; pfNote = aff; pfRedraw(d);
}
/** 有内容时先列出切换的影响，确认后再切；空白内容直接切 */
function askPlatform(d: BD, p: Platform) {
  if (isLive(d)) return toast(m("builder.live.lockPf"));
  if (d.platform === p) { pfPend = null; return pfRedraw(d); }
  if (!d.platform || (!d.products.length && d.timing !== "schedule" && !d.host)) return pickPlatform(d, p);
  pfPend = p; pfNote = null; pfRedraw(d);
}
function SwitchImpact({ d, p }: { d: BD; p: Platform }) {
  const { t } = useTx();
  const name = PLAT_NAME(p);
  const off: string[] = [], re: string[] = [];
  if (p === "TikTok") {
    if (d.timing === "schedule") off.push(t("builder.pf.sw.offSched"));
    if (d.platform === "Shopee") off.push(t("builder.pf.sw.offShopee"));
    re.push(t("builder.pf.sw.reDesktop"));
  } else {
    if (d.interaction && d.interaction !== "off") off.push(t("builder.pf.sw.offWelcome"));
    if (d.platform === "TikTok") off.push(t("builder.pf.sw.offStream"));
  }
  if (d.products.length) re.unshift(t("builder.pf.sw.reProducts", { n: d.products.length, platform: name }));
  return (
    <div className="pf-sw" role="region" aria-label={t("builder.pf.sw.title", { platform: name })}>
      <b className="pf-sw-h">{t("builder.pf.sw.title", { platform: name })}</b>
      <div className="pf-sw-g ok"><span className="pf-sw-k"><Icon n="check" />{t("builder.pf.sw.kept")}</span><p>{t("builder.pf.sw.keptAll")}</p></div>
      {off.length ? <div className="pf-sw-g off"><span className="pf-sw-k"><Icon n="eyeoff" />{t("builder.pf.sw.off", { platform: name })}</span><ul>{off.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
      {re.length ? <div className="pf-sw-g re"><span className="pf-sw-k"><Icon n="refresh" />{t("builder.pf.sw.recheck")}</span><ul>{re.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
      <div className="pf-sw-f"><button className="btn sm" onClick={() => { pfPend = null; pfRedraw(d); }}>{t("common.cancel")}</button><button className="btn sm primary" onClick={() => pickPlatform(d, p)}>{t("builder.pf.sw.go", { platform: name })}</button></div>
    </div>
  );
}
function pickLang(d: BD, l: string) {
  const old = d.liveLang || "English"; if (l === old) return;
  d.liveLang = l;
  const v = voiceOf(d.voice) as { name: string; lang?: string } | undefined, aff: Msg[] = [], ids: string[] = [];
  if (v && v.lang !== d.liveLang) { aff.push(m("builder.pf.affVoice", { name: { l: v.name }, lang: { l: v.lang || "English" } })); ids.push("avatar"); }
  const n = d.products.filter((p) => d.scripts[p]).length;
  if (n) { aff.push(m("builder.pf.affScripts", { n })); ids.push("scripts"); }
  if (d.interaction && d.interaction !== "off") { aff.push(m("builder.pf.affQa")); ids.push("interact"); }
  markRecheck(d, ids, "Live language changed · check it");
  pfNote = aff; pfRedraw(d);
}

function PfDrawer() {
  useVersion();
  const { t, tx, label } = useTx();
  const d = cur();
  if (!d) return null;
  const conn = d.platform && S.conn[d.platform];
  const card = (p: Platform) => (
    <button key={p} className={`option b3pf ${pfPend === p ? "pend" : ""}`} role="radio" aria-checked={d.platform === p} onClick={() => askPlatform(d, p)}>
      <span className="radio" /><div className="grow"><b><Plat name={p} label={PLAT_NAME(p)} size={18} /></b><div className="small muted">{t(S.conn[p] ? "builder.pf.connected" : "builder.pf.notConnected")}</div></div>
    </button>
  );
  const shop = !d.platform ? null : conn ? (
    <div className="field">
      <label>{t("builder.pf.shop")}</label>
      <Select value={d.shop || ""} onChange={(v) => {
        if (v === NEW) { openConnect(d.platform!, (p: Platform, o: { shop: string; region: string }) => { d.platform = p; d.shop = o.shop; d.region = o.region; save(d); render(); openPf(d); }, true); return; }
        const o = shopsOf(d.platform!).find((x) => x.shop === v); d.shop = o ? o.shop : null; if (o) d.region = o.region; pfNote = null; pfRedraw(d);
      }} options={[...shopsOf(d.platform).map((o) => ({ v: o.shop, l: o.shop })), { v: NEW, l: <span className="pf-new"><Icon n="plus" />{t("builder.pf.linkNew")}</span> }, { v: "", l: t("builder.pf.later") }]} />
    </div>
  ) : (
    <div className="s3-pfc"><div className="grow"><b>{t("builder.pf.connectShop", { platform: d.platform })}</b></div><button className="btn sm primary" onClick={() => runConnect(d)}>{t("builder.pf.connect")}</button></div>
  );
  const region = !d.platform ? null : d.shop ? (
    <div className="field"><label>{t("builder.pf.region")}</label><input className="input" disabled value={d.region || ""} readOnly /><span className="small muted">{t("builder.pf.fromShop")}</span></div>
  ) : (
    <div className="field"><label>{t("builder.pf.region")}</label><Select value={d.region || ""} onChange={(v) => { d.region = v; pfRedraw(d); }} options={REGIONS[d.platform]!.map((r) => ({ v: r, l: label(r) }))} /></div>
  );
  return (
    <>
      <div className="drawer-h"><div className="between"><div><h2 style={{ fontSize: 20 }}>{t("builder.pf.title")}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div></div>
      <div className="drawer-b stack" style={{ gap: 16 }}>
        <div className="s3-pfs">{(["Shopee", "TikTok"] as Platform[]).map(card)}</div>
        {pfPend ? <SwitchImpact d={d} p={pfPend} /> : shop}
        <div className="grid-2">
          {region}
          <div className="field"><label>{t("builder.pf.lang")}</label><Select noI18n value={d.liveLang || "English"} onChange={(v) => pickLang(d, v)} options={LANGS.map((l) => ({ v: l, l }))} /></div>
        </div>
        {pfNote && pfNote.length ? <div className="notice warn"><Icon n="alert" /><div><b>{t("builder.pf.affects")}</b><ul className="s3-aff">{pfNote.map((x, i) => <li key={i}>{tx(x)}</li>)}</ul></div></div> : null}
      </div>
      <div className="drawer-f"><a className="link small" href="#/connections" style={{ marginRight: "auto" }}>{t("builder.pf.manage")}</a><button className="btn primary" onClick={() => closeOverlay()}>{t("builder.pf.done")}</button></div>
    </>
  );
}
function runConnect(d: BD) {
  openConnect(d.platform || "Shopee", (p: Platform, o: { shop: string; region: string }) => { d.platform = p; d.shop = o.shop; d.region = o.region; save(d); render(); });
}
export function openPf(d: BD) {
  if (isLive(d)) return toast(m("builder.live.lockPf"));
  pfNote = null; pfPend = null;
  openDrawer(() => <PfDrawer />);
}
registerAction("s3Pf", () => { const d = cur(); if (d) openPf(d); });
// 定时页空状态上直接选平台（不开抽屉）
registerAction("s3PfPick", (p) => { const d = cur(); if (d && (p === "Shopee" || p === "TikTok")) pickPlatform(d, p); });
registerAction("connectFor", (id) => { const d = cur(); if (d && d.id === id) runConnect(d); });
