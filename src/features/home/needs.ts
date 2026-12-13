/* 首页「Needs you」和侧栏 Home 角标共用的待办口径
   原型 home.js 打底 + Step 1（未读的训练 / 审核结果）+ 整体复查（Fix script 改去商品和话术、说明改短） */
import { lb, m, type Msg } from "../../lib/i18n";
import { firstStep, flagged, fmtTime, readiness, scriptText, whyMsg } from "../../lib/model";
import { missed } from "../lists/shared";
import { SETUP_LATE } from "../shell/clock";
import { S } from "../../lib/store";

// 中文通知标题里夹着的纯英文片段（如主播名「Your avatar」）按数据标签翻译，与 r2 一致
// 直播名是商家数据，保持英文；其余英文片段（系统用语）走翻译
const zhMsg = (s: string): Msg => { const names = S.drafts.map((d) => d.name).join(" | "); return s.split(" · ").flatMap((x, i) => [...(i ? [" · "] : []), /^[A-Za-z ]+$/.test(x) && !names.includes(x) ? lb(x) : x]); };

export type NeedRow = { ic: string; tone: "danger" | "warn" | "ok"; t: Msg; s: Msg; b: Msg; act: string; p?: boolean; raw?: boolean };

export function homeNeeds(): NeedRow[] {
  const out: NeedRow[] = [];
  if (S.drafts.length) {
    S.drafts.filter((d) => d.live === "error").forEach((d) =>
      out.push(d.error === SETUP_LATE
        ? { ic: "alert", tone: "danger", t: m("home.needs.didntStart", { name: d.name }), s: whyMsg(d.error), b: m("common.pa.continueSetup"), act: `go:#/builder/${d.id}/${firstStep(d)}`, p: true }
        : { ic: "alert", tone: "danger", t: m("home.needs.didntStart", { name: d.name }), s: m("home.needs.sessionExpired", { platform: d.platform || "" }), b: m(d.platform === "TikTok" ? "home.needs.relogin" : "home.needs.reconnect"), act: d.platform === "TikTok" ? `relogin:${d.id}` : `qv:${d.id}`, p: true }));
    // 定时的场次还有没弄好的（比如店铺授权断开了）：到点会开不了
    const flaggedD = (d: (typeof S.drafts)[number]) => d.products.some((id) => d.scripts[id] && flagged(scriptText(d.scripts[id])).length);
    S.drafts.filter((d) => d.live === "scheduled" && !readiness(d).ready && !flaggedD(d)).forEach((d) =>
      out.push({ ic: "calendar", tone: "warn", t: m("home.needs.schedFix", { name: d.name }), s: readiness(d).first?.st.msg || m("home.needs.fixBefore"), b: m("common.pa.continueSetup"), act: `go:#/builder/${d.id}/${firstStep(d)}` }));
    // 会议议题 4：TikTok 过了计划时间还没开播
    S.drafts.filter(missed).forEach((d) =>
      out.push({ ic: "clock", tone: "warn", t: m("home.needs.missed", { name: d.name }), s: m("lists.missedAt", { time: fmtTime(d.planTime) }), ...(readiness(d).ready ? { b: m("lists.pl.goNow"), act: `go:#/builder/${d.id}/launch` } : { b: m("common.pa.continueSetup"), act: `go:#/builder/${d.id}/${firstStep(d)}` }) }));
    S.drafts.filter((d) => d.products.some((id) => d.scripts[id] && flagged(scriptText(d.scripts[id])).length)).forEach((d) =>
      out.push({ ic: "edit", tone: "warn", t: m("home.needs.flagged", { name: d.name }), s: m("home.needs.fixBefore"), b: m("home.needs.fixScript"), act: `go:#/builder/${d.id}/products` }));
    if (S.kind === "returning" && S.conn.Shopee && !S.shopeeRefreshed) out.push({ ic: "store", tone: "warn", t: m("shell.nav.expiring"), s: m("home.needs.shopeeNeedsIt"), b: m("home.needs.renew"), act: "go:#/connections" });
  }
  (S.notifications || []).filter((n) => !n.read && n.type === "avatar_ready" && n.id !== "n_trial").forEach((n) => {
    out.push({ ic: "sparkle", tone: "ok", t: { k: "home.needs.notif", v: { en: n.titleEn, zh: zhMsg(n.titleZh) } }, s: { k: "home.needs.notif", v: { en: n.descEn, zh: zhMsg(n.descZh) } }, b: m("home.needs.open"), act: `v15NotifGo:${n.id}` });
  });
  return out;
}
