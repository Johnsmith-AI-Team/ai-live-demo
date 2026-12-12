"use client";

/* ① 主播与声音（原型 v15-s3）：公共 / 我的复刻主播分组、按名称和性别找；声音按直播语言过滤；
   声音行原地「调音」；选复刻主播出现「管理短片段」，打开 75% 宽抽屉的片段库。直播中锁定（v15-s7）。 */
import { type ReactNode, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { HOSTS, VOICES } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { isClone, linksOf, prodOf, textOf, voiceOf } from "../../lib/model";
import { closeOverlay, openDrawer, openModal, toast } from "../../lib/overlay";
import { hostOf, render, repaint, S, save, useVersion } from "../../lib/store";
import { playVoice, stopAudio, usePlaying } from "../library/audio";
import { A, type BD, clipsOf, clipStats, cloneHosts, cur, type Host, isLive, LANGS, PAIR, publicHosts } from "./data";
import { Select } from "../../components/select";
import { openTimeline } from "../sections/timeline";

// 原型滑条：拖动时只改旁边的数字，松手（原生 change）才整页重绘
const onRelease = (el: HTMLInputElement | null) => {
  if (el && !el.dataset.rel) { el.dataset.rel = "1"; el.addEventListener("change", () => render()); }
};

type Voice = (typeof VOICES)[number] & { lang?: string };

/* 试听：只亮被点的那个按钮（原型 playVoice(id, btn)） */
let pk: string | null = null;
const pkSubs = new Set<() => void>();
function play(id: string, key: string) { pk = key; pkSubs.forEach((f) => f()); playVoice(id); }
function usePlayKey(id: string, key: string) {
  const p = usePlaying();
  const k = useSyncExternalStore((f) => { pkSubs.add(f); return () => pkSubs.delete(f); }, () => pk, () => null);
  return p === id && k === key;
}
function VPlay({ id, k, cls, label }: { id: string; k: string; cls: string; label: string }) {
  const on = usePlayKey(id, k);
  return <button className={`${cls}${on ? " on" : ""}`} onClick={(e) => { e.stopPropagation(); play(id, k); }} aria-label={label}><Icon n={on ? "pause" : "play"} /></button>;
}

export function SecHead({ title, desc }: { title: string; desc: string }) {
  return <div className="h4"><div><h1>{title}</h1><p>{desc}</p></div><div className="row" /></div>;
}

const LIM = 8;
const lockAv = (d: BD) => { if (isLive(d)) { toast(m("builder.live.lockAv")); return true; } return false; };

/** 片段统计要在清单之前算（原型先出这一节再出清单；清单会触发 Step 5 补商品片段） */
export const avatarStats = (d: BD) => { const h = (hostOf(d.host) || HOSTS[0]!) as Host; return isClone(h) && h.status === "Ready" ? clipStats(h.id) : null; };
export function AvatarSection({ d, st }: { d: BD; st: ReturnType<typeof avatarStats> }) {
  const { t, label } = useTx();
  const h = (hostOf(d.host) || HOSTS[0]!) as Host;
  const v = (voiceOf(d.voice) || voiceOf(PAIR[h.id]))! as Voice;
  const match = (x: Host) => (!A.q || x.name.toLowerCase().includes(A.q.toLowerCase())) && (A.g === "all" || x.gender === A.g);
  const tile = (x: Host) => (
    <button key={x.id} className={`b6-k ${d.host === x.id ? "on" : ""}`} title={label(x.name)} onClick={() => setHost(x.id)}>
      <div className={`aph ${x.img ? "" : "tr"}`}>
        {x.img ? <img src={x.img} alt="" loading="lazy" /> : <><Icon n="clock" /><span>{t("builder.av.training", { n: x.progress ?? 0 })}</span><i className="b6-pg"><i style={{ width: `${x.progress ?? 0}%` }} /></i></>}
        {d.host === x.id && <span className="cm-tick"><Icon n="check" /></span>}
        {isClone(x) && <span className="s3-cl">{t("builder.av.clone")}</span>}
      </div>
      <b>{label(x.name)}</b>
    </button>
  );
  const pub = publicHosts().filter(match), mine = cloneHosts().filter(match);
  const filt = !!A.q || A.g !== "all";
  const add = <button key="add" className="b6-k add" onClick={() => { location.hash = "#/avatars/looks"; }}><div className="aph tr"><Icon n="plus" /><span>{t("builder.av.fromVideo")}</span></div><b>{t("builder.av.newAvatar")}</b></button>;
  // 每组默认两行（4 列 8 个，宽屏 5 列 10 个），多了点「全部」展开；筛选时全部列出，没有结果的组不出
  const group = (k: string, title: string, l: Host[], lead?: ReactNode) => {
    if (filt && !l.length) return null;
    const n = l.length + (lead && !filt ? 1 : 0), more = !filt && n > LIM, open = filt || !!A.all[k];
    let items = l;
    const i = l.findIndex((x) => x.id === d.host);
    if (more && !open && i >= LIM - (lead ? 1 : 0)) items = [l[i]!, ...l.filter((_, j) => j !== i)];
    return (
      <section className="b6-sec">
        <div className="s3-grp"><b className="h-card">{title}</b><span className="b6-n num">{l.length}</span><span className="grow" />
          {more && <button className={`b6-more ${n <= LIM + 2 ? "upto10" : ""}`} aria-expanded={open} onClick={() => { A.all[k] = !open; render(); }}>{open ? t("builder.av.less") : t("builder.av.allN", { n: l.length })}<Icon n="chev" /></button>}
        </div>
        <div className={`b6-grid ${more && !open ? "clamp" : ""}`}>{!filt && lead}{items.map(tile)}</div>
      </section>
    );
  };
  const line = d.products.length && d.scripts[d.products[0]!] ? d.scripts[d.products[0]!]!.open : t("builder.av.hi");
  const rate = d.voiceRate || 1, vol = d.voiceVol || 100;
  const mism = h.gender !== v.gender;
  return (
    <>
      <SecHead title={t("builder.av.title")} desc={t("builder.av.desc")} />
      <div className={`ws b6-av${isLive(d) ? " s7-lockc" : ""}`}>
        <div className="b6-pick">
          <div className="s3-af">
            <div className="search s3-as"><Icon n="search" /><input className="input" placeholder={t("builder.av.search")} value={A.q} onChange={(e) => { A.q = e.target.value; render(); }} onKeyDown={(e) => { if (e.key === "Escape" && A.q) { e.stopPropagation(); A.q = ""; render(); } }} />
              {A.q && <button className="b6-qx" aria-label={t("builder.av.clearSearch")} onClick={() => { A.q = ""; render(); }}><Icon n="close" /></button>}</div>
            <div className="seg sm">{([["all", "all"], ["F", "female"], ["M", "male"]] as const).map(([k, n]) => <button key={k} aria-pressed={A.g === k} onClick={() => { A.g = k; render(); }}>{t("builder.av." + n)}</button>)}</div>
            <span className="grow" />
            <a className="link small" href="#/avatars/looks">{t("builder.av.manage")}</a>
          </div>
          {filt && !pub.length && !mine.length ? (
            <div className="b6-none"><Icon n="search" /><b>{t("builder.av.noMatch")}</b><button className="btn sm" onClick={() => { A.q = ""; A.g = "all"; render(); }}>{t("builder.av.clearFilter")}</button></div>
          ) : <>{group("pub", t("builder.av.public"), pub)}{group("mine", t("builder.av.mine"), mine, add)}</>}
        </div>
        <aside className="card insp b6-insp">
          <div className="b6-stage">
            {h.img ? <img src={h.img} alt="" /> : <div className="avph"><Icon n="clock" /><span>{t("builder.av.training", { n: h.progress ?? 0 })}</span></div>}
            <VPlay id={v.id} k="stage" cls="avplay" label={t("builder.av.previewAv")} />
            <div className="avcap">{`“${line}”`}</div>
          </div>
          <div className="b6-who"><b>{label(h.name)}</b><span className="muted small">{label(h.style)}</span></div>
          {mism && <div className="notice danger b6-n"><Icon n="alert" /><div className="grow"><b>{t("builder.av.mismatch")}</b></div><button className="btn sm" onClick={pair}>{t("builder.av.usePaired")}</button></div>}
          {h.status !== "Ready" && <div className="notice warn b6-n"><Icon n="clock" /><div><b>{t("builder.av.stillTraining", { n: h.progress ?? 0 })}</b>{` ${t("builder.av.needed")}`}</div></div>}
          <div className="b6-vw">
            <div className="b6-vh small muted between"><span>{t("builder.av.voice")}</span><span>{d.liveLang || "English"}</span></div>
            <div className={`b6-v ${A.vopen ? "open" : ""}`}>
              <VPlay id={v.id} k="row" cls="vplay" label={t("builder.av.playVoice")} />
              <b className="grow ellipsis" title={label(v.name)}>{label(v.name)}</b>
              {(rate !== 1 || vol !== 100) && <span className="s3-tv num">{`${rate.toFixed(1)}× · ${vol}%`}</span>}
              {mism && <span className="ptag b6-off">{t("builder.av.noMatchTag")}</span>}
              <button className={`btn sm ghost ${A.tune ? "on" : ""}`} onClick={() => { A.tune = !A.tune; A.vopen = false; render(); }}>{t("builder.av.tune")}</button>
              <button className="btn sm" onClick={() => { A.vopen = !A.vopen; A.tune = false; A.vlang = null; render(); }}>{t("builder.av.change")}</button>
            </div>
            {A.tune && (
              <div className="s3-tune">
                <label><span>{t("builder.av.speed")}</span><input type="range" min="0.5" max="2" step="0.1" value={rate} onChange={(e) => { d.voiceRate = Number(e.target.value); save(d); repaint(); }} ref={onRelease} /><b className="num">{`${rate.toFixed(1)}×`}</b></label>
                <label><span>{t("builder.av.volume")}</span><input type="range" min="50" max="120" step="5" value={vol} onChange={(e) => { d.voiceVol = Number(e.target.value); save(d); repaint(); }} ref={onRelease} /><b className="num">{`${vol}%`}</b></label>
                <div className="row">
                  <button className="btn sm" onClick={() => tunePlay(d)}><Icon n="play" />{t("builder.av.playTuned")}</button>
                  <button className="btn sm ghost" onClick={() => { delete d.voiceRate; delete d.voiceVol; save(d); render(); }}>{t("builder.av.reset")}</button>
                </div>
                {rate !== 1 && d.products.some((p) => /⟦c:/.test(textOf(d.scripts[p]))) && (
                  <div className="s3-rateN"><Icon n="info" /><span className="grow">{t("builder.av.rateTl")}</span><button className="btn xs" onClick={() => openTimeline(d.products.find((p) => /⟦c:/.test(textOf(d.scripts[p]))))}><Icon n="layers" />{t("scripts.timeline")}</button></div>
                )}
              </div>
            )}
            {A.vopen && <VoicePop d={d} h={h} />}
          </div>
          {st && (
            <div className="s3-clipbox">
              <div className="grow"><b>{t("builder.av.clips")}</b><span className="small muted">{t("builder.av.clipStats", { ready: st.ready, review: st.review, unlinked: st.unlinked })}</span></div>
              <button className="btn sm" onClick={openClips}>{t("builder.av.manageClips")}</button>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function VoicePop({ d, h }: { d: BD; h: Host }) {
  const { t, label } = useTx();
  const lang = A.vlang || d.liveLang || "English";
  let list = (VOICES as Voice[]).filter((x) => x.lang === lang);
  const none = !list.length; if (none) list = (VOICES as Voice[]).slice();
  const pr = PAIR[h.id];
  list = list.filter((x) => !A.vq || x.name.toLowerCase().includes(A.vq.toLowerCase()))
    .sort((a, b) => Number(b.id === pr) - Number(a.id === pr) || Number(a.gender !== h.gender) - Number(b.gender !== h.gender));
  return (
    <div className="card b6-pop">
      <div className="b6-ph"><b>{t("builder.av.chooseVoice")}</b><span className="small muted">{t("builder.av.nVoices", { n: list.length })}</span><button className="btn icon sm" onClick={() => { A.vopen = false; render(); }} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="b6-flt"><Select className="b6-sel" noI18n value={lang} onChange={(v) => { A.vlang = v; render(); }} options={LANGS.map((l) => ({ v: l, l }))} />
        <div className="search b6-vs"><Icon n="search" /><input className="input" placeholder={t("builder.av.searchVoice")} value={A.vq} onChange={(e) => { A.vq = e.target.value; render(); }} /></div></div>
      {none && <p className="small muted" style={{ padding: "0 14px" }}>{t("builder.av.noLang", { lang })}</p>}
      <div className="b6-list">
        {!list.length && <p className="small muted b6-vnone">{t("builder.av.noVoice")}</p>}
        {list.map((x) => (
          <div key={x.id} className={`vrow b6-vr ${d.voice === x.id ? "on" : ""}`} onClick={() => pick(x.id)}>
            <VPlay id={x.id} k={"pop-" + x.id} cls="vplay" label={t("builder.av.playName", { name: label(x.name) })} />
            <b className="grow">{label(x.name)}<span className="small muted" style={{ fontWeight: 400 }}>{` · ${t(x.gender === "F" ? "builder.av.female" : "builder.av.male")}`}</span></b>
            {x.id === pr ? <span className="ptag"><Icon n="link" />{t("builder.av.paired")}</span> : h.gender !== x.gender ? <span className="ptag b6-off">{t("builder.av.noMatchTag")}</span> : null}
            {d.voice === x.id && <span className="nm ok"><Icon n="check" /></span>}
          </div>
        ))}
      </div>
    </div>
  );
}

let tuneAudio: HTMLAudioElement | null = null;
function tunePlay(d: BD) {
  stopAudio(); tuneAudio?.pause();
  const v = voiceOf(d.voice); if (!v) return;
  tuneAudio = new Audio(v.file);
  tuneAudio.playbackRate = d.voiceRate || 1; tuneAudio.volume = Math.min(1, (d.voiceVol || 100) / 120);
  tuneAudio.play().catch(() => {});
}

/* ---------- 换主播、换声音 ---------- */
function pair() { const d = cur(); if (!d || lockAv(d)) return; d.voice = PAIR[d.host!] || d.voice; d.voiceManual = false; save(d); render(); }
function pick(id: string) { const d = cur(); if (!d || lockAv(d)) return; d.voice = id; d.voiceManual = id !== PAIR[d.host!]; save(d); A.vopen = false; render(); }
const setHostBase = (d: BD, id: string) => { d.host = id; if (PAIR[id]) d.voice = PAIR[id]!; save(d); render(); };
let pendingHost: string | null = null;
function HostModal({ kind }: { kind: "unlink" | "keep" }) {
  useVersion();
  const { t, label } = useTx();
  const d = cur(); if (!d || !pendingHost) return null;
  const from = hostOf(d.host)!, to = hostOf(pendingHost)!;
  if (kind === "unlink") {
    return (
      <>
        <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("builder.av.unlinkTitle")}</h2><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
        <div className="modal-b"><p className="small" style={{ lineHeight: 1.6 }}>{t("builder.av.unlinkBody", { n: clipStats(from.id).linked, name: label(from.name) })}</p></div>
        <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" onClick={() => hostOk("unlink")}>{t("builder.av.switch")}</button></div>
      </>
    );
  }
  const v = voiceOf(d.voice)!, pv = voiceOf(PAIR[pendingHost])!;
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("builder.av.keepTitle")}</h2><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b"><p className="small" style={{ lineHeight: 1.6 }}>{t("builder.av.keepBody", { v: label(v.name), host: label(to.name), pv: label(pv.name) })}</p></div>
      <div className="modal-f"><button className="btn" onClick={() => hostOk("keep")}>{t("builder.av.keep", { name: label(v.name) })}</button><button className="btn primary" onClick={() => hostOk("pair")}>{t("builder.av.use", { name: label(pv.name) })}</button></div>
    </>
  );
}
function setHost(id: string) {
  const d = cur(); if (!d || d.host === id || lockAv(d)) return;
  const from = hostOf(d.host), to = hostOf(id);
  const linked = from && isClone(from) && from.status === "Ready" ? clipStats(from.id).linked : 0;
  pendingHost = id;
  if (linked && !isClone(to)) return openModal(() => <HostModal kind="unlink" />, "sm");
  if (d.voiceManual && PAIR[id] && PAIR[id] !== d.voice) return openModal(() => <HostModal kind="keep" />, "sm");
  setHostBase(d, id); pendingHost = null;
}
function hostOk(mode: string) {
  const d = cur(), id = pendingHost; pendingHost = null; closeOverlay(); if (!d || !id) return;
  if (mode === "keep") { d.host = id; save(d); render(); return; }
  setHostBase(d, id); d.voiceManual = false; save(d);
  if (mode === "unlink") toast(m("builder.av.unlinked"));
}
registerAction("setHost", setHost);
registerAction("s3Pair", pair);
registerAction("s3Pick", pick);
registerAction("voice", (id) => play(id, "act"));

/* ---------- 片段库（75% 宽抽屉） ---------- */
const C = { f: "all", v: 0 };
// 片段库只重画抽屉，不刷新整页（与原型 clipsRedraw 一致）
const clipSubs = new Set<() => void>();
const redrawClips = () => { C.v++; clipSubs.forEach((f) => f()); };
const ST_CLS = { ready: "ok", review: "todo", failed: "warn", notcloned: "muted-d" } as const;
function ClipsDrawer() {
  useSyncExternalStore((f) => { clipSubs.add(f); return () => clipSubs.delete(f); }, () => C.v, () => 0);
  const { t, label } = useTx();
  const d = cur(); const h = d && hostOf(d.host); if (!d || !h) return null;
  const l = clipsOf(h.id);
  const cnt = (k: string) => (k === "all" ? l.length : k === "unlinked" ? l.filter((c) => !linksOf(c).length && !c.general).length : l.filter((c) => c.st === k).length);
  const tabs = [["all", "all"], ["notcloned", "notcloned"], ["review", "review"], ["ready", "ready"], ["failed", "failed"], ["unlinked", "unlinked"]] as const;
  const shown = l.filter((c) => C.f === "all" || (C.f === "unlinked" ? !linksOf(c).length && !c.general : c.st === C.f));
  const used = l.reduce((a, c) => a + c.mb, 0) / 1024;
  const op = (o: string, id: string) => () => clipOp(o, id);
  return (
    <div className="s3-clips">
      <div className="drawer-h">
        <div className="between"><div><h2 style={{ fontSize: 20 }}>{t("builder.clips.title", { name: label(h.name) })}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
        <div className="s3-cbar">
          <div className="s3-cap"><span className="small">{t("builder.clips.cap", { n: l.length, gb: used.toFixed(1) })}</span><div className="bar2"><i style={{ width: `${Math.min(100, (used / 5) * 100)}%` }} /></div></div>
          <span className="grow" />
          <button className="btn primary" onClick={upload}><Icon n="upload" />{t("builder.clips.upload")}</button>
        </div>
      </div>
      <div className="drawer-b">
        <div className="seg sm s3-cf">{tabs.map(([k, n]) => <button key={k} aria-pressed={C.f === k} onClick={() => { C.f = k; redrawClips(); }}>{t("builder.clips.f." + n)}<i>{cnt(k)}</i></button>)}</div>
        <div className="s3-cgrid">
          {shown.length ? shown.map((c) => {
            const lk = linksOf(c), p = c.pid ? prodOf(c.pid) : undefined, first = p ? p.name : lk[0] ? t("builder.clips.k" + lk[0].slice(0, 1)) : "";
            return (
              <div key={c.id} className="s3-clip">
                <div className="s3-cth"><span className="s3-cplay"><Icon n="play" /></span><span className="s3-cdur num">{c.dur}</span>{c.general && <span className="s3-cgen">{t("builder.clips.general")}</span>}</div>
                <b className="ellipsis" title={c.name}>{c.name}</b>
                <span className={`sdot ${ST_CLS[c.st]}`}><i />{t("builder.clips.f." + c.st)}</span>
                <span className="small muted ellipsis">{lk.length > 1 ? t("builder.clips.linkedN", { name: first, n: lk.length - 1 }) : lk.length ? t("builder.clips.linked", { name: first }) : c.general ? t("builder.clips.general") : t("builder.clips.notLinked")}</span>
                {c.why && <span className="small s3-cwhy">{c.why === "Face not clear in 0:12–0:18" ? t("builder.clips.whyFace") : c.why}</span>}
                <div className="row s3-cact">
                  {c.st === "notcloned" ? <button className="btn xs" onClick={op("clone", c.id)}>{t("builder.clips.clone")}</button>
                    : c.st === "review" ? <button className="btn xs" onClick={op("withdraw", c.id)}>{t("builder.clips.withdraw")}</button>
                    : c.st === "failed" ? <button className="btn xs" onClick={op("retry", c.id)}>{t("builder.clips.retry")}</button>
                    : <button className="btn xs" onClick={op("general", c.id)}>{t(c.general ? "builder.clips.unsetGeneral" : "builder.clips.setGeneral")}</button>}
                  <button className="btn xs icon ghost" aria-label={t("builder.clips.del")} onClick={op("del", c.id)}><Icon n="trash" /></button>
                </div>
              </div>
            );
          }) : <p className="small muted">{t("builder.clips.none")}</p>}
        </div>
        <details className="s3-opts">
          <summary><b>{t("builder.clips.opts")}</b></summary>
          <div className="stack" style={{ gap: 10, marginTop: 12 }}>
            {(["key", "sync", "multi"] as const).map((k) => (
              <label key={k} className="row s3-opt"><input type="checkbox" defaultChecked={!!((S.clipOpts as Record<string, boolean>) || {})[k]} onChange={(e) => { S.clipOpts = Object.assign({}, S.clipOpts, { [k]: e.target.checked }); save(); }} />{t("builder.clips.opt." + k)}</label>
            ))}
          </div>
        </details>
        <div className="s3-main"><div className="grow"><b>{t("builder.clips.main")}</b><span className="small muted">Alex_Live_1202_full.mp4 · 08:42</span></div><button className="btn sm ghost danger" onClick={replaceMain}>{t("builder.clips.replace")}</button></div>
      </div>
    </div>
  );
}
function openClips() { const d = cur(); if (!d || !isClone(hostOf(d.host))) { closeOverlay(); return; } C.f = "all"; openDrawer(() => <ClipsDrawer />); }
function clipOp(o: string, id: string) {
  const d = cur(); const h = d && hostOf(d.host); if (!h) return;
  const l = clipsOf(h.id), c = l.find((x) => x.id === id); if (!c) return;
  if (o === "clone") { c.st = "review"; toast(m("builder.clips.sent")); }
  if (o === "withdraw") { c.st = "notcloned"; toast(m("builder.clips.withdrawn")); }
  if (o === "retry") { c.st = "review"; delete c.why; toast(m("builder.clips.retrying")); }
  if (o === "general") { c.general = !c.general; if (c.general) { c.pid = null; c.links = []; } }
  if (o === "del") { l.splice(l.indexOf(c), 1); toast(m("builder.clips.deleted")); }
  save(); redrawClips();
}
function upload() {
  const d = cur(); const h = d && hostOf(d.host); if (!h) return;
  const l = clipsOf(h.id), n = `Clip_${String(l.length + 1).padStart(2, "0")}.mp4`;
  toast(m("builder.clips.uploading", { name: n }));
  setTimeout(() => { l.unshift({ id: "c" + Date.now(), name: n, dur: "0:14", st: "review", pid: null, mb: 64 }); save(); redrawClips(); toast(m("builder.clips.uploaded")); }, 900);
}
function ReplaceModal() {
  useVersion();
  const { t } = useTx();
  const d = cur(); const h = d && hostOf(d.host); if (!h) return null;
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("builder.clips.rTitle")}</h2><button className="btn sm icon ghost" onClick={openClips} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="modal-b"><div className="notice danger"><Icon n="alert" /><div>{t("builder.clips.rBody", { n: clipsOf(h.id).length })}</div></div></div>
      <div className="modal-f"><button className="btn" onClick={openClips}>{t("common.cancel")}</button><button className="btn v15-danger-btn" onClick={() => { closeOverlay(); toast(m("builder.clips.rToast")); }}>{t("builder.clips.rOk")}</button></div>
    </>
  );
}
const replaceMain = () => openModal(() => <ReplaceModal />, "sm");
registerAction("s3Clips", openClips);
