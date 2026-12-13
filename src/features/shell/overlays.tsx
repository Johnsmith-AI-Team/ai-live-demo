"use client";

/* 公共弹层（原型 Step 0 Overlay A / B / D，按最终生效的版本迁移）
   A 桌面客户端引导：Step 7 改写后的版本（网页端 → 桌面端示意、打开中动画、切换后接着走原流程）
   B 店铺授权：Step 0 的授权弹窗；连接动作用 Step 5 改写后的版本（连上即关、轻提示、回到原流程）
   D 危险操作二次确认：删除直播、取消预约、断开店铺 */
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { registerAction, runAct } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { draftOf, render, S, save, useVersion } from "../../lib/store";
import { SHOP_OPTIONS } from "../../lib/data";
import { newShopsOf } from "../../lib/model";
import type { Platform, ShopOption } from "../../lib/types";
import { Select } from "../../components/select";

/* ---------- A 桌面客户端引导 ---------- */
export type HandoffReason = "tiktok_live" | "tiktok_auth" | "obs";
const HO: { cb: (() => void) | null; reason: HandoffReason; busy: boolean; miss: boolean; dl: boolean } = { cb: null, reason: "tiktok_live", busy: false, miss: false, dl: false };
/** 装没装桌面客户端：老用户装过；新用户第一次切过去会打不开 */
export const deskInstalled = () => (typeof S.desktopInstalled === "boolean" ? S.desktopInstalled : S.persona === "returning");
const cur = () => { const [a, b] = route(); return a === "builder" || a === "control" ? draftOf(b) : undefined; };

function Handoff() {
  useVersion();
  const { t } = useTx();
  const d = cur();
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("overlays.ho.title")}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("overlays.close")}><Icon n="close" /></button></div>
      <div className="modal-b">
        <div className="s7-ho">
          <div className="s7-hot"><span><Icon n="globe" /></span><b>{t("overlays.ho.web")}</b><i>{t("overlays.ho.setupDone")}</i></div>
          <div className={`s7-hoa ${HO.busy ? "go" : ""}`}><i /><i /><i /><i /><i /></div>
          <div className="s7-hot on"><span><Icon n="laptop" /></span><b>{t("overlays.ho.desktop")}</b><i>{t(HO.reason === "tiktok_auth" ? "overlays.ho.signIn" : "overlays.ho.stream")}</i></div>
        </div>
        {HO.miss ? (
          <div className="notice warn s7-hom2"><Icon n="alert" /><div className="grow"><b>{t("overlays.ho.missTitle")}</b><span className="small">{t(HO.dl ? "overlays.ho.missDl" : "overlays.ho.missSub")}</span></div></div>
        ) : (
          <>
            <p className="s7-hol"><b>{t("overlays.ho.saved")}</b>{` ${t("overlays.ho.finish")}`}</p>
            <p className="small muted">{t("overlays.ho.why_" + HO.reason)}</p>
          </>
        )}
        {d ? <div className="s7-hod"><Icon n="video" /><span>{t("overlays.ho.opensOn")}</span><b className="ellipsis" data-no-i18n="1">{d.name}</b></div> : null}
      </div>
      <div className="modal-f s7-hof">
        {HO.miss ? (
          <>
            <button className="btn ghost" onClick={() => closeOverlay()}>{t("overlays.ho.notNow")}</button>
            <span className="grow" />
            <button className={`btn ${HO.dl ? "" : "primary"}`} onClick={hoDownload}><Icon n="download" />{t("overlays.ho.download")}</button>
            <button className={`btn ${HO.dl ? "primary" : ""}`} disabled={HO.busy} onClick={() => { S.desktopInstalled = true; save(); handoffGo(); }}>{HO.busy ? <><span className="s7-spin" />{t("overlays.ho.opening")}</> : t("overlays.ho.retry")}</button>
          </>
        ) : (
          <>
            <button className="btn ghost" onClick={hoDownload}><Icon n="download" />{t("overlays.ho.download")}</button>
            <span className="grow" />
            <button className="btn" onClick={() => closeOverlay()}>{t("overlays.ho.notNow")}</button>
            <button className="btn primary" disabled={HO.busy} onClick={handoffGo}>{HO.busy ? <><span className="s7-spin" />{t("overlays.ho.opening")}</> : <><Icon n="external" />{t("overlays.ho.open")}</>}</button>
          </>
        )}
      </div>
    </>
  );
}
function hoDownload() { HO.dl = true; redrawOverlay(); toast(m("overlays.ho.downloadToast")); }
function handoffGo() {
  if (HO.busy) return;
  HO.busy = true; redrawOverlay();
  if (!deskInstalled()) { setTimeout(() => { HO.busy = false; HO.miss = true; redrawOverlay(); }, 1600); return; }
  setTimeout(() => {
    HO.busy = false; HO.miss = false; S.runtime = "electron"; save(); closeOverlay(); render();
    toast(m("overlays.ho.switched"));
    const cb = HO.cb; HO.cb = null; if (cb) cb();
  }, 1100);
}
/** 只能在桌面客户端做的一步（TikTok 开播 / 登录、本地 OBS）：引导切到客户端，切过去后执行 onSwitched */
export function openDesktopHandoff(reason: HandoffReason, onSwitched?: () => void) {
  HO.cb = onSwitched || null; HO.reason = reason || "tiktok_live"; HO.busy = false; HO.miss = false; HO.dl = false;
  openModal(() => <Handoff />, "sm s7-hom");
}
registerAction("s7HoDl", () => hoDownload());

/* ---------- TikTok 登录过期：重新登录（网页端先交给桌面客户端），登录好了接着做 then ---------- */
const RL: { busy: boolean; then: (() => void) | null } = { busy: false, then: null };
export function relogin(then?: () => void) {
  RL.then = then || null; RL.busy = false;
  const show = () => openModal(() => <Relogin />, "sm s7-rsm");
  if (S.runtime === "web") openDesktopHandoff("tiktok_auth", show); else show();
}
function Relogin() {
  const { t } = useTx();
  const done = () => {
    RL.busy = true; redrawOverlay();
    setTimeout(() => { S.ttRelogged = true; save(); closeOverlay(); render(); toast(m("overlays.relogged")); const f = RL.then; RL.then = null; if (f) f(); }, 1000);
  };
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("control.resign.title")}</h2></div><button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => closeOverlay()}><Icon n="close" /></button></div>
      <div className="modal-b"><ol className="s7-ol2"><li>{t("control.resign.l1")}</li><li>{t("control.resign.l2")}</li><li>{t(RL.then ? "control.resign.l3" : "overlays.reloginBack")}</li></ol></div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button>
        <button className="btn primary" disabled={RL.busy} onClick={done}>{RL.busy ? <><span className="s7-spin w" />{t("control.resign.reading")}</> : t("control.resign.done")}</button>
      </div>
    </>
  );
}
/** 首页待办、速览、中控里「重新登录并重试」：登录好了回到那一场重新检查开播 */
registerAction("relogin", (id) => {
  const d = id ? draftOf(id) : undefined;
  relogin(d ? () => { d.live = "none"; d.error = ""; save(d); go(`#/builder/${d.id}/review`); setTimeout(() => runAct("s6Check"), 350); } : undefined);
});
registerAction("s7HoGo", () => handoffGo());

/* ---------- B 店铺授权 ---------- */
type ConnectThen = (platform: Platform, shop: ShopOption) => void;
let ctx: { platform: Platform; idx: number; fresh?: boolean; then?: ConnectThen | (() => void) } = { platform: "Shopee", idx: 0 };
const optsOf = (c: typeof ctx) => (c.fresh ? newShopsOf(c.platform) : SHOP_OPTIONS[c.platform]);
const CONNECT_LANGS = ["English", "Bahasa Indonesia", "ไทย", "Tiếng Việt"];
let connLang = "English";

function Connect() {
  useVersion();
  const { t, label } = useTx();
  const c = ctx;
  const isShopee = c.platform === "Shopee";
  const opts = optsOf(c);
  const hint = t(isShopee ? "demo.v15.oauth_shopeeHint" : "demo.v15.oauth_tiktokHint");
  return (
    <>
      <div className="modal-h">
        <div>
          <span className={`pill v15-demo-x ${isShopee ? "" : "outline"}`} style={{ marginBottom: 6 }}><Icon n={isShopee ? "globe" : "laptop"} />{` ${t(isShopee ? "demo.v15.oauth_webBadge" : "demo.v15.oauth_desktopBadge")}`}</span>
          <h2 style={{ fontSize: 19 }}>{t(c.fresh ? "overlays.connect.titleNew" : "overlays.connect.title", { platform: c.platform === "TikTok" ? "TikTok Shop" : c.platform })}</h2>
          <p className="muted small" style={{ marginTop: 4 }}>{hint}</p>
        </div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("overlays.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b stack" style={{ gap: 14 }}>
        {c.fresh ? null : <div className="seg">{(["Shopee", "TikTok"] as Platform[]).map((p) => (
          <button key={p} aria-pressed={c.platform === p} onClick={() => { ctx.platform = p; ctx.idx = 0; drawConnect(); }}><Plat name={p} label={p === "TikTok" ? "TikTok Shop" : p} /></button>
        ))}</div>}
        {!opts.length ? <div className="notice"><Icon n="check" /><div>{t("overlays.connect.allLinked")}</div></div> : <>
        <div className="field"><label>{t("overlays.connect.shop")}</label>
          <Select value={c.idx} onChange={(v) => { ctx.idx = Number(v); drawConnect(); }} options={opts.map((o, i) => ({ v: String(i), l: o.shop }))} noI18n />
        </div>
        <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="field"><label>{t("overlays.connect.region")}</label><input className="input" value={opts[c.idx]!.region} disabled readOnly /></div>
          <div className="field"><label>{t("overlays.connect.liveLanguage")}</label><Select value={connLang} onChange={(v) => { connLang = v; drawConnect(); }} options={CONNECT_LANGS.map((l) => ({ v: l, l: /^[A-Za-z ]+$/.test(l) ? label(l) : l }))} /></div>
        </div></>}
        <div className="notice"><Icon n="shield" /><div>{t("demo.v15.oauth_safe")}</div></div>
      </div>
      <div className="modal-f">
        <button className="btn sm" onClick={() => closeOverlay()}>{t("demo.v15.btn_cancel")}</button>
        <button className="btn sm primary" disabled={!opts.length} onClick={doConnect}>{t(isShopee ? "demo.v15.oauth_btnShopee" : "demo.v15.oauth_btnTikTok")}</button>
      </div>
    </>
  );
}
function drawConnect() {
  const c = ctx;
  if (c.platform === "TikTok" && S.runtime === "web") {
    openDesktopHandoff("tiktok_auth", () => { ctx = c; drawConnect(); });
    return;
  }
  openModal(() => <Connect />, "sm");
  redrawOverlay();
}
function doConnect() {
  const c = ctx, o = optsOf(c)[c.idx]!;
  if (c.fresh) { const x = (S.extraShops = S.extraShops || {}); x[c.platform] = [...(x[c.platform] || []), o]; }
  S.conn[c.platform] = S.conn[c.platform] || o; save();
  closeOverlay();
  toast(m("overlays.connect.connected", { platform: c.platform, shop: o.shop }));
  if (c.then) (c.then as ConnectThen)(c.platform, o); else render();
}
/** 授权店铺：Shopee 在浏览器里走官方授权；TikTok 在网页端先引导到桌面客户端。连上后回调 then(platform, shop) */
export function openConnect(platform?: Platform, then?: ConnectThen | (() => void), fresh = false) {
  const pf = platform || "Shopee";
  if (pf === "TikTok" && S.runtime === "web") { openDesktopHandoff("tiktok_auth", () => openConnect("TikTok", then, fresh)); return; }
  ctx = { platform: pf, idx: 0, then, fresh };
  drawConnect();
}
registerAction("connect", (p) => openConnect((p as Platform) || "Shopee", () => render()));

/* ---------- D 危险操作二次确认 ---------- */
export type ConfirmKind = "del" | "unsched" | "disc";
function Confirm({ kind, params, onOk, onCancel }: { kind: ConfirmKind; params: Record<string, string>; onOk: () => void; onCancel?: () => void }) {
  const { t } = useTx();
  const cancel = () => { closeOverlay(); onCancel?.(); };
  return (
    <>
      <div className="modal-h">
        <div className="row"><span className="v15-notif-ico danger"><Icon n="alert" /></span><h2 style={{ fontSize: 17 }}>{t(`demo.v15.confirm_${kind}Title`, params)}</h2></div>
        <button className="btn sm icon ghost" onClick={cancel} aria-label={t("overlays.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b"><p className="small" style={{ lineHeight: 1.6, color: "var(--fg-2)" }}>{t(`demo.v15.confirm_${kind}${params.list ? "Aff" : ""}Desc`, params)}</p></div>
      <div className="modal-f">
        <button className="btn sm" onClick={cancel}>{onCancel ? <><Icon n="back" />{t("overlays.backTo")}</> : t("demo.v15.btn_cancel")}</button>
        <button className="btn sm v15-danger-btn" onClick={() => { closeOverlay(); onOk(); }}>{t(`demo.v15.confirm_${kind}Btn`, params)}</button>
      </div>
    </>
  );
}
/** 二次确认。params：del / unsched 传 name；disc 传 platform、shop */
export function openConfirm(kind: ConfirmKind, params: Record<string, string>, onOk: () => void, onCancel?: () => void) {
  openModal(() => <Confirm kind={kind} params={params} onOk={onOk} onCancel={onCancel} />, "sm");
}

// 对照脚本用的调试入口
if (typeof window !== "undefined") Object.assign(window, { __e2: { openConnect, openDesktopHandoff, openConfirm } });
