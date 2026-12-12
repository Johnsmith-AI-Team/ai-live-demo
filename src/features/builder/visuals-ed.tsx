"use client";

/* ② 画面和贴片 · 工作区（按直播元素编辑）
   顶部切 默认画面 / 商品 / 问答 / 互动 / 插播，左边选具体哪一个；中间画布直接点选、拖动、拉角缩放，复刻主播时按播放进度显示绑定的片段；
   右边是主播片段和画面设置；下面一条简版时间轴（主播片段、讲解、贴片），播放头走到哪，画布就是哪一刻。
   图层排序、多轮这类进阶操作留在全屏画室。 */
import { type CSSProperties, type PointerEvent as RPE, type ReactNode, useEffect, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { useTx } from "../../lib/i18n";
import { type Clip, clipAt, clipsOfEl, cloneOn, dropClipLink, generalClip, prodOf, type Slot, textOf } from "../../lib/model";
import { go } from "../../lib/router";
import { render, repaint, save } from "../../lib/store";
import { SCENES2 } from "../create/room";
import { qaOf } from "../sections/interact";
import { openTimeline, segsAt, speechOf } from "../sections/timeline";
import { ArtEl, BREAKS, ProdImg, Stage, syncGeneral, VidEl, vis } from "./art";
import { SecHead } from "./avatar";
import { openClipBind } from "./clip-bind";
import { type BD, cur, type Layer } from "./data";
import { openLib } from "./library";
import { cardPos, ctx, customize, elKey, elTotal, guideList, openStudio, Right, RoomTpl, S4, Seg, setCard, setScene, slotsOf, TPL, useIndSlide } from "./visuals";

/* ---------- 播放：一个时钟驱动画布、片段和时间轴 ---------- */
const PL = { key: "", t: 0, playing: false, total: 1, v: 0 };
const subs = new Set<() => void>();
const emit = () => { PL.v++; subs.forEach((f) => f()); };
let raf = 0, last = 0, lastEmit = 0;
function tick(ts: number) {
  if (!PL.playing) { raf = 0; return; }
  const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
  PL.t = Math.min(PL.total, PL.t + dt);
  if (PL.t >= PL.total) PL.playing = false;
  if (!PL.playing || ts - lastEmit > 40) { lastEmit = ts; emit(); }
  raf = PL.playing ? requestAnimationFrame(tick) : 0;
}
function plPlay() {
  if (PL.playing) { PL.playing = false; emit(); return; }
  if (PL.t >= PL.total - 0.05) PL.t = 0;
  PL.playing = true; last = 0; if (!raf) raf = requestAnimationFrame(tick); emit();
}
const plSeek = (t: number) => { PL.t = Math.max(0, Math.min(PL.total, t)); emit(); };
const usePL = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => PL.v, () => 0);
registerAction("v6Play", plPlay);
registerAction("v6Reset", () => { PL.playing = false; PL.t = 0; emit(); });
/** 其他页面跳到画面页的某个元素：v6Open:qa:q2 / v6Open:product:<pid> */
registerAction("v6Open", (arg) => {
  const d = cur(), [view, id] = [arg.split(":")[0]!, arg.split(":").slice(1).join(":")];
  if (!d) return;
  S4.view = view; S4.sel = null; S4.round = 0;
  if (id && view === "qa") S4.qid = id;
  if (id && view === "product") S4.pid = id;
  if (id && view === "guide") S4.gid = id;
  if (id && view === "break") S4.bid = id;
  go(`#/builder/${d.id}/visuals`);
});
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const inSegs = (sg: number[][], t: number) => sg.some(([a, b]) => t >= a! - 0.001 && t <= b! + 0.001);
const VIEWS = ["general", "product", "qa", "guide", "break"] as const;

function pick(view: string) { S4.view = view; S4.sel = null; S4.round = 0; render(); }

export function VisualsSection({ d }: { d: BD }) {
  const { t, label } = useTx();
  useIndSlide();
  usePL();
  useEffect(() => () => { PL.playing = false; }, []);
  if (!(VIEWS as readonly string[]).includes(S4.view)) S4.view = "general";
  const c = ctx(d), key = elKey(d), total = elTotal(d);
  const pk = `${d.id}|${S4.view}|${key}`;
  if (PL.key !== pk) { PL.key = pk; PL.t = 0; PL.playing = false; }
  PL.total = total; if (PL.t > total) PL.t = total;
  if (!c.custom || !c.layers.some((L) => L.id === S4.sel)) S4.sel = null;
  const clone = cloneOn(d), { slots, bound } = slotsOf(d, total), fr = clipAt(slots, PL.t);
  const pid = key.startsWith("p:") ? key.slice(2) : null;
  // 商品讲解里贴片按时段出现：播放头不在时段里的先不画
  const shown = pid ? c.layers.map((L) => (inSegs(segsAt(d, pid, S4.round, L.id, total), PL.t) ? L : Object.assign({}, L, { hidden: true }))) : c.layers;
  const views: Array<[string, string, number | null]> = [
    ["general", t("studio.defaultView"), null], ["product", label("Products"), d.products.length], ["qa", t("studio.qa"), qaOf(d).length],
    ["guide", t("studio.guides"), guideList(d).length], ["break", t("studio.breakIns"), BREAKS.length],
  ];
  const vi = Math.max(0, VIEWS.indexOf(S4.view as (typeof VIEWS)[number]));
  const gen = S4.view === "general";
  return (
    <>
      <SecHead title={label("Room & visuals")} desc="" />
      <div className="b6-bar v6-bar">
        <div className="seg sm s4-seg v6-views" data-ind="v6v" style={{ "--n": 5, "--i": vi } as CSSProperties}>
          <i className="s4-ind" />
          {views.map(([k, n, cnt]) => <button key={k} aria-pressed={k === S4.view} onClick={() => pick(k)}>{n}{cnt != null ? <span className="s4-cnt">{cnt}</span> : null}</button>)}
        </div>
        <div className="grow" />
        <button className="btn sm ghost" onClick={() => openStudio(S4.view)} title={t("studio.fullTip")}><Icon n="expand" />{t("studio.fullscreen")}</button>
      </div>
      <div className={`v6-ed ${gen ? "gen" : ""}`} key={S4.view}>
        {gen ? null : <ElList d={d} />}
        <div className="rcv v6-cv">
          {c.none ? <Empty d={d} /> : <Stage d={d} layers={shown} o={{ edit: c.custom, sel: S4.sel, pid: c.pid, ghost: !c.custom, guides: true, clip: fr, cls: PL.playing ? "playing" : "" }} />}
          {!c.custom && !c.none ? <div className="s4-cta v6-cta"><span><Icon n="layers" />{t("studio.usesGeneral")}</span><button className="btn sm primary" onClick={customize}>{t("studio.customize")}</button></div> : null}
        </div>
        <aside className="card insp v6-insp">
          {clone && !c.none ? <ClipBlock d={d} k={key} bound={bound} slots={slots} cur={fr ? fr.c : null} /> : null}
          {S4.sel || !gen ? <Right d={d} c={c} /> : <General d={d} clone={clone} />}
        </aside>
      </div>
      {c.none ? null : <Strip d={d} layers={c.layers} custom={c.custom} total={total} slots={slots} pid={pid} clone={clone} />}
    </>
  );
}

function Empty({ d }: { d: BD }) {
  const { t, label } = useTx();
  const p = S4.view === "product";
  return (
    <div className="v6-empty"><Icon n={p ? "box" : "chat"} /><b>{t(p ? "studio.addFirst" : S4.view === "qa" ? "studio.noQa" : "studio.noGuides")}</b>
      <a className="btn sm" href={`#/builder/${d.id}/${p ? "products" : "interact"}`}>{p ? label("Products") : t("studio.goInteract")}</a></div>
  );
}

/* ---------- 左栏：具体是哪一个商品 / 问答 / 互动 / 插播 ---------- */
function ElList({ d }: { d: BD }) {
  const { t, label } = useTx();
  const v = vis(d), clone = cloneOn(d);
  const sub = (custom: boolean, k: string) => {
    const n = clone ? clipsOfEl(d, k).filter((c) => c.st === "ready").length : -1;
    return <i>{custom ? t("studio.customVisuals") : t("studio.usesGeneral")}{n >= 0 ? <em className={n ? "" : "v6-gen"}>{n ? t("studio.nClips", { n }) : t("studio.genClipShort")}</em> : null}</i>;
  };
  const it = (k: string, on: boolean, ic: ReactNode, name: ReactNode, custom: boolean, go: () => void) => (
    <button key={k} className={`v6-it ${on ? "on" : ""}`} onClick={() => { go(); S4.sel = null; S4.round = 0; render(); }}>{ic}<span className="grow"><b className="ellipsis" data-no-i18n="1">{name}</b>{sub(custom, k)}</span>{custom ? <span className="s4-dot" /> : null}</button>
  );
  let rows: ReactNode[] = [];
  if (S4.view === "product") {
    const cur = S4.pid && d.products.includes(S4.pid) ? S4.pid : d.products[0];
    rows = d.products.map((pid) => it("p:" + pid, pid === cur, <ProdImg p={prodOf(pid)!} cls="s4-cpi" />, prodOf(pid)!.name, !!v.product[pid], () => { S4.pid = pid; }));
  } else if (S4.view === "qa") {
    rows = qaOf(d).map((q) => it("q:" + q.id, q.id === S4.qid, <span className="s4-ii"><Icon n="chat" /></span>, q.q, !!v.qa[q.id], () => { S4.qid = q.id; }));
  } else if (S4.view === "guide") {
    rows = guideList(d).map((g) => it("g:" + g, g === S4.gid, <span className="s4-ii"><Icon n="radio" /></span>, t("scripts.ia.g_" + g), !!(v.gd || {})[g], () => { S4.gid = g; }));
  } else {
    rows = BREAKS.map((b) => it("b:" + b.id, b.id === S4.bid, <span className="s4-ii"><Icon n="sparkle" /></span>, label(b.name), true, () => { S4.bid = b.id; }));
  }
  return <aside className="card v6-list">{rows.length ? rows : <p className="small muted v6-ln0">{t(S4.view === "product" ? "studio.addFirst" : S4.view === "qa" ? "studio.noQa" : "studio.noGuides")}</p>}</aside>;
}

/* ---------- 右栏：主播片段 ---------- */
function ClipBlock({ d, k, bound, slots, cur }: { d: BD; k: string; bound: boolean; slots: Slot[]; cur: Clip | null }) {
  const { t } = useTx();
  const g = generalClip(d), own = k ? clipsOfEl(d, k) : [];
  const row = (c: Clip, x?: boolean) => {
    const sl = slots.find((s) => s.c.id === c.id);
    return (
      <div key={c.id} className={`v6-cr ${cur && cur.id === c.id ? "on" : ""} ${c.st !== "ready" ? "bad" : ""}`} onClick={() => { if (sl) { PL.playing = false; plSeek(sl.a); } }}>
        <span className="v6-ct"><Icon n={cur && cur.id === c.id && PL.playing ? "pause" : "play"} /></span>
        <span className="grow"><b className="ellipsis" data-no-i18n="1">{c.name.replace(/\.mp4$/, "")}</b><i className="num">{c.st === "ready" ? c.dur : `${c.dur} · ${t("builder.clips.f." + c.st)}`}</i></span>
        {x ? <button className="btn xs icon ghost" aria-label={t("studio.unbind")} onClick={(e) => { e.stopPropagation(); dropClipLink(c, k); save(d); render(); }}><Icon n="close" /></button> : null}
      </div>
    );
  };
  if (!k) {
    return (
      <div className="s4-sec v6-clips">
        <div className="s4-sh"><b>{t("studio.genClip")}</b><button className="btn xs ghost" onClick={() => runAct("s3Clips")}><Icon n="folder" />{t("studio.clipLib")}</button></div>
        {g ? row(g) : <p className="small muted">{t("studio.noGenClip")}</p>}
      </div>
    );
  }
  return (
    <div className="s4-sec v6-clips">
      <div className="s4-sh"><b>{t("studio.hostClips")}</b><button className="btn xs ghost" onClick={() => openClipBind(k)}><Icon n="link" />{t(own.length ? "studio.changeClips" : "studio.bindClips")}</button></div>
      {own.length ? own.map((c) => row(c, true)) : <div className="v6-cnone"><Icon n="info" /><span>{g ? t("studio.playsGeneral", { name: g.name.replace(/\.mp4$/, "") }) : t("studio.noClipHost")}</span></div>}
      {bound && own.filter((c) => c.st === "ready").length > 1 ? <p className="small muted v6-cno">{t("studio.inOrderFill")}</p> : null}
    </div>
  );
}

/* ---------- 右栏：默认画面的设置（原来「主画面 / 贴片」两个页签合在一起） ---------- */
function General({ d, clone }: { d: BD; clone: boolean }) {
  const { t, label } = useTx();
  const G = vis(d).general.layers, ovs = G.filter((L) => L.kind === "sticker" || L.kind === "video");
  return (
    <>
      <div className="s4-sec">
        {clone ? null : (
          <div className="field">
            <label>{t("studio.template")}</label>
            <div className="s4-tpl">{TPL.map((r) => <button key={r} className={d.scene === r ? "on" : ""} onClick={() => setScene(r)} title={label(SCENES2[r]!.name)}><span className="s4-tpi"><RoomTpl id={r} /></span></button>)}</div>
            <button className="s4-lnk" onClick={() => openLib("bg")}><Icon n="image" />{t("studio.moreBg")}<Icon n="chev" /></button>
          </div>
        )}
        <div className="field"><label>{t("studio.productCard")}</label><Seg k="vcard" opts={[["Bottom", t("studio.bottom")], ["Side", t("studio.side")], ["Hidden", t("studio.hidden")]]} val={cardPos(G)} on={setCard} /></div>
        <div className="field"><label htmlFor="banner">{t("studio.banner")}</label><input id="banner" className="input" maxLength={44} value={d.banner} onChange={(e) => { d.banner = e.target.value; const L = G.find((x) => x.kind === "banner"); if (L) L.hidden = !e.target.value; save(d); repaint(); }} /></div>
      </div>
      <div className="s4-sec">
        <div className="s4-sh"><b>{t("studio.overlays")}</b><button className="btn xs ghost" onClick={() => openLib("add")}><Icon n="plus" />{t("studio.add")}</button></div>
        <div className="s4-ovl">
          {ovs.slice().reverse().map((L: Layer) => (
            <div key={L.id} className={`s4-ovr ${L.hidden ? "off" : ""}`}>
              <span className="s4-ovt">{L.kind === "video" ? <VidEl tint={L.tint} dur={L.dur} /> : <ArtEl k={L.art} />}</span>
              <button className="grow v6-ovn" onClick={() => { if (L.hidden) return; S4.sel = L.id; render(); }}><b className="ellipsis">{label(L.name)}</b></button>
              <button className="switch" role="switch" aria-checked={!L.hidden} onClick={() => { L.hidden = !L.hidden; if (L.hidden && S4.sel === L.id) S4.sel = null; syncGeneral(d); save(d); render(); }} aria-label={label(L.name)} />
            </div>
          ))}
        </div>
        <p className="small muted v6-hint">{t("studio.dragHint")}</p>
      </div>
    </>
  );
}

/* ---------- 下方：简版时间轴 ---------- */
function Strip({ d, layers, custom, total, slots, pid, clone }: { d: BD; layers: Layer[]; custom: boolean; total: number; slots: Slot[]; pid: string | null; clone: boolean }) {
  const { t, label } = useTx();
  const text = pid ? textOf(d.scripts[pid]) : S4.view === "qa" ? qaOf(d).find((x) => x.id === S4.qid)?.a || "" : "";
  const sp = text ? speechOf(d, text) : null;
  const X = (s: number) => `${(Math.min(s, total) / total) * 100}%`, W = (a: number, b: number) => `calc(${((Math.min(b, total) - a) / total) * 100}% - 2px)`;
  const rows = layers.filter((L) => !L.hidden).slice().reverse();
  const seek = (e: RPE<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = e.currentTarget, r = el.getBoundingClientRect(), at = (x: number) => ((x - r.left) / r.width) * total;
    PL.playing = false; plSeek(at(e.clientX));
    const mv = (ev: PointerEvent) => plSeek(at(ev.clientX));
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  return (
    <div className="card v6-tl">
      <div className="v6-tlh">
        <button className="btn sm icon v6-pb" onClick={plPlay} aria-label={t(PL.playing ? "scripts.tl.pauseBtn" : "scripts.tl.play")}><Icon n={PL.playing ? "pause" : "play"} /></button>
        <span className="num v6-tm"><b>{fmt(PL.t)}</b>{` / ${fmt(total)}`}</span>
        <span className="small muted">{t("studio.spaceHint")}</span>
        <span className="grow" />
        {pid ? <button className="btn sm ghost" onClick={() => { PL.playing = false; openTimeline(pid); }}><Icon n="layers" />{t("studio.editTimeline")}</button> : null}
      </div>
      <div className="v6-trs">
        <div className="v6-hd">
          {clone ? <span><Icon n="video" />{t("studio.hostClips")}</span> : null}
          {sp ? <span><Icon n="mic" />{t(pid ? "studio.speech" : "studio.reply")}</span> : null}
          {rows.map((L) => <span key={L.id}><Icon n={L.kind === "card" ? "card" : L.kind === "banner" ? "text" : L.kind === "video" ? "film" : "sticker"} /><em className="ellipsis">{label(L.name)}</em></span>)}
        </div>
        <div className="v6-ln" onPointerDown={seek}>
          {clone ? <div className="v6-tr">{slots.length ? slots.map((sl, i) => <i key={i} className="v6-b clip" style={{ left: X(sl.a), width: W(sl.a, sl.b) }} data-no-i18n="1"><Icon n="video" />{sl.c.name.replace(/\.mp4$/, "")}</i>) : <span className="v6-none">{t("studio.noClipHost")}</span>}</div> : null}
          {sp ? <div className="v6-tr">{sp.blocks.map((b, i) => <i key={i} className="v6-b sp" style={{ left: X(b.t0), width: W(b.t0, b.t1) }} data-no-i18n="1">{b.text}</i>)}</div> : null}
          {rows.map((L) => (
            <div key={L.id} className="v6-tr">
              {(pid ? segsAt(d, pid, S4.round, L.id, total) : [[0, total]]).map(([a, b], i) => (
                <i key={i} className={`v6-b k-${L.kind} ${S4.sel === L.id ? "on" : ""}`} style={{ left: X(a!), width: W(a!, b!) }}
                  onPointerDown={(e) => { if (!custom) return; e.stopPropagation(); S4.sel = L.id; render(); }}>{label(L.name)}</i>
              ))}
            </div>
          ))}
          <i className="v6-ph" style={{ left: X(PL.t) }} />
        </div>
      </div>
    </div>
  );
}
