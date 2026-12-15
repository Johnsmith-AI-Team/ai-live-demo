"use client";

/* 编辑页共用的数据和判定（原型 builder2–7、v15-s3、v15-s7 叠完之后的最终口径） */
import { HOSTS, PAIR } from "../../lib/data";
import { type Clip, clipUsable, freeStart, isClone, linksOf, openSt, SECS, secState } from "../../lib/model";
import { route } from "../../lib/router";
import { autoBg, draftOf, EXTRA_HOSTS, fitScene, type HostBg, hostBg, hostsAll, ownHosts, S, save } from "../../lib/store";
import type { Draft } from "../../lib/types";
import "../library/voices-data";

/** 编辑页用到的草稿扩展字段 */
export type Layer = {
  id: string; kind: "sticker" | "banner" | "card" | "video" | "qa"; name: string; x: number; y: number; w: number;
  hidden?: boolean; locked?: boolean; op?: number; art?: string; frames?: string[]; play?: string; text?: string;
  tint?: string; dur?: string; loop?: boolean; q?: string; a?: string; u?: string;
  /** 近景视频撑满整个画面，并且盖在所有图层最前面 */
  fill?: boolean;
};
/** 主播在画面里的位置：x 是人的中线，y 是比默认低多少（都是画布百分比），s 是大小（100 为默认），lk 锁定 */
export type HostAt = { x: number; y: number; s: number; lk?: boolean };
export type Vis = {
  /** 整场一份，各个商品、插播都一样；没挪过就没有 */
  host?: HostAt;
  general: { layers: Layer[] };
  product: Record<string, { rounds: { layers: Layer[] }[] }>;
  qa: Record<string, { layers: Layer[] }>;
  brk: Record<string, { dur: number; layers: Layer[] }>;
  /** 主动互动（有人关注、加购……）的专属画面 */
  gd?: Record<string, { layers: Layer[] }>;
  trans: { mode: string; line: string; items: { id: string; on: boolean }[] };
};
export type BD = Draft & {
  recheck?: Record<string, string>; confirmed?: Record<string, boolean>; liveLang?: string;
  voiceRate?: number; voiceVol?: number; voiceManual?: boolean; vis?: Vis; custom?: Record<string, boolean>;
  ov?: Record<string, boolean>; format?: string;
  /** 商品贴片样式，整场统一：classic 经典 / dark 深色 / bold 醒目 / mini 迷你 */
  cardStyle?: string;
};

/** 当前路由上的草稿 */
export const cur = () => draftOf(route()[1]) as BD | undefined;

/* ---------- 节的顺序：复刻创建流程 D1 改成 主播 → 商品 → 话术 → 画面 → 互动 → 排期（画面要看哪些商品用了复刻视频） ---------- */
const ORDER = ["avatar", "products", "scripts", "visuals", "interact", "platform"] as const;
export const SECS5 = ORDER.map((id) => SECS.find((s) => s.id === id)!);
export const CONTENT = ["avatar", "products", "scripts", "visuals", "interact"] as const;
export const b2first = (d: Draft) => (SECS5.find((s) => openSt(secState(d, s.id).st)) || { id: "review" }).id;
/** 都配好了就能进「预览开播」；只剩主播在训练也算，开播那一步再拦 */
export const rv2Ready = (d: Draft) => SECS5.every((s) => !openSt(secState(d, s.id).st));
/** 汇总页能不能进：只看有没有待完成、待修改的节。「待确认」不拦——开播前检查也不拦它，已定时的场次也可能带着它 */
export const rvOpen = (d: Draft) => SECS5.every((s) => { const x = secState(d, s.id).st; return x !== "warn" && x !== "todo"; });
export const b3goLabel = (d: Draft) => (d.platform !== "TikTok" && d.timing === "schedule" ? "reviewSchedule" : "reviewGoLive");
export const goLabel = (d: Draft) => (d.platform === "Shopee" && d.timing === "schedule" ? "scheduleLive" : "goLiveNow");
export const isLive = (d: Draft | undefined) => !!d && (d.live === "live" || d.live === "preparing");

/** 新建的内容默认「准备好就开播」（不再强制改成定时）；选了定时但还没填时间的，补成明天 19:00。每次渲染编辑页都跑 */
export function rv3Def(d: Draft) {
  if (d.platform !== "TikTok" && d.timing === "schedule" && !d.time && d.live !== "live") {
    d.time = freeStart(d);
  }
}

/* ---------- 平台、语言 ---------- */
export const LANGS = ["English", "Bahasa Melayu", "Bahasa Indonesia", "ไทย", "Tiếng Việt", "Filipino", "繁體中文", "日本語", "Português", "Español"];
export const PLAT_NAME = (p: string) => (p === "TikTok" ? "TikTok Shop" : p);
export const REGIONS: Record<string, string[]> = {
  Shopee: ["Singapore", "Malaysia", "Philippines", "Thailand", "Indonesia", "Vietnam", "Taiwan", "Brazil", "Mexico"],
  TikTok: ["United States", "United Kingdom", "Malaysia", "Philippines", "Thailand", "Indonesia", "Vietnam"],
};
const TZS = [["Singapore", "Asia/Singapore"], ["Malaysia", "Asia/Kuala_Lumpur"], ["Philippines", "Asia/Manila"], ["Taiwan", "Asia/Taipei"]];
export const tzOf = (d: Draft) => TZS.find((z) => `${d.region || ""} ${d.shop || ""}`.includes(z[0]!)) || TZS[0]!;

/* ---------- 主播与声音 ---------- */
export { PAIR };
export type Host = (typeof HOSTS)[number] & { progress?: number; bg?: HostBg };
const VS = { M: ["daniel", "upbeat", "deep", "friendly", "smooth", "easygoing"], F: ["samantha", "cheerful", "gentle", "lively", "soft", "stylist", "karen"] };
EXTRA_HOSTS.forEach((h, i) => { const l = VS[h.gender === "M" ? "M" : "F"]; PAIR[h.id] ??= l[i % l.length]!; });
export const publicHosts = () => (hostsAll() as Host[]).filter((h) => !isClone(h));
export const cloneHosts = () => ownHosts() as unknown as Host[];
export const CLIP_ST = { notcloned: "Not cloned", review: "In review", ready: "Ready", failed: "Failed" } as const;
/** 片段库（原型 v15-s3 clipsOf：只放基础 7 段；Step 5 商品节用 model.clipsFor 时再补商品片段，和原型一样共用 S.clips） */
export function clipsOf(hid: string): Clip[] {
  const st = S as unknown as { clips?: Record<string, Clip[]> };
  st.clips = st.clips || {};
  if (!st.clips[hid]) st.clips[hid] = [
    { id: "c1", name: "Mug_Closeup_01.mp4", dur: "0:18", st: "ready", pid: "p1", mb: 86 },
    { id: "c2", name: "Kettle_Pour_02.mp4", dur: "0:24", st: "ready", pid: "p2", mb: 112 },
    { id: "c3", name: "Ceramic_Bowl_Stack_05.mp4", dur: "0:15", st: "ready", pid: null, mb: 74 },
    { id: "c4", name: "Towel_Fold_03.mp4", dur: "0:21", st: "review", pid: "p4", mb: 98 },
    { id: "c5", name: "Greeting_General.mp4", dur: "0:09", st: "ready", pid: null, general: true, mb: 41 },
    { id: "c6", name: "Face_Cream_Apply.mp4", dur: "0:27", st: "failed", pid: "p8", mb: 130, why: "Face not clear in 0:12–0:18" },
    { id: "c7", name: "Serum_Drops_01.mp4", dur: "0:12", st: "notcloned", pid: null, mb: 55 },
  ];
  return st.clips[hid]!;
}
export function clipStats(hid: string) {
  const l = clipsOf(hid);
  return { ready: l.filter((c) => c.st === "ready").length, review: l.filter((c) => c.st === "review" || c.st === "training" || c.st === "uploading").length, unlinked: l.filter((c) => !linksOf(c).length && !c.general).length, linked: l.filter((c) => linksOf(c).length).length };
}

/** 主播身上有专属片段的商品：片段能用、绑了商品（素材层的事实，跟哪场直播无关） */
export const clipProds = (hid: string) => new Set(clipsOf(hid).filter(clipUsable).flatMap((c) => linksOf(c).filter((k) => k.startsWith("p:")).map((k) => k.slice(2))));
/** 实景主播：背景跟着视频走，场景模板锁住 */
export const bgLocked = (d: Draft) => hostBg(d.host) === "real";
/** 改主播的背景识别结果：用这位主播、还没开播的场次跟着换背景 */
export function setHostBg(hid: string, bg: HostBg) {
  const o = { ...S.hostBg };
  if (bg === autoBg(hid)) delete o[hid]; else o[hid] = bg;
  S.hostBg = o;
  S.drafts.filter((d) => d.host === hid && d.live !== "live" && d.live !== "ended").forEach(fitScene);
  save();
}

/** 主播节的界面状态（离开这一节时收起换声音、调音） */
export const A = { q: "", g: "all", tune: false, vopen: false, vlang: null as string | null, vq: "", all: {} as Record<string, boolean>, bgGo: false };
/** 左侧清单收起 */
export const UI = { col: false };
