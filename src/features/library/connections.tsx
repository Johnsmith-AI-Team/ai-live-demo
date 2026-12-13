"use client";

/* 平台授权：每个平台下面挂多个卖家账号，每个账号带自己的店铺、授权状态；断开走 Step 0 二次确认 */
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { SHOP_OPTIONS } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { newShopsOf, shopsOf } from "../../lib/model";
import { closeOverlay, openMenu, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { render, S, save, ttExpired, useApp, useVersion } from "../../lib/store";
import type { Platform, ShopOption } from "../../lib/types";
import { openConfirm, openConnect, openDesktopHandoff, relogin } from "../shell/overlays";
import { Shell } from "../shell/shell";
import { stag } from "./kb-ui";

/* ---------- 账号 ---------- */
type Acct = { id: string; name: string; shops: ShopOption[] };
type AcctSt = { accts?: Partial<Record<Platform, Acct[]>>; offShops?: Partial<Record<Platform, string[]>> };
const A = () => S as unknown as AcctSt;
const PN = (p: Platform) => (p === "TikTok" ? "TikTok Shop" : p);
const shop = (name: string, region: string): ShopOption => ({ shop: name, region, lang: "English" });

/** 第一次授权时连上的那个账号（店铺就是 SHOP_OPTIONS + 后来关联的） */
const MAIN: Record<Platform, string> = { Shopee: "juniperhome", TikTok: "Juniper Home" };
/** 「添加账号」时登录进来的其他卖家账号（原型固定两个，用完了就提示已连接过） */
const POOL: Record<Platform, Array<{ name: string; shops: ShopOption[] }>> = {
  Shopee: [
    { name: "juniperkids", shops: [shop("Juniper Kids · Singapore", "Singapore"), shop("Juniper Kids · Malaysia", "Malaysia")] },
    { name: "juniper.outlet", shops: [shop("Juniper Outlet · Singapore", "Singapore")] },
  ],
  TikTok: [
    { name: "Juniper Outlet", shops: [shop("Juniper Outlet US", "United States")] },
    { name: "Juniper Kids", shops: [shop("Juniper Kids UK", "United Kingdom")] },
  ],
};

export function acctsOf(p: Platform): Acct[] {
  if (!S.conn[p]) return [];
  const extra = A().accts?.[p] || [];
  const taken = new Set(extra.flatMap((a) => a.shops.map((o) => o.shop)));
  const mine = shopsOf(p).filter((o) => !taken.has(o.shop));
  return [...(mine.length ? [{ id: "main", name: MAIN[p], shops: mine }] : []), ...extra];
}
/** 下一个能加进来的账号：主账号单独断开过就先是它 */
function nextAcct(p: Platform) {
  const have = acctsOf(p).map((a) => a.name), off = A().offShops?.[p] || [];
  if (!have.includes(MAIN[p]) && off.length) return { name: MAIN[p], shops: [...(SHOP_OPTIONS[p] as ShopOption[]), ...(S.extraShops?.[p] || [])].filter((o) => off.includes(o.shop)) };
  return POOL[p].find((x) => !have.includes(x.name)) || null;
}

type Was = { shopWas?: string };
/** 换掉落在已断开店铺上的默认店铺；场次里选了这些店铺的先清空（标成待修改），记下原来的店铺，重新授权后还回去 */
function dropShops(p: Platform, gone: string[]) {
  const left = shopsOf(p);
  if (S.conn[p] && gone.includes(S.conn[p]!.shop)) S.conn[p] = left[0] || null;
  S.drafts.forEach((d) => { if (d.platform === p && d.shop && gone.includes(d.shop)) { (d as Was).shopWas = d.shop; d.shop = null; } });
}
function backShops(p: Platform, back: string[]) {
  S.drafts.forEach((d) => { const w = (d as Was).shopWas; if (d.platform === p && w && !d.shop && back.includes(w)) { d.shop = w; delete (d as Was).shopWas; } });
}

export function connectShop(p: Platform) { openConnect(p, () => render()); }
/** 断开整个平台（最后一个账号也断了） */
export function disconnectShop(p: Platform) {
  const all = acctsOf(p);
  if (all.length > 1) { disconnectAcct(p, all[0]!); return; }
  const shopName = S.conn[p]?.shop || p;
  // 列出这家店已定时的场次：断开后它们开不了，会标成「待修改」
  const aff = S.drafts.filter((d) => d.platform === p && d.live === "scheduled");
  const extra: Record<string, string> = aff.length ? { n: String(aff.length), list: aff.map((d) => d.name).join("、") } : {};
  openConfirm("disc", { platform: PN(p), shop: shopName, ...extra }, () => {
    const x = A(), pool = new Set((x.accts?.[p] || []).flatMap((a) => a.shops.map((o) => o.shop)));
    if (S.extraShops?.[p]) S.extraShops[p] = S.extraShops[p]!.filter((o) => !pool.has(o.shop));
    if (x.accts) delete x.accts[p];
    if (x.offShops) delete x.offShops[p];
    S.conn[p] = null; save(); render(); toast(m("library.conn.disconnected", { p: PN(p) }));
  });
}
function disconnectAcct(p: Platform, a: Acct) {
  if (acctsOf(p).length <= 1) { disconnectShop(p); return; }
  const names = a.shops.map((o) => o.shop);
  const aff = S.drafts.filter((d) => d.platform === p && d.live === "scheduled" && d.shop && names.includes(d.shop));
  const extra: Record<string, string> = aff.length ? { n: String(aff.length), list: aff.map((d) => d.name).join("、") } : {};
  openConfirm("disc", { platform: PN(p), shop: names.join("、"), ...extra }, () => {
    const x = A();
    if (a.id === "main") { x.offShops = x.offShops || {}; x.offShops[p] = [...(x.offShops[p] || []), ...names]; }
    else {
      x.accts![p] = x.accts![p]!.filter((y) => y.id !== a.id);
      if (S.extraShops?.[p]) S.extraShops[p] = S.extraShops[p]!.filter((o) => !names.includes(o.shop));
    }
    dropShops(p, names);
    save(); render(); toast(m("library.conn.acctOff", { name: a.name }));
  });
}
registerAction("connect", (p) => connectShop(p as Platform));
registerAction("disconnect", (p) => disconnectShop(p as Platform));

/* ---------- 添加账号：去平台授权 → 等回来 → 勾选这个账号下要关联的店铺 ---------- */
const AD = { p: "Shopee" as Platform, step: "go" as "go" | "wait" | "pick", sel: [] as string[], fresh: "" };
function openAdd(p: Platform) {
  const go = () => { AD.p = p; AD.step = "go"; AD.sel = []; openModal(() => <AddAcct />, "sm"); };
  if (p === "TikTok" && S.runtime === "web") openDesktopHandoff("tiktok_auth", go); else go();
}
function AddAcct() {
  useVersion();
  const { t } = useTx();
  const p = AD.p, nx = nextAcct(p);
  const auth = () => {
    AD.step = "wait"; redrawOverlay();
    setTimeout(() => { if (AD.step !== "wait") return; AD.step = "pick"; AD.sel = nx ? nx.shops.map((o) => o.shop) : []; redrawOverlay(); }, 1300);
  };
  const add = () => {
    if (!nx) return;
    const x = A(), chosen = nx.shops.filter((o) => AD.sel.includes(o.shop));
    // 主账号重新授权：拿到的是新授权，过期提醒一并消掉
    if (nx.name === MAIN[p]) { if (x.offShops) x.offShops[p] = (x.offShops[p] || []).filter((s) => !AD.sel.includes(s)); if (p === "Shopee") S.shopeeRefreshed = true; else S.ttRelogged = true; AD.fresh = "main"; }
    else {
      const id = "a" + Date.now().toString(36);
      x.accts = x.accts || {}; x.accts[p] = [...(x.accts[p] || []), { id, name: nx.name, shops: chosen }];
      S.extraShops = S.extraShops || {}; S.extraShops[p] = [...(S.extraShops[p] || []), ...chosen];
      AD.fresh = id;
    }
    backShops(p, AD.sel);
    save(); closeOverlay(); render();
    toast(m("library.conn.acctAdded", { p: PN(p), name: nx.name }));
    setTimeout(() => { AD.fresh = ""; }, 1600);
  };
  const tog = (s: string) => { AD.sel = AD.sel.includes(s) ? AD.sel.filter((x) => x !== s) : [...AD.sel, s]; redrawOverlay(); };
  return (
    <>
      <div className="modal-h">
        <div className="row" style={{ gap: 12 }}><PlatMark name={p} size={26} /><h2 style={{ fontSize: 19 }}>{t("library.conn.addTitle", { p: PN(p) })}</h2></div>
        <button className="btn sm icon ghost" onClick={() => { AD.step = "go"; closeOverlay(); }} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b cn-add" key={AD.step}>
        {AD.step === "go" ? (
          <>
            <p className="cn-add-p">{t("library.conn.addSub", { p: PN(p) })}</p>
            <div className="notice"><Icon n="shield" /><div>{t("demo.v15.oauth_safe")}</div></div>
          </>
        ) : AD.step === "wait" ? (
          <div className="cn-wait"><span className="kn-spin" /><span>{t("library.conn.waiting", { p: PN(p) })}</span></div>
        ) : nx ? (
          <>
            <div className="cn-found"><Av name={nx.name} shops={nx.shops} /><div><b data-no-i18n="1">{nx.name}</b><span className="muted small">{t("library.conn.foundN", { n: nx.shops.length })}</span></div></div>
            <div className="cn-pick">
              {nx.shops.map((o, i) => { const on = AD.sel.includes(o.shop); return (
                <button key={o.shop} className={`cn-po ${on ? "on" : ""}`} style={stag(i)} role="checkbox" aria-checked={on} onClick={() => tog(o.shop)}>
                  <span className="cn-cb"><Icon n="check" /></span>
                  <b data-no-i18n="1">{o.shop}</b><span className="muted small" data-no-i18n="1">{o.region}</span>
                </button>
              ); })}
            </div>
          </>
        ) : (
          <div className="notice warn"><Icon n="info" /><div>{t("library.conn.already")}</div></div>
        )}
      </div>
      <div className="modal-f">
        <button className="btn sm" onClick={() => { AD.step = "go"; closeOverlay(); }}>{t("demo.v15.btn_cancel")}</button>
        {AD.step === "pick" && !nx ? <button className="btn sm primary" onClick={() => { AD.step = "go"; redrawOverlay(); }}>{t("library.conn.another")}</button>
          : AD.step === "pick" ? <button className="btn sm primary" disabled={!AD.sel.length} onClick={add}>{t("library.conn.addN", { n: AD.sel.length })}</button>
          : <button className="btn sm primary" disabled={AD.step === "wait"} onClick={auth}>{AD.step === "wait" ? <><span className="kn-spin w" />{t("library.conn.waitBtn")}</> : t("library.conn.goAuth", { p: PN(p) })}</button>}
      </div>
    </>
  );
}

/* ---------- 页面 ---------- */
const TINTS = ["rgb(236 229 216)", "rgb(222 233 226)", "rgb(226 230 241)", "rgb(240 226 226)", "rgb(232 228 240)"];
/** 头像：取第一家店铺的品牌名首字母（Juniper Kids · Singapore → JK） */
function Av({ name, shops }: { name: string; shops: ShopOption[] }) {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const ab = (shops[0]?.shop || name).split("·")[0]!.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
  return <span className="cn-av" style={{ background: TINTS[h % TINTS.length] }} data-no-i18n="1">{ab}</span>;
}

function AcctRow({ p, a, i }: { p: Platform; a: Acct; i: number }) {
  const st = useApp();
  const { t } = useTx();
  const main = a.id === "main";
  // 和侧栏的提醒一致：老用户的 Shopee 授权 3 天后过期，刷新后恢复正常；TikTok 登录过期要重新登录
  const exp = main && p === "Shopee" && st.persona === "returning" && !st.shopeeRefreshed;
  const out = main && p === "TikTok" && ttExpired();
  const more = main ? newShopsOf(p) : [];
  const menu = (el: Element) => openMenu(el, [
    ...(more.length ? [{ label: <><Icon n="plus" />{t("builder.pf.linkNew")}</>, on: () => openConnect(p, () => render(), true) }, "-" as const] : []),
    { label: <><Icon n="power" />{t("library.conn.disconnect")}</>, danger: true, on: () => disconnectAcct(p, a) },
  ]);
  return (
    <div className={`cn-acct ${AD.fresh === a.id && AD.p === p ? "fresh" : ""}`} style={stag(i)}>
      <Av name={a.name} shops={a.shops} />
      <div className="cn-who">
        <b data-no-i18n="1">{a.name}</b>
        <span className={`cn-st ${out ? "bad" : exp ? "warn" : "ok"}`}><i />{t(out ? "library.conn.signedOut" : exp ? "library.conn.exp3" : "library.conn.valid")}</span>
      </div>
      <div className="cn-shops">{a.shops.map((o) => <span key={o.shop} className="cn-shop" data-no-i18n="1"><Icon n="store" />{o.shop}</span>)}</div>
      <div className="cn-act">
        {out ? <button className="btn sm primary" onClick={() => relogin()}>{t("library.conn.relogin")}</button>
          : <button className={`btn sm ${exp ? "primary" : ""}`} onClick={() => { if (exp) { S.shopeeRefreshed = true; save(); render(); } toast(m("library.conn.refreshed")); }}>{t("library.conn.refresh")}</button>}
        <button className="btn sm icon ghost" aria-label={t("library.conn.more")} onClick={(e) => menu(e.currentTarget)}><Icon n="more" /></button>
      </div>
    </div>
  );
}

export function ConnectionsPage() {
  useApp();
  const { t } = useTx();
  return (
    <Shell active="connections">
      <div className="page pg-narrow">
        <div className="page-head"><div><h1 className="h-page">{t("shell.nav.connections")}</h1></div></div>
        <div className="cn-list">
          {(["Shopee", "TikTok"] as Platform[]).map((p, i) => {
            const list = acctsOf(p);
            const caps = [t("library.conn.import"), t("library.conn.streaming"), t(p === "Shopee" ? "library.conn.scheduled" : "library.conn.nowOnly")];
            return (
              <section className={`card cn-pf ${list.length ? "" : "off"}`} key={p} style={stag(i * 2)}>
                <header className="cn-pf-h">
                  <span className="cn-mark"><PlatMark name={p} size={24} /></span>
                  <div className="grow">
                    <b className="h-card">{PN(p)}</b>
                    <span className="cn-caps">{caps.map((x) => <span key={x}>{x}</span>)}</span>
                  </div>
                  {list.length > 1 ? <span className="cn-n">{t("library.conn.nAccts", { n: list.length })}</span> : null}
                  {list.length ? <button className="btn" onClick={() => openAdd(p)}><Icon n="plus" />{t("library.conn.add")}</button>
                    : <button className="btn primary" onClick={() => connectShop(p)}>{t("library.conn.connect", { p: PN(p) })}</button>}
                </header>
                {list.length ? <div className="cn-accts">{list.map((a, j) => <AcctRow key={a.id} p={p} a={a} i={j} />)}</div> : null}
              </section>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}
