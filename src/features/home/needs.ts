/* 首页「Needs you」和侧栏 Home 角标共用的待办口径
   原型 home.js 打底 + Step 1（未读的训练 / 审核结果）+ 整体复查（Fix script 改去商品和话术、说明改短） */
import { m, type Msg } from "../../lib/i18n";
import { flagged, scriptText } from "../../lib/model";
import { S } from "../../lib/store";

export type NeedRow = { ic: string; tone: "danger" | "warn" | "ok"; t: Msg; s: Msg; b: Msg; act: string; p?: boolean; raw?: boolean };

export function homeNeeds(): NeedRow[] {
  const out: NeedRow[] = [];
  if (S.drafts.length) {
    S.drafts.filter((d) => d.live === "error").forEach((d) =>
      out.push({ ic: "alert", tone: "danger", t: m("home.needs.didntStart", { name: d.name }), s: m("home.needs.sessionExpired", { platform: d.platform || "" }), b: m("home.needs.reconnect"), act: `qv:${d.id}`, p: true }));
    S.drafts.filter((d) => d.products.some((id) => d.scripts[id] && flagged(scriptText(d.scripts[id])).length)).forEach((d) =>
      out.push({ ic: "edit", tone: "warn", t: m("home.needs.flagged", { name: d.name }), s: m("home.needs.fixBefore"), b: m("home.needs.fixScript"), act: `go:#/builder/${d.id}/products` }));
    if (S.kind === "returning" && S.conn.Shopee) out.push({ ic: "store", tone: "warn", t: m("shell.nav.expiring"), s: m("home.needs.shopeeNeedsIt"), b: m("home.needs.renew"), act: "go:#/connections" });
  }
  (S.notifications || []).filter((n) => !n.read && n.type === "avatar_ready" && n.id !== "n_trial").forEach((n) => {
    out.push({ ic: "sparkle", tone: "ok", t: { k: "home.needs.notif", v: { en: n.titleEn, zh: n.titleZh } }, s: { k: "home.needs.notif", v: { en: n.descEn, zh: n.descZh } }, b: m("home.needs.open"), act: `v15NotifGo:${n.id}` });
  });
  return out;
}
