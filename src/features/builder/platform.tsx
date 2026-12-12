"use client";

/* 平台抽屉（原型 v15-s3 pfHTML）：改平台、店铺、地区、直播语言；改了列出受影响的节并标「待确认」 */
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { SHOP_OPTIONS } from "../../lib/data";
import { m, type Msg, useTx } from "../../lib/i18n";
import { voiceOf } from "../../lib/model";
import { closeOverlay, openDrawer, toast } from "../../lib/overlay";
import { render, S, save, useVersion } from "../../lib/store";
import type { Platform } from "../../lib/types";
import { openConnect } from "../shell/overlays";
import { type BD, cur, isLive, LANGS, PLAT_NAME, REGIONS } from "./data";
import { Select } from "../../components/select";

let pfNote: Msg[] | null = null;
const pfRedraw = (d: BD) => { save(d); render(); };
function markRecheck(d: BD, ids: string[], why: string) { d.recheck = Object.assign({}, d.recheck); ids.forEach((id) => { d.recheck![id] = why; }); }

function pickPlatform(d: BD, p: Platform) {
  if (isLive(d)) return toast(m("builder.live.lockPf"));
  if (d.platform === p) return;
  const c = S.conn[p];
  d.platform = p; d.shop = c ? c.shop : null; d.region = c ? c.region : REGIONS[p]![0]!;
  const aff: Msg[] = [];
  if (d.products.length) { aff.push(m("builder.pf.affProducts", { platform: PLAT_NAME(p) })); markRecheck(d, ["products"], "Platform changed · check it"); }
  if (p === "TikTok" && (d.timing === "schedule" || d.time)) { d.timing = "now"; d.time = ""; aff.push(m("builder.pf.affTikTok")); }
  pfNote = aff; pfRedraw(d);
}
function pickLang(d: BD, l: string) {
  const old = d.liveLang || "English"; if (l === old) return;
  d.liveLang = l;
  const v = voiceOf(d.voice) as { name: string; lang?: string } | undefined, aff: Msg[] = [], ids: string[] = [];
  if (v && v.lang !== d.liveLang) { aff.push(m("builder.pf.affVoice", { name: { l: v.name }, lang: { l: v.lang || "English" } })); ids.push("avatar"); }
  const n = d.products.filter((p) => d.scripts[p]).length;
  if (n) { aff.push(m("builder.pf.affScripts", { n })); ids.push("products"); }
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
    <button key={p} className="option b3pf" role="radio" aria-checked={d.platform === p} onClick={() => pickPlatform(d, p)}>
      <span className="radio" /><div className="grow"><b><Plat name={p} label={PLAT_NAME(p)} size={18} /></b><div className="small muted">{t(S.conn[p] ? "builder.pf.connected" : "builder.pf.notConnected")}</div></div>
    </button>
  );
  const shop = !d.platform ? null : conn ? (
    <div className="field">
      <label>{t("builder.pf.shop")}</label>
      <Select value={d.shop || ""} onChange={(v) => { const o = SHOP_OPTIONS[d.platform!].find((x) => x.shop === v); d.shop = o ? o.shop : null; if (o) d.region = o.region; pfNote = null; pfRedraw(d); }} options={[...SHOP_OPTIONS[d.platform].map((o) => ({ v: o.shop, l: o.shop })), { v: "", l: t("builder.pf.later") }]} />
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
        {shop}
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
  pfNote = null;
  openDrawer(() => <PfDrawer />);
}
registerAction("s3Pf", () => { const d = cur(); if (d) openPf(d); });
registerAction("connectFor", (id) => { const d = cur(); if (d && d.id === id) runConnect(d); });
