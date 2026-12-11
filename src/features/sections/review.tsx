"use client";

/* 汇总 / 开播页（原型 builder4 rv2Page → builder5 卡片顺序 → v15-s6 检查卡「待重检」→ v15-polish 按各节实际状态出）
   只渲染内容区（标题 + 卡片）；底部按钮、未完成时回到第一个没完成的节由编辑页外壳负责 */
import { Fragment, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { INTERACTION_MODES } from "../../lib/data";
import { useTx } from "../../lib/i18n";
import { fmtTime, prodOf, SECS, secState, voiceOf } from "../../lib/model";
import { byId, hostOf, sceneOf, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Phone } from "../control/bits";
import { PLAT_LABEL, pvLines, pvQueue } from "./core";
import { cancelSchedule, ckSig, openChecks } from "./golive";
import { go } from "../../lib/router";
import { qaOf } from "./interact";
import { PImg } from "./ui";

const goLabelKey = (d: Draft) => (d.platform !== "TikTok" && d.timing === "schedule" ? "launch.rv.reviewSchedule" : "launch.rv.reviewGo");

function Card({ d, sec, title, children }: { d: Draft; sec: string; title: string; children: React.ReactNode }) {
  const { t } = useTx();
  return <div className="card pad rv2c"><div className="between"><b className="h-card">{title}</b><a className="link small" href={`#/builder/${d.id}/${sec}`}>{t("launch.rv.edit")}</a></div>{children}</div>;
}
const Dl = ({ rows }: { rows: Array<[React.ReactNode, React.ReactNode]> }) => <dl className="rvdl">{rows.map(([k, v], i) => <Fragment key={i}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>;

/* 手机预览：点播放按句轮播话术（1.0 preview） */
const PV = { on: false, i: 0, timer: 0 as unknown as ReturnType<typeof setTimeout> };
function RoomCard({ d }: { d: Draft }) {
  const { t, label } = useTx();
  const [st, setSt] = useState<{ on: boolean; cap?: string; pct: number }>({ on: false, pct: 0 });
  useEffect(() => () => { clearTimeout(PV.timer); PV.on = false; }, []);
  const sc = sceneOf(d.scene);
  const play = () => {
    clearTimeout(PV.timer);
    if (st.on) { setSt({ on: false, pct: 0 }); return; }
    const pid = pvQueue(d)[0] || d.products[0]; const L = pid ? pvLines(d, pid) : [];
    let i = 0;
    const step = () => { if (i >= L.length) { setSt({ on: false, pct: 100 }); return; } setSt({ on: true, cap: L[i], pct: ((i + 1) / L.length) * 100 }); i++; PV.timer = setTimeout(step, 1800); };
    step();
  };
  return (
    <div className="card pad rv2room">
      <div className="between"><b className="h-card">{label("Room & visuals")}</b><a className="link small" href={`#/builder/${d.id}/visuals`}>{t("launch.rv.edit")}</a></div>
      <div className="rv2ph"><Phone d={d} id="phone" caption={st.cap} /></div>
      <div className="phone-ctrl"><button className="play" aria-label={t("launch.rv.playPreview")} onClick={play}><Icon n={st.on ? "pause" : "play"} /></button><div className="progress"><i id="pbar" style={st.pct ? { width: st.pct + "%" } : undefined} /></div></div>
      <Dl rows={[[t("launch.rv.room"), sc ? label(sc.name) : t("launch.rv.roomDef")], [t("launch.rv.format"), t("launch.rv.mobile")]]} />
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
  const ps = secState(d, "products");
  const ck = d.ck as { sig: number; at: number; w: number } | undefined;
  const ok = !!ck && ck.sig === ckSig(d);
  const mins = ok ? Math.floor((Date.now() - ck!.at) / 60000) : 0;
  let chk: React.ReactNode;
  if (bad.length) {
    chk = (
      <div className="card pad rv2chk pz-warn"><span className="rvok"><Icon n="alert" /></span>
        <div className="grow"><b>{bad.length === 1 ? t("launch.rv.need1") : t("launch.rv.needN", { n: bad.length })}</b><span className="small muted">{t("launch.rv.checkAgain")}</span></div>
        <div className="pz-rvls">{bad.map((s) => <a key={s.id} className="pz-rvl" href={`#/builder/${d.id}/${s.id}`}><b>{label(s.name)}</b><span>{tx(secState(d, s.id).val || "")}</span></a>)}</div></div>
    );
  } else if (ok) {
    chk = (
      <div className="card pad rv2chk"><span className="rvok"><Icon n="check" /></span><b>{ck!.w ? t("launch.rv.passedW", { n: ck!.w }) : t("launch.ck.allPassed")}</b>
        <span className="grow small muted">{t("launch.rv.checkList")}</span><span className="small muted">{mins < 1 ? t("launch.rv.justNow") : t("launch.rv.minsAgo", { n: mins })}</span></div>
    );
  } else {
    chk = (
      <div className="card pad rv2chk s6-re"><span className="rvok"><Icon n="refresh" /></span><b>{t(ck ? "launch.rv.notSince" : "launch.rv.notYet")}</b>
        <span className="grow small muted">{t("launch.rv.weCheck")}</span><button className="btn sm" onClick={() => openChecks()}>{t("launch.rv.runChecks")}</button></div>
    );
  }
  const last = SECS[SECS.length - 1]!;
  /* 原型 builder5：这张卡按清单顺序放最后 */
  const planCard = (
          <Card d={d} sec="platform" title={t("launch.rv.plan")}>
            <Dl rows={[[t("launch.rv.platform"), <Plat key="p" name={d.platform} label={PLAT_LABEL(d.platform)} empty="" />], [t("launch.rv.shop"), d.shop || ""], [t("launch.rv.starts"), when], [t("launch.rv.ends"), t("launch.pf.end120")], [t("launch.rv.title"), (d.roomTitle as string) || d.name]]} />
          </Card>
  );
  return (
    <>
      <div className="in4">
      <div className="h4"><div><h1>{sched ? t("launch.rv.scheduled") : t(goLabelKey(d))}</h1><p>{t(sched ? "launch.rv.schedSub" : "launch.rv.sub")}</p></div></div>
      {sched ? <div className="notice"><Icon n="calendar" /><div className="grow"><b>{t("launch.rv.schedFor", { time: fmtTime(d.time) })}</b>{t("launch.pf.startsOwn")}</div></div> : null}
      {chk}
      <div className="rv2g">
        <div><RoomCard d={d} /></div>
        <div className="b3stack">
          <Card d={d} sec="products" title={label("Products & scripts")}>
            <div className="rv2th">{d.products.slice(0, 8).map((id) => <span key={id} className="rv2t"><PImg p={prodOf(id)} /></span>)}{d.products.length > 8 ? <span className="rv2t more">+{d.products.length - 8}</span> : null}</div>
            <Dl rows={[[t("launch.rv.products"), t("launch.rv.inOrder", { n: d.products.length })], [t("launch.rv.scripts"), ps.st !== "ok" ? t("launch.rv.scriptsOnVal", { n: en.length, val: tx(ps.val) }) : t("launch.rv.scriptsOn", { n: en.length })]]} />
          </Card>
          <Card d={d} sec="avatar" title={label("Avatar & voice")}>
            <div className="rv2av">{h && h.img ? <img src={h.img} alt="" /> : null}<Dl rows={[[t("launch.rv.avatar"), h ? h.name : "—"], [t("launch.rv.voice"), v ? label(v.name) : "—"], [t("launch.rv.style"), h ? label(h.style) : "—"]]} /></div>
          </Card>
          <Card d={d} sec="interact" title={label("Interactions & Q&A")}>
            <Dl rows={[[t("launch.rv.replies"), label(im.name)], [t("launch.rv.prepared"), t("launch.rv.forLive", { n: qaOf(d).length })], [t("launch.rv.prompts"), t("launch.rv.promptsVal")]]} />
          </Card>
          {planCard}
        </div>
      </div>
      </div>
      <footer className="f4 b3f"><button className="btn navb" onClick={() => go(`#/builder/${d.id}/${last.id}`)}><Icon n="back" />{t("launch.rv.back")}</button><div className="grow" />
        {sched ? <><button className="btn navb" onClick={() => cancelSchedule(d)}>{t("launch.rv.cancelSched")}</button><button className="btn primary navb" onClick={() => go(`#/builder/${d.id}/platform`)}>{t("launch.rv.changeTime")}</button></> : null}</footer>
    </>
  );
}
/** 原型里 review 与 launch 是同一页 */
export const LaunchSection = ReviewSection;
