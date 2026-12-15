"use client";

/* 编辑页各节 + 开播链路（原型 builder*.js + v15-s5 / s6 / s7 里编辑页与开播相关的部分）
   各节组件只渲染内容区 .in4 里的东西（节标题 .h4 + 正文）；main.m4 / .in4 外框、底部按钮、直播中横幅由编辑页外壳渲染。 */
import { useSyncExternalStore } from "react";
import { registerAction, runAct } from "../../lib/actions";
import { m } from "../../lib/i18n";
import { toast } from "../../lib/overlay";
import { go, useRoute } from "../../lib/router";
import { registerRoot } from "../../lib/slots";
import { draftOf, onBeforeRender, render, S, save } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { cur, defStart, draftScript, restoreLocal, UI } from "./core";
import { InteractSection, openGen, openImp } from "./interact";
import { PlatformSection, openEnds } from "./platform";
import { b2script, connectFor, moveProd, ProductsSection, ScriptsSection } from "./products";
import { openBatchAi, openComp, openMatch, openPick, openStrat, openTimeline } from "./product-overlays";
import { cancelSchedule, openAdvisor, openBuy, openChecks, openGoLive, openNowInstead, startLive } from "./golive";
import { openPreview } from "./preview";
import { LaunchSection, ReviewSection } from "./review";

export type SectionProps = { d: Draft; view?: string };
export { PlatformSection, ProductsSection, ScriptsSection, InteractSection, ReviewSection, LaunchSection };
export { openPreview, openGoLive, openChecks, startLive, openNowInstead, cancelSchedule, openEnds, connectFor };
/** 原型 S5X.draftScript：商品页带入新建时复用 */
export { draftScript };

/* 本地新建的商品在 S 载入后补回商品表（只做一次） */
let restored = false;
onBeforeRender("restore", () => { if (restored || !S) return; restored = true; restoreLocal(); });

/* ---------- 跨模块动作（列表、通知、中控、外壳按名字调用） ---------- */
const withDraft = (f: (d: Draft) => void) => () => { const d = cur(); if (d) f(d); };
registerAction("launch", () => openChecks());
registerAction("s6Check", () => openChecks());
registerAction("s6Buy", () => openBuy());
registerAction("s6Gen", () => openGen());
registerAction("s6Imp", () => openImp());
registerAction("s6Advisor", () => openAdvisor());
registerAction("b4cancel", withDraft(cancelSchedule));
registerAction("s5Pick", () => openPick());
registerAction("s5AiAll", () => openBatchAi());
registerAction("s5Comp", () => openComp());
registerAction("s5Strat", () => openStrat());
registerAction("s5Match", (a) => openMatch(a === "clips" ? () => runAct("s3Clips") : undefined));
registerAction("s5Timeline", () => openTimeline());
registerAction("b2add", () => openPick());
registerAction("b2script", (pid) => b2script(pid));
registerAction("scriptSel", (pid) => { UI.sel = pid; render(); });
// 旧的页签动作：商品、话术已拆成两节，按节跳转
registerAction("b2tab", (a) => { const [k, v] = a.split(":"); const d = cur(); if (k === "products" && d) go(`#/builder/${d.id}/${v === "scripts" ? "scripts" : "products"}`); });
registerAction("connectFor", (id) => { const d = draftOf(id); if (d) connectFor(d); });
registerAction("moveProd", (a) => { const d = cur(); if (!d) return; const [i, dir] = a.split(":").map(Number); moveProd(d, i!, dir!); });
registerAction("s7Ends", withDraft(openEnds));
registerAction("timing", (v) => {
  const d = cur(); if (!d) return;
  if (d.live === "live" || d.live === "preparing") { toast(m("launch.lock.pf")); return; }
  d.timingSet = true; d.timing = v === "schedule" ? "schedule" : "now"; if (v === "schedule" && !d.time) d.time = defStart(d); save(d); render();
});


/* ---------- 对照用：编辑页外壳还没迁完时，window.__cHarness = 1 后在页面外挂一份内容区 ---------- */
const harnessSubs = new Set<() => void>();
if (typeof window !== "undefined") Object.assign(window, { __runAct: runAct, __cHarnessOn: () => { (window as unknown as { __cHarness: number }).__cHarness = 1; harnessSubs.forEach((f) => f()); } });
function Harness() {
  const on = useSyncExternalStore((f) => { harnessSubs.add(f); return () => harnessSubs.delete(f); }, () => !!(window as unknown as { __cHarness?: number }).__cHarness, () => false);
  const r = useRoute();
  if (!on || r[0] !== "builder") return null;
  const d = draftOf(r[1]); if (!d) return null;
  const sec = r[2] || "platform";
  const C = sec === "platform" ? PlatformSection : sec === "products" ? ProductsSection : sec === "scripts" ? ScriptsSection : sec === "interact" ? InteractSection : sec === "review" || sec === "launch" ? ReviewSection : null;
  if (!C) return null;
  return <div style={{ position: "fixed", inset: 0, zIndex: 5, overflow: "auto", background: "rgb(255 255 255)" }}><main className="m4"><div className="in4"><C d={d} view={r[3]} /></div></main></div>;
}
registerRoot(99, Harness);
