"use client";

/* 开播过程（原型 Step 7「3. 开播」后半段）：点开播后进中控，按平台分步推进；Fails once 时在可失败的那一步停下，单步重试。
   入口 beginLive(d)：由开播检查（sections 模块的 startLive 决策）调用，也登记成动作 s7Begin:<id>。
   开播成功 / 失败会往通知里写一条；不在这场的中控页时，右上角再弹一张卡（NtCard）。 */
import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { m, type Msg, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { registerRoot } from "../../lib/slots";
import { bagCount, WHY_KEY, whyMsg } from "../../lib/model";
import { draftOf, now, render, repaint, S, save } from "../../lib/store";
export { whyMsg };
import type { Draft } from "../../lib/types";
import { CTL, CT } from "./state";

export const PF = (d: Draft): "Shopee" | "TikTok" => (d.platform === "TikTok" ? "TikTok" : "Shopee");
export const isLive = (d: Draft | undefined) => !!d && (d.live === "live" || d.live === "preparing");
type Stream = { mode: "obs" | "rtmp"; url: string; key: string };
export const streamOf = (d: Draft) => (d.stream = Object.assign({ mode: "obs", url: "", key: "" }, d.stream as Stream)) as Stream;
export const curDraft = () => { const [a, b] = route(); return a === "builder" || a === "control" ? draftOf(b) : undefined; };

type Step = { id: string; t: (d: Draft) => Msg; ok: (d: Draft) => Msg; run?: Msg; wait?: number; fail?: { why: string; fix: Msg; act: string } };
const k = (x: string) => m("control.steps." + x);
export const STEPS: Record<"Shopee" | "TikTok", Step[]> = {
  Shopee: [
    { id: "auth", t: () => k("auth"), ok: () => k("authOk") },
    { id: "create", t: () => k("create"), ok: (d) => (d.sessionId ? k("createOwn") : m("control.steps.createOk", { sid: d.prep!.sid })) },
    { id: "bag", t: () => k("bag"), ok: (d) => (d.bag === false ? k("skipped") : m("control.steps.bagOk", { n: bagCount(d) })) },
    { id: "warm", t: () => k("warm"), ok: () => k("warmOk"), fail: { why: "The voice service didn’t respond in time", fix: k("retryStep"), act: "s7Retry" } },
    { id: "push", t: () => k("push"), ok: () => k("pushOk") },
    { id: "start", t: () => k("start"), ok: (d) => (d.testLive ? k("startTest") : k("startOk")) },
  ],
  TikTok: [
    { id: "client", t: () => k("client"), ok: () => k("clientOk"), fail: { why: "Your TikTok sign-in expired", fix: k("signAgain"), act: "s7Resign" } },
    { id: "warm", t: () => k("warm"), ok: () => k("warmOk") },
    { id: "push", t: (d) => (streamOf(d).mode === "obs" ? k("obs") : k("rtmp")), ok: (d) => (streamOf(d).mode === "obs" ? k("obsOk") : k("rtmpOk")) },
    { id: "room", t: () => k("room"), run: k("roomRun"), wait: 3, ok: (d) => m("control.steps.roomOk", { room: d.prep!.room }) },
  ],
};
export const stepsOf = (d: Draft) => STEPS[PF(d)];
const WHY_ZH: Record<string, string> = { voice: "口播服务没有及时响应", signin: "TikTok 登录已失效" };

export function subOf(d: Draft, s: Step, i: number): Msg {
  const P = d.prep!;
  if (i < P.i) return s.ok(d);
  if (i === P.i) return P.fail ? whyMsg(s.fail!.why) : s.run || k("working");
  return k("waiting");
}

/* ---------- 推进 ---------- */
let TK: ReturnType<typeof setInterval> | null = null;
/* 原型 paint：准备步骤在原地更新，不整页重绘（不会关掉菜单、打断试听）；页面上没有步骤列表时才整页画 */
let prepVer = 0;
const prepSubs = new Set<() => void>();
export const usePrep = () => useSyncExternalStore((f) => { prepSubs.add(f); return () => { prepSubs.delete(f); }; }, () => prepVer, () => prepVer);
function paint(d: Draft) {
  if (!onCtl(d)) return;
  if (!document.querySelector("[data-s7prep]")) { render(); return; }
  prepVer++; prepSubs.forEach((f) => f());
}
export function tickStart() { if (!TK) TK = setInterval(tick, 900); }
const onCtl = (d: Draft) => route()[0] === "control" && route()[1] === d.id;
function tick() {
  const list = S.drafts.filter((d) => d.live === "preparing" && d.prep);
  if (!list.length) { clearInterval(TK!); TK = null; return; }
  list.forEach((d) => {
    const P = d.prep!, st = stepsOf(d), s = st[P.i]!;
    P.n++;
    if (P.n < (s.wait || (P.i % 2 ? 2 : 1))) { paint(d); return; }
    if (S.s7fail && s.fail && !P.tried[s.id]) return failStep(d, s);
    P.at[P.i] = now(); P.i++; P.n = 0;
    if (P.i >= st.length) return done(d);
    save(d); paint(d);
  });
}
function failStep(d: Draft, s: Step) {
  const P = d.prep!; P.fail = s.id; d.live = "error"; d.error = s.fail!.why;
  save(d); notify(d, false, s.fail!.why);
  // 不在这场的中控页：列表、编辑页顶栏上的「开播中」跟着变（别的场次的中控页不动，免得打断正在打的字）
  if (onCtl(d)) render(); else if (route()[0] !== "control") repaint();
}
function done(d: Draft) {
  d.live = "live"; d.liveStart = now(); CTL.idx = 0; CTL.paused = false; d.reviewed = true; S.firstLive = true;
  CT.did = null;
  save(d); notify(d, true);
  if (onCtl(d)) {
    const r = document.getElementById("phone")?.getBoundingClientRect();
    CTL.from = r && r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
    CTL.enter = true; render();
  } else if (route()[0] !== "control") repaint();
}
export function beginLive(d: Draft) {
  const r = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
  d.prep = { i: 0, n: 0, fail: null, tried: {}, t0: now(), at: [], sid: "LS-" + r(6), room: `7314 ${r(4)} ${r(4)}` };
  d.live = "preparing"; d.error = "";
  // 开播后「上一场的建议」就过时了
  delete d.tips;
  save(d); closeOverlay(true); go("#/control/" + d.id); tickStart();
}

/* ---------- 通知 ---------- */
type Nt = { id: string; ok: boolean; did: string; name: string; why?: string; out?: boolean } | null;
let nt: Nt = null;
const ntSubs = new Set<() => void>();
const ntEmit = () => ntSubs.forEach((f) => f());
let ntTimer: ReturnType<typeof setTimeout> | undefined;
function notify(d: Draft, ok: boolean, why?: string) {
  const pf = PF(d);
  S.notifications = S.notifications || [];
  const wk = why ? WHY_KEY[why] : "";
  S.notifications.unshift({
    id: "n_" + Math.random().toString(36).slice(2, 7), type: ok ? "launch_ok" : "launch_err", read: onCtl(d), time: "Just now",
    titleEn: ok ? `You’re live on ${pf} · ${d.name}` : `${d.name} didn’t start`, titleZh: ok ? `已在 ${pf} 开播 · ${d.name}` : `${d.name} 没开起来`,
    descEn: ok ? "Open live control to watch comments and switch products." : why || "", descZh: ok ? "打开中控看评论、切商品。" : (wk && WHY_ZH[wk]) || why || "", target: `#/control/${d.id}`,
  });
  save();
  if (onCtl(d)) { if (ok) toast(m("control.liveOn", { pf })); return; }
  nt = { id: Math.random().toString(36), ok, did: d.id, name: d.name, why };
  ntEmit();
  clearTimeout(ntTimer);
  const id = nt.id;
  ntTimer = setTimeout(() => { if (nt && nt.id === id) { nt = { ...nt, out: true }; ntEmit(); setTimeout(() => { if (nt && nt.id === id) { nt = null; ntEmit(); } }, 260); } }, 9000);
}
function ntClose() { if (!nt) return; const id = nt.id; nt = { ...nt, out: true }; ntEmit(); setTimeout(() => { if (nt && nt.id === id) { nt = null; ntEmit(); } }, 240); }

function NtCard() {
  const c = useSyncExternalStore((f) => { ntSubs.add(f); return () => ntSubs.delete(f); }, () => nt, () => null);
  const { t, tx } = useTx();
  // 刷新后接着跑没走完的开播
  useEffect(() => { if (S.drafts.some((d) => d.live === "preparing" && d.prep)) tickStart(); }, []);
  if (!c) return null;
  const pf = PF(draftOf(c.did) || ({ platform: "Shopee" } as Draft));
  return (
    <div className={`s7-nt ${c.ok ? "ok" : "bad"} ${c.out ? "out" : ""}`}>
      <span className="s7-nti"><Icon n={c.ok ? "radio" : "alert"} /></span>
      <div className="grow"><b>{c.ok ? t("control.liveOn", { pf }) : t("control.didntStartName", { name: c.name })}</b><span data-no-i18n="1">{c.ok ? c.name : tx(whyMsg(c.why || ""))}</span></div>
      <button className={`btn sm ${c.ok ? "primary" : ""}`} onClick={() => runAct(`s7NtGo:${c.did}`)}>{t(c.ok ? "common.pa.openControl" : "control.seeWhat")}</button>
      <button className="btn sm icon ghost" aria-label={t("common.close")} onClick={ntClose}><Icon n="close" /></button>
    </div>
  );
}
registerRoot(20, NtCard);

/* ---------- 弹窗 ---------- */
function ResignModal() {
  const { t } = useTx();
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 19 }}>{t("control.resign.title")}</h2></div><button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => closeOverlay()}><Icon n="close" /></button></div>
      <div className="modal-b"><ol className="s7-ol2"><li>{t("control.resign.l1")}</li><li>{t("control.resign.l2")}</li><li>{t("control.resign.l3")}</li></ol></div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button>
        <button className="btn primary" disabled={RS.busy} onClick={() => { RS.busy = true; redrawOverlay(); setTimeout(() => runAct("s7Retry"), 1000); }}>
          {RS.busy ? <><span className="s7-spin w" />{t("control.resign.reading")}</> : t("control.resign.done")}
        </button>
      </div>
    </>
  );
}
const RS = { busy: false };
function CancelModal() {
  const { t } = useTx();
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 19 }}>{t("control.cancel.title")}</h2></div>
      <div className="modal-b"><p className="muted">{t("control.cancel.sub")}</p></div>
      <div className="modal-f"><span className="grow" /><button className="btn" onClick={() => closeOverlay()}>{t("control.cancel.keep")}</button><button className="btn primary" onClick={() => runAct("s7CancelGo")}>{t("control.cancelStart")}</button></div>
    </>
  );
}

registerAction("s7Begin", (id) => { const d = draftOf(id); if (d) beginLive(d); });
registerAction("s7Retry", () => {
  const d = curDraft(); if (!d || !d.prep) return;
  const P = d.prep, s = stepsOf(d)[P.i]!; P.tried[s.id] = true; P.fail = null; P.n = 0; d.live = "preparing"; d.error = "";
  RS.busy = false;
  save(d); closeOverlay(true); render(); tickStart();
});
registerAction("s7Resign", () => { RS.busy = false; openModal(() => <ResignModal />, "sm s7-rsm"); });
registerAction("s7Cancel", () => openModal(() => <CancelModal />, "sm"));
registerAction("s7CancelGo", () => { const d = curDraft()!; d.live = "none"; d.prep = undefined; d.error = ""; save(d); closeOverlay(true); go(`#/builder/${d.id}/review`); toast(m("control.cancelled")); });
registerAction("s7Recheck", () => { const d = curDraft(); if (!d) return; d.live = "none"; d.error = ""; save(d); go(`#/builder/${d.id}/review`); setTimeout(() => runAct("s6Check"), 350); });
registerAction("s7NtGo", (id) => { nt = null; ntEmit(); (S.notifications || []).forEach((n) => { if (n.target === `#/control/${id}`) n.read = true; }); save(); go(`#/control/${id}`); });
registerAction("s7NtX", ntClose);

// 对照脚本用：window.__s7Begin("草稿名前缀", fail) 直接开播（原型里对应 S.s7fail = …; startLive(d)）
if (typeof window !== "undefined") (window as unknown as { __s7Begin: (name: string, fail?: boolean) => void }).__s7Begin = (name, fail) => {
  S.s7fail = !!fail; const d = S.drafts.find((x) => x.name.startsWith(name)); if (d) beginLive(d);
};
