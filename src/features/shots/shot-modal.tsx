"use client";

/* 弹窗「讲到它时，画面播什么」：左边一直是同一个画面，右边换步骤。
   pick 选来源 → ai 让主播拿着讲（先看一张静图和实物对不对，再生成） / cut 从往期直播里剪 / film 上传或请人拍 */
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { useTx } from "../../lib/i18n";
import { type HoldAct, isClone, prodOf } from "../../lib/model";
import { closeOverlay, openMenu, openModal } from "../../lib/overlay";
import { hostOf, now, save } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { money0, pfName, REPLAYS, type Replay, replayDate, replayPf } from "../home/own-host";
import { clipProds } from "../builder/data";
import { hostVars } from "../builder/host-at";
import { Room } from "../create/room";
import { cur } from "../sections/core";
import { PImg } from "../sections/ui";
import { openConnect } from "../shell/overlays";
import { ACTS, addFootage, aiClip, artOf, canHold, dropHold, genPct, lineAt, linesOf, LIPS_AT, makeHold, readyOwn, say, secsOf, setOnDone, tech, totalOf, useTick, wearable, xs } from "./core";
import { openFit } from "./fit-modal";
import { HoldFrame } from "./hold";

export type View = "pick" | "ai" | "cut" | "film";
const sty = (o: Record<string, string | number>) => o as CSSProperties;
/** 真人视频的示意画面用另一位的手，免得看起来还是同一个主播 */
export const footArt = (d: Draft) => (/^(sofia|jamie)/.test(d.host || "") ? 0 : 2);
export const ACT_IC: Record<HoldAct, string> = { lift: "box", close: "zoomIn", turn: "redo", wide: "user" };

/** 换成自己的主播：有真人片段的商品，话术已经照画面改好，顺手看一眼 */
export function swapHost(d: Draft, hid: string, pids: string[]) {
  runAct("setHost:" + hid);
  setTimeout(() => { if (d.host === hid && pids[0]) openFit(pids[0]); }, 60);
}
/** all：从商品步的入口进来，说的是整场，不是某一件 */
export function openShot(pid: string, view?: View, all?: boolean) {
  const d = cur(); if (!d || !prodOf(pid)) return;
  const v = view || (aiClip(d, pid) ? "ai" : "pick");
  openModal(() => <Shot key={pid + v} d={d} pid0={pid} v0={v} all={all} />, "sh-mod");
}
registerAction("openShot", (a) => { const [p, v] = a.split(":"); openShot(p!, v as View); });
setOnDone((d, pid, n) => {
  // 弹窗开着就在弹窗里看，不再弹提示
  if (document.querySelector(".sh-mod")) return;
  say(n > 1 ? "doneN" : "done1", { n, name: prodOf(pid)?.name || "", host: hostOf(d.host)?.name || "" });
});

/* ---------- 左边的画面 ---------- */
/** 一句一句往下播；jump 跳到某一句 */
function usePlay(lines: string[], on: boolean) {
  const [t, setT] = useState(0);
  const tot = totalOf(lines) || 1;
  useEffect(() => { if (!on) return; const x = setInterval(() => setT((v) => (v + 0.14) % tot), 140); return () => clearInterval(x); }, [on, tot]);
  const i = Math.min(lineAt(lines, t), Math.max(0, lines.length - 1));
  const start = (k: number) => lines.slice(0, k).reduce((a, l) => a + secsOf(l), 0);
  return { i, p: lines.length ? (t - start(i)) / secsOf(lines[i]!) : 0, jump: (k: number) => setT(start(k) + 0.01) };
}
type Lay = "gen" | "ai" | "foot";
function StageBox({ d, pid, lay, act, size, pose, busy, cap, capKey, children }: { d: Draft; pid: string; lay: Lay; act: HoldAct; size?: number; pose?: number; busy?: boolean; cap?: string; capKey?: string | number; children?: ReactNode }) {
  const { t, label } = useTx();
  const h = hostOf(d.host), own = lay === "foot", name = own ? t("shots.person") : label(h?.name || "");
  return (
    <div className={`sh-stage l-${lay} ${busy ? "busy" : ""}`}>
      <div className={`sh-l ${lay === "gen" ? "on" : ""}`}><Room id={d.scene || "kitchen"} fmt="p" host={d.host} at={hostVars(d)} /></div>
      {artOf(d.host) != null ? <div className={`sh-l ${lay === "ai" ? "on" : ""}`}><HoldFrame scene={d.scene} hid={d.host} pid={pid} act={act} size={size} pose={pose} /></div> : null}
      <div className={`sh-l ${own ? "on" : ""}`}><HoldFrame scene="cozy" art={footArt(d)} pid={pid} act={act} cls="raw" /></div>
      <i className="sh-scan" aria-hidden="true" />
      <span className="sh-who" key={name}>{!own && h?.img ? <img src={h.img} alt="" /> : <i><Icon n="user" /></i>}{name}</span>
      {children}
      {cap ? <span className="sh-cap" key={capKey} data-no-i18n="1">{cap}</span> : null}
    </div>
  );
}

function Shot({ d, pid0, v0, all }: { d: Draft; pid0: string; v0: View; all?: boolean }) {
  const { t } = useTx();
  const [pid, setPid] = useState(pid0);
  const [view, setView] = useState<View>(v0);
  const p = prodOf(pid)!;
  const ctx = { d, pid, setPid, go: setView, all };
  return (
    <>
      <div className="sh-h">
        {view !== "pick" ? <button className="btn sm icon ghost sh-bk" onClick={() => setView("pick")} aria-label={t("shots.back")}><Icon n="chev" /></button> : null}
        {all ? <div className="grow"><h2>{t("shots.titleAll")}</h2></div> : <><PImg p={p} cls="sh-hp" /><div className="grow"><h2>{t("shots.title")}</h2><span className="small muted" data-no-i18n="1">{p.name}</span></div></>}
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="sh-b">
        {view === "pick" ? <Pick {...ctx} /> : view === "ai" ? <Ai {...ctx} /> : view === "cut" ? <Cut {...ctx} /> : <Film {...ctx} />}
      </div>
    </>
  );
}
type Ctx = { d: Draft; pid: string; setPid: (p: string) => void; go: (v: View) => void; all?: boolean };

/* ---------- 1. 选来源 ---------- */
type Src = "own" | "ai" | "cut" | "film";
function Pick({ d, pid, go, all }: Ctx) {
  const { t, label } = useTx();
  const host = label(hostOf(d.host)?.name || ""), clone = isClone(hostOf(d.host)), wear = wearable(pid), ai = canHold(d, pid);
  // 已经有自己的主播、也有这场商品的片段：换过去就行，排最前面
  const mine = clone ? undefined : readyOwn(), has = mine ? d.products.filter((x) => clipProds(mine.id).has(x)) : [];
  // 手里拿的先推荐 AI；穿戴类 AI 容易和实物有出入，先推荐真人视频
  const opts: Src[] = [...(has.length ? (["own"] as const) : []), ...(!ai ? (["cut", "film"] as const) : wear ? (["cut", "film", "ai"] as const) : (["ai", "cut", "film"] as const))];
  const [hov, setHov] = useState<Src | "gen">(opts[0]!);
  const pick = (k: Src) => { if (k !== "own") return go(k); closeOverlay(); swapHost(d, mine!.id, has); };
  const lines = useMemo(() => linesOf(d, pid), [d, pid]);
  const pl = usePlay(lines, true);
  const act: HoldAct = (["lift", "close", "turn"] as const)[pl.i % 3]!;
  const IC = { own: "user", ai: "sparkle", cut: "scissors", film: "upload" };
  return (
    <>
      <StageBox d={d} pid={pid} lay={hov === "gen" ? "gen" : hov === "ai" ? "ai" : "foot"} act={act} cap={lines[pl.i]} capKey={pl.i}>
        {hov === "cut" ? <span className="sh-tc num" key="tc"><i />REC 00:42:1{pl.i}</span> : hov === "film" ? <span className="sh-vf" key="vf" aria-hidden="true"><i /><i /><i /><i /></span> : null}
      </StageBox>
      <div className="sh-r" key="pick">
        <div className="sh-opts" onMouseLeave={() => setHov(opts[0]!)}>
          {opts.map((k, i) => (
            <button key={k} className={`sh-opt ${hov === k ? "on" : ""}`} style={sty({ "--i": i })} onMouseEnter={() => setHov(k)} onFocus={() => setHov(k)} onClick={() => pick(k)}>
              <span className="sh-oi"><Icon n={IC[k]} /></span>
              <span className="grow"><b>{t("shots.o." + k, { name: k === "own" ? label(mine!.name) : host })}{i ? null : <em>{t("shots.rec")}</em>}</b>
                <span className="sh-oc">
                  {k === "own" ? <i><Icon n="film" />{t("shots.ownN", { n: has.length })}</i> : <>
                    <i className={k === "ai" ? "ok" : ""}><Icon n="user" />{k === "ai" || clone ? t("shots.sameHost", { name: host }) : t("shots.newHost")}</i>
                    <i><Icon n="clock" />{t(k === "ai" ? "shots.eta" + tech() : k === "cut" ? "shots.etaCut" : "shots.etaFilm")}</i></>}
                </span>
                {k === "ai" && wear ? <span className="sh-ow"><Icon n="info" />{t("shots.wearNote")}</span> : null}</span>
              <Icon n="chev" cls="sh-oa" />
            </button>
          ))}
        </div>
        {all ? null : <button className="sh-gen" onMouseEnter={() => setHov("gen")} onMouseLeave={() => setHov(opts[0]!)} onClick={() => closeOverlay()}>{t("shots.keepGen")}<span>{t("shots.keepGenD")}</span></button>}
      </div>
    </>
  );
}

/* ---------- 2. AI 拿着讲 ---------- */
function Ai({ d, pid, setPid, go }: Ctx) {
  const { label } = useTx();
  const host = label(hostOf(d.host)?.name || "");
  const clip = aiClip(d, pid);
  const [redo, setRedo] = useState(false);
  const still = !clip || redo;
  return still ? <Still d={d} pid={pid} setPid={setPid} host={host} onMade={() => setRedo(false)} /> : <Lines key={pid} d={d} pid={pid} setPid={setPid} host={host} onRedo={() => setRedo(true)} onOther={() => go("pick")} />;
}

/** 先出一张静图：和实物对不对，人一眼就能看出来；对了再花时间生成视频 */
function Still({ d, pid, setPid, host, onMade }: { d: Draft; pid: string; setPid: (p: string) => void; host: string; onMade: () => void }) {
  const { t } = useTx();
  const cand = useMemo(() => d.products.filter((x) => canHold(d, x) && (x === pid || (!aiClip(d, x) && !wearable(x)))), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [sel, setSel] = useState<string[]>(() => [pid, ...cand.filter((x) => x !== pid)].slice(0, tech() === 3 ? 99 : 3));
  const [opt, setOpt] = useState<Record<string, { size: number; pose: number }>>(() => { const a = aiClip(d, pid)?.ai; return a ? { [pid]: { size: a.size, pose: a.pose } } : {}; });
  const seen = useRef(new Set<string>());
  const [busy, setBusy] = useState(true);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (seen.current.has(pid) && !n) return;
    setBusy(true);
    const x = setTimeout(() => { seen.current.add(pid); setBusy(false); setN(0); }, seen.current.has(pid) ? 900 : 1500);
    return () => clearTimeout(x);
  }, [pid, n]);
  const o = opt[pid] || { size: 1, pose: 0 }, set = (v: Partial<typeof o>) => setOpt({ ...opt, [pid]: { ...o, ...v } });
  const p = prodOf(pid)!;
  const look = (x: string) => { if (!sel.includes(x)) setSel([...sel, x]); if (x !== pid) setPid(x); };
  const drop = (x: string) => { const r = sel.filter((y) => y !== x); if (!r.length) return; setSel(r); if (x === pid) setPid(r[0]!); };
  const make = () => {
    makeHold(d, [pid, ...sel.filter((x) => x !== pid)], opt); // 正在看的这件先做
    if (tech() === 3) { say("doneNow", { n: sel.length, host }); closeOverlay(); return; }
    onMade();
  };
  return (
    <>
      <StageBox d={d} pid={pid} lay="ai" act="lift" size={o.size} pose={o.pose} busy={busy}>
        {busy ? <span className="sh-hint"><Icon n="sparkle" />{t("shots.placing", { name: host })}</span> : null}
      </StageBox>
      <div className="sh-r" key="still">
        <div className="grow sh-rs">
          <h3>{t("shots.q")}</h3>
          <div className={`sh-cmp ${busy ? "busy" : ""}`}>
            <figure><span className="sh-sq"><img src={p.img} alt="" /></span><figcaption>{t("shots.real")}</figcaption></figure>
            <span className="sh-eq"><Icon n={busy ? "sparkle" : "check"} /></span>
            <figure><span className="sh-sq"><HoldFrame scene={d.scene} hid={d.host} pid={pid} act="close" size={o.size} pose={o.pose} cls="crop" /></span><figcaption>{t("shots.inHand", { name: host })}</figcaption></figure>
          </div>
          <div className="sh-adj">
            <span className="small">{t("shots.size")}</span>
            <input type="range" min={80} max={120} step={1} value={Math.round(o.size * 100)} aria-label={t("shots.size")} style={sty({ "--v": (o.size * 100 - 80) / 40 })} onChange={(e) => set({ size: Number(e.target.value) / 100 })} />
            <button className="btn sm" disabled={busy} onClick={() => { set({ pose: (o.pose + 1) % 3 }); setN((v) => v + 1); }}><Icon n="refresh" />{t("shots.again")}</button>
          </div>
          {cand.length > 1 ? (
            <div className="sh-more">
              <div className="between"><b>{t("shots.together")}</b>{sel.length < cand.length ? <button className="link small" onClick={() => setSel(cand)}>{t("shots.all", { n: cand.length })}</button> : null}</div>
              <div className="sh-strip">
                {cand.map((x, i) => (
                  <span key={x} className={`sh-si ${sel.includes(x) ? "in" : ""} ${x === pid ? "cur" : ""}`} style={sty({ "--i": Math.min(i, 10) })}>
                    <button title={prodOf(x)?.name} aria-pressed={sel.includes(x)} onClick={() => look(x)}><img src={prodOf(x)?.img} alt={prodOf(x)?.name || ""} /></button>
                    {sel.includes(x) && sel.length > 1 ? <button className="sh-sx" aria-label={t("shots.remove")} onClick={() => drop(x)}><Icon n="check" /></button> : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className="sh-f"><span className="small muted"><Icon n="clock" />{t("shots.eta" + tech())}</span><button className="btn primary" disabled={busy} onClick={make}>{t(tech() === 3 ? "shots.useNow" : sel.length > 1 ? "shots.makeN" : "shots.make1", { n: sel.length })}</button></div>
      </div>
    </>
  );
}

/** 生成中和生成好以后：每句话术配一个动作，点一句就跳到那一句 */
function Lines({ d, pid, setPid, host, onRedo, onOther }: { d: Draft; pid: string; setPid: (p: string) => void; host: string; onRedo: () => void; onOther: () => void }) {
  const { t } = useTx();
  const c = aiClip(d, pid)!, a = c.ai!, done = c.st === "ready";
  useTick(!done, 200);
  const pct = genPct(c), pl = usePlay(a.lines, true);
  const [re, setRe] = useState(-1);
  const made = (i: number) => done || pct >= ((i + 1) / a.lines.length) * (a.tech === 1 ? LIPS_AT : 96);
  const list = d.products.filter((x) => aiClip(d, x));
  const setAct = (i: number, v: HoldAct) => { if (a.acts[i] === v) return; a.acts[i] = v; save(); pl.jump(i); setRe(i); setTimeout(() => setRe(-1), 1300); };
  const steps: Array<[string, number]> = a.tech === 1 ? [["s.act", Math.min(1, pct / LIPS_AT)], ["s.lips", Math.max(0, (pct - LIPS_AT) / (100 - LIPS_AT))]] : [["s.act", pct / 100]];
  return (
    <>
      <StageBox d={d} pid={pid} lay="ai" act={a.acts[pl.i] || "wide"} size={a.size} pose={a.pose} busy={re === pl.i || !made(pl.i)} cap={a.lines[pl.i]} capKey={pl.i}>
        <span className="sh-pb" aria-hidden="true">{a.lines.map((l, i) => <i key={i} style={{ flex: secsOf(l) }}><u style={{ transform: `scaleX(${i < pl.i ? 1 : i === pl.i ? Math.min(1, pl.p) : 0})` }} /></i>)}</span>
      </StageBox>
      <div className="sh-r" key="lines">
        <div className="grow sh-rs">
          {list.length > 1 ? <div className="sh-strip tabs">{list.map((x, i) => <MiniTab key={x} d={d} x={x} on={x === pid} i={i} onClick={() => setPid(x)} />)}</div> : null}
          <div className={`sh-st ${done ? "done" : ""}`}>
            {steps.map(([k, v]) => <span key={k} className={v >= 1 ? "ok" : v > 0 ? "cur" : ""}><b>{v >= 1 ? <Icon n="check" /> : null}{t("shots." + k)}</b><i><u style={{ transform: `scaleX(${v})` }} /></i></span>)}
            <span className={done ? "ok" : ""}><b>{done ? <Icon n="check" /> : null}{t("shots.s.live")}</b><i><u style={{ transform: `scaleX(${done ? 1 : 0})` }} /></i></span>
          </div>
          <div className="sh-lns">
            {a.lines.map((l, i) => (
              <div key={i} role="button" tabIndex={0} className={`sh-ln ${pl.i === i ? "on" : ""} ${made(i) && re !== i ? "" : "wait"}`} style={sty({ "--i": i })} onClick={() => pl.jump(i)} onKeyDown={(e) => { if (e.key === "Enter") pl.jump(i); }}>
                <span className="sh-lf"><HoldFrame scene={d.scene} hid={d.host} pid={pid} act={a.acts[i]} size={a.size} pose={a.pose} /></span>
                <span className="grow" data-no-i18n="1">{l}</span>
                <button className="sh-act" onClick={(e) => { e.stopPropagation(); openMenu(e.currentTarget, ACTS.map((v) => ({ label: <span className="s5-mi"><Icon n={ACT_IC[v]} /><span>{t("shots.a." + v)}</span></span>, on: () => setAct(i, v), on2: a.acts[i] === v }))); }}><Icon n={ACT_IC[a.acts[i]!]} />{t("shots.a." + a.acts[i])}<Icon n="chevd" /></button>
              </div>
            ))}
          </div>
          <p className="sh-nt"><Icon n="refresh" />{t("shots.follow")}</p>
        </div>
        <div className="sh-f">
          <span className="row"><button className="btn sm ghost" onClick={onRedo}>{t("shots.repick")}</button><button className="btn sm ghost" onClick={(e) => openMenu(e.currentTarget, [{ label: t("shots.other"), on: onOther }, { label: t("shots.toGen"), on: () => { dropHold(d, pid); closeOverlay(); say("backGen"); } }], { start: true })}>{t("shots.change")}<Icon n="chevd" /></button></span>
          <button className={`btn ${done ? "primary" : ""}`} onClick={() => { closeOverlay(); if (!done) say("bg", { host }); }}>{t(done ? "shots.ok" : "shots.later")}</button>
        </div>
      </div>
    </>
  );
}
function MiniTab({ d, x, on, i, onClick }: { d: Draft; x: string; on: boolean; i: number; onClick: () => void }) {
  const c = aiClip(d, x)!, wait = c.st !== "ready"; useTick(wait, 300);
  return <span className={`sh-si in ${on ? "cur" : ""} ${wait ? "mk" : "ok"}`} style={sty({ "--i": i, "--p": genPct(c) / 100 })}><button title={prodOf(x)?.name} aria-pressed={on} onClick={onClick}><img src={prodOf(x)?.img} alt={prodOf(x)?.name || ""} /></button></span>;
}

/* ---------- 3. 从往期直播里剪 ---------- */
type Seg = { pid: string; at: number; a: number; b: number; on: boolean };
const WIN = 60; // 选中的那段展开看 60 秒，拖两头
const hms = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), Math.floor(s % 60)].map((x) => String(x).padStart(2, "0")).join(":");
/** 每场回放里找到的商品：这件在最像的那场里，其余按这场的商品排进去 */
const mainRp = (pid: string) => (wearable(pid) ? "rp3" : ["rp2", "rp1", "rp4"][Number(pid.slice(1)) % 3 || 0]!);
function segsIn(r: Replay, d: Draft, pid: string): Seg[] {
  const k = REPLAYS.indexOf(r), rest = d.products.filter((x) => x !== pid && Number(x.slice(1)) > 0), hit = mainRp(pid) === r.id;
  const l = [...(hit ? [pid] : []), ...rest.filter((_, i) => i % 3 === k % 3).slice(0, 3)];
  return l.map((x, i) => ({ pid: x, at: Math.round(r.mins * 60 * (0.12 + i * 0.23 + ((k * 7 + i * 5) % 9) / 100)), a: 12 + ((i * 5) % 7), b: 34 + ((i * 9) % 13), on: true }));
}
function Reel({ n, k }: { n: number; k: number }) {
  return <span className={`sh-reel k${k}`} aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={sty({ "--s": i % 3 })} />)}</span>;
}
function Cut({ d, pid, go }: Ctx) {
  const { t, label } = useTx();
  const pf = replayPf();
  const [rid, setRid] = useState(mainRp(pid));
  const r = REPLAYS.find((x) => x.id === rid)!;
  const [scan, setScan] = useState(true);
  const [segs, setSegs] = useState<Seg[]>(() => segsIn(r, d, pid));
  const [sel, setSel] = useState(0);
  const [yes, setYes] = useState(false), [shake, setShake] = useState(0);
  const [done, setDone] = useState<ReturnType<typeof addFootage> | null>(null);
  useEffect(() => { if (!pf) return; const x = setTimeout(() => setScan(false), 1700); return () => clearTimeout(x); }, [rid, pf]);
  const box = useRef<HTMLDivElement>(null);
  const cs = segs[sel], on = segs.filter((x) => x.on), tot = r.mins * 60;
  const pickRp = (x: Replay) => { if (x.id === rid) return; setRid(x.id); setSegs(segsIn(x, d, pid)); setSel(0); setScan(true); };
  const drag = (e: React.PointerEvent, side: "a" | "b") => {
    e.preventDefault(); e.stopPropagation();
    const w = box.current!.getBoundingClientRect();
    const mv = (ev: PointerEvent) => { const v = Math.max(0, Math.min(WIN, ((ev.clientX - w.left) / w.width) * WIN)); setSegs((l) => l.map((x, i) => (i === sel ? (side === "a" ? { ...x, a: Math.min(v, x.b - 5) } : { ...x, b: Math.max(v, x.a + 5) }) : x))); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);
  };
  const use = () => { if (!yes) { setShake((n) => n + 1); return; } setDone(addFootage(d, on.map((x) => ({ pid: x.pid, secs: Math.round(x.b - x.a) })), r.title + ".mp4")); };
  const own = done?.own, sameHost = !!own && own.id === d.host;
  const finish = () => {
    if (own && !sameHost) runAct("setHost:" + own.id);
    const first = on[0]!.pid;
    if (own) setTimeout(() => { if (cur()?.host === own.id) openFit(first); }, 60); else closeOverlay();
  };
  return (
    <>
      <StageBox d={d} pid={cs?.pid || pid} lay="foot" act={scan ? "wide" : (["lift", "close", "turn"] as const)[sel % 3]!} busy={scan && !!pf}>
        <span className="sh-tc num"><i />{pf ? hms(cs && !scan ? cs.at + cs.a : 0) : "00:00:00"}</span>
      </StageBox>
      <div className="sh-r" key="cut">
        {!pf ? (
          <div className="sh-empty"><span><Icon n="store" /></span><b>{t("shots.cut.conn")}</b><button className="btn primary" onClick={() => openConnect(d.platform || "Shopee", (p, o) => { d.platform = p; d.shop = o.shop; d.region = o.region; save(d); openShot(pid, "cut"); })}>{t("shots.cut.connB")}</button><button className="link small" onClick={() => go("film")}>{t("shots.cut.local")}</button></div>
        ) : done ? (
          <div className="sh-empty ok"><span className="sh-dn"><Icon n="check" />{on.slice(0, 3).map((x, i) => <img key={x.pid} src={prodOf(x.pid)?.img} alt="" style={sty({ "--i": i })} />)}</span>
            <b>{own ? t("shots.cut.in", { n: on.length, name: label(own.name) }) : t("shots.cut.train")}</b>
            <p className="small muted">{sameHost ? t("shots.cut.sameD") : own ? t("shots.cut.swapD", { name: label(own.name), was: label(hostOf(d.host)?.name || "") }) : t("shots.cut.trainD", { was: label(hostOf(d.host)?.name || "") })}</p>
            <div className="row"><button className="btn primary" onClick={finish}>{sameHost ? t("shots.cut.fit") : own ? t("shots.cut.swap", { name: label(own.name) }) : t("shots.ok")}</button>{own && !sameHost ? <button className="btn" onClick={() => closeOverlay()}>{t("shots.cut.notNow")}</button> : null}</div></div>
        ) : (
          <>
            <div className="grow sh-rs">
              <div className="sh-rps">{REPLAYS.slice(0, 4).map((x, i) => <button key={x.id} className={`sh-rp ${x.id === rid ? "on" : ""}`} style={sty({ "--i": i })} onClick={() => pickRp(x)}><b className="ellipsis" data-no-i18n="1">{x.title}</b><i className="num">{`${replayDate(x)} · ${money0(x.sales)}`}</i></button>)}</div>
              <div className={`sh-over ${scan ? "scan" : ""}`}>
                <Reel n={18} k={r.k} />
                <i className="sh-sl" aria-hidden="true" />
                {scan ? null : segs.map((x, i) => <button key={x.pid} className={`sh-pin ${i === sel ? "on" : ""} ${x.on ? "" : "off"}`} style={sty({ left: `${(x.at / tot) * 100}%`, "--i": i })} aria-label={prodOf(x.pid)?.name} onClick={() => setSel(i)}><img src={prodOf(x.pid)?.img} alt="" /></button>)}
              </div>
              <p className="sh-found">{scan ? <><span className="sh-sp" />{t("shots.cut.scan", { pf: pfName(pf), m: r.mins })}</> : t(segs.length ? "shots.cut.found" : "shots.cut.none", { n: segs.length })}</p>
              <div className="sh-segs">
                {scan ? null : segs.map((x, i) => (
                  <div key={x.pid} className={`sh-seg ${i === sel ? "on" : ""}`} style={sty({ "--i": i })} onClick={() => setSel(i)}>
                    <div className="sh-sg"><span className={`s5-cb ${x.on ? "on" : ""}`} role="checkbox" aria-checked={x.on} tabIndex={0} onClick={(e) => { e.stopPropagation(); setSegs(segs.map((y, j) => (j === i ? { ...y, on: !y.on } : y))); }}><Icon n="check" /></span>
                      <PImg p={prodOf(x.pid)!} cls="sh-hp s" /><b className="grow ellipsis" data-no-i18n="1">{prodOf(x.pid)?.name}</b><span className="small muted num">{`${hms(x.at + x.a)} · ${t("shots.secs", { n: Math.round(x.b - x.a) })}`}</span></div>
                    {i === sel ? (
                      <div className="sh-trim" ref={box}><Reel n={12} k={r.k} />
                        <span className="sh-tw" style={{ left: `${(x.a / WIN) * 100}%`, width: `${((x.b - x.a) / WIN) * 100}%` }}><i className="l" onPointerDown={(e) => drag(e, "a")} /><i className="r" onPointerDown={(e) => drag(e, "b")} /><u /></span></div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
            <div className="sh-f">
              <label key={shake} className={`sh-yes small ${shake && !yes ? "shake" : ""}`}><input type="checkbox" checked={yes} onChange={(e) => setYes(e.target.checked)} />{t("shots.consent")}</label>
              <button className="btn primary" disabled={scan || !on.length} onClick={use}>{t("shots.cut.use", { n: on.length })}</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

/* ---------- 4. 上传，或者请人拍 ---------- */
function Film({ d, pid }: Ctx) {
  const { t } = useTx();
  const wear = wearable(pid), sent = xs().film?.[pid];
  const shots: Array<[string, HoldAct, number]> = wear ? [["wear1", "lift", 5], ["wear2", "close", 8], ["wear3", "turn", 8]] : [["hold1", "lift", 5], ["hold2", "close", 8], ["hold3", "turn", 8]];
  const [i, setI] = useState(0), [auto, setAuto] = useState(true);
  useEffect(() => { if (!auto) return; const x = setInterval(() => setI((v) => (v + 1) % 3), 2200); return () => clearInterval(x); }, [auto]);
  const copy = () => {
    void navigator.clipboard?.writeText(`https://live.johnsmith.ai/film/${pid}`).catch(() => {});
    xs().film = { ...xs().film, [pid]: now() }; save(); say("film.copied");
  };
  return (
    <>
      <StageBox d={d} pid={pid} lay="foot" act={shots[i]![1]} cap={t("shots.film." + shots[i]![0])} capKey={i}><span className="sh-vf" aria-hidden="true"><i /><i /><i /><i /></span></StageBox>
      <div className="sh-r" key="film">
        <div className="grow sh-rs">
          <h3>{t("shots.film.q")}</h3>
          <div className="sh-brief" onMouseLeave={() => setAuto(true)}>
            {shots.map(([k, act, s], j) => (
              <button key={k} className={`sh-bs ${j === i ? "on" : ""}`} style={sty({ "--i": j })} onMouseEnter={() => { setAuto(false); setI(j); }} onFocus={() => setI(j)}>
                <span className="sh-bf"><HoldFrame scene="cozy" art={footArt(d)} pid={pid} act={act} cls="raw" /><em className="num">{t("shots.secs", { n: s })}</em></span><b>{t("shots.film." + k)}</b>
              </button>
            ))}
          </div>
          <p className="sh-nt"><Icon n="user" />{t("shots.film.same")}</p>
        </div>
        <div className="sh-two">
          <button className="sh-tb" onClick={() => runAct("trainAvatar")}><Icon n="upload" /><b>{t("shots.film.up")}</b><span>{t("shots.film.upD")}</span></button>
          <button className={`sh-tb ${sent ? "sent" : ""}`} onClick={copy}><Icon n={sent ? "check" : "link"} /><b>{t(sent ? "shots.film.sent" : "shots.film.ask")}</b><span>{t(sent ? "shots.film.sentD" : "shots.film.askD")}</span></button>
        </div>
      </div>
    </>
  );
}
