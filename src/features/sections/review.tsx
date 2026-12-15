"use client";

/* 汇总 / 开播页（原型 builder4 rv2Page → builder5 卡片顺序 → v15-s6 检查卡「待重检」→ v15-polish 按各节实际状态出）
   只渲染内容区（标题 + 卡片）；底部按钮、未完成时回到第一个没完成的节由编辑页外壳负责 */
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { stratOf } from "./product-overlays";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { INTERACTION_MODES, samplesOf } from "../../lib/data";
import { labelKey, useTx } from "../../lib/i18n";
import { customVis, fmtTime, prodOf, SECS, secState, voiceOf } from "../../lib/model";
import { runAct } from "../../lib/actions";
import { byId, hostOf, hostPic, onBeforeRender, sceneOf, useApp } from "../../lib/store";
import { onStopAudio, stopAudio } from "../library/audio";
import type { Draft } from "../../lib/types";
import { Phone } from "../control/bits";
import { PLAT_LABEL } from "./core";
import { cancelSchedule, ckSig, openChecks, openGoLive } from "./golive";
import { endsLabel, shopTimeIfDiff } from "./platform";
import { go } from "../../lib/router";
import { promptsText, qaOf } from "./interact";
import { PImg } from "./ui";
import { LastTips } from "../builder/tips";
import { swapToPublic } from "../builder/avatar";
import { BREAKS } from "../builder/art";
import { missed, planned } from "../lists/shared";

const goLabelKey = (d: Draft) => (d.platform !== "TikTok" && d.timing === "schedule" ? "launch.rv.reviewSchedule" : "launch.rv.reviewGo");

function Card({ d, sec, title, children }: { d: Draft; sec: string; title: string; children: React.ReactNode }) {
  const { t } = useTx();
  return <div className="card pad rv2c"><div className="between"><b className="h-card">{title}</b><a className="link small" href={`#/builder/${d.id}/${sec}`}>{t("launch.rv.edit")}</a></div>{children}</div>;
}
const Dl = ({ rows }: { rows: Array<[React.ReactNode, React.ReactNode]> }) => <dl className="rvdl">{rows.map(([k, v], i) => <Fragment key={i}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>;

/* 手机预览：点播放按句轮播（原型 pages.js runPreview）。
   前三个有话术的商品各取开场和卖点，第 3 句插一条示例弹幕回复；有配音就念完再走（兜底 时长+2.5 s），
   没有配音按 max(2.2 s, 词数×330 ms)。进度条先画再走。任何整页重绘都会停掉并复位。 */
type RpLine = { pid?: string; text: string; comment?: { u: string; q: string } };
const RP = { on: false, pid: undefined as string | undefined, cap: undefined as string | undefined, comment: null as { u: string; q: string } | null, pct: null as number | null, timer: undefined as ReturnType<typeof setTimeout> | undefined };
let rpVer = 0;
const rpSubs = new Set<() => void>();
const rpBump = () => { rpVer++; rpSubs.forEach((f) => f()); };
const useRp = () => useSyncExternalStore((f) => { rpSubs.add(f); return () => { rpSubs.delete(f); }; }, () => rpVer, () => rpVer);
onStopAudio("review", () => { if (RP.on) { RP.on = false; rpBump(); } });
onBeforeRender("review", () => { clearTimeout(RP.timer); Object.assign(RP, { on: false, pid: undefined, cap: undefined, comment: null, pct: null }); });
function runPreview(d: Draft, empty: string) {
  const wasOn = RP.on;
  stopAudio(); if (wasOn) return;
  RP.on = true; rpBump();
  const queue = d.products.filter((id) => d.scripts[id] && d.scripts[id]!.enabled);
  const lines: RpLine[] = [];
  queue.slice(0, 3).forEach((id) => { const s = d.scripts[id]!; lines.push({ pid: id, text: s.open }); lines.push({ pid: id, text: s.points }); });
  if (d.interaction && d.interaction !== "off" && lines.length) { const c = samplesOf(d.products)[0]!; lines.splice(2, 0, { pid: lines[1]!.pid, text: c.a, comment: c }); }
  if (!lines.length) lines.push({ text: empty });
  let i = 0; const total = lines.length;
  const v = voiceOf(d.voice) as { synth?: string } | undefined;
  const step = () => {
    if (!RP.on) return;
    if (i >= total) { stopAudio(); RP.pct = 100; rpBump(); return; }
    const L = lines[i]!;
    if (L.pid) { RP.pid = L.pid; RP.comment = null; }
    if (L.comment) RP.comment = { u: L.comment.u, q: L.comment.q };
    RP.cap = L.text; RP.pct = Math.round((i / total) * 100); i++; rpBump();
    const dur = Math.max(2200, L.text.split(" ").length * 330);
    if (typeof window !== "undefined" && window.speechSynthesis && v) {
      const u = new SpeechSynthesisUtterance(L.text);
      const vs = speechSynthesis.getVoices(), match = vs.find((x) => x.name.startsWith(v.synth || "\u0000")) || vs.find((x) => x.lang.startsWith("en"));
      if (match) u.voice = match; u.rate = 1.02;
      let done = false; const next = () => { if (done) return; done = true; clearTimeout(fallback); step(); };
      u.onend = next; const fallback = setTimeout(next, dur + 2500);
      speechSynthesis.speak(u);
    } else RP.timer = setTimeout(step, dur);
  };
  step();
}
/** 会议议题 3.2：哪几件商品有专属画面，点了直接进画室那件商品 */
function VisLine({ d }: { d: Draft }) {
  const { t } = useTx();
  const cv = customVis(d);
  if (!cv.length) return <button className="link rv-vis none" onClick={() => runAct("s4Open:product")}>{t("launch.rv.perProdNone")}</button>;
  return (
    <button className="link rv-vis" onClick={() => runAct("s4Open:product:" + cv[0])}>
      <span className="rv-vt">{cv.slice(0, 3).map((p) => <PImg key={p} p={prodOf(p)} />)}</span>{t("launch.rv.perProdN", { n: cv.length })}
    </button>
  );
}
function RoomCard({ d }: { d: Draft }) {
  const { t, label } = useTx();
  useRp();
  const sc = sceneOf(d.scene);
  return (
    <div className="card pad rv2room">
      <div className="between"><b className="h-card">{label("Room & visuals")}</b><a className="link small" href={`#/builder/${d.id}/visuals`}>{t("launch.rv.edit")}</a></div>
      <div className="rv2ph"><Phone d={d} id="phone" pid={RP.pid} caption={RP.cap} comment={RP.comment} /></div>
      <div className="phone-ctrl"><button className={RP.on ? "play on" : "play"} aria-label={t("launch.rv.playPreview")} onClick={() => runPreview(d, t("launch.rv.noLines"))}><Icon n={RP.on ? "pause" : "play"} /></button><div className="progress"><i id="pbar" style={RP.pct != null ? { width: RP.pct + "%" } : undefined} /></div></div>
      <Dl rows={[[t("launch.rv.room"), sc ? label(sc.name) : t("launch.rv.roomDef")], [t("launch.rv.perProd"), <VisLine key="v" d={d} />], [t("launch.rv.format"), t("launch.rv.mobile")]]} />
    </div>
  );
}

export function ReviewSection({ d }: { d: Draft; view?: string }) {
  useApp();
  const { t, tx, label } = useTx();
  const [, tick] = useState(0);
  useEffect(() => { const x = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(x); }, []);
  const h = hostOf(d.host), v = voiceOf(d.voice);
  const im = byId(INTERACTION_MODES, d.interaction) || { name: "Off" };
  const en = d.products.filter((p) => d.scripts[p] && d.scripts[p]!.enabled);
  const sched = d.live === "scheduled";
  const when = d.platform === "TikTok" || d.timing !== "schedule" ? t("launch.rv.whenPress") : fmtTime(d.time);
  const bad = SECS.filter((s) => { const x = secState(d, s.id).st; return x === "warn" || x === "todo"; });
  const ps = secState(d, "scripts");
  const ck = d.ck as { sig: number; at: number; w: number } | undefined;
  const ok = !!ck && ck.sig === ckSig(d);
  const mins = ok ? Math.floor((Date.now() - ck!.at) / 60000) : 0;
  let chk: React.ReactNode;
  const wait = !bad.length && secState(d, "avatar").st === "wait";
  if (wait) {
    // 复刻主播还在训练：别的都配好了，只差等它练好
    chk = (
      <div className="card pad rv2chk tr-wait"><span className="rvok"><Icon n="clock" /></span>
        <div className="grow" data-train=""><b>{t("launch.rv.trainWait", { n: (h as { progress?: number } | undefined)?.progress ?? 0 })}</b><span className="small muted">{t("launch.rv.trainWaitSub")}</span></div>
        <button className="btn sm" onClick={() => swapToPublic(d)}>{t("builder.av.usePublic")}</button></div>
    );
  } else if (bad.length) {
    chk = (
      <div className="card pad rv2chk pz-warn"><span className="rvok"><Icon n="alert" /></span>
        <div className="grow"><b>{bad.length === 1 ? t("launch.rv.need1") : t("launch.rv.needN", { n: bad.length })}</b></div>
        <div className="pz-rvls">{bad.map((s) => <a key={s.id} className="pz-rvl" href={`#/builder/${d.id}/${s.id}`}><span className="pz-rvlt"><b>{label(s.name)}</b><span>{tx(secState(d, s.id).val || "")}</span></span><span className="pz-rvlg">{t("launch.rv.goFix")}<Icon n="chev" /></span></a>)}</div></div>
    );
  } else if (ok) {
    chk = (
      <div className="card pad rv2chk"><span className="rvok"><Icon n="check" /></span><b>{ck!.w ? t(ck!.w === 1 ? "launch.rv.passedW1" : "launch.rv.passedW", { n: ck!.w }) : t("launch.ck.allPassed")}</b>
        <span className="grow small muted">{t("launch.rv.checkList")}</span><span className="small muted">{mins < 1 ? t("launch.rv.justNow") : t("launch.rv.minsAgo", { n: mins })}</span></div>
    );
  } else {
    chk = (
      <div className="card pad rv2chk s6-re"><span className="rvok"><Icon n="refresh" /></span><b>{t(ck ? "launch.rv.notSince" : "launch.rv.notYet")}</b>
        <span className="grow small muted">{t("launch.rv.weCheck")}</span><button className="btn sm" onClick={() => openChecks()}>{t(ck ? "launch.rv.runChecks" : "launch.rv.runFirst")}</button></div>
    );
  }
  const last = SECS[SECS.length - 1]!;
  // 走查：这一页就是「检查并开播」，底栏要有开播这个动作；没经过定时设置的新商家也能在这里看到可以定时间
  const canGo = !sched && d.live !== "live" && d.live !== "preparing" && !(d.live === "error" && !!d.prep);
  const timed = d.platform === "TikTok" ? !!d.planTime : d.timing === "schedule";
  const gl = d.platform === "Shopee" && d.timing === "schedule" ? "scheduleLive" : "goLiveNow";
  /* 原型 builder5：这张卡按清单顺序放最后 */
  const planCard = (
          <Card d={d} sec="platform" title={t("launch.rv.plan")}>
            <Dl rows={[[t("launch.rv.platform"), <Plat key="p" name={d.platform} label={PLAT_LABEL(d.platform)} empty="" />], [t("launch.rv.shop"), d.shop || ""], [t("launch.rv.starts"), when], [t("launch.rv.ends"), endsLabel(d, t)], [t("launch.rv.title"), (d.roomTitle as string) || d.name]]} />
          </Card>
  );
  return (
    <>
      <div className="in4">
      <LastTips d={d} />
      <div className="h4"><div><h1>{sched ? t("launch.rv.scheduled") : t(goLabelKey(d))}</h1><p>{t(sched && !bad.length ? "launch.rv.schedSub" : "launch.rv.sub")}</p></div></div>
      {sched ? <div className="notice"><Icon n="calendar" /><div className="grow"><b>{t("launch.rv.schedFor", { time: fmtTime(d.time) })}</b>{t("launch.pf.startsOwn")}{d.time && shopTimeIfDiff(d.time, d) ? ` · ${t("launch.rv.shopTime", { time: shopTimeIfDiff(d.time, d) })}` : ""}</div></div> : null}
      {/* 会议议题 4：TikTok 的计划时间也写在这里，说清到点要你自己开 */}
      {!sched && planned(d) ? <div className={`notice ${missed(d) ? "warn" : ""}`}><Icon n={missed(d) ? "clock" : "bell"} /><div className="grow"><b>{t(missed(d) ? "lists.missedAt" : "lists.plannedAt", { time: fmtTime(d.planTime) })}</b>{t(missed(d) ? "lists.missedSub" : "lists.pl.manualSub")}</div></div> : null}
      {chk}
      <div className="rv2g">
        <div><RoomCard d={d} /></div>
        <div className="b3stack">
          <Card d={d} sec="products" title={label("Products & scripts")}>
            <div className="rv2th">{d.products.slice(0, 8).map((id) => <span key={id} className="rv2t"><PImg p={prodOf(id)} /></span>)}{d.products.length > 8 ? <span className="rv2t more">{`+${d.products.length - 8}`}</span> : null}</div>
            <Dl rows={[[t("launch.rv.products"), t("launch.rv.inOrder", { n: d.products.length })], [t("launch.rv.strategy"), stratLine(d, t)], [t("launch.rv.scripts"), <a key="s" className="link" href={`#/builder/${d.id}/scripts`}>{ps.st !== "ok" ? t("launch.rv.scriptsOnVal", { n: en.length, val: tx(ps.val) }) : t("launch.rv.scriptsOn", { n: en.length })}</a>]]} />
          </Card>
          <Card d={d} sec="avatar" title={label("Avatar & voice")}>
            <div className="rv2av">{h && hostPic(h.id) ? <img src={hostPic(h.id)!} alt="" /> : null}<Dl rows={[[t("launch.rv.avatar"), h ? label(h.name) : "—"], [t("launch.rv.voice"), v ? label(v.name) : "—"], [t("launch.rv.style"), h ? label(h.style) : "—"]]} /></div>
          </Card>
          <Card d={d} sec="interact" title={label("Interactions & Q&A")}>
            <Dl rows={[[t("launch.rv.replies"), label(im.name)], [t("launch.rv.prepared"), t("launch.rv.forLive", { n: qaOf(d).length })], [t("launch.rv.prompts"), promptsText(d, t)]]} />
          </Card>
          {planCard}
        </div>
      </div>
      </div>
      <footer className="f4 b3f"><button className="btn navb" onClick={() => go(`#/builder/${d.id}/${last.id}`)}><Icon n="back" />{t("launch.rv.back")}</button><div className="grow" />
        {sched ? <><button className="btn navb" onClick={() => cancelSchedule(d)}>{t("launch.rv.cancelSched")}</button><button className="btn primary navb" onClick={() => go(`#/builder/${d.id}/platform`)}>{t("launch.rv.changeTime")}</button></> : null}
        {canGo ? <><button className="btn navb" onClick={() => go(`#/builder/${d.id}/platform`)}><Icon n="clock" />{t(timed ? "launch.rv.changeTime" : "launch.rv.setTime")}</button>
          <button className="btn primary navb" onClick={() => openGoLive(d)}><Icon n={gl === "scheduleLive" ? "calendar" : "video"} />{t("builder.top." + gl)}</button></> : null}</footer>
    </>
  );
}
/** 原型里 review 与 launch 是同一页 */
export const LaunchSection = ReviewSection;

/** 讲解策略一句话：按顺序 · 2 轮 · 优惠插播（每 3 个商品） */
export function stratLine(d: Draft, t: (k: string, v?: Record<string, string | number>) => string) {
  const g = stratOf(d);
  const o = t(g.order === "weighted" ? "scripts.st.weighted" : g.order === "random" ? "scripts.st.random" : "scripts.st.inOrder");
  const l = g.loops === "end" ? t("scripts.st.loopsEnd") : t("scripts.st.loopsN", { n: g.loops });
  const ins = BREAKS.filter((b) => g.brk[b.id]?.on).map((b) => t("scripts.st.insEvery", { what: t("labels." + labelKey(b.name)), n: g.brk[b.id]!.n }));
  return [o, l, ...ins].join(" · ");
}
