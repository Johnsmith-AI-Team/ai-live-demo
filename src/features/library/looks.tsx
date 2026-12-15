"use client";

/* Avatars：Looks / Voices（原型 pages.js pageLooks / pageVoices / trainAvatarModal，Step 8「Use in a live」带主播进创建） */
import { type CSSProperties, useEffect } from "react";
import { Icon } from "../../components/icon";
import { Pager, paged } from "../../components/pager";
import { Select } from "../../components/select";
import { registerAction, runAct } from "../../lib/actions";
import { HOSTS, SCRIPTS, VOICES } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { hostBg, hostsAll, myVoicePct, ownHosts, render, S, save, useApp } from "../../lib/store";
import { go } from "../../lib/router";
import { openCreate } from "../create";
import { LANGS, PAIR } from "../builder/data";
import { clipsFor, isClone } from "../../lib/model";
import { Shell } from "../shell/shell";
import { playVoice, stopAudio, usePlaying } from "./audio";
import "./voices-data";
import { DropPick, Removed } from "./common";
import { trainAvatarModal } from "./train";
import { Room } from "../create/room";
import { OwnCard } from "../home/own-host";

const UP: { vo: boolean; ok: boolean } = { vo: false, ok: false };

/* 形象预览：这位主播站在一个合适的直播间里（和编辑页「主播和声音」同一套竖屏画面），右边是搭配的声音和它擅长什么 */
type H = (typeof HOSTS)[number] & { progress?: number; status?: string };
const FIT_SCN: Record<string, string> = { "Home & living": "kitchen", Electronics: "slate", Beauty: "rose" };
const SCN_PROD: Record<string, string> = { kitchen: "p1", slate: "p5", rose: "p8", own: "p1" };
/** 自己的主播：背景跟着视频走就用视频里的背景，绿幕的先放进厨房；公共主播按擅长的品类挑场景 */
const sceneFor = (h: H) => (isClone(h) ? (hostBg(h.id) === "real" ? "own" : "kitchen") : FIT_SCN[h.fit] || "kitchen");
const voiceFor = (h: H) => VOICES.find((x) => x.id === PAIR[h.id]) || VOICES.find((x) => x.gender === h.gender) || VOICES[0]!;
function HostPreview({ id }: { id: string }) {
  const { t, label } = useTx();
  const playing = usePlaying();
  useEffect(() => () => stopAudio(), []);
  const h = ([...hostsAll(), ...ownHosts()].find((x) => x.id === id) || HOSTS[0]!) as H;
  const v = voiceFor(h), scn = sceneFor(h), own = isClone(h);
  const sc = SCRIPTS[(SCN_PROD[scn] || "p1") as keyof typeof SCRIPTS];
  const on = playing === v.id;
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{label(h.name)}</h2><p className="muted small" style={{ marginTop: 4 }}>{label(h.style)}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b hp-b">
        <div className={`hp-stage${on ? " on" : ""}`}>
          <div className="b6-phn"><Room id={scn} fmt="p" host={h.id} />{sc ? <span className="b6-sub" data-no-i18n="1">{sc.open}</span> : null}</div>
        </div>
        <div className="hp-info">
          <button className={`hp-v${on ? " on" : ""}`} onClick={() => playVoice(v.id)}>
            <span className="hp-vp"><Icon n={on ? "pause" : "play"} /></span>
            <span className="grow"><i>{t("library.looks.pvVoice")}</i><b>{label(v.name)}</b><span>{label(v.accent)}</span></span>
            <i className="b6-eq" aria-hidden="true"><i /><i /><i /></i>
          </button>
          <dl className="hp-kv">
            {own ? <><dt>{t("library.looks.clips")}</dt><dd><button className="link" onClick={() => { closeOverlay(); runAct(`openClips:${h.id}`); }}>{t("library.looks.clipsN", { n: clipsFor(h.id).length })}</button></dd></>
              : <><dt>{t("library.looks.pvFit")}</dt><dd>{label(h.fit)}</dd></>}
          </dl>
        </div>
      </div>
      <div className="modal-f"><span /><button className="btn primary" onClick={() => { closeOverlay(); runAct(`useHost:${h.id}`); }}>{t("library.looks.useInLive")}</button></div>
    </>
  );
}
registerAction("hostPreview", (id) => openModal(() => <HostPreview id={id} />, "hp-m"));

/* 上传自己的声音：选文件 + 授权确认 */
function CloneVoiceModal() {
  useApp();
  const { t } = useTx();
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t("library.vclone.title")}</h2><p className="muted small" style={{ marginTop: 4 }}>{t("library.vclone.sub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b stack" style={{ gap: 14 }}>
        <DropPick file={UP.vo ? "my_voice_sample.m4a" : null} meta="2:14 · 3.1 MB" icon="mic" drop={t("library.vclone.drop")} fmt={t("library.vclone.fmt")} onPick={() => { UP.vo = true; render(); }} onClear={() => { UP.vo = false; render(); }} />
        <label className="up-ack"><input type="checkbox" checked={UP.ok} onChange={(e) => { UP.ok = e.target.checked; render(); }} /><span>{t("library.vclone.ack")}</span></label>
      </div>
      <div className="modal-f"><span /><button className="btn primary" disabled={!UP.vo || !UP.ok} onClick={() => { closeOverlay(); UP.vo = false; UP.ok = false; S.myVoice = { at: Date.now() }; save(); go("#/avatars/voices"); render(); toast(m("library.vclone.started")); }}>{t("library.vclone.start")}</button></div>
    </>
  );
}
registerAction("cloneVoice", () => { UP.vo = false; UP.ok = false; openModal(() => <CloneVoiceModal />, "sm"); });
registerAction("trainAvatar", () => trainAvatarModal());
// Step 8：带着主播进创建（创建弹窗默认空白房间，见 create 模块）
registerAction("useHost", (id) => openCreate({ host: id }));

function Tabs({ on }: { on: "looks" | "voices" }) {
  const { t } = useTx();
  return (
    <div className="tabs">
      <button aria-selected={on === "looks" ? "true" : undefined} onClick={on === "looks" ? undefined : () => runAct("go:#/avatars/looks")}>{t("library.looks.tabLooks")}</button>
      <button aria-selected={on === "voices" ? "true" : undefined} onClick={on === "voices" ? undefined : () => runAct("go:#/avatars/voices")}>{t("library.looks.tabVoices")}</button>
    </div>
  );
}

/* 一张主播卡：图上悬停能直接试听搭配的声音、用于直播；点图看预览。自己的主播右下角是片段数，点了进片段库 */
function HostCard({ h, i }: { h: H; i: number }) {
  const { t, label } = useTx();
  const playing = usePlaying();
  const own = isClone(h), tr = h.status !== undefined && h.status !== "Ready";
  const v = voiceFor(h), on = playing === v.id;
  const n = own && !tr ? clipsFor(h.id).length : 0;
  return (
    <div className={`hl-c${tr ? " tr" : ""}${on ? " on" : ""}`} style={{ "--i": Math.min(i, 14) } as CSSProperties}>
      <div className="hl-img">
        <button className="hl-hit" disabled={tr} aria-label={`${t("library.looks.preview")} · ${label(h.name)}`} onClick={() => runAct(`hostPreview:${h.id}`)}>
          {/* 有照片就放照片；还没有（剪影占位、训练中）就放进场景里，像从你视频里截的一帧 */}
          {h.img && !h.img.endsWith(".svg") ? <img src={h.img} alt="" loading="lazy" /> : <Room id={sceneFor(h)} fmt="p" host={h.img ? h.id : null} />}
        </button>
        {tr ? (
          <span className="hl-tr" data-train=""><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" style={{ strokeDasharray: `${(h.progress ?? 0) * 0.942} 94.2` }} /></svg>
            <b>{t("library.looks.training")}</b><span>{t("library.looks.progress", { n: h.progress ?? 0 })}</span></span>
        ) : null}
        <div className="hl-ov">
          {tr ? null : <button className={`hl-play${on ? " on" : ""}`} aria-label={t("library.voices.play", { name: label(v.name) })} onClick={() => playVoice(v.id)}><Icon n={on ? "pause" : "play"} /><i className="b6-eq" aria-hidden="true"><i /><i /><i /></i></button>}
          {/* 训练中的也能先用：配置先做，开播等它练好 */}
          <button className="hl-use" disabled={tr && h.kind !== "Custom"} onClick={() => runAct(`useHost:${h.id}`)}>{t("library.looks.useInLive")}</button>
        </div>
      </div>
      <div className="hl-m">
        <span className="grow"><b>{label(h.name)}</b><span>{label(h.style)}</span></span>
        {own && !tr ? <button className="hl-clip" title={t("library.looks.clips")} onClick={() => runAct(`openClips:${h.id}`)}><Icon n="film" /><span className="num">{n}</span></button> : null}
      </div>
    </div>
  );
}

/* 主播库：我的主播是自己的资产（训练、片段、背景要管），公共主播是现成能挑的——分两组，和编辑页「主播和声音」一样 */
export function LooksPage() {
  useApp();
  const { t } = useTx();
  const own = ownHosts() as H[];
  const mine = [...own.filter((h) => h.id === "you"), ...own.filter((h) => h.id !== "you")];
  const pub = hostsAll().filter((h) => h.kind === "Public") as H[];
  return (
    <Shell active="avatars" sub="looks">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.looks.title")}</h1><p className="muted"><Removed /></p></div>
          <button className="btn primary lg" onClick={() => runAct("trainAvatar")}><Icon n="upload" />{t("library.looks.createCustom")}</button>
        </div>
        <Tabs on="looks" />
        <section className="hl-sec">
          <div className="hl-h"><b>{t("builder.av.mine")}</b>{mine.length ? <span className="num">{mine.length}</span> : null}</div>
          {mine.length ? <div className="hl-grid">{mine.map((h, i) => <HostCard key={h.id} h={h} i={i} />)}</div> : <OwnCard spot="lib" fixed />}
        </section>
        <section className="hl-sec">
          <div className="hl-h"><b>{t("builder.av.public")}</b><span className="num">{pub.length}</span></div>
          <div className="hl-grid">{pub.map((h, i) => <HostCard key={h.id} h={h} i={i + Math.min(mine.length, 6)} />)}</div>
        </section>
      </div>
    </Shell>
  );
}

/* 声音库的筛选：语言和性别，离开页面后还记着 */
const VF = { lang: "", g: "all" };
export function VoicesPage() {
  const st = useApp();
  const { t, label } = useTx();
  const playing = usePlaying();
  const list = (VOICES as Array<(typeof VOICES)[number] & { lang?: string }>).filter((v) => (!VF.lang || v.lang === VF.lang) && (VF.g === "all" || v.gender === VF.g));
  const vpg = paged("voices", list, VF.lang + VF.g);
  return (
    <Shell active="avatars" sub="voices">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.looks.title")}</h1><p className="muted"><Removed /></p></div>
          <button className="btn primary lg" onClick={() => runAct("cloneVoice")}><Icon n="mic" />{t("library.voices.createCustom")}</button>
        </div>
        <Tabs on="voices" />
        <div className="toolbar">
          <Select style={{ width: 188 }} ariaLabel={t("library.voices.lang")} value={VF.lang} onChange={(v) => { VF.lang = v; render(); }} options={[{ v: "", l: t("library.voices.allLang") }, ...LANGS.map((l) => ({ v: l, l }))]} />
          <div className="seg" style={{ flex: "none" }}>{([["all", "all"], ["F", "female"], ["M", "male"]] as const).map(([k, n]) => <button key={k} aria-pressed={VF.g === k} onClick={() => { VF.g = k; render(); }}>{t("builder.av." + n)}</button>)}</div>
        </div>
        <div className="table-wrap" data-pg="voices"><table className="table">
          <thead><tr><th style={{ width: 60 }} /><th>{t("library.voices.voice")}</th><th>{t("library.voices.accent")}</th><th>{t("library.voices.tone")}</th><th>{t("library.voices.gender")}</th><th>{t("library.voices.type")}</th><th /></tr></thead>
          <tbody className="pg-b" key={vpg.page}>
            {st.myVoice && myVoicePct() < 100 ? (
              <tr style={{ cursor: "default" }} className="vo-new" data-train="">
                <td><span className="play" style={{ opacity: 0.4 }}><Icon n="mic" /></span></td>
                <td><b>My voice</b></td>
                <td className="muted">—</td>
                <td className="muted">—</td>
                <td className="muted">—</td>
                <td><span className="pill warn"><span className="s5-spin" />{t("library.voices.processing", { n: myVoicePct() })}</span></td>
                <td />
              </tr>
            ) : null}
            {vpg.rows.map((v) => (
              <tr style={{ cursor: "default" }} key={v.id}>
                <td><button className={`play ${playing === v.id ? "on" : ""}`} onClick={() => playVoice(v.id)} aria-label={t("library.voices.play", { name: label(v.name) })}><Icon n={playing === v.id ? "pause" : "play"} /></button></td>
                <td><b>{label(v.name)}</b></td>
                <td>{label(v.accent)}</td>
                <td>{label(v.tone)}</td>
                <td>{t(v.gender === "F" ? "library.voices.female" : "library.voices.male")}</td>
                <td><span className="tag">{t(v.id === "myvoice" ? "library.looks.cloneTag" : "library.looks.public")}</span></td>
                <td><div className="actions">{(() => { const fav = (S.favVoices || []).includes(v.id); return <button className={`btn sm ${fav ? "s8-fav" : ""}`} aria-pressed={fav} onClick={() => { S.favVoices = fav ? (S.favVoices || []).filter((x) => x !== v.id) : [...(S.favVoices || []), v.id]; save(); render(); if (!fav) toast(m("library.voices.savedToast")); }}>{fav ? <><Icon n="check" />{t("library.voices.saved")}</> : t("library.voices.save")}</button>; })()}</div></td>
              </tr>
            ))}
          </tbody>
        </table><Pager pg={vpg} /></div>
      </div>
    </Shell>
  );
}
