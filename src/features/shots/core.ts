"use client";

/* 讲解画面：讲到某件商品时播什么。
   公共主播不手持商品，只有用用户视频做出来的主播才可能手持（12-14 定）。
   1. 真人视频（往期直播剪、自己传、请人拍）——画面里的动作是固定的，话术要跟着画面走（见 fit.ts）；
   2. 没有就播通用画面，不拦开播；
   3. AI 拿着讲——画面跟着话术生成，改一句只重做那一句的动作。只给自己的主播用，入口还没定，先用 AI_HOLD 关着。
   生成技术分三代（演示面板里切换）：1 现在，生成后还要练口型；2 几个月后，不练口型；3 一年后，确认就能用。
   界面三代都一样，变的只有等多久。 */
import { useEffect, useState } from "react";
import { m } from "../../lib/i18n";
import { addClipLink, type AiHold, type Clip, clipsFor, dropClipLink, type HoldAct, isClone, plain, prodOf, textOf } from "../../lib/model";
import { toast } from "../../lib/overlay";
import { hostOf, now, ownHosts, render, S, save } from "../../lib/store";
import type { Draft } from "../../lib/types";
import type { Hold } from "../create/room";

type X = { tech?: number; film?: Record<string, number>; holdTip?: boolean; foot?: { did: string; hid: string; pids: string[] } };
export const xs = () => S as unknown as X;
export const tech = () => xs().tech || 1;
/** AI 生成「拿着讲」的总开关：关着时界面里没有入口，生成过的也不播 */
export const AI_HOLD: boolean = false;

/* ---------- 1. 拿在手里：每位主播的手在哪、每件商品多大 ---------- */
const ART: Record<string, number> = { priya: 0, marcus: 1, jamie: 2 };
/** 手心的位置（主播立绘 512×900 里的坐标）和这位主播手的大小 */
const PALM = [{ x: 250, y: 506, k: 1 }, { x: 240, y: 598, k: 1.1 }, { x: 258, y: 480, k: 0.9 }];
/** 商品抠图：高宽比、拿在手里的宽度、要不要左右翻（把手朝向手） */
const CUT: Record<string, [number, number, boolean?]> = {
  p1: [0.841, 148, true], p2: [0.676, 176, true], p3: [0.617, 150], p4: [0.986, 126], p5: [1.134, 176], p6: [0.983, 86], p7: [0.642, 152], p8: [0.926, 92], p9: [2.904, 40], p10: [2.359, 54],
  p11: [0.769, 152], p12: [0.814, 116, true], p13: [2.021, 100], p14: [0.599, 164], p15: [1.333, 126], p16: [3.737, 46], p17: [0.688, 170, true], p18: [1.385, 90],
};
const POSE = [{ r: 0, x: 0 }, { r: -5, x: -8 }, { r: 5, x: 7 }];
export const artOf = (hid: string | null | undefined) => (hid && hid in ART ? ART[hid]! : null);
export const cutImg = (pid: string) => `assets/cut-${pid}.webp`;
/** 商品拿到主播手里后在画布上的位置；art 可以直接指定用哪位的手（真人视频的示意画面用） */
export function holdOf(art: number | null, pid: string | null | undefined, size = 1, pose = 0): Hold | null {
  const c = pid ? CUT[pid] : undefined; if (art == null || !c) return null;
  const p = PALM[art]!, o = POSE[pose % POSE.length]!, z = 580 / 512, w = c[1] * p.k * size * z, h = w * c[0];
  return { base: `assets/hold-${art}.webp`, fg: `assets/hold-${art}-fg.webp`, img: cutImg(pid!), x: 160 + (p.x + o.x) * z - w / 2, y: 410 + p.y * z - h, w, h, flip: !!c[2], rot: o.r };
}
/** 真人视频里穿在身上的商品：整张图已经是穿好的样子；镜头每个动作对准不同的部位（挂脖、口袋、面料） */
const WEAR: Record<string, string> = { "2:p15": "assets/wear-2-p15.webp" };
const WEAR_AT: Record<HoldAct, [number, number]> = { wide: [50, 58], lift: [48, 56], close: [46, 66], turn: [50, 59] };
export function wornOf(art: number | null, pid: string | null | undefined, act: HoldAct) {
  const img = art != null && pid ? WEAR[`${art}:${pid}`] : undefined; if (!img) return null;
  return { hold: { base: img, x: 0, y: 0, w: 0, h: 0, rot: 0 } as Hold, at: { x: WEAR_AT[act][0], y: WEAR_AT[act][1] } };
}
/** 手的位置占画面的百分比：镜头推近时对准这里 */
export const palmPct = (art: number) => ({ x: ((160 + PALM[art]!.x * (580 / 512)) / 900) * 100, y: ((410 + (PALM[art]!.y - 46) * (580 / 512)) / 1600) * 100 });
/** 穿戴类：AI 试穿和实物容易有出入，先推荐真人视频 */
export const wearable = (pid: string) => /apron|dress|shirt|jacket|coat|hat|scarf|shoe/i.test(prodOf(pid)?.name || "");
/** 这场里这件商品能不能让当前主播拿着讲 */
export const canHold = (d: Draft, pid: string) => AI_HOLD && isClone(hostOf(d.host)) && artOf(d.host) != null && pid in CUT;

/* ---------- 2. 话术 → 一句一个动作 ---------- */
export const linesOf = (d: Draft, pid: string) => (d.scripts[pid] ? (plain(textOf(d.scripts[pid])).match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean) : []);
export const secsOf = (l: string) => Math.max(2, l.split(/\s+/).filter(Boolean).length / 2.6);
export const ACTS: HoldAct[] = ["lift", "close", "turn", "wide"];
export function actsFor(lines: string[]): HoldAct[] {
  return lines.map((l, i) => {
    if (!i) return "lift";
    if (/glaze|finish|texture|spout|detail|close|fabric|pocket|handle|grain|oak|linen|lid|glass|absorb/i.test(l)) return "close";
    if (/fit|size|stack|case|side|both|pair|holds|battery|four|three/i.test(l)) return "turn";
    return i === lines.length - 1 ? "wide" : "close";
  });
}
/** 播到第 t 秒是第几句 */
export function lineAt(lines: string[], t: number) {
  const tot = lines.reduce((a, l) => a + secsOf(l), 0) || 1; let u = t % tot, i = 0;
  while (i < lines.length - 1 && u >= secsOf(lines[i]!)) { u -= secsOf(lines[i]!); i++; }
  return i;
}
export const totalOf = (lines: string[]) => lines.reduce((a, l) => a + secsOf(l), 0);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/* ---------- 3. 生成 ---------- */
/** 演示里每一代要等几秒（真实时长写在文案里） */
const GEN = [0, 24, 11, 1.2];
/** 第一代里前六成是生成动作，后四成是练口型 */
export const LIPS_AT = 62;
export const aiClip = (d: Draft, pid: string): Clip | undefined => (AI_HOLD && d.host && isClone(hostOf(d.host)) ? clipsFor(d.host).find((c) => c.ai && c.pid === pid) : undefined);
export function genPct(c: Clip) {
  const a = c.ai; if (!a || c.st === "ready") return 100;
  return Math.max(0, Math.min(100, ((now() - a.t0) / 1000 - a.q * 2.2) / GEN[a.tech]! * 100));
}
export function makeHold(d: Draft, pids: string[], o: Record<string, { size: number; pose: number }> = {}) {
  const l = clipsFor(d.host!), k = tech();
  pids.forEach((pid, q) => {
    const lines = linesOf(d, pid), ai: AiHold = { t0: now(), q, tech: k, size: o[pid]?.size ?? 1, pose: o[pid]?.pose ?? 0, lines, acts: actsFor(lines) };
    const name = `${(prodOf(pid)?.name || "Product").replace(/\W+/g, "_")}_in_hand.mp4`, dur = mmss(Math.max(4, totalOf(lines)));
    let c = l.find((x) => x.ai && x.pid === pid);
    if (!c) { c = { id: "ai" + now().toString(36) + q, name, dur, st: "uploading", pid, mb: 48, what: "AI, product in hand" }; l.push(c); addClipLink(c, "p:" + pid); }
    Object.assign(c, { ai, dur, st: "uploading" });
  });
  save(); render();
}
export function dropHold(d: Draft, pid: string) {
  const l = clipsFor(d.host!), i = l.findIndex((c) => c.ai && c.pid === pid); if (i < 0) return;
  dropClipLink(l[i]!, "p:" + pid); l.splice(i, 1); save(); render();
}
/** 话术改了：只重做变了的那几句（返回改了哪几句） */
export function staleLines(d: Draft, c: Clip) {
  const a = c.ai!, n = linesOf(d, c.pid!);
  return n.map((x, i) => (x === a.lines[i] ? -1 : i)).filter((i) => i >= 0).concat(n.length < a.lines.length ? [n.length - 1] : []);
}
export function refitHold(d: Draft, c: Clip) {
  const a = c.ai!, n = linesOf(d, c.pid!), auto = actsFor(n);
  const keep = new Map(a.lines.map((x, i) => [x, a.acts[i]!]));
  a.acts = n.map((x, i) => keep.get(x) || auto[i]!); a.lines = n; c.dur = mmss(Math.max(4, totalOf(n))); save(); render();
}

/** 生成完成：不在当前弹窗里时提示一声，点「看看」打开 */
type Done = (d: Draft, pid: string, n: number) => void;
let onDone: Done = () => {};
export const setOnDone = (f: Done) => { onDone = f; };
let batch: string[] = [];
if (typeof window !== "undefined") {
  setInterval(() => {
    if (!S) return;
    const all = (S as unknown as { clips?: Record<string, Clip[]> }).clips || {};
    let left = 0, hit = false, hid = "";
    for (const [k, l] of Object.entries(all)) for (const c of l) {
      if (!c.ai || c.st === "ready") continue;
      if (genPct(c) >= 100) { c.st = "ready"; batch.push(c.pid!); hid = k; hit = true; } else left++;
    }
    if (!hit) return;
    save(); render();
    if (left) return;
    const n = batch.length, pid = batch[0]!; batch = [];
    const d = S.drafts.find((x) => x.host === hid && x.products.includes(pid));
    if (d) onDone(d, pid, n);
  }, 350);
}

/* ---------- 4. 真人视频 ---------- */
/** 自己的主播里已经能用的那位；没有就是还没训练过 */
export const readyOwn = () => ownHosts().find((h) => h.img && h.status === "Ready");
/** 把剪出来的片段放进主播的片段库。已经有练好的主播就直接能用；没有就开始训练，练好前整场还用现在的主播 */
export function addFootage(d: Draft, segs: Array<{ pid: string; secs: number }>, src: string) {
  const own = readyOwn(), hid = own?.id || "you", first = !own && !S.trainStarted;
  if (first) { S.trainStarted = true; (S as unknown as { trainClips?: Array<{ n: string; d: number }> }).trainClips = [{ n: src, d: 296 }]; }
  const st = S as unknown as { clips?: Record<string, Clip[]>; clipSeed?: Record<string, number> };
  // 新客的片段库里只有自己剪的这些，不带示例片段；回放都是实景拍的，背景跟着视频走
  if (S.kind !== "returning" && !st.clips?.[hid]) { (st.clips ||= {})[hid] = []; (st.clipSeed ||= {})[hid] = 1; }
  if (first) S.hostDet = { ...S.hostDet, [hid]: "real" };
  // 练好以后在商品步问一句换不换（见 ShotBand）
  if (!own) xs().foot = { did: d.id, hid, pids: segs.map((x) => x.pid) };
  const l = clipsFor(hid);
  segs.forEach((g, i) => {
    const name = `${(prodOf(g.pid)?.name || "Product").replace(/\W+/g, "_")}_Live.mp4`;
    const c: Clip = { id: "rp" + now().toString(36) + i, name, dur: mmss(g.secs), st: own ? "ready" : "training", pid: null, mb: 60, what: "From a past live", ...(own ? {} : { tr: true }) };
    // 新剪的排最前面，讲这件商品时先播它
    l.forEach((x) => dropClipLink(x, "p:" + g.pid));
    l.unshift(c); addClipLink(c, "p:" + g.pid);
  });
  save();
  return { hid, own };
}

/** 局部计时刷新：只重画用到它的组件，不动整页 */
export function useTick(on: boolean, ms = 300) {
  const [n, f] = useState(0);
  useEffect(() => { if (!on) return; const x = setInterval(() => f((v) => v + 1), ms); return () => clearInterval(x); }, [on, ms]);
  return n;
}
export const say = (k: string, v?: Record<string, string | number>) => toast(m("shots." + k, v));
