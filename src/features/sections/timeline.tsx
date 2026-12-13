"use client";

/* 话术时间轴（老版本 §8.7 高级时间轴编辑）：一个商品讲解时，话术、停顿、近景、主播片段和每个贴片按秒怎么出现。
   停在画室商品视角的底部，和画布共用播放头：收起是一条播放条，展开是完整轨道；选中的块在画室右栏改。
   支持选中、拖动、拉边调范围、在播放头拆分、删除、播放头定位、撤销重做；改动直接写回话术和画面。 */
import { type PointerEvent as RPE, type ReactNode, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { Select } from "../../components/select";
import { m, useTx } from "../../lib/i18n";
import { clipAt, clipOfP, clipSlots, clipsOfEl, clipUsable, cloneOn, generalClip, prodOf, textOf } from "../../lib/model";
import { runAct } from "../../lib/actions";
import { openMenu } from "../../lib/overlay";
import { save } from "../../lib/store";
import type { Script } from "../../lib/types";
import { KIND_IC, ProdImg, vis } from "../builder/art";
import { type BD, cur, type Layer } from "../builder/data";
import { setText } from "./core";
import { qaOf } from "./interact";

/* ---------- 1. 话术拆成单元：词、发音词、停顿、近景、换行；每个词按 2.6 词/秒 × 语速算时长 ---------- */
const RATE = 2.6, CU_DEF = 4;
let WD = 1 / RATE;
/** 声音语速改了，整条时间轴跟着伸缩（停顿和特写的秒数不变） */
const applyRate = (d: BD | null | undefined) => { WD = 1 / (RATE * ((d && d.voiceRate) || 1)); };
type U = { k: "w"; s: string } | { k: "s"; s: string; raw: string } | { k: "p"; v: number } | { k: "c"; v: string; dur: number } | { k: "nl" };
const TKR = /⟦(p|s|c):([^⟧]*)⟧/g;
function parse(text: string): U[] {
  const out: U[] = [];
  const words = (s: string) => { (s.match(/\n|[^\s]+/g) || []).forEach((w) => out.push(w === "\n" ? { k: "nl" } : { k: "w", s: w })); };
  let last = 0, mm: RegExpExecArray | null; TKR.lastIndex = 0;
  while ((mm = TKR.exec(text))) {
    words(text.slice(last, mm.index)); last = TKR.lastIndex;
    const v = mm[2]!;
    if (mm[1] === "p") out.push({ k: "p", v: Math.max(0.1, Number(v) || 1) });
    else if (mm[1] === "s") out.push({ k: "s", s: v.split("|")[0]!, raw: mm[0] });
    else { const [kind, du] = v.split("|"); out.push({ k: "c", v: kind!, dur: Number(du) || CU_DEF }); }
  }
  words(text.slice(last));
  return out;
}
const f1 = (n: number) => String(+n.toFixed(1));
function serialize(us: U[]) {
  return us.map((u) => (u.k === "w" ? u.s : u.k === "s" ? u.raw : u.k === "p" ? `⟦p:${f1(u.v)}⟧` : u.k === "c" ? `⟦c:${u.v}${u.dur !== CU_DEF ? "|" + f1(u.dur) : ""}⟧` : "\n")).join(" ").replace(/ ?\n ?/g, "\n");
}
type Blk = { t0: number; t1: number; text: string; a: number; b: number };
type Lay = { at: number[]; blocks: Blk[]; pauses: { t0: number; v: number; ui: number }[]; cus: { t0: number; dur: number; v: string; ui: number }[]; total: number; bounds: number[] };
/** 排时间：at[i] 是第 i 个单元开始的秒数；句子在句号和停顿处断开 */
function layout(us: U[]): Lay {
  const at: number[] = [], blocks: Blk[] = [], pauses: Lay["pauses"] = [], cus: Lay["cus"] = [], bounds: number[] = [0];
  let t = 0, cb: Blk | null = null;
  const end = () => { if (cb) { blocks.push(cb); bounds.push(cb.t1); cb = null; } };
  us.forEach((u, i) => {
    at[i] = t;
    if (u.k === "w" || u.k === "s") {
      if (!cb) cb = { t0: t, t1: t, text: "", a: i, b: i };
      t += WD; cb.t1 = t; cb.b = i; cb.text += (cb.text ? " " : "") + u.s;
      if (/[.!?]["”’)]*$/.test(u.s)) end();
    } else if (u.k === "p") { end(); pauses.push({ t0: t, v: u.v, ui: i }); t += u.v; bounds.push(t); }
    else if (u.k === "c") cus.push({ t0: t, dur: u.dur, v: u.v, ui: i });
  });
  end();
  at[us.length] = t;
  return { at, blocks, pauses, cus, total: Math.max(t, 1), bounds };
}
/** 离 t 最近的词边界（停顿、近景只能插在词之间） */
function nearestSlot(L: Lay, n: number, t: number) {
  let best = 0, bd = Infinity;
  for (let i = 0; i <= n; i++) { const x = Math.abs(L.at[i]! - t); if (x < bd) { bd = x; best = i; } }
  return best;
}

/* ---------- 2. 贴片分段：vis(d).tl[商品][图层] = [[出现, 消失], …]，没设置就是整段显示 ---------- */
type Segs = Record<string, number[][]>;
type VisTl = { tl?: Record<string, Segs> };
const tlKey = (pid: string, round: number) => (round ? `${pid}#${round}` : pid);
function layersOf(d: BD, pid: string, round: number): Layer[] {
  const v = vis(d), e = v.product[pid];
  return e ? (e.rounds[Math.min(round, e.rounds.length - 1)] || e.rounds[0]!).layers : v.general.layers;
}

/* ---------- 2b. 时间轴讲的是谁：商品（pid）、问答（q:id）、主动互动（g:id）、插播（b:id） ----------
   商品直接改话术；问答、互动、插播的原文保持干净（中控回复、公屏都用它），时间轴里加的停顿和近景另存一份，原文改了就作废 */
export const G_LINES: Record<string, string> = {
  welcome: "Hi there, welcome in! Today's deals are live, so take a look around.",
  follow: "Thanks for the follow! You'll be the first to hear about our next live.",
  like: "Thank you for the likes! Keep them coming and I'll keep the deals coming.",
  cart: "Great pick! Check out soon, this one sells fast.",
  detail: "Good eye! Ask me anything about it and I'll show you up close.",
};
export const B_LINES: Record<string, string> = {
  flash: "Flash deal! For the next ten minutes, everything in your cart is fifteen percent off.",
  follow: "Enjoying the show? Tap follow so you never miss our next live.",
  restock: "Good news, it's back in stock! Grab yours before it sells out again.",
};
type VisX = ReturnType<typeof vis> & { gl?: Record<string, string>; tlText?: Record<string, string>; brk: Record<string, { dur: number; layers: Layer[]; line?: string }> };
/** 互动、插播主播说的话（画室右栏可改） */
export const lineOf = (d: BD, key: string) => {
  const v = vis(d) as VisX, id = key.slice(2);
  if (key.startsWith("g:")) return (v.gl && v.gl[id]) ?? G_LINES[id] ?? "";
  if (key.startsWith("b:")) return v.brk[id]?.line ?? B_LINES[id] ?? "";
  return "";
};
export const setLine = (d: BD, key: string, x: string) => {
  const v = vis(d) as VisX, id = key.slice(2);
  if (key.startsWith("g:")) v.gl = { ...v.gl, [id]: x };
  if (key.startsWith("b:") && v.brk[id]) v.brk[id]!.line = x;
};
const norm = (s: string) => s.replace(TKR, " ").replace(/\s+/g, " ").trim();
type Subj = { text: string; set: (x: string) => void; layers: Layer[]; el: string; prodId: string; min: number };
function subj(d: BD, key: string, round: number): Subj {
  const v = vis(d) as VisX, first = d.products[0] || "";
  if (!/^[qgb]:/.test(key)) {
    const s = d.scripts[key] as Script | undefined;
    return { text: textOf(s), set: (x) => { if (s) setText(s, x); }, layers: layersOf(d, key, round), el: "p:" + key, prodId: key, min: 0 };
  }
  const id = key.slice(2);
  let base = "", layers: Layer[] = v.general.layers, prodId = first, min = 0;
  if (key.startsWith("q:")) { const q = qaOf(d).find((x) => x.id === id); base = q?.a || ""; layers = (v.qa[id] || v.general).layers; prodId = q?.prods?.[0] || first; }
  if (key.startsWith("g:")) { base = lineOf(d, key); layers = ((v.gd || {})[id] || v.general).layers; }
  if (key.startsWith("b:")) { base = lineOf(d, key); layers = v.brk[id]?.layers || []; min = v.brk[id]?.dur || 0; }
  const own = v.tlText && v.tlText[key];
  return { text: own && norm(own) === norm(base) ? own : base, set: (x) => { v.tlText = { ...v.tlText, [key]: x }; }, layers, el: key, prodId, min };
}
/** 元素在时间轴上的总长（画室各视角的主播片段按这个排） */
export function tlTotal(d: BD, key: string) { applyRate(d); const S = subj(d, key, 0); return Math.max(layout(parse(S.text)).total, S.min); }

/* ---------- 3. 编辑状态：画室商品视角底部的时间轴（和画布共用一个播放头） ---------- */
type Sel = { k: "seg"; id: string; i: number } | { k: "p"; ui: number } | { k: "c"; ui: number } | { k: "b"; i: number } | null;
type Snap = { text: string; segs: string };
export const TL = {
  key: "", pid: "" as string, round: 0, t: 0, playing: false, sel: null as Sel, zoom: 1,
  hist: [] as Snap[], fut: [] as Snap[], draft: null as U[] | null, guide: null as number | null,
};
/** 画室和时间轴的约定：播放开关、选中互斥（选了时间轴就取消画布选中）、最近一次改动归谁撤销 */
export const TLH = { toggle: () => {}, onEnd: () => {}, onSel: () => {}, layerSel: () => false, last: "" as "" | "tl" | "s4" };
const subs = new Set<() => void>();
let ver = 0;
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function tlBump() { ver++; subs.forEach((f) => f()); }
export const useTl = () => useSyncExternalStore(sub, () => ver, () => 0);
/** 只关心时间轴里的某个值（比如选中了什么），值不变就不重绘 */
export const useTlPick = <T,>(fn: () => T) => useSyncExternalStore(sub, fn, fn);
/** 画室换了商品或第几轮：时间轴归零（在渲染中调用，不发通知） */
export function tlSync(pid: string, round: number) {
  const k = `${pid}#${round}`;
  if (TL.key === k) return;
  Object.assign(TL, { key: k, pid, round, t: 0, playing: false, sel: null, hist: [], fut: [], draft: null, guide: null });
}
/** 打开时间轴：进画室这个商品，底部时间轴展开；点完成回到原来的页面 */
export function openTimeline(pid?: string) {
  const d = cur(); if (!d) return;
  const first = pid && d.products.includes(pid) ? pid : d.products.find((x) => textOf(d.scripts[x]).trim()) || d.products[0];
  if (first) runAct("s4Timeline:" + first);
}

/* 播放：按真实时间推进播放头，约 30 帧通知一次 */
let raf = 0, last = 0, lastB = 0;
const totalOf = (d: BD) => tlTotal(d, TL.pid);
function step(now: number) {
  const d = cur();
  if (!d || !TL.playing) { raf = 0; return; }
  TL.t = Math.min(totalOf(d), TL.t + Math.min(0.1, (now - last) / 1000)); last = now;
  if (TL.t >= totalOf(d)) { TL.playing = false; TLH.onEnd(); }
  if (!TL.playing || now - lastB > 33) { lastB = now; tlBump(); }
  raf = TL.playing ? requestAnimationFrame(step) : 0;
}
export function tlStart() {
  const d = cur(); if (!d) return;
  if (TL.t >= totalOf(d) - 0.05) TL.t = 0;
  TL.playing = true; last = performance.now();
  if (!raf) raf = requestAnimationFrame(step);
  tlBump();
}
export function tlStop() { if (!TL.playing) return; TL.playing = false; tlBump(); }

const fmtT = (s: number) => { const x = Math.max(0, s); return `${Math.floor(x / 60)}:${(x % 60).toFixed(1).padStart(4, "0")}`; };
const CU_KINDS: Array<[string, string]> = [["Detail shot", "scripts.cu.detail"], ["In use", "scripts.cu.inUse"], ["Packaging", "scripts.cu.pack"]];
type TFn = (k: string, v?: Record<string, string | number>) => string;

/* ---------- 4. 当前商品的时间轴模型：排版、分段、撤销、各种操作、播放头这一刻 ---------- */
function model(d: BD, t: TFn) {
  applyRate(d);
  const pid = TL.pid, round = TL.round;
  const sj = subj(d, pid, round);
  const us = TL.draft || parse(sj.text);
  const L = layout(us), total = Math.max(L.total, sj.min);
  const v = vis(d) as ReturnType<typeof vis> & VisTl;
  const key = tlKey(pid, round);
  const all = sj.layers, layers = all.filter((x) => !x.hidden);
  const segsOf = (id: string): number[][] => ((v.tl && v.tl[key] && v.tl[key]![id]) || [[0, total]]).map(([a, b]) => [Math.min(a!, total), Math.min(b!, total)]).filter(([a, b]) => b! - a! > 0.05);
  const setSegs = (id: string, sg: number[][]) => { v.tl = v.tl || {}; v.tl[key] = v.tl[key] || {}; v.tl[key]![id] = sg.map(([a, b]) => [+a!.toFixed(2), +b!.toFixed(2)]).sort((x, y) => x[0]! - y[0]!); };
  if (TL.t > total) TL.t = total;

  /* 撤销重做：记录话术原文 + 本商品的分段 */
  const snap = (): Snap => ({ text: subj(d, pid, round).text, segs: JSON.stringify((v.tl && v.tl[key]) || null) });
  const restore = (x: Snap) => {
    sj.set(x.text);
    v.tl = v.tl || {}; const sg = JSON.parse(x.segs); if (sg) v.tl[key] = sg; else delete v.tl[key];
    TL.sel = null; save(d); tlBump();
  };
  const begin = () => { TLH.last = "tl"; TL.hist.push(snap()); if (TL.hist.length > 80) TL.hist.shift(); TL.fut = []; };
  const undo = () => { const x = TL.hist.pop(); if (!x) return; TL.fut.push(snap()); restore(x); };
  const redo = () => { const x = TL.fut.pop(); if (!x) return; TL.hist.push(snap()); restore(x); };
  const writeUnits = (nu: U[]) => { sj.set(serialize(nu)); TL.draft = null; save(d); };
  const pick = (x: Sel) => { TL.sel = x; TLH.onSel(); tlBump(); };
  const seek = (sec: number) => { TL.t = Math.max(0, Math.min(total, sec)); tlBump(); };

  /* 操作 */
  const sel = TL.sel;
  const addPause = () => { begin(); const at = nearestSlot(L, us.length, TL.t); const nu = us.slice(); nu.splice(at, 0, { k: "p", v: 1 }); writeUnits(nu); pick({ k: "p", ui: at }); };
  const addCu = (kind: string) => { begin(); const at = nearestSlot(L, us.length, TL.t); const nu = us.slice(); nu.splice(at, 0, { k: "c", v: kind, dur: CU_DEF }); writeUnits(nu); pick({ k: "c", ui: at }); };
  const clip = clipOfP(d, sj.prodId);
  const cuOpts: Array<[string, string]> = [...(clip ? ([[clip.name.replace(/\.(mp4|mov)$/i, ""), clip.name.replace(/\.(mp4|mov)$/i, "")]] as Array<[string, string]>) : []), ...CU_KINDS.map(([k, n]) => [k, t(n)] as [string, string])];
  const cuName = (k: string) => (cuOpts.find((o) => o[0] === k) || [k, k])[1];
  const canSplit = !!sel && sel.k === "seg" && (() => { const g = segsOf(sel.id)[sel.i]; return !!g && TL.t > g[0]! + 0.1 && TL.t < g[1]! - 0.1; })();
  const split = () => {
    if (!sel || sel.k !== "seg") return;
    const sg = segsOf(sel.id); const g = sg[sel.i]; if (!g || !(TL.t > g[0]! + 0.1 && TL.t < g[1]! - 0.1)) return;
    begin(); sg.splice(sel.i, 1, [g[0]!, TL.t], [TL.t, g[1]!]); setSegs(sel.id, sg); save(d); pick({ k: "seg", id: sel.id, i: sel.i + 1 });
  };
  const del = () => {
    if (!sel || sel.k === "b") return;
    begin();
    if (sel.k === "seg") { const sg = segsOf(sel.id); sg.splice(sel.i, 1); setSegs(sel.id, sg); save(d); }
    else { const nu = us.slice(); nu.splice(sel.ui, 1); writeUnits(nu); }
    pick(null);
  };
  const addSeg = (id: string, at: number) => {
    const sg = segsOf(id); if (sg.some(([a, b]) => at >= a! && at <= b!)) return;
    const nx = sg.find(([a]) => a! > at), pv = [...sg].reverse().find(([, b]) => b! < at);
    const a = Math.max(pv ? pv[1]! : 0, at - 0.01), b = Math.min(nx ? nx[0]! : total, at + 3);
    if (b - a < 0.3) return;
    begin(); sg.push([a, b]); setSegs(id, sg); save(d); pick({ k: "seg", id, i: segsOf(id).findIndex(([x]) => x === +a.toFixed(2)) });
  };

  /* 播放头所在位置：当前句子、停顿、近景、主播片段、可见贴片 */
  const now = TL.t;
  const blk = L.blocks.find((b) => now >= b.t0 && now < b.t1) || null;
  const inPause = L.pauses.find((p) => now >= p.t0 && now < p.t0 + p.v);
  const cuNow = L.cus.find((c) => now >= c.t0 && now < c.t0 + c.dur);
  // 复刻主播：绑定的片段按时长等比排满整段讲解，没绑就播通用片段
  const clone = cloneOn(d), own = clone ? clipsOfEl(d, sj.el).filter(clipUsable) : [], gc = generalClip(d);
  const hslots = clone ? clipSlots(own.length ? own : gc ? [gc] : [], total) : [], hNow = clipAt(hslots, now);
  const showL = all.map((x) => (x.hidden || segsOf(x.id).some(([a, b]) => now >= a! && now < b!) ? x : { ...x, hidden: true }));
  const wIdx = blk ? Math.min(blk.b - blk.a, Math.floor((now - blk.t0) / WD)) : -1;
  return { pid, round, us, L, total, layers, segsOf, setSegs, begin, undo, redo, writeUnits, sel, pick, seek, addPause, addCu, cuOpts, cuName, canSplit, split, del, addSeg, now, blk, inPause, cuNow, clone, hslots, hNow, showL, wIdx, p: prodOf(sj.prodId) };
}
const idT: TFn = (k) => k;
/** 画室画布要的：播放头这一刻显示哪些贴片、播哪段主播片段 */
export function tlFrame(d: BD) { const M = model(d, idT); return { layers: M.showL, clip: M.hNow, total: M.total }; }
/** 画室把键盘先交给时间轴，处理了返回 true：空格播放、⌫ 删除、S 拆分、←/→ 移动播放头、⌘Z、Esc 取消选中 */
export function tlKeys(ev: KeyboardEvent, d: BD): boolean {
  const M = model(d, idT), mod = ev.metaKey || ev.ctrlKey, k = ev.key, tg = ev.target as HTMLElement | null;
  const arrow = k === "ArrowLeft" || k === "ArrowRight";
  if (k === " ") { if (tg && tg.tagName === "BUTTON") return false; ev.preventDefault(); TLH.toggle(); return true; }
  if (mod && TLH.last === "tl" && ((k.toLowerCase() === "z" && (ev.shiftKey ? TL.fut.length : TL.hist.length)) || (k.toLowerCase() === "y" && TL.fut.length))) {
    ev.preventDefault(); if (ev.shiftKey || k.toLowerCase() === "y") M.redo(); else M.undo(); return true;
  }
  if (arrow && (TL.sel || !TLH.layerSel())) { ev.preventDefault(); M.seek(TL.t + (k === "ArrowLeft" ? -1 : 1) * (ev.shiftKey ? 1 : 0.1)); return true; }
  if (!TL.sel) return false;
  if (k === "Delete" || k === "Backspace") { ev.preventDefault(); M.del(); return true; }
  if (k.toLowerCase() === "s" && !mod) { ev.preventDefault(); M.split(); return true; }
  if (k === "Escape") { ev.preventDefault(); ev.stopImmediatePropagation(); M.pick(null); return true; }
  return false;
}

/* ---------- 5. 画布上的近景（观众看得到）；字幕放在画布下面（观众看不到，只给自己对词） ---------- */
export function TlFx({ d }: { d: BD }) {
  useTl();
  const { t } = useTx();
  const M = model(d, t), { cuNow, p } = M;
  return cuNow && p ? (
    <div className="tl-cu" key={cuNow.ui}>
      <ProdImg p={p} cls="tl-cui" />
      <span className="tl-cut"><Icon n="video" />{M.cuName(cuNow.v)}</span>
    </div>
  ) : null;
}
export function TlCap({ d }: { d: BD }) {
  useTl();
  const { t } = useTx();
  const M = model(d, t), { blk, inPause, wIdx, L } = M;
  const b = blk || (TL.t <= 0 ? L.blocks[0] : null), idx = blk ? wIdx : -1;
  if (!L.blocks.length) return null;
  return (
    <div className="s4-cap" aria-live="off">
      {b ? <p key={b.a} data-no-i18n="1">{b.text.split(" ").map((x, i) => <span key={i} className={i <= idx ? "on" : ""}>{x + " "}</span>)}</p>
        : inPause ? <p className="pz"><Icon n="pause" />{`${t("scripts.tl.pause")} · ${f1(inPause.v)} s`}</p> : <p className="pz">{"\u00a0"}</p>}
    </div>
  );
}

/* ---------- 6. 右栏：时间轴里选中的那一块 ---------- */
export function TlInsp({ d }: { d: BD }) {
  useTl();
  const { t, label } = useTx();
  const M = model(d, t), { sel, us, L, total, layers } = M;
  const num = (val: number, set: (n: number) => void, min: number, max: number) => (
    <input className="input sm num tl-num" type="number" step={0.1} min={min} max={max} value={f1(val)}
      onChange={(ev) => { const n = Number(ev.target.value); if (!isNaN(n)) { set(Math.max(min, Math.min(max, n))); } }} onFocus={() => M.begin()} onBlur={() => save(d)} />
  );
  let body: ReactNode = null;
  if (sel && sel.k === "seg") {
    const Ly = layers.find((x) => x.id === sel.id); const sg = M.segsOf(sel.id); const g = sg[sel.i];
    body = Ly && g ? (
      <>
        <div className="tl-ih"><span className={`tl-ic k-${Ly.kind}`}><Icon n={KIND_IC[Ly.kind] || "layers"} /></span><b>{label(Ly.name)}</b></div>
        <div className="tl-kv"><span>{t("scripts.tl.in")}</span>{num(g[0]!, (n) => { sg[sel.i] = [Math.min(n, g[1]! - 0.2), g[1]!]; M.setSegs(sel.id, sg); tlBump(); }, 0, total)}</div>
        <div className="tl-kv"><span>{t("scripts.tl.out")}</span>{num(g[1]!, (n) => { sg[sel.i] = [g[0]!, Math.max(n, g[0]! + 0.2)]; M.setSegs(sel.id, sg); tlBump(); }, 0, total)}</div>
        <div className="tl-kv"><span>{t("scripts.tl.len")}</span><b className="num">{`${f1(g[1]! - g[0]!)} s`}</b></div>
        <div className="tl-ia">
          <button className="btn sm" disabled={!M.canSplit} onClick={M.split}><Icon n="scissors" />{t("scripts.tl.split")}<kbd>S</kbd></button>
          <button className="btn sm" onClick={() => { M.begin(); M.setSegs(sel.id, [[0, total]]); save(d); M.pick({ k: "seg", id: sel.id, i: 0 }); }}>{t("scripts.tl.full")}</button>
          <button className="btn sm ghost danger" onClick={M.del}><Icon n="trash" />{t("scripts.remove")}</button>
        </div>
      </>
    ) : null;
  } else if (sel && (sel.k === "p" || sel.k === "c")) {
    const u = us[sel.ui];
    if (u && u.k === "p") body = (
      <>
        <div className="tl-ih"><span className="tl-ic k-p"><Icon n="pause" /></span><b>{t("scripts.tl.pause")}</b></div>
        <div className="tl-kv"><span>{t("scripts.tl.at")}</span><b className="num">{fmtT(L.at[sel.ui]!)}</b></div>
        <div className="tl-kv"><span>{t("scripts.tl.len")}</span>{num(u.v, (n) => { const nu = us.slice(); nu[sel.ui] = { k: "p", v: n }; M.writeUnits(nu); tlBump(); }, 0.2, 10)}</div>
        <div className="tl-ia"><button className="btn sm ghost danger" onClick={M.del}><Icon n="trash" />{t("scripts.remove")}</button></div>
      </>
    );
    if (u && u.k === "c") body = (
      <>
        <div className="tl-ih"><span className="tl-ic k-c"><Icon n="video" /></span><b>{t("scripts.closeUp")}</b></div>
        <div className="tl-kv"><span>{t("scripts.tl.shot")}</span><Select className="sm" value={u.v} options={M.cuOpts.map(([k, n]) => ({ v: k, l: n }))} onChange={(x) => { M.begin(); const nu = us.slice(); nu[sel.ui] = { ...u, v: x }; M.writeUnits(nu); tlBump(); }} /></div>
        <div className="tl-kv"><span>{t("scripts.tl.at")}</span><b className="num">{fmtT(L.at[sel.ui]!)}</b></div>
        <div className="tl-kv"><span>{t("scripts.tl.len")}</span>{num(u.dur, (n) => { const nu = us.slice(); nu[sel.ui] = { ...u, dur: n }; M.writeUnits(nu); tlBump(); }, 1, 20)}</div>
        <div className="tl-ia"><button className="btn sm ghost danger" onClick={M.del}><Icon n="trash" />{t("scripts.remove")}</button></div>
      </>
    );
  } else if (sel && sel.k === "b") {
    const b = L.blocks[sel.i];
    body = b ? (
      <>
        <div className="tl-ih"><span className="tl-ic k-b"><Icon n="chat" /></span><b>{t("scripts.tl.line", { n: sel.i + 1 })}</b></div>
        <p className="tl-quote" data-no-i18n="1">{b.text}</p>
        <div className="tl-kv"><span>{t("scripts.tl.at")}</span><b className="num">{`${fmtT(b.t0)} – ${fmtT(b.t1)}`}</b></div>
        <div className="tl-ia"><button className="btn sm" onClick={() => { TL.t = b.t1; M.addPause(); }}><Icon n="pause" />{t("scripts.tl.pauseAfter")}</button></div>
      </>
    ) : null;
  }
  return body ? <div className="tl-insp s4-tli" key={JSON.stringify(sel)}><button className="btn xs icon ghost s4-tlx" onClick={() => M.pick(null)} aria-label={t("common.close")} title="Esc"><Icon n="close" /></button>{body}</div> : null;
}

/* ---------- 7. 播放条：收起时的时间轴，画室各视角共用（播放、时间、主播片段或讲解缩略） ---------- */
export type Strip = Array<{ a: number; b: number; label: string; kind: "clip" | "sp" }>;
export function PlayBar({ playing, t, total, strip, onToggle, onSeek, right }: { playing: boolean; t: number; total: number; strip: Strip; onToggle: () => void; onSeek: (s: number) => void; right?: ReactNode }) {
  const tx = useTx().t;
  const T = Math.max(0.1, total), X = (s: number) => `${(Math.min(s, T) / T) * 100}%`;
  const down = (ev: RPE<HTMLDivElement>) => {
    if (ev.button !== 0) return;
    const el = ev.currentTarget, r = el.getBoundingClientRect(), at = (x: number) => ((x - r.left) / r.width) * T;
    onSeek(at(ev.clientX));
    const mv = (x: PointerEvent) => onSeek(at(x.clientX));
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  return (
    <div className="s4-pbar">
      <button className="btn sm icon tl-play" onClick={onToggle} aria-label={tx(playing ? "scripts.tl.pauseBtn" : "scripts.tl.play")}><Icon n={playing ? "pause" : "play"} /></button>
      <span className="tl-time num"><b>{fmtT(t)}</b> / {fmtT(total)}</span>
      <div className="s4-pst" onPointerDown={down}>
        {strip.map((x, i) => <i key={i} className={`s4-psb ${x.kind}`} style={{ left: X(x.a), width: `calc(${((Math.min(x.b, T) - x.a) / T) * 100}% - 2px)` }} data-no-i18n="1">{x.kind === "clip" ? <Icon n="video" /> : null}<span>{x.label}</span></i>)}
        <i className="s4-pph" style={{ left: X(t) }} />
      </div>
      {right}
    </div>
  );
}

/* ---------- 8. 画室底部的时间轴：收起是播放条，展开是完整轨道 ---------- */
export function TlDock({ d, open, onOpen }: { d: BD; open: boolean; onOpen: (v: boolean) => void }) {
  useTl();
  const { t, label } = useTx();
  const lanes = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useLayoutEffect(() => {
    const el = lanes.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, [open]);
  const M = model(d, t), { L, total, now, sel, us, layers } = M;
  const empty = !L.blocks.length;
  if (!open) {
    const strip: Strip = M.hslots.length ? M.hslots.map((x) => ({ a: x.a, b: x.b, label: x.c.name.replace(/\.(mp4|mov)$/i, ""), kind: "clip" })) : L.blocks.map((b) => ({ a: b.t0, b: b.t1, label: b.text, kind: "sp" }));
    return (
      <div className="s4-dock">
        <PlayBar playing={TL.playing} t={now} total={total} strip={strip} onToggle={() => TLH.toggle()} onSeek={(s) => { if (TL.playing) TLH.toggle(); M.seek(s); }}
          right={<button className="btn sm ghost s4-dkb" onClick={() => onOpen(true)}><Icon n="layers" />{t("scripts.timeline")}<Icon n="up" /></button>} />
      </div>
    );
  }

  /* 坐标换算 */
  const inner = Math.max(w, w * TL.zoom);
  const pps = inner / Math.max(0.1, total);
  const X = (sec: number) => sec * pps;
  const secAt = (clientX: number) => { const el = lanes.current!; const r = el.getBoundingClientRect(); return Math.max(0, Math.min(total, (clientX - r.left + el.scrollLeft) / pps)); };
  const snapT = (sec: number, extra: number[] = []) => {
    const cands = [0, total, TL.t, ...L.bounds, ...extra];
    let best = sec, bd = 7 / pps;
    cands.forEach((c) => { if (Math.abs(c - sec) < bd) { bd = Math.abs(c - sec); best = c; } });
    TL.guide = best !== sec ? best : null;
    return best;
  };
  const stop = () => { if (TL.playing) TLH.toggle(); };

  /* 拖动：分段移动 / 拉左右边；停顿、近景移动和调时长 */
  const drag = (ev: RPE, onMove: (sec: number, dx: number) => void, onUp?: () => void, seekOnly = false) => {
    ev.preventDefault(); ev.stopPropagation();
    const x0 = ev.clientX; let moved = false;
    const mv = (x: PointerEvent) => { if (!moved && Math.abs(x.clientX - x0) < 3) return; if (!moved) { moved = true; if (!seekOnly) M.begin(); } onMove(secAt(x.clientX), (x.clientX - x0) / pps); tlBump(); };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); TL.guide = null; if (moved && !seekOnly) { onUp?.(); save(d); } tlBump(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  const segDrag = (ev: RPE, id: string, i: number, mode: "m" | "l" | "r") => {
    M.pick({ k: "seg", id, i });
    const sg = M.segsOf(id).map((x) => x.slice()); const [a0, b0] = sg[i]!; const len = b0! - a0!;
    const lo = i > 0 ? sg[i - 1]![1]! : 0, hi = i < sg.length - 1 ? sg[i + 1]![0]! : total;
    drag(ev, (_, dx) => {
      if (mode === "m") { let a = snapT(a0! + dx); if (TL.guide == null) { const b = snapT(b0! + dx); a = b - len; } a = Math.max(lo, Math.min(hi - len, a)); sg[i] = [a, a + len]; }
      if (mode === "l") sg[i]![0] = Math.max(lo, Math.min(b0! - 0.2, snapT(a0! + dx)));
      if (mode === "r") sg[i]![1] = Math.min(hi, Math.max(a0! + 0.2, snapT(b0! + dx)));
      M.setSegs(id, sg);
    });
  };
  const unitDrag = (ev: RPE, ui: number, mode: "m" | "r") => {
    const kind = us[ui]!.k as "p" | "c";
    M.pick({ k: kind, ui });
    const base = us.slice(); const L0 = layout(base); const u0 = base[ui] as unknown as { v: number; dur: number };
    const rest = base.slice(); const mvU = rest.splice(ui, 1)[0]!; const Lr = layout(rest);
    let cur2 = base;
    drag(ev, (_, dx) => {
      let curUi = ui;
      if (mode === "r") {
        const n = { ...base[ui]! } as U;
        if (n.k === "p") n.v = Math.max(0.2, Math.min(10, +(u0.v + dx).toFixed(1)));
        if (n.k === "c") n.dur = Math.max(1, Math.min(20, +(u0.dur + dx).toFixed(1)));
        cur2 = base.slice(); cur2[ui] = n;
      } else {
        const j = nearestSlot(Lr, rest.length, L0.at[ui]! + dx);
        cur2 = rest.slice(); cur2.splice(j, 0, mvU); curUi = j;
      }
      TL.draft = cur2; TL.sel = { k: kind, ui: curUi };
    }, () => M.writeUnits(cur2));
  };
  const cuMenu = (el: Element) => openMenu(el, M.cuOpts.map(([k, n]) => ({ label: <span className="s5-mi"><Icon n="video" /><span>{n}</span></span>, on: () => M.addCu(k) })), { start: true });
  const isSel = (k: string, a: number | string, b?: number) => {
    if (!sel || sel.k !== k) return false;
    if (sel.k === "seg") return sel.id === a && sel.i === b;
    if (sel.k === "b") return sel.i === a;
    return sel.ui === a;
  };
  const laneDown = (ev: RPE) => { if (ev.target === ev.currentTarget) { stop(); if (TL.sel) M.pick(null); M.seek(secAt(ev.clientX)); } };

  /* 刻度 */
  const stp = [0.5, 1, 2, 5, 10, 15, 30, 60].find((x) => x * pps >= 64) || 60;
  const ticks = Array.from({ length: Math.floor(total / stp) + 1 }, (_, i) => i * stp);

  return (
    <div className="s4-dock open">
      <div className="tl-tr">
        <button className="btn sm icon tl-play" onClick={() => TLH.toggle()} aria-label={t(TL.playing ? "scripts.tl.pauseBtn" : "scripts.tl.play")}><Icon n={TL.playing ? "pause" : "play"} /></button>
        <span className="tl-time num"><b>{fmtT(now)}</b> / {fmtT(total)}</span>
        <span className="tl-sep" />
        <button className="btn sm ghost" onClick={M.addPause} disabled={empty}><Icon n="pause" />{t("scripts.addPause")}</button>
        <button className="btn sm ghost" onClick={(ev) => cuMenu(ev.currentTarget)} disabled={empty}><Icon n="video" />{t("scripts.closeUp")}</button>
        <button className="btn sm icon ghost" onClick={M.split} disabled={!M.canSplit} title={`${t("scripts.tl.split")}  S`} aria-label={t("scripts.tl.split")}><Icon n="scissors" /></button>
        <button className="btn sm icon ghost" onClick={M.del} disabled={!sel || sel.k === "b"} title={`${t("scripts.remove")}  ⌫`} aria-label={t("scripts.remove")}><Icon n="trash" /></button>
        <div className="grow" />
        <button className="btn sm icon ghost" disabled={!TL.hist.length} onClick={M.undo} title={`${t("scripts.tl.undo")} ⌘Z`} aria-label={t("scripts.tl.undo")}><Icon n="undo" /></button>
        <button className="btn sm icon ghost" disabled={!TL.fut.length} onClick={M.redo} title={`${t("scripts.tl.redo")} ⇧⌘Z`} aria-label={t("scripts.tl.redo")}><Icon n="redo" /></button>
        <span className="tl-sep" />
        <button className="btn sm icon ghost" onClick={() => { TL.zoom = Math.max(1, TL.zoom / 1.5); tlBump(); }} disabled={TL.zoom <= 1} aria-label={t("scripts.tl.zoomOut")}><Icon n="zoomOut" /></button>
        <input type="range" className="tl-zoom" min={1} max={8} step={0.1} value={TL.zoom} style={{ ["--p" as string]: ((TL.zoom - 1) / 7) * 100 + "%" }} onChange={(ev) => { TL.zoom = Number(ev.target.value); tlBump(); }} aria-label={t("scripts.tl.zoom")} />
        <button className="btn sm icon ghost" onClick={() => { TL.zoom = Math.min(8, TL.zoom * 1.5); tlBump(); }} disabled={TL.zoom >= 8} aria-label={t("scripts.tl.zoomIn")}><Icon n="zoomIn" /></button>
        <span className="tl-sep" />
        <button className="btn sm icon ghost" onClick={() => onOpen(false)} aria-label={t("scripts.tl.collapse")} title={t("scripts.tl.collapse")}><Icon n="down" /></button>
      </div>
      <div className="tl-tracks">
        <div className="tl-heads">
          <div className="tl-rh ru" />
          <div className="tl-rh"><Icon n="chat" />{t("scripts.tl.script")}</div>
          {M.clone ? <div className="tl-rh"><Icon n="user" />{t("scripts.tl.hostClips")}</div> : null}
          <div className="tl-rh"><Icon n="video" />{t("scripts.tl.clips")}</div>
          {[...layers].reverse().map((x) => <div key={x.id} className="tl-rh"><Icon n={KIND_IC[x.kind] || "layers"} /><span className="ellipsis">{label(x.name)}</span></div>)}
        </div>
        <div className="tl-lanes" ref={lanes} onWheel={(ev) => { if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); TL.zoom = Math.max(1, Math.min(8, TL.zoom * (ev.deltaY < 0 ? 1.1 : 0.9))); tlBump(); } }}>
          <div className="tl-in" style={{ width: inner }}>
            <div className="tl-ruler" onPointerDown={(ev) => { stop(); M.seek(secAt(ev.clientX)); drag(ev, (sec) => { TL.t = sec; }, undefined, true); }}>
              {ticks.map((x) => <span key={x} style={{ left: X(x) }}>{fmtT(x).replace(/\.0$/, "")}</span>)}
            </div>
            <div className="tl-lane" onPointerDown={laneDown}>
              {L.blocks.map((b, i) => (
                <i key={"b" + i} className={`tl-b sc${isSel("b", i) ? " on" : ""}${M.blk === b ? " now" : ""}`} style={{ left: X(b.t0), width: Math.max(2, X(b.t1 - b.t0) - 2) }} data-no-i18n="1"
                  onPointerDown={(ev) => { ev.stopPropagation(); M.pick({ k: "b", i }); }}>{b.text}</i>
              ))}
              {L.pauses.map((pz) => (
                <i key={"p" + pz.ui} className={`tl-b pz${isSel("p", pz.ui) ? " on" : ""}`} style={{ left: X(pz.t0), width: Math.max(8, X(pz.v)) }}
                  onPointerDown={(ev) => unitDrag(ev, pz.ui, "m")}><Icon n="pause" /><em className="num">{`${f1(pz.v)}s`}</em><span className="tl-hd r" onPointerDown={(ev) => unitDrag(ev, pz.ui, "r")} /></i>
              ))}
              {empty ? <span className="tl-empty">{t("scripts.tl.noScript")}</span> : null}
            </div>
            {M.clone ? (
              <div className="tl-lane" onPointerDown={laneDown}>
                {M.hslots.map((sl, i) => <i key={"h" + i} className={`tl-b hc${M.hNow && M.hNow.c.id === sl.c.id ? " now" : ""}`} style={{ left: X(sl.a), width: Math.max(6, X(sl.b - sl.a) - 2) }} data-no-i18n="1" onPointerDown={(ev) => { ev.stopPropagation(); stop(); M.seek(sl.a); }}><Icon n="video" /><span className="ellipsis">{sl.c.name.replace(/\.(mp4|mov)$/i, "")}</span></i>)}
                {!M.hslots.length ? <span className="tl-empty">{t("studio.noClipHost")}</span> : null}
              </div>
            ) : null}
            <div className="tl-lane" onPointerDown={laneDown}>
              {L.cus.map((c) => (
                <i key={"c" + c.ui} className={`tl-b cu${isSel("c", c.ui) ? " on" : ""}`} style={{ left: X(c.t0), width: Math.max(10, X(c.dur)) }} data-no-i18n="1"
                  onPointerDown={(ev) => unitDrag(ev, c.ui, "m")}><Icon n="video" /><span className="ellipsis">{M.cuName(c.v)}</span><span className="tl-hd r" onPointerDown={(ev) => unitDrag(ev, c.ui, "r")} /></i>
              ))}
            </div>
            {[...layers].reverse().map((x) => (
              <div key={x.id} className="tl-lane" title={t("scripts.tl.tipAdd")} onPointerDown={laneDown} onDoubleClick={(ev) => { if (ev.target === ev.currentTarget) M.addSeg(x.id, secAt(ev.clientX)); }}>
                {M.segsOf(x.id).map(([a, b], i) => (
                  <i key={i} title="" className={`tl-b ly k-${x.kind}${isSel("seg", x.id, i) ? " on" : ""}`} style={{ left: X(a!), width: Math.max(6, X(b! - a!) - 1) }}
                    onPointerDown={(ev) => segDrag(ev, x.id, i, "m")}>
                    <span className="tl-hd l" onPointerDown={(ev) => segDrag(ev, x.id, i, "l")} />
                    <span className="ellipsis">{label(x.name)}</span>
                    <span className="tl-hd r" onPointerDown={(ev) => segDrag(ev, x.id, i, "r")} />
                  </i>
                ))}
              </div>
            ))}
            <i className="tl-ph" style={{ left: X(now) }}><span onPointerDown={(ev) => { stop(); drag(ev, (sec) => { TL.t = snapT(sec); }, undefined, true); }} /></i>
            {TL.guide != null ? <i className="tl-guide" style={{ left: X(TL.guide) }} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 一段话按句排开、算总时长（跟着声音语速），画室按它算元素播多久 */
export function speechOf(d: BD | null | undefined, text: string) {
  applyRate(d); const L = layout(parse(text || ""));
  return { blocks: L.blocks.map((b) => ({ t0: b.t0, t1: b.t1, text: b.text })), total: plain0(text) ? L.total : 0 };
}
const plain0 = (s: string) => s.replace(TKR, "").trim();
/** 给其他地方用：这个商品讲解大概多长（含停顿） */
export const scriptSecs = (s: Script | undefined) => layout(parse(textOf(s))).total;
export const tlToast = () => m("scripts.tl.saved");
