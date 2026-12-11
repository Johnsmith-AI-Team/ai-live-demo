"use client";

/* Step 8 评审演示：演示面板顶部 4 个一键入口 + 右下角导览卡（跟着路由点亮当前步，只往前走，可点某一步手动定位） */
import { useEffect, useReducer } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { useTx } from "../../lib/i18n";
import { closeOverlay, currentOverlay } from "../../lib/overlay";
import { go, useRoute } from "../../lib/router";
import { registerDemoSection, registerRoot } from "../../lib/slots";
import { render, resetTo, S, save, useApp } from "../../lib/store";
import type { Persona } from "../../lib/types";

type Hit = RegExp | ((h: string) => boolean);
type Tour = { k: number; persona: Persona; prep?: () => void; start: () => string; steps: [string, Hit][] };

const ovCls = () => currentOverlay()?.cls || "";
const FS = () => S.drafts.find((x) => /^Flash sale/.test(x.name));
const TOURS: Tour[] = [
  { k: 1, persona: "new_self", start: () => "#/signup",
    steps: [["s1_1", /^#\/(signup|welcome)/], ["s1_2", /^#\/home/], ["s1_3", /^#\/builder\/[^/]+\/avatar/], ["s1_4", /^#\/builder\/[^/]+\/products/], ["s1_5", () => /s6-ckm/.test(ovCls())], ["s1_6", () => /s6-buym/.test(ovCls())]] },
  { k: 2, persona: "returning", start: () => "#/live",
    steps: [["s2_1", /^#\/live/], ["s2_2", /\/products$/], ["s2_3", /\/visuals$/], ["s2_4", /\/interact$/], ["s2_5", () => /prev|s6-pv/.test(ovCls())]] },
  { k: 3, persona: "returning", prep: () => { S.s7fail = true; const t = S.drafts.find((x) => x.live === "live"); if (t) t.live = "ended"; },
    start: () => `#/builder/${(S.drafts.find((x) => x.name.startsWith("Slow")) || S.drafts[0])!.id}/review`,
    steps: [["s3_1", /^#\/builder\/[^/]+\/review/], ["s3_2", /^#\/control/], ["s3_3", (h) => !!FS() && h.includes(FS()!.id)],
      ["s3_4", (h) => !!FS() && (/s7-hom/.test(ovCls()) || (S.runtime === "electron" && h.includes(FS()!.id)))],
      ["s3_5", (h) => !!FS() && FS()!.live === "live" && h.startsWith("#/control/" + FS()!.id)]] },
  { k: 4, persona: "returning", prep: () => { S.s7fail = true; }, start: () => `#/control/${(S.drafts.find((x) => x.live === "live") || S.drafts[0])!.id}`,
    steps: [["s4_1", /^#\/control/], ["s4_2", /^#\/builder/], ["s4_3", () => /s7-end/.test(ovCls())], ["s4_4", /^#\/result/],
      ["s4_5", (h) => h.startsWith("#/result") && !!document.querySelector("#s7un textarea:focus, #s7un .on")]] },
];
const hit = (r: Hit, h: string) => (typeof r === "function" ? !!r(h) : r.test(h));

// 导览进度（模块内）：k 当前导览；pin 已走到的步，只往前走
const T = { k: -1, min: false, pin: -1 };
// 刚结束的导览：卡片先播 0.22s 退场再移除（原型 .out）
let leavingK = 0;
const tk = () => { if (T.k < 0) T.k = Number(S?.s8tour || 0); return T.k; };
const subs = new Set<() => void>();
const redraw = () => subs.forEach((f) => f());

function tourStart(k: number) {
  const t = TOURS.find((x) => x.k === k); if (!t) return;
  resetTo(t.persona);
  S.runtime = "web"; S.s7fail = false;
  t.prep?.();
  leavingK = 0; T.k = t.k; T.min = false; T.pin = -1; S.s8tour = t.k;
  save(); closeOverlay(true);
  // 收起演示面板，别挡导览卡
  document.querySelector<HTMLButtonElement>(".v15-demo-card > .between .btn")?.click();
  const h = t.start();
  if (location.hash === h) render(); else go(h);
  redraw();
}
registerAction("s8Tour", (k) => tourStart(Number(k)));
registerAction("s8TEnd", () => { leavingK = T.k; setTimeout(() => { leavingK = 0; redraw(); }, 220); T.k = 0; S.s8tour = 0; S.s7fail = false; save(); redraw(); render(); });
registerAction("s8TMin", () => { T.min = !T.min; redraw(); });
registerAction("s8TStep", (i) => { T.pin = Number(i); redraw(); });

/* ---------- 演示面板里的入口 ---------- */
function DemoTours() {
  useApp();
  const { t } = useTx();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { subs.add(bump); return () => { subs.delete(bump); }; }, []);
  return (
    <div className="v15-demo-sec s8-dsec">
      <span className="v15-demo-lbl">{t("tours.reviewDemo")}</span>
      <div className="s8-tours">
        {TOURS.map((x) => <button key={x.k} className={`s8-tb ${tk() === x.k ? "on" : ""}`} onClick={() => runAct(`s8Tour:${x.k}`)}><span>{x.k}</span>{t(`tours.n${x.k}`)}</button>)}
      </div>
    </div>
  );
}
registerDemoSection("top", 10, DemoTours);

/* ---------- 导览卡 ---------- */
function TourCard() {
  useApp();
  useRoute();
  const { t } = useTx();
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    subs.add(bump);
    // 弹层开关、聚焦变化（导览 4 的最后一步）时重新判断
    const ov = document.getElementById("overlay");
    const mo = new MutationObserver(() => setTimeout(bump, 0));
    if (ov) mo.observe(ov, { childList: true, subtree: false, attributes: true, attributeFilter: ["class"] });
    const onFocus = () => { if (T.k === 4) setTimeout(bump, 0); };
    document.addEventListener("focusin", onFocus);
    return () => { subs.delete(bump); mo.disconnect(); document.removeEventListener("focusin", onFocus); };
  }, []);
  const k = tk();
  const tour = TOURS.find((x) => x.k === k);
  const cur = tour || (leavingK ? TOURS.find((x) => x.k === leavingK) : undefined);
  // 按当前地址和弹层点亮步骤；只往前走（要回头就点左边的步骤）
  let pin = T.pin;
  if (tour) {
    const h = location.hash;
    tour.steps.forEach(([, r], i) => { if (i > T.pin && hit(r, h)) pin = Math.max(pin, i); });
  }
  useEffect(() => { if (tour) T.pin = pin; });
  if (!cur) return null;
  const curI = Math.max(0, pin);
  return createPortal(
    <div id={tour ? "s8tour" : undefined} className={`s8-tour ${T.min ? "min" : ""} ${tour ? "" : "out"}`}>
      <div className="s8-th">
        <span className="s8-tn">{cur.k}</span>
        <div className="grow"><span className="s8-tl">{t("tours.reviewDemo")}</span><b>{t(`tours.n${cur.k}`)}</b></div>
        <button className="btn xs icon ghost" onClick={() => runAct("s8TMin")} aria-label={t("tours.minimize")}><Icon n={T.min ? "chevd" : "chev"} /></button>
        <button className="btn xs icon ghost" onClick={() => runAct("s8TEnd")} aria-label={t("tours.end")}><Icon n="close" /></button>
      </div>
      <ol className="s8-ts">
        {cur.steps.map(([s], i) => (
          <li key={i} className={i === curI ? "now" : i < curI ? "done" : ""} onClick={() => runAct(`s8TStep:${i}`)}>
            <span>{i < curI ? <Icon n="check" /> : i + 1}</span>{t(`tours.${s}`)}
          </li>
        ))}
      </ol>
      <div className="s8-tf">
        <span className="small muted">{t("tours.stepOf", { i: curI + 1, n: cur.steps.length })}</span>
        <button className="btn xs ghost" onClick={() => runAct(`s8Tour:${cur.k}`)}><Icon n="refresh" />{t("tours.restart")}</button>
      </div>
    </div>,
    document.body,
  );
}
registerRoot(10, TourCard);
