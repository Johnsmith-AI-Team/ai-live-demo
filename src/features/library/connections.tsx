"use client";

/* Platform connections（原型 pages.js pageConnections；断开走 Step 0 二次确认） */
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { newShopsOf, shopsOf } from "../../lib/model";
import { toast } from "../../lib/overlay";
import { render, S, save, ttExpired, useApp } from "../../lib/store";
import type { Platform } from "../../lib/types";
import { openConfirm, openConnect, relogin } from "../shell/overlays";
import { Shell } from "../shell/shell";
import { Removed } from "./common";

export function connectShop(p: Platform) { openConnect(p, () => render()); }
export function disconnectShop(p: Platform) {
  const shop = S.conn[p]?.shop || p;
  // 列出这家店已定时的场次：断开后它们开不了，会标成「待修改」
  const aff = S.drafts.filter((d) => d.platform === p && d.live === "scheduled");
  const extra: Record<string, string> = aff.length ? { n: String(aff.length), list: aff.map((d) => d.name).join("、") } : {};
  openConfirm("disc", { platform: p, shop, ...extra }, () => { S.conn[p] = null; save(); render(); toast(m("library.conn.disconnected", { p })); });
}
registerAction("connect", (p) => connectShop(p as Platform));
registerAction("disconnect", (p) => disconnectShop(p as Platform));

export function ConnectionsPage() {
  const st = useApp();
  const { t } = useTx();
  return (
    <Shell active="connections">
      <div className="page pg-narrow">
        <div className="page-head"><div><h1 className="h-page">{t("shell.nav.connections")}</h1><p className="muted"><Removed /></p></div></div>
        <div className="grid-2">
          {(["Shopee", "TikTok"] as Platform[]).map((p) => {
            const c = st.conn[p];
            const pn = p === "TikTok" ? "TikTok Shop" : p;
            // 和侧栏的提醒一致：老用户的 Shopee 授权 3 天后过期，刷新后恢复正常
            const exp = !!c && p === "Shopee" && st.persona === "returning" && !st.shopeeRefreshed;
            // TikTok 登录过期：那场开播失败就是因为它，这里要能直接重新登录
            const out = p === "TikTok" && ttExpired();
            return (
              <div className="card pad" key={p}>
                <div className="between">
                  <div className="row"><PlatMark name={p} size={22} /><b className="h-card">{pn}</b></div>
                  {c ? out ? <span className="pill danger"><Icon n="alert" />{t("library.conn.signedOut")}</span> : exp ? <span className="pill warn"><Icon n="clock" />{t("library.conn.expSoon")}</span> : <span className="pill ok"><Icon n="check" />{t("library.conn.connected")}</span> : <span className="pill outline">{t("library.conn.notConnected")}</span>}
                </div>
                <div className="row" style={{ margin: "12px 0 4px", flexWrap: "wrap" }}>
                  {[t("library.conn.import"), t("library.conn.streaming"), t(p === "Shopee" ? "library.conn.scheduled" : "library.conn.nowOnly")].map((x) => <span className="tag" key={x}>{x}</span>)}
                </div>
                <p className="muted small" style={{ margin: "6px 0 16px" }}><Removed /></p>
                {c ? <>
                  <dl className="kv"><dt>{t("library.conn.shop")}</dt><dd><span className="conn-shops">{shopsOf(p).map((o) => <span key={o.shop} data-no-i18n="1">{o.shop}</span>)}</span></dd><dt>{t("library.conn.session")}</dt><dd className={exp || out ? "conn-exp" : ""}>{t(out ? "library.conn.signedOutSub" : exp ? "library.conn.expIn3" : "library.conn.valid")}</dd></dl>
                  <div className="row" style={{ marginTop: 16 }}>
                    {out ? <button className="btn sm primary" onClick={() => relogin()}>{t("library.conn.relogin")}</button>
                      : <button className={`btn sm ${exp ? "primary" : ""}`} onClick={() => { if (exp) { S.shopeeRefreshed = true; save(); render(); } toast(m("library.conn.refreshed")); }}>{t("library.conn.refresh")}</button>}
                    {newShopsOf(p).length ? <button className="btn sm" onClick={() => openConnect(p, () => render(), true)}><Icon n="plus" />{t("builder.pf.linkNew")}</button> : null}
                    <span className="grow" />
                    <button className="btn sm ghost danger" onClick={() => disconnectShop(p)}>{t("library.conn.disconnect")}</button>
                  </div>
                </> : <button className="btn primary" onClick={() => connectShop(p)}>{t("library.conn.connect", { p: pn })}</button>}
              </div>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}
