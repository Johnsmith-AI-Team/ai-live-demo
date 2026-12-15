"use client";

/* ② 画面与贴片（原型 v15-s4）：
   一层（工作区里）：「画面 / 贴片」两个页签、9:16 画布、右上角进画室；按商品、问答、插播、转场的入口收成几行
   二层（全屏画室）：通用 / 商品 / 问答 / 插播 4 个视角；拖动、拖角缩放、吸附参考线、图层显隐锁定排序、撤销；商品多轮；转场；素材库
   动效：画室进出、视角与轮次滑块、选中手柄弹出、拖动投影、上传进度；系统要求减弱动效时全部关闭 */
import { flushSync } from "react-dom";
import { type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { type Clip, clipAt, clipSlots, clipsOfEl, clipUsable, cloneOn, customVis, dropClipLink, generalClip, idleClips, prodOf, qaPick, type Slot, textOf, whatOf } from "../../lib/model";
import { closeOverlay, currentOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { hostOf, render, repaint, save, useVersion } from "../../lib/store";
import { Room, SCENES2 } from "../create/room";
import { ArtEl, assetOf, BREAKS, CARD_POS, CARD_STYLES, cardSide, cardStyleOf, clone, customFrom, KIND_IC, ProdCard, ProdImg, QAS, reduce, reId, seedBreak, Stage, sticker, syncGeneral, uid, VidEl, vis } from "./art";
import { SecHead } from "./avatar";
import { clampHost, dragHost, HOST_ID, HOST_S, hostAt, hostFree, hostMoved, hostShown, paintHost } from "./host-at";
import { A, type BD, bgLocked, cur, type HostAt, type Layer } from "./data";
import { openLib } from "./library";
import { lineOf, PlayBar, setLine, speechOf, type Strip, TL, TlCap, TlDock, TlFx, TLH, tlBump, tlFrame, TlInsp, tlKeys, tlStart, tlStop, tlSync, tlTotal, useTlPick } from "../sections/timeline";
import { GUIDES, qaOf } from "../sections/interact";
import { stratOf } from "../sections/product-overlays";
import { Sw } from "../sections/ui";
import { Select } from "../../components/select";
import type { Draft } from "../../lib/types";
import { openClipBind } from "./clip-bind";
import { fkLock, LockTag, RoomBanner, StudioNote } from "../fk";
import { RoomLocks } from "../fk/mode";

export const TPL = ["kitchen", "cozy", "sage", "slate", "rose", "holiday"].filter((x) => SCENES2[x]);
/** 实景主播：第一格是视频里的背景，其余场景锁住；绿幕主播和公共主播随便换 */
const tplsOf = (d: Draft) => (bgLocked(d) ? ["own", ...TPL.slice(0, 5)] : TPL);
/** 点了锁住的场景：下面那行说明轻轻晃一下，告诉用户为什么换不了 */
let nudgeN = 0;
function TplGrid({ d }: { d: Draft }) {
  const { t, label } = useTx();
  const lk = bgLocked(d), h = hostOf(d.host);
  return (
    <>
      <div className={`s4-tpl ${lk ? "lk" : ""}`}>
        {tplsOf(d).map((r, i) => {
          const off = lk && r !== "own";
          return (
            <button key={r} className={`${d.scene === r ? "on" : ""} ${off ? "off" : ""}`} style={{ "--i": i } as CSSProperties} aria-disabled={off || undefined}
              onClick={() => { if (off) { nudgeN++; repaint(); } else setScene(r); }} title={off ? t("studio.bgLockedTip") : label(SCENES2[r]!.name)}>
              <span className="s4-tpi"><RoomTpl id={r} /></span>
              {off ? <span className="s4-lk"><Icon n="lock" /></span> : null}
            </button>
          );
        })}
      </div>
      {lk ? (
        <div key={nudgeN} className={`s4-bgl ${nudgeN ? "nudge" : ""}`}>
          <Icon n="lock" /><span className="grow">{t("studio.bgLocked", { name: label(h?.name || "") })}</span>
          <button className="s4-bgc" onClick={() => { A.bgGo = true; go(`#/builder/${d.id}/avatar`); }}>{t("studio.bgChange")}<Icon n="chev" /></button>
        </div>
      ) : null}
    </>
  );
}

/* ---------- 画室状态 ---------- */
export const S4 = { tab: "look", view: "general", sel: null as string | null, pid: null as string | null, round: 0, qid: "q0", bid: "flash", gid: "follow", guides: true, play: false, dock: false, back: "", q: "", lh: 0, hist: [] as string[], did: null as string | null };

/* ---------- 直播元素：商品 / 问答 / 主动互动 / 插播，各自的画面和主播片段 ---------- */
/** 开着的主动互动（Shopee 没有进场问候） */
export const guideList = (d: Draft) => (d.guidesOn === false ? [] : GUIDES.filter((g) => !(g.ev && d.platform === "Shopee") && d.guides && d.guides[g.k]).map((g) => g.k));
/** 当前视角对应的元素（默认画面返回空） */
export function elKey(d: BD) {
  if (S4.view === "product") { const pid = S4.pid && d.products.includes(S4.pid) ? S4.pid : d.products[0]; return pid ? "p:" + pid : ""; }
  if (S4.view === "qa") return "q:" + S4.qid;
  if (S4.view === "guide") return "g:" + S4.gid;
  if (S4.view === "break") return "b:" + S4.bid;
  return "";
}
/** 这个元素播多久：商品按讲解话术，问答按回复，互动 6 秒，插播按设置，默认画面按通用片段 */
export function elTotal(d: BD) {
  const k = elKey(d);
  if (k.startsWith("p:")) return Math.max(4, speechOf(d, textOf(d.scripts[k.slice(2)])).total);
  if (k.startsWith("q:") || k.startsWith("g:")) return Math.max(3, tlTotal(d, k));
  if (k.startsWith("b:")) return Math.max((vis(d).brk[k.slice(2)] || { dur: 15 }).dur, tlTotal(d, k));
  const g = generalClip(d); return g ? Math.max(6, Number(g.dur.split(":")[1]) || 9) : 10;
}
/** 问答正在讲哪件商品：取它关联的第一个商品（没有就是第一个商品） */
const curPidOf = (d: BD, k: string) => (k.startsWith("q:") ? qaOf(d).find((x) => x.id === k.slice(2))?.prods?.[0] : null) || d.products[0] || null;
/** 这个元素实际播的片段：绑了就按顺序排满；没绑时商品、插播播通用片段，问答、互动接着播当前商品的片段 */
export function slotsOf(d: BD, total = elTotal(d)): { slots: Slot[]; bound: boolean } {
  if (!cloneOn(d)) return { slots: [], bound: false };
  const k = elKey(d), own = k ? clipsOfEl(d, k).filter(clipUsable) : [];
  return { slots: clipSlots(own.length ? own : idleClips(d, k, curPidOf(d, k)), total), bound: !!own.length };
}

type Ctx = { layers: Layer[]; custom: boolean; pid?: string | null; e?: { rounds: { layers: Layer[] }[] }; none?: boolean; b?: { dur: number; layers: Layer[] }; general?: boolean };
export function ctx(d: BD): Ctx {
  const v = vis(d);
  if (S4.view === "product") {
    const pid = S4.pid && d.products.includes(S4.pid) ? S4.pid : d.products[0]; S4.pid = pid || null;
    const e = pid ? v.product[pid] : undefined;
    if (e) { S4.round = Math.min(S4.round, e.rounds.length - 1); return { layers: e.rounds[S4.round]!.layers, custom: true, pid, e }; }
    return { layers: v.general.layers, custom: false, pid, none: !pid };
  }
  if (S4.view === "qa") { const qs = qaOf(d); if (!qs.some((x) => x.id === S4.qid)) S4.qid = qs[0]?.id || "q0"; const e = v.qa[S4.qid]; return { layers: e ? e.layers : v.general.layers, custom: !!e, pid: d.products[0], none: !qs.length }; }
  if (S4.view === "guide") { const gs = guideList(d); if (!gs.includes(S4.gid)) S4.gid = gs[0] || "follow"; const e = (v.gd || {})[S4.gid]; return { layers: e ? e.layers : v.general.layers, custom: !!e, pid: d.products[0], none: !gs.length }; }
  if (S4.view === "break") {
    if (!v.brk[S4.bid]) v.brk[S4.bid] = { dur: S4.bid === "follow" ? 8 : 15, layers: seedBreak(S4.bid) };
    return { layers: v.brk[S4.bid]!.layers, custom: true, pid: d.products[0], b: v.brk[S4.bid] };
  }
  return { layers: v.general.layers, custom: true, pid: d.products[0], general: true };
}
const fresh = (d: BD) => { if (S4.did !== d.id) { S4.did = d.id; S4.hist = []; S4.sel = null; } };
export const mut = (d: BD) => { fresh(d); TLH.last = "s4"; S4.hist.push(JSON.stringify(d.vis)); if (S4.hist.length > 50) S4.hist.shift(); };
export const selLayer = (d: BD) => { const c = ctx(d); return c.custom ? c.layers.find((L) => L.id === S4.sel) : undefined; };

/* ---------- 滑块指示条：重绘后从旧位置滑到新位置（原型 s4 render 包装） ---------- */
let indPrev: Record<string, string> = {};
export function useIndSlide() {
  useLayoutEffect(() => {
    const now: Record<string, string> = {};
    document.querySelectorAll<HTMLElement>("[data-ind]").forEach((el) => {
      const k = el.dataset.ind!, n = el.style.getPropertyValue("--i"), o = indPrev[k];
      now[k] = n;
      if (reduce() || o === undefined || o === "" || o === n) return;
      el.classList.add("s4-still"); el.style.setProperty("--i", o); void el.offsetWidth;
      el.classList.remove("s4-still"); el.style.setProperty("--i", n);
    });
    indPrev = now;
  });
  useEffect(() => () => { indPrev = {}; }, []);
}
const lastScene: Record<string, string | null | undefined> = {};
/** 和上一次提交时比，值变了没有（开发模式下渲染会跑两遍，不能在渲染里改模块变量） */
function useChanged(v: string | null) {
  const r = useRef<string | null | undefined>(undefined);
  const changed = r.current !== undefined && r.current !== v;
  useEffect(() => { r.current = v; });
  return { changed, first: r.current === undefined };
}

export function Seg({ k, opts, val, on }: { k: string; opts: [string, ReactNode][]; val: string; on: (v: string) => void }) {
  const i = Math.max(0, opts.findIndex((o) => o[0] === val));
  return (
    <div className="seg sm full s4-seg" data-ind={k} style={{ "--n": opts.length, "--i": i } as CSSProperties}>
      <i className="s4-ind" />
      {opts.map(([v, n]) => <button key={v} aria-pressed={v === val} onClick={() => on(v)}>{n}</button>)}
    </div>
  );
}
export const cardPos = (layers: Layer[]) => { const card = layers.find((L) => L.kind === "card"); return !card || card.hidden ? "Hidden" : cardSide(card) ? "Side" : "Bottom"; };

/* ================= 一层：工作区里的「画面与贴片」 ================= */
export function VisualsSection({ d }: { d: BD }) {
  const { t, label } = useTx();
  useIndSlide();
  const v = vis(d), G = v.general.layers;
  const tab = S4.tab === "overlays" ? "overlays" : "look";
  const ovs = G.filter((L) => L.kind === "sticker" || L.kind === "video");
  // 原型 S4.lastScene 按草稿记、跨页面保留：在画室素材里换了背景，退出来也会淡入
  const prevScene = lastScene[d.id];
  const sceneChanged = prevScene !== undefined && prevScene !== d.scene;
  useEffect(() => { lastScene[d.id] = d.scene; });
  const pos = cardPos(G);
  // 画布上可以直接选中贴片、拖动位置、拉角缩放；更细的（图层、属性、按元素）进画布编辑
  const selId = G.some((L) => L.id === S4.sel) || (S4.sel === HOST_ID && hostFree(d)) ? S4.sel : null, pp = useChanged(selId);
  const cv = customVis(d), nP = cv.length, nQ = Object.keys(v.qa).length, nT = v.trans.items.filter((x) => x.on && assetOf(x.id)).length;
  const nB = cloneOn(d) ? d.products.filter((pid) => clipsOfEl(d, "p:" + pid).length).length : -1;
  const row = (view: string, ic: string, name: string, val: ReactNode) => (
    <button key={name} className="s4-mr" onClick={() => openStudio(view)}><span className="s4-mi"><Icon n={ic} /></span><span className="grow">{t(name)}</span><b>{val}</b><Icon n="chev" /></button>
  );
  return (
    <>
      <SecHead title={label("Room & visuals")} desc="" />
      {/* 复刻 D1：画面挪到商品、话术之后，一条横幅说清哪些商品播复刻视频、画面能改多少，确认一次 */}
      {/* 复刻 D2：复刻直播把和视频冲突的设置锁住，写明原因 */}
      <RoomBanner d={d} open={(pid) => openStudio("product:" + pid)} title={d.mode === "fk" ? "fkc.room.t" : undefined} extra={d.mode === "fk" ? <RoomLocks d={d} /> : undefined} />
      <div className="b6-bar s4-bar">
        <div className="seg sm s4-seg" data-ind="vtab" style={{ "--n": 2, "--i": tab === "look" ? 0 : 1 } as CSSProperties}>
          <i className="s4-ind" />
          <button aria-pressed={tab === "look"} onClick={() => { S4.tab = "look"; render(); }}><Icon n="image" />{t("studio.look")}</button>
          <button aria-pressed={tab === "overlays"} onClick={() => { S4.tab = "overlays"; render(); }}><Icon n="sticker" />{t("studio.overlays")}<span className="s4-cnt">{ovs.filter((L) => !L.hidden).length}</span></button>
        </div>
        <span className="s4-scope"><Icon n="layers" />{t("studio.generalWhole")}</span><div className="grow" />
      </div>
      <div className="ws s4-ws">
        <div className="rcv s4-rcv">
          <Stage key={d.scene} d={d} layers={G} o={{ edit: true, sel: selId, pop: pp.changed, pid: d.products[0], cls: sceneChanged ? "s4-fade" : "" }} />
          <button className="s4-edit" onClick={() => { openStudio("general"); S4.sel = selId; }}><Icon n="wand" /><span>{t("studio.editCanvas")}</span></button>
        </div>
        <aside className="card insp s4-insp">
          <div className="s4-pane" data-pane={tab}>
            {tab === "look" ? (
              <>
                <div className="field">
                  <label>{t("studio.template")}</label>
                  <TplGrid d={d} />
                  {bgLocked(d) ? null : <button className="s4-lnk" onClick={() => openLib("bg")}><Icon n="image" />{t("studio.moreBg")}<Icon n="chev" /></button>}
                </div>
                {hostFree(d) ? <div className={`field s4-hfd ${selId === HOST_ID ? "on" : ""}`}><label>{t("studio.host")}<HostReset d={d} /></label><HostSize d={d} /></div> : null}
                <div className="field"><label>{t("studio.productCard")}</label><Seg k="vcard" opts={[["Bottom", t("studio.bottom")], ["Side", t("studio.side")], ["Hidden", t("studio.hidden")]]} val={pos} on={setCard} />
                  {pos !== "Hidden" && <div className="s4-csr"><span className="small muted">{t("studio.cardStyle")}</span><Seg k="vcs" opts={CARD_STYLES.map((k) => [k, t("studio.cs." + k)] as [string, ReactNode])} val={cardStyleOf(d)} on={setCardStyle} /></div>}
                </div>
              </>
            ) : (
              <>
                <div className="s4-ovl">
                  {ovs.slice().reverse().map((L) => (
                    <div key={L.id} className={`s4-ovr ${L.hidden ? "off" : ""} ${L.id === selId ? "on" : ""}`} onClick={() => { if (!L.hidden) { S4.sel = L.id; render(); } }}>
                      <span className="s4-ovt">{L.kind === "video" ? <VidEl tint={L.tint} dur={L.dur} /> : <ArtEl k={L.art} />}</span>
                      <span className="grow s4-ovm"><b className="ellipsis">{label(L.name)}</b>
                        <i>{L.kind === "video" ? t("studio.ovVideo", { d: L.dur || "0:05" }) : (L.frames && L.frames.length > 1 ? `${t("studio.images", { n: L.frames.length })} · ${t(L.play === "random" ? "studio.random" : "studio.inOrder")}` : t("studio.images", { n: 1 }))}</i></span>
                      <button className="switch" role="switch" aria-checked={!L.hidden} onClick={(e) => { e.stopPropagation(); mut(d); L.hidden = !L.hidden; if (L.hidden && S4.sel === L.id) S4.sel = null; syncGeneral(d); save(d); render(); }} aria-label={label(L.name)} />
                    </div>
                  ))}
                </div>
                <button className="btn s4-wide" onClick={() => openLib("add")}><Icon n="plus" />{t("studio.addOverlay")}</button>
              </>
            )}
          </div>
          <div className="s4-more">
            {/* 会议议题 3.1：按钮说结果——给单个商品定制画面；3.2：定制过的商品直接露出来 */}
            <button className={`s4-pp ${nP ? "on" : ""}`} onClick={() => openStudio("product" + (cv[0] ? ":" + cv[0] : ""))} disabled={!d.products.length}>
              <span className="s4-ppi"><Icon n="wand" /></span>
              <span className="grow"><b>{t("studio.ppCta")}</b><i>{nP ? t("studio.ppN", { n: nP }) : t("studio.ppNone")}</i></span>
              {nP ? <span className="s4-ppt">{cv.slice(0, 3).map((p, i) => <ProdImg key={p} p={prodOf(p)!} cls={`s4-ppim i${i}`} />)}{nP > 3 ? <em className="num">{`+${nP - 3}`}</em> : null}</span> : null}
              <Icon n="chev" />
            </button>
            {nB >= 0 ? row("product", "video", "studio.hostClips", t("studio.clipsBound", { n: nB, m: d.products.length })) : null}
            {row("break", "sparkle", "studio.breakIns", t("studio.brkOnN", { n: BREAKS.filter((b) => stratOf(d).brk[b.id]?.on).length }))}
            {row("qa", "chat", "studio.qaVisuals", nQ ? t("studio.nCustom", { n: nQ }) : "—")}
            {row("product", "film", "studio.transitions", t("studio.nVideos", { n: nT }))}
          </div>
        </aside>
      </div>
    </>
  );
}

export const RoomTpl = ({ id }: { id: string }) => <Room id={id} fmt="p" />;

export function setScene(id: string) { const d = cur(); if (!d) return; d.scene = id; save(d); render(); }
export function setCard(pos: string) {
  const d = cur(); if (!d) return;
  const G = vis(d).general.layers, card = G.find((L) => L.kind === "card"); if (!card) return; mut(d);
  if (pos === "Hidden") { card.hidden = true; d.layout = "Hidden"; }
  else { Object.assign(card, CARD_POS["Product card · " + pos], { hidden: false }); d.layout = "Product card · " + pos; glide(); }
  save(d); render();
}
/** 商品贴片样式：整场统一；画室里能撤销 */
function setCardStyle(k: string) {
  const d = cur(); if (!d) return; mut(d);
  if (k === "classic") delete d.cardStyle; else d.cardStyle = k;
  save(d); render();
}
/** 画室里选样式：每种样式一张小样（用当前这场的商品） */
function CardStyles({ d, pid, side }: { d: BD; pid?: string | null; side?: boolean }) {
  const { t } = useTx();
  const now = cardStyleOf(d);
  return (
    <div className={`s4-csg ${side ? "vt" : ""}`} role="radiogroup" aria-label={t("studio.cardStyle")}>
      {CARD_STYLES.map((k) => (
        <button key={k} role="radio" aria-checked={now === k} className={now === k ? "on" : ""} onClick={() => setCardStyle(k)}>
          <span className="s4-csv" aria-hidden="true"><span className="s4-csa"><ProdCard d={d} pid={pid} cs={k} side={side} /></span></span>
          <b>{t("studio.cs." + k)}</b>
        </button>
      ))}
    </div>
  );
}
/** 进画室；back 是点完成后回去的页面（默认回画面页） */
export function openStudio(arg: string, back = "") {
  const d = cur(), [view, ...rest] = (arg || "general").split(":"), id = rest.join(":");
  if (route()[3] !== "studio") S4.back = back;
  S4.view = view || "general"; S4.sel = null; S4.round = 0;
  if (id) { if (view === "product") S4.pid = id; if (view === "qa") S4.qid = id; if (view === "guide") S4.gid = id; if (view === "break") S4.bid = id; }
  if (d) go(`#/builder/${d.id}/visuals/studio`);
}
registerAction("setScene", setScene);
registerAction("s4Open", (arg) => { S4.dock = false; openStudio(arg, location.hash); });
registerAction("s4Timeline", (pid) => { S4.dock = true; openStudio("product:" + pid, location.hash); });

/* ================= 二层：全屏画室 ================= */
let playT: ReturnType<typeof setInterval> | null = null, clipT: ReturnType<typeof setInterval> | null = null, frame = 0, tick = 0;
const frames: Record<string, { art: string; n: number }> = {};
const playSubs = new Set<() => void>();
const bump = () => { tick++; playSubs.forEach((f) => f()); };
/** 片段时钟：切元素归零，播完从头再来 */
const CL = { t: 0, key: "" };
function seekClip(t: number) { CL.t = t; bump(); }
function startPlay() {
  S4.play = true; if (playT) clearInterval(playT); if (clipT) clearInterval(clipT); frame = 0;
  const d0 = cur();
  if (tlView()) tlStart();
  else if (d0 && cloneOn(d0)) clipT = setInterval(() => { const d = cur(); if (!d || route()[3] !== "studio") return stopPlay(); CL.t += 0.1; if (CL.t >= elTotal(d)) CL.t = 0; bump(); }, 100);
  playT = setInterval(() => {
    const d = cur(); if (!d || route()[3] !== "studio") return stopPlay();
    frame++;
    ctx(d).layers.forEach((L) => {
      if (!L.frames || L.frames.length < 2 || L.hidden) return;
      frames[L.id] = { art: L.play === "random" ? L.frames[Math.floor(Math.random() * L.frames.length)]! : L.frames[frame % L.frames.length]!, n: frame };
    });
    bump();
  }, 1100);
}
/** 停下来；quiet 用在渲染里（换了元素），不发通知 */
function halt() { S4.play = false; if (playT) clearInterval(playT); if (clipT) clearInterval(clipT); playT = clipT = null; for (const k in frames) delete frames[k]; }
export function stopPlay() { halt(); tlStop(); bump(); }
const togglePlay = () => { if (S4.play) stopPlay(); else startPlay(); bump(); };
const playSub = (f: () => void) => { playSubs.add(f); return () => { playSubs.delete(f); }; };
const usePlayFrame = () => useSyncExternalStore(playSub, () => tick, () => 0);
const usePlaying = () => useSyncExternalStore(playSub, () => S4.play, () => false);
Object.assign(TLH, {
  toggle: togglePlay,
  onEnd: () => stopPlay(),
  onSel: () => { if (TL.sel) S4.sel = null; render(); },
  layerSel: () => !!S4.sel,
});

/** 商品、问答、互动、插播都有时间轴；默认画面只有播放条 */
const tlView = () => S4.view !== "general";
const tlKeyOf = (c: Ctx) => (S4.view === "product" ? c.pid || "" : S4.view === "qa" ? "q:" + S4.qid : S4.view === "guide" ? "g:" + S4.gid : "b:" + S4.bid);
export function Studio({ d }: { d: BD }) {
  const { t, label } = useTx();
  useIndSlide();
  const playing = usePlaying();
  fresh(d);
  const c = ctx(d), prod = tlView() && !c.none && !!tlKeyOf(c) && (S4.view !== "product" || !!c.pid);
  if (prod) tlSync(tlKeyOf(c), S4.view === "product" ? S4.round : 0);
  if (!c.custom || (S4.sel === HOST_ID ? !hostShown(d) : !c.layers.find((L) => L.id === S4.sel))) S4.sel = null;
  const enter = useRef(true);
  const isEnter = enter.current;
  useEffect(() => { enter.current = false; });
  useEffect(() => () => stopPlay(), []);
  const key = [S4.view, S4.pid, S4.round, S4.qid, S4.gid, S4.bid].join("|");
  if (CL.key !== key) { CL.key = key; CL.t = 0; halt(); }
  const sw = useChanged(key), pp = useChanged(S4.sel);
  // r2 微移只改 DOM 不重绘，选中框的 pop 会一直留到下次真正重绘；这里微移触发的那次重绘沿用上一次的 pop
  const popRef = useRef(false);
  const pop = holdPop ? popRef.current : pp.changed;
  popRef.current = pop;
  useEffect(() => { holdPop = false; });
  // 会议议题 3.4：单品、插播常驻；问答、主动互动不常用，收进最后一格「更多」，在这两个视角时这一格显示它的名字
  const views = [["general", "general", "layers"], ["product", "products", "box"], ["break", "breakIns", "sparkle"], ["more", "more", "more"]] as const;
  const MORE = [["qa", "qa", "chat", "qaSub"], ["guide", "guides", "radio", "guidesSub"]] as const;
  const inMore = MORE.find((x) => x[0] === S4.view);
  const vi = inMore ? 3 : views.findIndex((x) => x[0] === S4.view);
  const goView = (k: string) => { S4.view = k; S4.sel = null; S4.round = 0; S4.q = ""; render(); };
  const moreMenu = (el: Element) => openMenu(el, MORE.map(([k, n, ic, sub]) => ({ on2: S4.view === k, on: () => goView(k),
    label: <span className="s4-mm"><span className="s4-ii"><Icon n={ic} /></span><span className="grow"><b>{t("studio." + n)}</b><i>{t("studio." + sub)}</i></span>{S4.view === k ? <Icon n="check" /> : null}</span> })), { cls: "s4-moremenu" });
  const rootRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={rootRef} className={`s4-studio ${isEnter && !reduce() ? "s4-enter" : ""} ${prod && S4.dock ? "dock-open" : ""}`}>
      <header className="s4-top">
        <button className="btn icon ghost" onClick={exitStudio} aria-label={t("studio.close")} title="Esc"><Icon n="close" /></button>
        <div className="s4-tt"><b>{t("studio.title")}</b><span>{d.name}</span></div>
        <div className="s4-views" data-ind="views" style={{ "--n": 4, "--i": vi } as CSSProperties}>
          <i className="s4-ind" />
          {views.map(([k, n, ic]) => k === "more"
            ? <button key={k} aria-pressed={!!inMore} aria-haspopup="menu" onClick={(e) => moreMenu(e.currentTarget)}><Icon n={inMore ? inMore[2] : "more"} /><span key={inMore ? inMore[0] : "more"} className="s4-mv">{t("studio." + (inMore ? inMore[1] : n))}</span><Icon n="chevd" /></button>
            : <button key={k} aria-pressed={k === S4.view} onClick={() => goView(k)}><Icon n={ic} /><span>{t("studio." + n)}</span></button>)}
        </div>
        <div className="s4-tr">
          <button className="btn sm icon ghost" onClick={undo} disabled={!S4.hist.length} title={t("studio.undoTip")} aria-label={t("studio.undo")}><Icon n="undo" /></button>
          <button className={`btn sm ghost s4-tg ${S4.guides ? "on" : ""}`} onClick={() => { S4.guides = !S4.guides; render(); }}><Icon n="shield" />{t("studio.safeArea")}</button>
          <button className="btn sm" onClick={() => openLib("browse")}><Icon n="folder" />{t("studio.assets")}</button>
          <button className={`btn sm ${playing ? "on" : ""}`} onClick={togglePlay}><Icon n={playing ? "pause" : "play"} />{t("studio.preview")}</button>
          <button className="btn sm primary" onClick={exitStudio}>{t("studio.done")}</button>
        </div>
      </header>
      <div className="s4-body">
        <Left d={d} c={c} />
        <main className="s4-center">
          <CtxBar d={d} c={c} />
          <div className="s4-sw">
            {c.none ? <div className="s4-empty"><Icon n={S4.view === "product" ? "box" : "chat"} /><b>{t(S4.view === "product" ? "studio.addFirst" : S4.view === "qa" ? "studio.noQa" : "studio.noGuides")}</b><a className="btn sm" href={`#/builder/${d.id}/${S4.view === "product" ? "products" : "interact"}`}>{S4.view === "product" ? label("Products") : t("studio.goInteract")}</a></div>
              : <Canvas key={key} d={d} c={c} prod={prod} cls={sw.changed ? "s4-swap " : ""} pop={pop} />}
          </div>
          {prod ? <TlDock d={d} open={S4.dock} onOpen={(v) => { S4.dock = v; render(); }} /> : !c.none && cloneOn(d) ? <MiniDock d={d} /> : null}
        </main>
        <Right d={d} c={c} />
      </div>
    </div>
  );
}

function Canvas({ d, c, prod, cls, pop }: { d: BD; c: Ctx; prod: boolean; cls: string; pop: boolean }) {
  usePlayFrame();
  const now = useTlPick(() => (prod ? TL.t : 0));
  void now;
  let layers = c.layers, clip = null;
  if (prod) { const f = tlFrame(d); layers = f.layers; clip = cloneOn(d) ? f.clip : null; }
  else if (cloneOn(d)) clip = clipAt(slotsOf(d).slots, CL.t);
  const fx = prod && (S4.dock || TL.playing || TL.t > 0);
  // 沿用通用画面：画布只是预览；「自定义」放在画布上方的标题行里，不挡画面，点画布时它抖一下提醒
  const ghost = !c.custom && !c.none;
  return (
    <div className="s4-cv">
      <div className={`s4-stw ${ghost ? "ghosted" : ""}`} onClick={ghost ? nudgeCta : undefined}>
        <Stage d={d} layers={layers} o={{ edit: c.custom, sel: S4.sel, pop, pid: c.pid, ghost: !c.custom, guides: S4.guides, cls: cls + (S4.play ? "playing" : ""), frames: S4.play ? frames : undefined, clip }} />
        {fx ? <TlFx d={d} /> : null}
      </div>
      {prod ? <TlCap d={d} /> : null}
    </div>
  );
}
/** 问答、互动、插播、通用：底部一条播放条（主播片段） */
function MiniDock({ d }: { d: BD }) {
  usePlayFrame();
  const total = elTotal(d), strip: Strip = slotsOf(d, total).slots.map((x) => ({ a: x.a, b: x.b, label: x.c.name.replace(/\.(mp4|mov)$/i, ""), kind: "clip" }));
  return <div className="s4-dock"><PlayBar playing={S4.play} t={CL.t} total={total} strip={strip} onToggle={togglePlay} onSeek={(x) => { if (S4.play) stopPlay(); seekClip(Math.max(0, Math.min(total, x))); }} /></div>;
}

function CtxBar({ d, c }: { d: BD; c: Ctx }) {
  return <div className="s4-ctx"><CtxChip d={d} c={c} />{S4.view === "product" && c.pid ? <StudioNote d={d} pid={c.pid} /> : null}{!c.custom && !c.none && S4.view !== "general" ? <GenPill key={S4.view + (c.pid || S4.qid || S4.gid)} /> : null}</div>;
}
/** 沿用通用画面：提示和「自定义画面」挨着标题，一眼能看到，又不压在画面上 */
function GenPill() {
  const { t } = useTx();
  return (
    <span className="s4-gen">
      <span className="s4-gent"><Icon n="layers" />{t("studio.usesGeneral")}</span>
      <button className="s4-genb" onClick={customize}><Icon n="edit" />{t("studio.customizeCta")}</button>
    </span>
  );
}
function CtxChip({ d, c }: { d: BD; c: Ctx }) {
  const { t, label } = useTx();
  if (S4.view === "product" && c.pid) {
    const p = prodOf(c.pid)!;
    return (
      <>
        <span className="s4-chip"><ProdImg p={p} cls="s4-cpi" /><b className="ellipsis">{p.name}</b></span>
        {c.custom && c.e && (
          <>
            <div className="s4-rounds" data-ind="rounds" style={{ "--n": c.e.rounds.length, "--i": S4.round } as CSSProperties}>
              <i className="s4-ind" />
              {c.e.rounds.map((_, i) => <button key={i} aria-pressed={i === S4.round} onClick={() => { S4.round = i; S4.sel = null; render(); }}>{t("studio.round", { n: i + 1 })}</button>)}
            </div>
            <button className="btn xs icon ghost" onClick={roundAdd} title={t("studio.addRound")} aria-label={t("studio.addRound")}><Icon n="plus" /></button>
            <button className="btn xs icon ghost" onClick={(e) => roundMore(e.currentTarget, t)} aria-label={t("studio.roundOpts")}><Icon n="more" /></button>
          </>
        )}
      </>
    );
  }
  if (S4.view === "qa") { const q = QAS(d).find((x) => x.id === S4.qid)!; return <span className="s4-chip"><Icon n="chat" /><b className="ellipsis">{q.q}</b></span>; }
  if (S4.view === "guide") return <span className="s4-chip"><Icon n="radio" /><b>{t("scripts.ia.g_" + S4.gid)}</b></span>;
  if (S4.view === "break") { const b = BREAKS.find((x) => x.id === S4.bid)!; return <span className="s4-chip"><Icon n="sparkle" /><b>{label(b.name)}</b><i className="num">{`${Math.ceil(Math.max(c.b!.dur, tlTotal(d, "b:" + S4.bid)))} s`}</i></span>; }
  void d;
  return <span className="s4-chip"><Icon n="layers" /><b>{t("studio.generalWhole")}</b></span>;
}

/* 左栏：视角里的对象 + 图层 */
function Left({ d, c }: { d: BD; c: Ctx }) {
  const { t, label } = useTx();
  const v = vis(d), clone = cloneOn(d);
  // 复刻主播时，绑了片段的标出几段（没绑的播通用片段，不重复写）
  // 元素多时给个搜索；有元素清单时图层在下面、各自滚动，中间的分隔条可拖动调高度（双击恢复）；通用视角没有清单，图层直接在上面
  const q = S4.q.trim().toLowerCase(), hit = (x: string) => !q || x.toLowerCase().includes(q);
  const search = (n: number) => (n > 8 ? <div className="search s4-q"><Icon n="search" /><input className="input sm" value={S4.q} placeholder={t("studio.findEl")} onChange={(e) => { S4.q = e.target.value; render(); }} /></div> : null);
  const cs = (k: string) => {
    if (!clone) return null;
    if (k.startsWith("q:")) { const c = qaPick(d, k.slice(2)).c; return c ? <em data-no-i18n="1">{whatOf(c)}</em> : null; }
    const n = clipsOfEl(d, k).filter(clipUsable).length; return n ? <em>{t("studio.nClips", { n })}</em> : null;
  };
  let list: ReactNode = null;
  if (S4.view === "product") {
    list = (
      <div className="s4-sec"><div className="s4-sh"><b>{label("Products")}</b><span className="s4-cnt">{d.products.length}</span></div>
        {search(d.products.length)}
        {d.products.length ? d.products.filter((pid) => hit(prodOf(pid)?.name || "")).map((pid) => {
          const p = prodOf(pid)!, e = v.product[pid];
          return (
            <button key={pid} className={`s4-it ${pid === c.pid ? "on" : ""}`} onClick={() => { S4.pid = pid; S4.round = 0; S4.sel = null; render(); }}>
              <ProdImg p={p} cls="s4-cpi" /><span className="grow"><b className="ellipsis">{p.name}</b><i>{e ? (e.rounds.length > 1 ? t("studio.customRounds", { n: e.rounds.length }) : t("studio.customVisuals")) : t("studio.usesGeneral")}</i>{fkLock(d, pid) !== "full" ? <LockTag k={fkLock(d, pid)} short /> : null}</span>{e && <span className="s4-dot" />}
            </button>
          );
        }) : <p className="small muted">{t("studio.addFirst")}</p>}
      </div>
    );
  } else if (S4.view === "qa") {
    list = (
      <div className="s4-sec"><div className="s4-sh"><b>{t("studio.questions")}</b><span className="s4-cnt">{QAS(d).length}</span></div>
        {search(QAS(d).length)}
        {QAS(d).filter((x) => hit(x.q)).map((q) => (
          <button key={q.id} className={`s4-it ${q.id === S4.qid ? "on" : ""}`} onClick={() => { S4.qid = q.id; S4.sel = null; render(); }}>
            <span className="s4-ii"><Icon n="chat" /></span><span className="grow"><b className="ellipsis">{q.q}</b><i>{v.qa[q.id] ? t("studio.customVisuals") : t("studio.usesGeneral")}{cs("q:" + q.id)}</i></span>{v.qa[q.id] && <span className="s4-dot" />}
          </button>
        ))}
      </div>
    );
  } else if (S4.view === "guide") {
    list = (
      <div className="s4-sec"><div className="s4-sh"><b>{t("studio.guides")}</b></div>
        {guideList(d).map((k) => (
          <button key={k} className={`s4-it ${k === S4.gid ? "on" : ""}`} onClick={() => { S4.gid = k; S4.sel = null; render(); }}>
            <span className="s4-ii"><Icon n="radio" /></span><span className="grow"><b>{t("scripts.ia.g_" + k)}</b><i>{(v.gd || {})[k] ? t("studio.customVisuals") : t("studio.usesGeneral")}</i></span>{(v.gd || {})[k] && <span className="s4-dot" />}
          </button>
        ))}
      </div>
    );
  } else if (S4.view === "break") {
    list = (
      <div className="s4-sec"><div className="s4-sh"><b>{t("studio.breakIns")}</b></div>
        {BREAKS.map((b) => (
          <button key={b.id} className={`s4-it ${b.id === S4.bid ? "on" : ""}`} onClick={() => { S4.bid = b.id; S4.sel = null; render(); }}>
            <span className="s4-ii"><Icon n="sparkle" /></span><span className="grow"><b>{label(b.name)}</b><i>{stratOf(d).brk[b.id]?.on ? t("scripts.st.every", { n: stratOf(d).brk[b.id]!.n }) : t("studio.brkOff")}{" · "}<span className="num">{`${Math.ceil(Math.max((v.brk[b.id] || { dur: b.id === "follow" ? 8 : 15 }).dur, tlTotal(d, "b:" + b.id)))} s`}</span>{cs("b:" + b.id)}</i></span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <aside className={`s4-left ${list ? "" : "solo"} ${list && c.custom && S4.lh ? "sized" : ""}`}>
      {list ? <div className="s4-els" style={c.custom && S4.lh ? { flexBasis: S4.lh } : undefined}>{list}</div> : null}
      {list && c.custom ? <div className="s4-split" role="separator" aria-orientation="horizontal" aria-label={t("studio.layers")} onPointerDown={splitDrag} onDoubleClick={() => { S4.lh = 0; render(); }} /> : null}
      {c.custom && (
        <div className="s4-sec s4-lyr">
          <div className="s4-sh"><b>{t("studio.layers")}</b><button className="btn xs ghost" onClick={(e) => addMenu(e.currentTarget, t)}><Icon n="plus" />{t("studio.add")}</button></div>
          <div className="s4-ll">
            {c.layers.slice().reverse().map((L) => (
              <div key={L.id} className={`s4-lr ${L.id === S4.sel ? "on" : ""} ${L.hidden ? "off" : ""}`} data-lid={L.id} onClick={() => { S4.sel = L.id; if (TL.sel) { TL.sel = null; tlBump(); } render(); }}>
                <span className="s4-grip" aria-hidden="true" onPointerDown={(e) => dragRow(e, e.currentTarget.parentElement as HTMLElement)}><Icon n="grip" /></span>
                <span className="s4-li"><Icon n={KIND_IC[L.kind] || "layers"} /></span>
                <span className="grow ellipsis">{label(L.name)}</span>
                <button className={`s4-ib ${L.locked ? "act" : ""}`} onClick={(e) => { e.stopPropagation(); lock(L.id); }} aria-label={t("studio.lock")}><Icon n={L.locked ? "lock" : "unlock"} /></button>
                <button className={`s4-ib ${L.hidden ? "act" : ""}`} onClick={(e) => { e.stopPropagation(); hide(L.id); }} aria-label={t("studio.hide")}><Icon n={L.hidden ? "eyeoff" : "eye"} /></button>
              </div>
            ))}
          </div>
          {hostShown(d) ? (
            <div className={`s4-lr ${S4.sel === HOST_ID ? "on" : ""}`} onClick={() => { S4.sel = HOST_ID; if (TL.sel) { TL.sel = null; tlBump(); } render(); }}>
              <span className="s4-grip" /><span className="s4-li"><Icon n="user" /></span><span className="grow">{t("studio.host")}</span>
              {hostFree(d) ? <button className={`s4-ib ${hostAt(d).lk ? "act" : ""}`} onClick={(e) => { e.stopPropagation(); lockHost(); }} aria-label={t(hostAt(d).lk ? "studio.unlockL" : "studio.lock")}><Icon n={hostAt(d).lk ? "lock" : "unlock"} /></button> : <span className="s4-ib act"><Icon n="lock" /></span>}
            </div>
          ) : null}
          <div className="s4-lr fixed" onClick={() => { S4.sel = null; render(); }}><span className="s4-grip" /><span className="s4-li"><Icon n="image" /></span><span className="grow">{t("studio.background")}</span><span className="s4-ib"><Icon n="lock" /></span></div>
        </div>
      )}
    </aside>
  );
}

/** 拖动元素清单和图层之间的分隔条：上面的清单跟着手变高变矮，图层占剩下的（S4.lh 记的是清单高度） */
function splitDrag(e: RPointerEvent<HTMLDivElement>) {
  if (e.button !== 0) return;
  e.preventDefault();
  const aside = e.currentTarget.parentElement!, els = aside.querySelector<HTMLElement>(".s4-els"); if (!els) return;
  const H = aside.getBoundingClientRect().height, h0 = els.getBoundingClientRect().height, y0 = e.clientY;
  aside.classList.add("resizing", "sized");
  const mv = (ev: PointerEvent) => { const h = Math.round(Math.max(96, Math.min(H - 120, h0 + (ev.clientY - y0)))); els.style.flexBasis = h + "px"; S4.lh = h; };
  const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); aside.classList.remove("resizing"); render(); };
  window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
}

/* 右栏：选中图层的属性，或视角设置 */
let inSnap: string | null = null;
function commit(d: BD) {
  if (inSnap && inSnap !== JSON.stringify(d.vis)) { S4.hist.push(inSnap); inSnap = JSON.stringify(d.vis); }
  save(d); repaint(); // 原型 change 只存盘、点亮撤销，不重绘
}
function Sld({ d, k, label, min, max, step, val, set, dis }: { d: BD; k: string; label: string; min: number; max: number; step: number; val: number; set: (v: number) => void; dis?: boolean }) {
  return (
    <label className="s4-sl"><span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={val} data-s4r={k} disabled={dis} style={{ "--p": `${((val - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => { set(Number(e.target.value)); repaint(); }} onPointerDown={() => { inSnap = JSON.stringify(d.vis); }} onKeyDown={(e) => { if (!e.repeat) inSnap = JSON.stringify(d.vis); }} onPointerUp={() => commit(d)} onKeyUp={() => commit(d)} />
      <b className="num" data-s4v={k}>{`${val}%`}</b>
    </label>
  );
}
/* ---------- 主播：位置和大小（整场统一） ---------- */
/** 存下来；回到默认就不留 */
function putHost(d: BD, a: HostAt) { const v = vis(d); if (a.x === 50 && a.y === 0 && a.s === 100 && !a.lk) delete v.host; else v.host = a; }
function HostSize({ d }: { d: BD }) {
  const { t } = useTx();
  const a = hostAt(d);
  return <Sld d={d} k="hs" label={t("studio.size")} min={HOST_S.min} max={HOST_S.max} step={1} val={a.s} dis={a.lk} set={(s) => putHost(d, clampHost({ ...hostAt(d), s }))} />;
}
/** 挪过才出现：回到默认的位置和大小 */
function HostReset({ d }: { d: BD }) {
  const { t } = useTx();
  if (!hostMoved(d) || hostAt(d).lk) return null;
  return <button className="btn xs ghost s4-hrs" onClick={() => { mut(d); putHost(d, { x: 50, y: 0, s: 100 }); glide(); save(d); render(); }}><Icon n="undo" />{t("studio.hostReset")}</button>;
}
function lockHost() { const d = cur(); if (!d) return; mut(d); const a = hostAt(d); putHost(d, { ...a, lk: !a.lk }); save(d); render(); }
/** 画室右栏：选中主播 */
function HostPane({ d }: { d: BD }) {
  const { t, label } = useTx();
  const a = hostAt(d), free = hostFree(d), lk = !!a.lk, h = hostOf(d.host);
  const to = (x: number) => { mut(d); putHost(d, clampHost({ ...a, x })); glide(); save(d); render(); };
  return (
    <>
      <div className="s4-sec s4-lh">
        <span className="s4-li big"><Icon n="user" /></span>
        <span className="grow s4-lhm"><b className="ellipsis">{label(h?.name || "")}</b><i>{`${t("studio.host")} · ${t("studio.cardAll")}`}</i></span>
        {free ? <button className={`s4-ib on ${lk ? "act" : ""}`} onClick={lockHost} title={t(lk ? "studio.unlockL" : "studio.lock")} aria-label={t(lk ? "studio.unlockL" : "studio.lock")}><Icon n={lk ? "lock" : "unlock"} /></button> : null}
      </div>
      {free ? (
        <div className={`s4-sec ${lk ? "s4-lkd" : ""}`}>
          <div className="s4-sh"><b>{t("studio.layout")}</b>{lk ? <span className="small muted"><Icon n="lock" />{t("studio.lockedTip")}</span> : <HostReset d={d} />}</div>
          <div className="s4-al s4-al3">
            {([[34, "alignL", "hostL"], [50, "alignC", "hostC"], [66, "alignR", "hostR"]] as const).map(([x, ic, n]) => <button key={n} className={`s4-alb ${a.x === x ? "on" : ""}`} disabled={lk} onClick={() => to(x)} title={t("studio." + n)} aria-label={t("studio." + n)}><Icon n={ic} /></button>)}
          </div>
          <HostSize d={d} />
        </div>
      ) : (
        <div className="s4-sec"><div className="s4-cnone"><Icon n="lock" /><span>{t("studio.hostReal")}</span></div><button className="btn s4-wide s4-hgo" onClick={() => { A.bgGo = true; go(`#/builder/${d.id}/avatar`); }}>{t("studio.bgChange")}</button></div>
      )}
    </>
  );
}
export function Right({ d, c }: { d: BD; c: Ctx }) {
  const { t, label } = useTx();
  const tsel = useTlPick(() => TL.sel);
  if (tsel && tlView()) return <aside className="s4-right"><TlInsp d={d} /></aside>;
  const L = selLayer(d);
  const snap = () => { inSnap = JSON.stringify(d.vis); };
  let body: ReactNode = null;
  if (L) {
    const lk = !!L.locked, kind = t("studio.kind." + L.kind);
    // 内容：这一项是什么（横幅的字、贴纸的图片和播放、视频的播放、商品卡的位置）
    const content = L.kind === "banner" ? (
      <div className="s4-sec"><div className="s4-sh"><b>{t("studio.text")}</b></div><input className="input" maxLength={44} value={L.text != null ? L.text : d.banner} onFocus={snap} onBlur={() => commit(d)} onChange={(e) => { if (L.text != null || L.id !== "banner") L.text = e.target.value; else d.banner = e.target.value; repaint(); }} /></div>
    ) : L.kind === "sticker" ? (
      <div className="s4-sec">
        <div className="s4-sh"><b>{t("studio.images", { n: L.frames ? L.frames.length : 1 })}</b>{L.frames ? <button className="btn xs ghost" onClick={() => openLib("frame")}><Icon n="plus" />{t("studio.addImage")}</button> : <button className="btn xs ghost" onClick={() => openLib("replace")}><Icon n="refresh" />{t("studio.replace")}</button>}</div>
        {L.frames ? (
          <>
            <div className="s4-frames">{L.frames.map((f, i) => <span key={i} className="s4-fr"><ArtEl k={f} /><button onClick={() => frameDel(i)} aria-label={t("studio.delete")}><Icon n="close" /></button><i className="num">{i + 1}</i></span>)}</div>
            <div className="s4-row"><span className="s4-lab">{t("studio.play")}</span><Seg k="fplay" opts={[["order", t("studio.inOrder")], ["random", t("studio.random")]]} val={L.play || "order"} on={(v) => { mut(d); L.play = v; save(d); render(); }} /></div>
          </>
        ) : <div className="s4-frames"><span className="s4-fr one"><ArtEl k={L.art} /></span></div>}
      </div>
    ) : L.kind === "video" ? (
      <div className="s4-sec">
        <div className="s4-sh"><b>{t("studio.kind.video")}</b><button className="btn xs ghost" onClick={() => openLib("replace")}><Icon n="refresh" />{t("studio.replace")}</button></div>
        <div className="s4-row"><span className="s4-lab">{t("studio.vshow")}</span><Seg k="vfill" opts={[["fill", t("studio.vfill")], ["box", t("studio.vbox")]]} val={L.fill ? "fill" : "box"} on={(v) => { mut(d); L.fill = v === "fill"; save(d); render(); }} /></div>
        <div className="s4-row"><span className="s4-lab">{t("studio.play")}</span><Seg k="vplay" opts={[["once", t("studio.once")], ["loop", t("studio.loop")]]} val={L.loop ? "loop" : "once"} on={(v) => { mut(d); L.loop = v === "loop"; save(d); render(); }} /></div>
      </div>
    ) : L.kind === "card" ? (
      <>
        <div className="s4-sec"><div className="s4-sh"><b>{t("studio.position")}</b></div><Seg k="lcard" opts={[["Bottom", t("studio.bottom")], ["Side", t("studio.side")]]} val={cardSide(L) ? "Side" : "Bottom"} on={(v) => cardTo(L.id, v)} /></div>
        <div className="s4-sec"><div className="s4-sh"><b>{t("studio.cardStyle")}</b><span className="small muted">{t("studio.cardAll")}</span></div><CardStyles d={d} pid={c.pid} side={cardSide(L)} /></div>
      </>
    ) : null;
    const al: Array<[string, string, string]> = [["l", "alignL", "studio.al.l"], ["c", "alignC", "studio.al.c"], ["r", "alignR", "studio.al.r"], ["t", "alignT", "studio.al.t"], ["m", "alignM", "studio.al.m"], ["b", "alignB", "studio.al.b"]];
    body = (
      <>
        <div className="s4-sec s4-lh">
          <span className={`s4-li big k-${L.kind}`}><Icon n={KIND_IC[L.kind] || "layers"} /></span>
          <span className="grow s4-lhm">
            <input className="s4-nm" value={label(L.name)} aria-label={t("studio.layerName")} onFocus={snap} onBlur={() => commit(d)} onChange={(e) => { L.name = e.target.value; repaint(); }} />
            {kind !== label(L.name) ? <i>{kind}</i> : null}
          </span>
          <button className={`s4-ib on ${lk ? "act" : ""}`} onClick={() => lock(L.id)} title={t(lk ? "studio.unlockL" : "studio.lock")} aria-label={t(lk ? "studio.unlockL" : "studio.lock")}><Icon n={lk ? "lock" : "unlock"} /></button>
          <button className={`s4-ib on ${L.hidden ? "act" : ""}`} onClick={() => hide(L.id)} title={t(L.hidden ? "studio.showL" : "studio.hideL")} aria-label={t(L.hidden ? "studio.showL" : "studio.hideL")}><Icon n={L.hidden ? "eyeoff" : "eye"} /></button>
          {L.kind !== "card" && <button className="s4-ib on danger" onClick={del} title={t("studio.deleteTip")} aria-label={t("studio.delete")}><Icon n="trash" /></button>}
        </div>
        {content}
        <div className={`s4-sec ${lk ? "s4-lkd" : ""}`}>
          <div className="s4-sh"><b>{t("studio.layout")}</b>{lk ? <span className="small muted"><Icon n="lock" />{t("studio.lockedTip")}</span> : null}</div>
          {L.fill ? <p className="small muted s4-fillt"><Icon n="info" />{t("studio.fillTip")}</p> : <>
          <div className="s4-al">
            {al.map(([k, ic, n]) => <button key={k} className="s4-alb" disabled={lk} onClick={() => align(k)} title={t(n)} aria-label={t(n)}><Icon n={ic} /></button>)}
          </div>
          <div className="s4-xy">
            {(["x", "y"] as const).map((k) => <label key={k}><i>{k.toUpperCase()}</i><input className="input num" type="number" step="0.5" disabled={lk} value={L[k].toFixed(1)} data-s4n={k} onFocus={snap} onBlur={() => commit(d)} onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) { L[k] = v; render(); } }} /><em>%</em></label>)}
          </div>
          <Sld d={d} k="w" label={t("studio.size")} min={6} max={100} step={1} val={Math.round(L.w)} dis={lk} set={(v) => { if (inSnap === null) snap(); const cx = L.x + L.w / 2; L.w = v; L.x = Math.round((cx - v / 2) * 10) / 10; }} />
          </>}
          <Sld d={d} k="op" label={t("studio.opacity")} min={10} max={100} step={5} val={L.op == null ? 100 : L.op} set={(v) => { if (inSnap === null) snap(); L.op = v; }} />
        </div>
        <div className="s4-sec">
          <div className="s4-sh"><b>{t("studio.arrange")}</b></div>
          <div className="s4-arr">
            {!L.fill && <>
            <button className="btn sm" onClick={() => zMove(1)}><Icon n="up" />{t("studio.forward")}</button>
            <button className="btn sm" onClick={() => zMove(-1)}><Icon n="down" />{t("studio.backward")}</button>
            </>}
            {L.kind !== "card" && <button className="btn sm" onClick={dup}><Icon n="dup" />{t("studio.duplicate")}<kbd>⌘D</kbd></button>}
          </div>
        </div>
      </>
    );
  } else if (S4.sel === HOST_ID && c.custom) {
    return <aside className="s4-right"><HostPane d={d} /></aside>;
  } else if (S4.view === "general") {
    const nP = Object.keys(vis(d).product).length;
    body = (
      <>
        <div className="s4-sec">
          <div className="s4-sh"><b>{t("studio.background")}</b>{bgLocked(d) ? null : <button className="btn xs ghost" onClick={() => openLib("bg")}><Icon n="folder" />{t("studio.assets")}</button>}</div>
          <TplGrid d={d} />
        </div>
        <div className="s4-sec"><div className="s4-sh"><b>{t("studio.productCard")}</b></div><Seg k="scard" opts={[["Bottom", t("studio.bottom")], ["Side", t("studio.side")], ["Hidden", t("studio.hidden")]]} val={cardPos(c.layers)} on={setCard} />
          {cardPos(c.layers) !== "Hidden" && <><div className="s4-sh s4-csh"><b>{t("studio.cardStyle")}</b><span className="small muted">{t("studio.cardAll")}</span></div><CardStyles d={d} side={cardPos(c.layers) === "Side"} /></>}
        </div>
        {nP > 0 && <div className="s4-sec"><button className="btn s4-wide" onClick={overAll}><Icon n="refresh" />{t("studio.applyAll")}</button></div>}
      </>
    );
  } else if (S4.view === "product") {
    const T = vis(d).trans, on = T.items.filter((x) => x.on).map((x) => assetOf(x.id)).filter(Boolean);
    const lim = Math.max(1, Math.min(...(on.length ? on.map((a) => Number(a!.dur)) : [3]))) * 15;
    const closes = c.custom ? c.layers.filter((x) => x.kind === "video") : [];
    body = (
      <>
        {c.custom && (
          <>
            <div className="s4-sec"><button className="btn s4-wide" onClick={restore}><Icon n="refresh" />{t("studio.useGeneral")}</button></div>
            <div className="s4-sec">
              <div className="s4-sh"><b>{t("studio.closeUps")}</b><button className="btn xs ghost" onClick={() => openLib("close")}><Icon n="plus" />{t("studio.addCloseUp")}</button></div>
              {closes.map((x) => <button key={x.id} className="s4-it" onClick={() => { S4.sel = x.id; render(); }}><span className="s4-ovt"><VidEl tint={x.tint} dur={x.dur} /></span><span className="grow"><b className="ellipsis">{x.name}</b><i className="num">{[x.dur ?? "", x.fill ? t("studio.vfill") : t("studio.vbox"), x.loop ? t("studio.loop") : t("studio.once")].filter(Boolean).join(" · ")}</i></span></button>)}
            </div>
          </>
        )}
        <div className="s4-sec">
          <div className="s4-sh"><b>{t("studio.transitions")}</b><span className="small muted">{t("studio.between")}</span></div>
          <Seg k="tmode" opts={[["order", t("studio.inOrder")], ["random", t("studio.random")]]} val={T.mode} on={(v) => { T.mode = v; save(d); render(); }} />
          <div className="s4-tl">
            {T.items.map((x) => {
              const a = assetOf(x.id); if (!a) return null;
              return (
                <div key={x.id} className={`s4-tr2 ${x.on ? "" : "off"}`}>
                  <span className="s4-ovt"><VidEl tint={a.tint} dur={"0:0" + a.dur} /></span><span className="grow"><b className="ellipsis">{a.name}</b><i className="num">{`${(a.dur) ?? ""} s`}</i></span>
                  <button className="switch" role="switch" aria-checked={x.on} onClick={() => { x.on = !x.on; save(d); render(); }} aria-label={a.name} />
                </div>
              );
            })}
          </div>
          <button className="btn sm ghost s4-wide" onClick={() => openLib("trans")}><Icon n="plus" />{t("studio.addVideo")}</button>
          <div className="s4-sh" style={{ marginTop: 14 }}><b>{t("studio.transLine")}</b><span className={`num small ${T.line.length > lim ? "s4-over" : "muted"}`}>{`${T.line.length}/${lim}`}</span></div>
          <textarea className="input s4-ta" rows={2} value={T.line} onFocus={snap} onBlur={() => commit(d)} onChange={(e) => { T.line = e.target.value; repaint(); }} />
        </div>
      </>
    );
  } else if (S4.view === "qa") {
    body = c.custom ? <div className="s4-sec"><button className="btn s4-wide" onClick={restore}><Icon n="refresh" />{t("studio.useGeneral")}</button></div> : null;
  } else if (S4.view === "guide") {
    body = (
      <>
        {c.custom ? <div className="s4-sec"><button className="btn s4-wide" onClick={restore}><Icon n="refresh" />{t("studio.useGeneral")}</button></div> : null}
        <LineBox d={d} k={"g:" + S4.gid} snap={snap} />
      </>
    );
  } else if (S4.view === "break") {
    body = (
      <>
        <BrkWhen d={d} id={S4.bid} />
        <div className="s4-sec"><div className="s4-sh"><b>{t("studio.duration")}</b></div><Seg k="bdur" opts={[["8", "8 s"], ["15", "15 s"], ["30", "30 s"]]} val={String(c.b!.dur)} on={(n) => { c.b!.dur = Number(n); save(d); render(); }} /></div>
        <LineBox d={d} k={"b:" + S4.bid} snap={snap} />
      </>
    );
  }
  return <aside className="s4-right">{!L && cloneOn(d) && !c.none ? <ClipBlock d={d} /> : null}{body}</aside>;
}

/** 插播什么时候播：和话术里「讲解策略与插播」是同一份设置 */
function BrkWhen({ d, id }: { d: BD; id: string }) {
  const { t } = useTx();
  const b = stratOf(d).brk[id]; if (!b) return null;
  return (
    <div className="s4-sec">
      <div className="s4-sh"><b>{t("studio.when")}</b></div>
      <div className={`s4-brkw ${b.on ? "on" : ""}`}>
        <Sw on={b.on} label={t("studio.when")} onClick={() => { b.on = !b.on; save(d); render(); }} />
        {b.on ? <Select className="sm" value={String(b.n)} onChange={(v) => { b.n = Number(v); save(d); render(); }} options={[2, 3, 4, 5, 6].map((v) => ({ v: String(v), l: t("scripts.st.every", { n: v }) }))} /> : <span className="grow">{t("studio.brkOff")}</span>}
      </div>
      <p className="small muted s4-brkh">{t("studio.brkSame")}</p>
    </div>
  );
}

/** 互动、插播：主播说的话，改完时间轴跟着变 */
function LineBox({ d, k, snap }: { d: BD; k: string; snap: () => void }) {
  const { t } = useTx();
  const v = lineOf(d, k);
  return (
    <div className="s4-sec">
      <div className="s4-sh"><b>{t("studio.hostSays")}</b><span className="num small muted">{`${tlTotal(d, k).toFixed(1)} s`}</span></div>
      <textarea key={k} className="input s4-ta" rows={3} data-no-i18n="1" value={v} onFocus={snap} onBlur={() => commit(d)} onChange={(e) => { setLine(d, k, e.target.value); tlBump(); repaint(); }} />
    </div>
  );
}

/* ================= 动作 ================= */
type T = (k: string, v?: Record<string, string | number>) => string;
function exitStudio() {
  const d = cur(); if (!d) return;
  const el = document.querySelector(".s4-studio");
  stopPlay(); S4.sel = null; TL.sel = null;
  const back = S4.back; S4.back = "";
  const leave = () => { go(back || `#/builder/${d.id}/visuals`); toast(m("studio.saved")); };
  if (el && !reduce()) { el.classList.add("s4-leave"); setTimeout(leave, 200); } else leave();
}
/** 右栏：当前元素绑的主播片段（默认画面显示通用片段） */
function ClipBlock({ d }: { d: BD }) {
  const { t } = useTx();
  const k = elKey(d), g = generalClip(d), own = k ? clipsOfEl(d, k) : [];
  const prod = tlView();
  usePlayFrame();
  const tnow = useTlPick(() => (prod ? tlFrame(d).clip?.c.id || "" : ""));
  const { slots } = slotsOf(d), now = prod ? slots.find((x) => x.c.id === tnow)?.c : clipAt(slots, CL.t)?.c;
  const seekTo = (a: number) => { if (prod) { TL.t = a; tlBump(); } else seekClip(a); };
  const row = (c: Clip, x?: boolean) => {
    const sl = slots.find((s: Slot) => s.c.id === c.id);
    return (
      <div key={c.id} className={`s4-cr ${now && now.id === c.id ? "on" : ""} ${c.st === "failed" || c.st === "notcloned" ? "bad" : c.st !== "ready" ? "wt" : ""}`} onClick={() => { if (sl) seekTo(sl.a); }}>
        <span className="s4-crt"><Icon n={now && now.id === c.id && S4.play ? "pause" : "play"} /></span>
        <span className="grow"><b className="ellipsis" data-no-i18n="1">{c.name.replace(/\.(mp4|mov)$/i, "")}</b><i className="num">{c.st === "ready" ? c.dur : `${c.dur} · ${t("builder.clips.f." + (c.st === "review" ? "training" : c.st))}`}</i></span>
        {x ? <button className="btn xs icon ghost" aria-label={t("studio.unbind")} onClick={(e) => { e.stopPropagation(); dropClipLink(c, k); save(d); render(); }}><Icon n="close" /></button> : null}
      </div>
    );
  };
  if (!k) {
    return (
      <div className="s4-sec">
        <div className="s4-sh"><b>{t("studio.genClip")}</b><button className="btn xs ghost" onClick={() => runAct("s3Clips")}><Icon n="folder" />{t("studio.clipLib")}</button></div>
        {g ? row(g) : <p className="small muted">{t("studio.noGenClip")}</p>}
      </div>
    );
  }
  const nm = (c: Clip) => c.name.replace(/\.(mp4|mov)$/i, "");
  const idle = idleClips(d, k, curPidOf(d, k))[0];
  // 主动互动不换画面：只说明接着播哪段，不给绑
  if (k.startsWith("g:")) {
    return (
      <div className="s4-sec">
        <div className="s4-sh"><b>{t("studio.hostClips")}</b></div>
        <div className="s4-cnone"><Icon n="info" /><span>{t("studio.guideKeeps")}</span></div>
        {idle ? row(idle) : null}
      </div>
    );
  }
  // 问答：不直接绑，按问题挑；「换一段」把这个问法记到选中的片段上
  if (k.startsWith("q:")) {
    const pk = qaPick(d, k.slice(2)), shows = pk.c ? [pk.c] : idleClips(d, k, curPidOf(d, k)), show = shows[0];
    return (
      <div className="s4-sec">
        <div className="s4-sh"><b>{t("studio.hostClips")}</b><button className="btn xs ghost" onClick={() => openClipBind(k)}><Icon n="refresh" />{t("studio.pickOther")}</button></div>
        {shows.map((c) => row(c))}
        <div className={`s4-cnone s4-how ${pk.how}`}><Icon n={pk.how === "ask" ? "pin" : pk.how === "what" ? "wand" : "info"} />
          <span>{pk.how === "ask" ? t("studio.howAsk") : pk.how === "what" ? t("studio.howWhat", { what: whatOf(pk.c!) }) : show ? t("studio.howKeep") : t("studio.noClipHost")}</span></div>
      </div>
    );
  }
  return (
    <div className="s4-sec">
      <div className="s4-sh"><b>{t("studio.hostClips")}</b><button className="btn xs ghost" onClick={() => openClipBind(k)}><Icon n="link" />{t(own.length ? "studio.changeClips" : "studio.bindClips")}</button></div>
      {own.length ? own.map((c) => row(c, true)) : <div className="s4-cnone"><Icon n="info" /><span>{idle ? t("studio.playsGeneral", { name: nm(idle) }) : t("studio.noClipHost")}</span></div>}
      {own.filter(clipUsable).length > 1 ? <p className="small muted s4-cno">{t("studio.inOrderFill")}</p> : null}
    </div>
  );
}
function withL(f: (d: BD, c: Ctx, L: Layer) => void) { return () => { const d = cur(); if (!d) return; const c = ctx(d), L = selLayer(d); if (L) f(d, c, L); }; }
function hide(id: string) { const d = cur(); if (!d) return; const L = ctx(d).layers.find((x) => x.id === id); if (!L) return; mut(d); L.hidden = !L.hidden; syncGeneral(d); save(d); render(); }
function lock(id: string) { const d = cur(); if (!d) return; const L = ctx(d).layers.find((x) => x.id === id); if (!L) return; mut(d); L.locked = !L.locked; save(d); render(); }
function del() {
  const d = cur(); if (!d) return; const c = ctx(d), i = c.layers.findIndex((x) => x.id === S4.sel); if (i < 0) return;
  if (c.layers[i]!.kind === "card") return toast(m("studio.cardNoDel"));
  mut(d); c.layers.splice(i, 1); S4.sel = null; syncGeneral(d); save(d); render(); toast(m("studio.deleted"));
}
const dup = withL((d, c, L) => { mut(d); const n = Object.assign(clone(L), { id: uid(), x: Math.min(L.x + 3, 90), y: Math.min(L.y + 3, 92), locked: false }); c.layers.splice(c.layers.indexOf(L) + 1, 0, n); S4.sel = n.id; save(d); render(); });
/** 让画布上的元素滑到新位置（对齐、换位置时） */
function glide() {
  const st = document.querySelector<HTMLElement>("[data-stage]"); if (!st || reduce()) return;
  st.classList.add("glide"); setTimeout(() => st.classList.remove("glide"), 360);
}
/** 对齐到安全区：左/中/右、上/中/下 */
function align(k: string) {
  const d = cur(); if (!d) return; const L = selLayer(d); if (!L || L.locked) return;
  const st = document.querySelector<HTMLElement>(".s4-studio [data-stage]"), node = st?.querySelector<HTMLElement>(`[data-l="${L.id}"]`);
  const hp = st && node ? (node.getBoundingClientRect().height / st.getBoundingClientRect().height) * 100 : 10, r1 = (v: number) => Math.round(v * 10) / 10;
  mut(d);
  if (k === "l") L.x = 5; if (k === "c") L.x = r1(50 - L.w / 2); if (k === "r") L.x = r1(95 - L.w);
  if (k === "t") L.y = 6; if (k === "m") L.y = r1(50 - hp / 2); if (k === "b") L.y = r1(94 - hp);
  glide(); syncGeneral(d); save(d); render();
}
/** 选中的商品卡放到底部或侧边 */
function cardTo(id: string, pos: string) {
  const d = cur(); if (!d) return; const L = ctx(d).layers.find((x) => x.id === id); if (!L) return;
  mut(d); Object.assign(L, CARD_POS["Product card · " + pos], { hidden: false }); glide(); syncGeneral(d); save(d); render();
}
const zMove = (dir: number) => withL((d, c, L) => { const i = c.layers.indexOf(L), j = i + dir; if (j < 0 || j >= c.layers.length) return; mut(d); c.layers.splice(i, 1); c.layers.splice(j, 0, L); save(d); render(); })();
const frameDel = (i: number) => withL((d, _c, L) => { if (!L.frames || L.frames.length < 2) return; mut(d); L.frames.splice(i, 1); L.art = L.frames[0]; save(d); render(); })();
function nudgeCta() {
  const b = document.querySelector<HTMLElement>(".s4-genb"); if (!b || reduce()) return;
  b.classList.remove("nudge"); void b.offsetWidth; b.classList.add("nudge");
}
export function customize() {
  const d = cur(); if (!d) return; const v = vis(d); mut(d);
  if (S4.view === "product" && S4.pid) { v.product[S4.pid] = { rounds: [{ layers: customFrom(d) }] }; d.custom = Object.assign({}, d.custom, { [S4.pid]: true }); S4.round = 0; }
  if (S4.view === "qa") {
    const q = QAS(d).find((x) => x.id === S4.qid)!;
    const base = reId(v.general.layers).map((L) => (L.kind === "card" ? Object.assign(L, { hidden: true }) : L));
    v.qa[S4.qid] = { layers: [...base, { id: uid(), kind: "qa", name: "Q&A card", q: q.q, a: q.a, u: q.u, x: 6, y: 62, w: 88 }] };
  }
  if (S4.view === "guide") { v.gd = v.gd || {}; v.gd[S4.gid] = { layers: reId(v.general.layers).map((L) => (L.kind === "card" ? Object.assign(L, { hidden: true }) : L)) }; }
  save(d); render();
}
export function restore() {
  const d = cur(); if (!d) return; const v = vis(d); mut(d);
  if (S4.view === "product" && S4.pid) { delete v.product[S4.pid]; if (d.custom) delete d.custom[S4.pid]; }
  if (S4.view === "qa") delete v.qa[S4.qid];
  if (S4.view === "guide" && v.gd) delete v.gd[S4.gid];
  S4.sel = null; save(d); render();
}
function OverAll() {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("studio.overTitle", { n: Object.keys(vis(d).product).length })}</h2><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b"><p className="small muted">{t("studio.overBody")}</p></div>
      <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={() => { const v = vis(d); mut(d); v.product = {}; d.custom = {}; save(d); closeOverlay(); render(); toast(m("studio.overDone")); }}>{t("studio.overOk")}</button></div>
    </>
  );
}
const overAll = () => openModal(() => <OverAll />, "sm");
function roundAdd() {
  const d = cur(); if (!d) return; const c = ctx(d); if (!c.e) return; mut(d);
  const L = reId(c.layers);
  if (!L.some((x) => x.art === "sale")) L.push(sticker("sale", "Sale badge", 72, 30, 22));
  const b = L.find((x) => x.kind === "banner"); if (b) { b.text = "Today only · 20% off"; b.hidden = false; }
  c.e.rounds.push({ layers: L }); S4.round = c.e.rounds.length - 1; S4.sel = null; save(d); render();
}
function roundMore(el: Element, t: T) {
  const d = cur(); if (!d) return; const c = ctx(d); if (!c.e) return;
  openMenu(el, [
    { label: t("studio.dupRound"), on: () => { const c2 = ctx(d); mut(d); c2.e!.rounds.splice(S4.round + 1, 0, { layers: reId(c2.layers) }); S4.round++; save(d); } },
    ...(c.e.rounds.length > 1 ? [{ label: t("studio.delRound"), danger: true, on: () => { const c2 = ctx(d); if (c2.e!.rounds.length < 2) return; mut(d); c2.e!.rounds.splice(S4.round, 1); S4.round = Math.max(0, S4.round - 1); save(d); } }] : []),
  ]);
}
function addMenu(el: Element, t: T) {
  openMenu(el, [
    { label: t("studio.sticker"), on: () => openLib("add") },
    { label: t("studio.text"), on: () => { const d = cur(); if (!d) return; const c = ctx(d); if (!c.custom) return; mut(d); const L: Layer = { id: uid(), kind: "banner", name: "Text", text: "Your text", x: 15, y: 42, w: 70 }; c.layers.push(L); S4.sel = L.id; save(d); } },
    { label: t("studio.closeVideo"), on: () => openLib("close") },
  ]);
}
function undo() { const d = cur(); if (!d || !S4.hist.length) return; d.vis = JSON.parse(S4.hist.pop()!); syncGeneral(d); save(d); render(); }
registerAction("s4Exit", exitStudio);
registerAction("s4Undo", undo);

/* ================= 拖动、缩放、吸附、图层拖排 ================= */
const SNAP = 1.4;
function onStagePointer(e: PointerEvent) {
  if (e.button !== 0) return;
  const target = e.target as Element;
  const st = target.closest<HTMLElement>("[data-stage]"); if (!st) return;
  const d = cur(); if (!d) return;
  const ws = !!st.closest(".s4-rcv"); // 一层画面页的画布：只改通用画面
  if (ws) fresh(d);
  const el = target.closest<HTMLElement>(".s4-l");
  if (!el) { if (S4.sel) { S4.sel = null; render(); } return; }
  if (el.dataset.l === HOST_ID) return grabHost(e, st, d, ws, !!target.closest(".s4-h"));
  const L = (ws ? vis(d).general.layers : ctx(d).layers).find((x) => x.id === el.dataset.l); if (!L) return;
  const hk = target.closest<HTMLElement>(".s4-h")?.dataset.h;
  // 原型 redraw 是同步的，之后才给新节点加 drag；React 要立刻提交，否则提交时会把 drag 类冲掉
  if (TL.sel) { TL.sel = null; tlBump(); }
  if (S4.sel !== L.id) { S4.sel = L.id; flushSync(render); }
  // 撑满画面的近景不拖动：在右栏切到「小窗」再调位置
  if (L.locked || L.fill) return;
  e.preventDefault();
  const stage = st, node = stage.querySelector<HTMLElement>(`[data-l="${L.id}"]`); if (!node) return;
  const R = stage.getBoundingClientRect(), r0 = node.getBoundingClientRect();
  const s = { px: e.clientX, py: e.clientY, x: L.x, y: L.y, hp: (r0.height / R.height) * 100, ratio: r0.height / r0.width, l: r0.left - R.left, t: r0.top - R.top, rw: r0.width, rh: r0.height };
  const snap0 = JSON.stringify(d.vis); let moved = false, raf = 0, last: PointerEvent | null = null;
  const gv = stage.querySelector<HTMLElement>(".s4-gv")!, gh = stage.querySelector<HTMLElement>(".s4-gh")!;
  node.classList.add("drag"); stage.classList.add("dragging");
  const apply = () => {
    raf = 0; const ev = last; if (!ev) return;
    const dx = ev.clientX - s.px, dy = ev.clientY - s.py;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    moved = true;
    let vx: number | null = null, vy: number | null = null;
    if (!hk) {
      let nx = s.x + (dx / R.width) * 100, ny = s.y + (dy / R.height) * 100;
      if (!ev.altKey) {
        const cx = nx + L.w / 2, cy = ny + s.hp / 2;
        if (Math.abs(cx - 50) < SNAP) { nx = 50 - L.w / 2; vx = 50; } else if (Math.abs(nx - 5) < SNAP) { nx = 5; vx = 5; } else if (Math.abs(nx + L.w - 95) < SNAP) { nx = 95 - L.w; vx = 95; }
        if (Math.abs(cy - 50) < SNAP) { ny = 50 - s.hp / 2; vy = 50; } else if (Math.abs(ny - 6) < SNAP) { ny = 6; vy = 6; } else if (Math.abs(ny + s.hp - 94) < SNAP) { ny = 94 - s.hp; vy = 94; }
      }
      L.x = Math.round(Math.max(-L.w / 2, Math.min(100 - L.w / 2, nx)) * 10) / 10;
      L.y = Math.round(Math.max(-s.hp / 2, Math.min(100 - s.hp / 2, ny)) * 10) / 10;
    } else {
      // 拖角缩放：对角固定，等比
      const ax = hk.includes("w") ? s.l + s.rw : s.l, ay = hk.includes("n") ? s.t + s.rh : s.t;
      const px = ev.clientX - R.left, py = ev.clientY - R.top;
      const wpx = Math.max(R.width * 0.06, Math.max(Math.abs(px - ax), Math.abs(py - ay) / s.ratio));
      const w = Math.min(100, (wpx / R.width) * 100), hpx = wpx * s.ratio;
      L.w = Math.round(w * 10) / 10;
      L.x = Math.round((((hk.includes("w") ? ax - wpx : ax) / R.width) * 100) * 10) / 10;
      L.y = Math.round((((hk.includes("n") ? ay - hpx : ay) / R.height) * 100) * 10) / 10;
      node.style.width = L.w + "%";
    }
    node.style.left = L.x + "%"; node.style.top = L.y + "%";
    gv.style.left = vx == null ? "" : vx + "%"; gv.classList.toggle("on", vx != null);
    gh.style.top = vy == null ? "" : vy + "%"; gh.classList.toggle("on", vy != null);
    liveFields(L);
  };
  const move = (ev: PointerEvent) => { last = ev; if (!raf) raf = requestAnimationFrame(apply); };
  const up = () => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
    if (raf) { cancelAnimationFrame(raf); apply(); }
    node.classList.remove("drag"); stage.classList.remove("dragging"); gv.classList.remove("on"); gh.classList.remove("on");
    // r2 松手后整块重绘，参考线是新节点；React 复用节点，手动清掉拖动时写的位置
    if (moved) { gv.style.left = ""; gh.style.top = ""; S4.hist.push(snap0); syncGeneral(d); save(d); render(); }
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
}
/** 按住主播：先选中，再跟着手走；实景拍摄的在一层只晃一下说明，画室里右栏讲清楚为什么挪不了 */
function grabHost(e: PointerEvent, st: HTMLElement, d: BD, ws: boolean, corner: boolean) {
  if (ws && !hostFree(d)) { S4.sel = null; nudgeN++; render(); return; }
  if (TL.sel) { TL.sel = null; tlBump(); }
  if (S4.sel !== HOST_ID) { S4.sel = HOST_ID; if (ws) S4.tab = "look"; flushSync(render); }
  if (!hostFree(d) || hostAt(d).lk) return;
  const snap0 = JSON.stringify(vis(d));
  dragHost(e, st, hostAt(d), corner, { move: (a) => putHost(d, a), done: (moved) => { if (!moved) return; S4.hist.push(snap0); save(d); render(); } });
}
function liveFields(L: Layer) {
  const x = document.querySelector<HTMLInputElement>('[data-s4n="x"]'), y = document.querySelector<HTMLInputElement>('[data-s4n="y"]');
  if (x) x.value = L.x.toFixed(1); if (y) y.value = L.y.toFixed(1);
  const w = document.querySelector<HTMLInputElement>('[data-s4r="w"]'); if (w) { w.value = String(Math.round(L.w)); w.style.setProperty("--p", ((L.w - 6) / 94) * 100 + "%"); }
  const wv = document.querySelector('[data-s4v="w"]'); if (wv) wv.textContent = Math.round(L.w) + "%";
}
// 左侧图层拖动排序：其余行让位，松手落位（列表自上而下 = 数组自下而上）
function dragRow(e: RPointerEvent, row: HTMLElement) {
  if (e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const d = cur(); if (!d) return;
  const c = ctx(d), list = row.parentElement!, rows = [...list.querySelectorAll<HTMLElement>(".s4-lr[data-lid]")];
  const from = rows.indexOf(row), h = row.getBoundingClientRect().height + 2, y0 = e.clientY;
  let to = from;
  row.classList.add("lift"); list.classList.add("sorting");
  const move = (ev: PointerEvent) => {
    const dy = ev.clientY - y0; row.style.transform = `translateY(${dy}px)`;
    to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / h)));
    rows.forEach((r, i) => { if (r === row) return; const sh = from < to && i > from && i <= to ? -h : from > to && i < from && i >= to ? h : 0; r.style.transform = sh ? `translateY(${sh}px)` : ""; });
  };
  const up = () => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
    if (to === from) { row.classList.remove("lift"); list.classList.remove("sorting"); rows.forEach((r) => { r.style.transform = ""; }); return; }
    // 原型整块重绘，行直接出现在新位置；React 复用节点，先关掉过渡再清位移，避免从旧位置滑过去
    rows.forEach((r) => { r.style.transition = "none"; r.style.transform = ""; });
    row.classList.remove("lift"); list.classList.remove("sorting");
    mut(d); const n = c.layers.length, L = c.layers.splice(n - 1 - from, 1)[0]!; c.layers.splice(n - 1 - to, 0, L); save(d); flushSync(render);
    requestAnimationFrame(() => rows.forEach((r) => { r.style.transition = ""; }));
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
}

// 键盘：方向键微移（Shift 大步）、⌫ 删除、⌘D 复制、⌘Z 撤销、Esc 取消选中 / 退出画室
let nudgeT: ReturnType<typeof setTimeout> | undefined, nudgeSnap: string | null = null, holdPop = false;
function onKey(e: KeyboardEvent) {
  const r = route(), ws = r[2] === "visuals" && !r[3] && !!document.querySelector(".s4-rcv [data-stage]");
  if (!ws && (r[3] !== "studio" || !document.querySelector(".s4-studio"))) return;
  if (currentOverlay() || document.querySelector("body > .menu")) return;
  const tg = e.target as HTMLElement | null;
  if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT" || tg.isContentEditable)) return;
  const d = cur(); if (!d) return;
  if (ws) return wsKey(e, d);
  if (tlView() && document.querySelector(".s4-dock") && tlKeys(e, d)) return;
  if (e.key === " " && !(tg && tg.tagName === "BUTTON")) { e.preventDefault(); return togglePlay(); }
  const L = selLayer(d), mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); return undo(); }
  if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (S4.sel) { S4.sel = null; render(); } else exitStudio(); return; }
  if (!L) { if (S4.sel === HOST_ID) nudgeHost(e, d); return; }
  if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); return dup(); }
  if ((e.key === "Backspace" || e.key === "Delete") && !L.locked && L.kind !== "card") { e.preventDefault(); return del(); }
  nudge(e, d, L);
}
/** 一层画面页：选中贴片后方向键微移，⌘Z 撤销，Esc 取消选中 */
function wsKey(e: KeyboardEvent, d: BD) {
  fresh(d);
  const L = vis(d).general.layers.find((x) => x.id === S4.sel), mod = e.metaKey || e.ctrlKey;
  if (mod && !e.shiftKey && e.key.toLowerCase() === "z" && S4.hist.length) { e.preventDefault(); return undo(); }
  if (!L && S4.sel !== HOST_ID) return;
  if (e.key === "Escape") { e.preventDefault(); S4.sel = null; render(); return; }
  if (L) nudge(e, d, L); else nudgeHost(e, d);
}
/** 选中主播：方向键挪，＋ － 放大缩小 */
function nudgeHost(e: KeyboardEvent, d: BD) {
  const a = hostAt(d), k = e.shiftKey && e.key !== "+" ? 2 : 0.5;
  const n = ({ ArrowLeft: { x: a.x - k }, ArrowRight: { x: a.x + k }, ArrowUp: { y: a.y - k }, ArrowDown: { y: a.y + k }, "+": { s: a.s + 2 }, "=": { s: a.s + 2 }, "-": { s: a.s - 2 } } as Record<string, Partial<HostAt>>)[e.key];
  if (!n || a.lk || !hostFree(d) || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  if (!nudgeSnap) nudgeSnap = JSON.stringify(vis(d));
  putHost(d, clampHost({ ...a, ...n }));
  const st = document.querySelector<HTMLElement>("[data-stage]"); if (st) paintHost(st, hostAt(d));
  clearTimeout(nudgeT); nudgeT = setTimeout(() => { if (nudgeSnap) S4.hist.push(nudgeSnap); nudgeSnap = null; save(d); holdPop = true; render(); }, 400);
}
function nudge(e: KeyboardEvent, d: BD, L: Layer) {
  const step = e.shiftKey ? 2 : 0.5, mv = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
  if (mv && !L.locked) {
    e.preventDefault();
    if (!nudgeSnap) nudgeSnap = JSON.stringify(d.vis);
    L.x = Math.round((L.x + mv[0]!) * 10) / 10; L.y = Math.round((L.y + mv[1]!) * 10) / 10;
    const node = document.querySelector<HTMLElement>(`[data-stage] [data-l="${L.id}"]`); if (node) { node.style.left = L.x + "%"; node.style.top = L.y + "%"; }
    liveFields(L);
    clearTimeout(nudgeT); nudgeT = setTimeout(() => { if (nudgeSnap) S4.hist.push(nudgeSnap); nudgeSnap = null; save(d); holdPop = true; render(); }, 400);
  }
}
if (typeof window !== "undefined") {
  document.addEventListener("pointerdown", onStagePointer);
  window.addEventListener("keydown", onKey, true);
}
