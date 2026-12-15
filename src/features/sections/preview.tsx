"use client";

/* 随时预览（原型 v15-s6 第 3 节）：弹窗（本机预览 / 手机扫码、安全区、按句试播 + 朗读、商品与声音 / 测试评论）
   和悬浮小窗（挂在页面之外，切节跟着刷新，离开编辑页自动收起）。关预览弹窗时停止试播（缩成小窗除外） */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { INTERACTION_MODES, samplesOf } from "../../lib/data";
import { useTx } from "../../lib/i18n";
import { customVis, prodOf, voiceOf } from "../../lib/model";
import { runAct } from "../../lib/actions";
import { hero, morphOpen } from "../../lib/morph";
import { closeOverlay, currentOverlay, dismissOverlay, onClose, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { go, route, useRoute } from "../../lib/router";
import { registerRoot } from "../../lib/slots";
import { byId, repaint, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Phone } from "../control/bits";
import { cur, pvLines, pvQueue, reduceM } from "./core";
import { fromProduct } from "../control/reply";
import { compose, edit, qaOf, rulesOf, s6 } from "./interact";
import { PImg, Sw } from "./ui";
import { m } from "../../lib/i18n";
import { mount } from "../../lib/mount";

type Log = { u: string; c: string; r: string; kind: "qa" | "ai" | "talk" | "fb" | "none"; ref?: string; why?: string; qid?: string; fresh?: boolean };
const PV = { pid: null as string | null, cap: null as string | null, capN: 0, mode: "phone", safe: false, tab: "pv", rate: 1, log: [] as Log[], playing: false, li: 0, mini: false, mx: null as number | null, my: null as number | null, did: null as string | null, out: false, draw: 0 };
let pvT: ReturnType<typeof setTimeout> | undefined;
const pname = (pid: string | null | undefined) => (pid ? prodOf(pid)?.name || "" : "");

/* 小窗显隐单独订阅：小窗不跟着整页 render 重建（拖动位置靠 DOM） */
const miniSubs = new Set<() => void>();
const miniEmit = () => miniSubs.forEach((f) => f());

function speak(tx: string) {
  const d = cur(), v = d && voiceOf(d.voice);
  if (typeof speechSynthesis === "undefined" || !v) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(tx);
  const vs = speechSynthesis.getVoices(); const mt = vs.find((x) => x.name.startsWith((v as { synth?: string }).synth || "\u0000")) || vs.find((x) => x.lang.startsWith("en"));
  if (mt) u.voice = mt; u.rate = PV.rate;
  speechSynthesis.speak(u);
}
const setCap = (tx: string) => { PV.cap = tx; PV.capN++; };
function pvStep() {
  if (!PV.playing) return;
  const d = cur(); if (!d) { pvStop(); return; }
  const q = pvQueue(d); if (!q.length) { pvStop(); return; }
  if (!PV.pid || !q.includes(PV.pid)) { PV.pid = q[0]!; PV.li = 0; }
  let L = pvLines(d, PV.pid);
  if (PV.li >= L.length) { PV.pid = q[(q.indexOf(PV.pid) + 1) % q.length]!; PV.li = 0; L = pvLines(d, PV.pid); }
  const tx = L[PV.li++] || "";
  // 原型这里只就地改字幕和进度，不整页重绘（整页 render 会先 stopAudio，刚说就被掐断）
  setCap(tx); repaint(); speak(tx);
  pvT = setTimeout(pvStep, Math.max(1800, (tx.split(" ").length * 330) / PV.rate));
}
function pvPlay() {
  const d = cur()!, q = pvQueue(d);
  if (!q.length) { toast(m("launch.pv.needProduct")); return; }
  if (!PV.pid || !q.includes(PV.pid)) { PV.pid = q[0]!; PV.li = 0; }
  PV.playing = true; pvStep();
}
export function pvStop() { PV.playing = false; clearTimeout(pvT); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); repaint(); }
/** 开播检查前停掉试播；返回是否真的停了（用于提示） */
export function pvPause() {
  const was = PV.mini || (PV.playing && currentOverlay()?.cls === "s6-pvm");
  if (was) { pvStop(); PV.mini = false; miniEmit(); }
  return was;
}
onClose("preview", (was) => { if (was && was.type === "modal" && was.cls === "s6-pvm" && !PV.mini) pvStop(); });

/** 顶栏「预览」 */
export function openPreview(d: Draft) {
  if (PV.did !== d.id) { PV.did = d.id; PV.pid = null; PV.cap = null; PV.log = []; PV.li = 0; }
  if (!PV.pid) PV.pid = pvQueue(d)[0] || d.products[0] || null;
  PV.mini = false; miniEmit();
  morphOpen(hero() || null, () => openModal(() => <Pv />, "s6-pvm"));
}

/* ---------- 手机画面（带安全区、最近两条评论、字幕淡入） ---------- */
function PvPhone({ d, id }: { d: Draft; id: string }) {
  const { t } = useTx();
  const capN = PV.capN;
  const el0 = () => (typeof document === "undefined" ? null : document.getElementById(id));
  useLayoutEffect(() => {
    const el = el0(); if (!el) return;
    const c = el.querySelector("[data-comments]");
    if (c) { c.textContent = ""; PV.log.slice(0, 2).reverse().forEach((l) => { const div = document.createElement("div"); const b = document.createElement("b"); b.textContent = l.u; div.append(b, " " + l.c); c.append(div); }); }
  });
  // 原型只在 setCap 那一刻给已有的字幕加淡入；打开预览、开小窗时新画出来的不播
  const seenCap = useRef(capN);
  useEffect(() => {
    if (seenCap.current === capN) return;
    seenCap.current = capN;
    const c = el0()?.querySelector("[data-caption]"); if (!c) return;
    c.classList.remove("s6-capin"); void (c as HTMLElement).offsetWidth; c.classList.add("s6-capin");
  }, [capN]);
  return (
    <>
      <Phone d={d} id={id} pid={PV.pid || d.products[0]} caption={PV.cap == null ? undefined : PV.cap} />
      <div className="s6-safe" aria-hidden="true"><i className="t"><span>{t("launch.pv.appCtl")}</span></i><i className="b"><span>{t("launch.pv.cmtBtns")}</span></i><i className="r" /></div>
    </>
  );
}

function QrGrid() {
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < 21 * 21; i++) {
    const x = i % 21, y = Math.floor(i / 21);
    const fin = (a: number, b: number) => x >= a && x < a + 7 && y >= b && y < b + 7;
    const f = fin(0, 0) || fin(14, 0) || fin(0, 14);
    const ring = f && !(x % 14 > 0 && x % 14 < 6 && y % 14 > 0 && y % 14 < 6 && !(x % 14 > 1 && x % 14 < 5 && y % 14 > 1 && y % 14 < 5));
    const on = f ? ring : (x * 7 + y * 13 + x * y) % 5 < 2;
    if (on) cells.push(<i key={i} style={{ gridArea: `${y + 1}/${x + 1}` }} />);
  }
  return <div className="s6-qrg">{cells}</div>;
}

function Pv() {
  useVersion();
  const { t, label } = useTx();
  const d = cur(); if (!d) return null;
  const q = pvQueue(d), i = Math.max(0, q.indexOf(PV.pid || "")), L = PV.pid ? pvLines(d, PV.pid) : [], cvs = customVis(d);
  const bar = (L.length ? Math.min(100, (PV.li / L.length) * 100) : 0) + "%";
  // 原型切模式、切页签是 openModal 整块重画：画面缩放等入场动画会重播，用 key 换新节点
  return (
    <Fragment key={PV.draw}>
      <div className="modal-h">
        <div className="row" style={{ gap: 10 }}><h2 style={{ fontSize: 19 }}>{t("launch.pv.title")}</h2><span className="s6-free"><Icon n="check" />{t("launch.pv.free")}</span></div>
        <div className="row" style={{ gap: 6 }}><button className="btn sm ghost" onClick={() => { PV.mini = true; closeOverlay(); miniEmit(); }}><Icon n="pip" />{t("launch.pv.popOut")}</button><button className="btn sm icon ghost" aria-label={t("common.close")} onClick={dismissOverlay}><Icon n="close" /></button></div>
      </div>
      <div className="s6-pv">
        <section className="s6-stage">
          <div className="seg sm s6-pm"><button aria-pressed={PV.mode === "phone"} onClick={() => { PV.mode = "phone"; PV.draw++; redrawOverlay(); }}><Icon n="eye" />{t("launch.pv.here")}</button><button aria-pressed={PV.mode === "qr"} onClick={() => { PV.mode = "qr"; PV.draw++; pvStop(); redrawOverlay(); }}><Icon n="qr" />{t("launch.pv.onPhone")}</button></div>
          <div className="s6-stw">{PV.mode === "qr" ? (
            <div className="s6-qrw"><div className="s6-qrc"><QrGrid /></div><b>{t("launch.pv.scan")}</b><span className="small muted">{t("launch.pv.scanSub")}</span></div>
          ) : <div className={`s6-ph ${PV.safe ? "safe" : ""}`}><PvPhone d={d} id="s6phone" /></div>}</div>
          <div className={`s6-ctl ${PV.mode === "qr" ? "hide" : ""}`}>
            <button className={`s6-play ${PV.playing ? "on" : ""}`} aria-label={t("launch.pv.play")} onClick={() => (PV.playing ? pvStop() : pvPlay())}><Icon n={PV.playing ? "pause" : "play"} /></button>
            <div className="grow"><b data-no-i18n="1">{PV.pid ? `${pname(PV.pid)} · ${i + 1}/${q.length}` : "—"}</b><div className="s6-bar"><i style={{ width: bar }} /></div></div>
            {/* 会议议题 3.3：看着预览觉得这件商品的画面不对，直接去定制 */}
            {PV.pid ? <button className={`s6-vis ${cvs.includes(PV.pid) ? "on" : ""}`} onClick={() => { pvStop(); closeOverlay(); runAct("s4Open:product:" + PV.pid); }}><Icon n="layers" />{t("scripts.visT")}<em>{t(cvs.includes(PV.pid) ? "scripts.custom" : "scripts.visGeneral")}</em><Icon n="chev" /></button> : null}
            <label className="row small s6-sa"><Sw on={PV.safe} label={t("launch.pv.safe")} onClick={() => { PV.safe = !PV.safe; repaint(); }} />{t("launch.pv.safe")}</label>
          </div>
        </section>
        <aside className="s6-side">
          <div className="seg sm full"><button aria-pressed={PV.tab === "pv"} onClick={() => { PV.tab = "pv"; PV.draw++; redrawOverlay(); }}>{t("launch.pv.tabPv")}</button><button aria-pressed={PV.tab === "cm"} onClick={() => { PV.tab = "cm"; PV.draw++; redrawOverlay(); setTimeout(() => document.querySelector<HTMLInputElement>("[data-s6c]")?.focus(), 40); }}>{t("launch.pv.tabCm")}</button></div>
          <div className="s6-sb">{PV.tab === "pv" ? <SidePv d={d} /> : <SideCm d={d} />}</div>
        </aside>
      </div>
    </Fragment>
  );
  void label;
}
function SidePv({ d }: { d: Draft }) {
  const { t, label } = useTx();
  // 语速滑块只刷新自己（原型就地改 DOM），不整页重绘，正在说的句子不打断
  const [, bumpRate] = useState(0);
  const v = voiceOf(d.voice), q = pvQueue(d), cv = customVis(d);
  const listen = () => { const L = q.length ? pvLines(d, PV.pid && q.includes(PV.pid) ? PV.pid : q[0]!) : []; speak(L[0] || "Hi everyone, welcome to the live."); };
  const pick = (pid: string) => {
    PV.pid = pid; PV.li = 0; PV.cap = null;
    if (q.includes(pid)) { const L = pvLines(d, pid); PV.cap = L[0] || null; }
    if (PV.playing) { clearTimeout(pvT); pvStep(); } else repaint();
  };
  return (
    <>
      <div className="s6-vc">
        <div className="between"><span className="row" style={{ gap: 8 }}><Icon n="volume" /><b data-no-i18n="1">{v ? v.name : "—"}</b></span><button className="btn xs" onClick={listen}><Icon n="play" />{t("scripts.listen")}</button></div>
        <label className="s6-sp"><span>{t("launch.pv.speed")}</span><input type="range" min="0.8" max="1.3" step="0.05" value={PV.rate} style={{ ["--p" as string]: ((PV.rate - 0.8) / 0.5) * 100 + "%" }} onChange={(e) => { PV.rate = Number(e.target.value); bumpRate((n) => n + 1); }} /><b className="num">{`${PV.rate.toFixed(2)}×`}</b></label>
      </div>
      <div className="s6-plh small muted">{t("launch.pv.products")}</div>
      <div className="s6-pl">{d.products.map((pid) => { const ok = q.includes(pid); return (
        <button key={pid} className={`s6-pi ${PV.pid === pid ? "on" : ""} ${ok ? "" : "na"}`} onClick={() => pick(pid)}><PImg p={prodOf(pid)} cls="s5-pi sm" /><span className="grow ellipsis" data-no-i18n="1">{pname(pid)}</span>{cv.includes(pid) ? <i className="s5-vmk" title={t("scripts.visCustomTip")}><Icon n="layers" /></i> : null}{ok ? <Icon n="play" /> : <span className="small muted">{label("No script")}</span>}</button>
      ); })}</div>
    </>
  );
}

/* 虚拟弹幕：先找本场问答，再看是不是问商品（AI），再看是不是打招呼，最后兜底 */
const STOP = new Set(["the", "and", "you", "does", "this", "that", "with", "what", "how", "any", "are", "can", "for", "there", "your", "have", "has", "get", "its", "will", "about", "from", "like", "just", "please"]);
const words = (tx: string) => String(tx).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !STOP.has(x));
function answer(d: Draft, text: string): Omit<Log, "u" | "c" | "r"> & { a?: string } {
  const md = d.interaction || "off";
  if (md === "off") return { kind: "none", why: "off" };
  const ws = words(text);
  let best: ReturnType<typeof qaOf>[number] | null = null, sc = 0;
  qaOf(d).forEach((e) => [e.q, ...e.sim].forEach((qq) => {
    const a = words(qq); if (!a.length || !ws.length) return;
    const hit = a.filter((y) => ws.some((x) => x.slice(0, 5) === y.slice(0, 5))).length;
    const v = Math.round((hit / Math.max(a.length, ws.length)) * 100);
    if (v > sc) { sc = v; best = e; }
  }));
  const b = best as ReturnType<typeof qaOf>[number] | null;
  if (b && sc >= 60) return { kind: "qa", a: b.a, ref: `“${b.q}” · ${Math.min(99, sc)}%`, qid: b.id };
  if (md === "qa") return { kind: "none", why: "noMatch" };
  const pid = d.products.find((p) => words(pname(p)).some((w) => ws.some((x) => x.slice(0, 5) === w.slice(0, 5))));
  // 会议议题 2.4：照商品知识答，知识里没有就不编
  if (pid) { const a = fromProduct(pid, text); if (a) return { kind: "ai", a, ref: pname(pid) }; }
  if (/^(hi|hey|hello|yo|good (morning|evening))\b/i.test(text.trim())) return { kind: "talk", a: "Hi! Welcome in. Ask me anything about today’s products." };
  return { kind: "fb", a: rulesOf(d).fallback };
}
function send(d: Draft, text: string) {
  text = String(text || "").trim(); if (!text) return;
  const u = ["mia_lee", "jonny.k", "saraht", "dev_88", "lucas.w"][PV.log.length % 5]!;
  const r = answer(d, text);
  const reply = r.a ? (r.kind === "qa" || r.kind === "ai" ? compose(d, u, text, r.a) : (rulesOf(d).name ? "@" + u + ", " : "") + r.a) : "";
  PV.log.forEach((l) => { l.fresh = false; });
  PV.log.unshift({ u, c: text, r: reply, kind: r.kind, ref: r.ref, why: r.why, qid: r.qid, fresh: true });
  if (reply) setCap(reply);
  repaint();
  if (reply) speak(reply);
  setTimeout(() => { const i = document.querySelector<HTMLInputElement>("[data-s6c]"); if (i) { i.value = ""; i.focus(); } }, 0);
}
const KIND: Record<string, [string, string]> = { qa: ["chat", "kQa"], ai: ["sparkle", "kAi"], talk: ["sparkle", "kTalk"], fb: ["shield", "kFb"], none: ["close", "kNone"] };
function SideCm({ d }: { d: Draft }) {
  const { t, label } = useTx();
  const md = byId(INTERACTION_MODES, d.interaction) || { name: "Off" };
  const sugg = [samplesOf(d.products)[0]!.q, "do you ship to sydney?", "hello!!", `is the ${pname(d.products[1] || d.products[0]).toLowerCase()} good for gifts?`, "any discount today?"];
  return (
    <>
      <div className="s6-md"><span>{t("launch.pv.replies")}</span><b>{label(md.name)}</b><button className="link small" onClick={() => { closeOverlay(); go(`#/builder/${d.id}/interact`); }}>{t("launch.pv.change")}</button></div>
      <div className="s6-ci"><input className="input" placeholder={t("launch.pv.typePh")} data-s6c="1" data-no-i18n="1" maxLength={120} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); send(d, e.currentTarget.value); } }} /><button className="btn primary sm icon" aria-label={t("launch.pv.send")} onClick={() => send(d, document.querySelector<HTMLInputElement>("[data-s6c]")?.value || "")}><Icon n="send" /></button></div>
      <div className="s6-sug"><span className="small muted">{t("launch.pv.try")}</span>{sugg.map((s) => <button key={s} className="s6-sg" data-no-i18n="1" onClick={() => send(d, s)}>{s}</button>)}</div>
      <div className="s6-log">{PV.log.length ? PV.log.map((l, i) => (
        <div key={PV.log.length - i} className={`s6-le ${i === 0 && l.fresh ? "new" : ""} k-${l.kind}`}>
          <div className="s6-lc"><b>{`@${l.u}`}</b><span data-no-i18n="1">{l.c}</span></div>{l.r ? <div className="s6-lr" data-no-i18n="1">{l.r}</div> : null}
          <div className="s6-ls"><span className="s6-src"><Icon n={KIND[l.kind]![0]} />{t("launch.pv." + KIND[l.kind]![1])}</span>{l.ref ? <span className="small muted ellipsis" data-no-i18n="1">{l.ref}</span> : null}{l.why ? <span className="small muted">{t("launch.pv.why_" + l.why)}</span> : null}
            {l.qid ? <button className="link small" onClick={() => { closeOverlay(); s6.fold.qa = true; s6.q = ""; s6.ed = l.qid!; go(`#/builder/${d.id}/interact`); void edit; }}>{t("launch.pv.editAns")}</button> : null}</div>
        </div>
      )) : <p className="small muted s6-empty">{t("launch.pv.cmEmpty")}</p>}</div>
    </>
  );
}

/* ---------- 悬浮小窗 ---------- */
let drag: { dx: number; dy: number; el: HTMLElement } | null = null;
mount("preview", (signal) => {
  document.addEventListener("mousemove", (e) => {
    if (!drag) return;
    const w = drag.el.offsetWidth, h = drag.el.offsetHeight;
    PV.mx = Math.min(innerWidth - w - 8, Math.max(8, e.clientX - drag.dx)); PV.my = Math.min(innerHeight - h - 8, Math.max(8, e.clientY - drag.dy));
    Object.assign(drag.el.style, { left: PV.mx + "px", top: PV.my + "px", right: "auto", bottom: "auto" });
  }, { signal });
  document.addEventListener("mouseup", () => { if (drag) { drag.el.classList.remove("drag"); drag = null; } }, { signal });
});
function Mini() {
  useSyncExternalStore((f) => { miniSubs.add(f); return () => miniSubs.delete(f); }, () => PV.mini, () => false);
  useVersion();
  const r = useRoute();
  const { t } = useTx();
  const d = cur(), inB = r[0] === "builder";
  const show = PV.mini && !!d && inB;
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef(false);
  // 离开编辑页时收起并停止
  useEffect(() => { if (PV.mini && (!d || !inB)) { PV.mini = false; pvStop(); } });
  useEffect(() => {
    if (show) { was.current = true; PV.out = false; return; }
    if (was.current) { was.current = false; PV.out = true; miniEmit(); const x = setTimeout(() => { PV.out = false; miniEmit(); repaint(); }, reduceM() ? 0 : 180); return () => clearTimeout(x); }
  }, [show]);
  if (!show && !PV.out) return null;
  if (!d) return null;
  const pos = PV.mx != null ? { left: PV.mx, top: PV.my!, right: "auto", bottom: "auto" } : undefined;
  return (
    <div className={`s6-mini ${show ? "" : "out"}`} id={show ? "s6mini" : undefined} ref={ref} style={pos}>
      <div className="s6-mh" onMouseDown={(e) => { if ((e.target as Element).closest("button") || !ref.current) return; const rc = ref.current.getBoundingClientRect(); drag = { dx: e.clientX - rc.left, dy: e.clientY - rc.top, el: ref.current }; ref.current.classList.add("drag"); e.preventDefault(); }}>
        <span className="s6-mt"><Icon n="pip" />{t("launch.pv.title")}</span><span className="grow" />
        <button className="s6-mb" title={t("launch.pv.expand")} aria-label={t("launch.pv.expand")} onClick={() => { PV.mini = false; miniEmit(); openModal(() => <Pv />, "s6-pvm"); }}><Icon n="expand" /></button>
        <button className="s6-mb" aria-label={t("common.close")} onClick={() => { PV.mini = false; pvStop(); miniEmit(); }}><Icon n="close" /></button>
      </div>
      <div className="s6-mp"><PvPhone d={d} id="s6phm" /></div>
      <button className={`s6-mplay ${PV.playing ? "on" : ""}`} aria-label={t("launch.pv.play")} onClick={() => (PV.playing ? pvStop() : pvPlay())}><Icon n={PV.playing ? "pause" : "play"} /></button>
    </div>
  );
}
registerRoot(30, Mini);
export { route };
