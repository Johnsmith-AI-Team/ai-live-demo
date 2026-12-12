"use client";

/* Avatars：Looks / Voices（原型 pages.js pageLooks / pageVoices / trainAvatarModal，Step 8「Use in a live」带主播进创建） */
import { useEffect } from "react";
import { Icon } from "../../components/icon";
import { Pager, paged } from "../../components/pager";
import { registerAction, runAct } from "../../lib/actions";
import { HOSTS, SCRIPTS, VOICES } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { hostsAll, myVoicePct, ownHosts, render, S, save, useApp } from "../../lib/store";
import { go } from "../../lib/router";
import { openCreate } from "../create";
import { PAIR } from "../builder/data";
import { Shell } from "../shell/shell";
import { playVoice, stopAudio, usePlaying } from "./audio";
import "./voices-data";
import { DropPick, Removed } from "./common";

const UP: { av: boolean; vo: boolean; ok: boolean } = { av: false, vo: false, ok: false };
function TrainAvatarModal() {
  useApp();
  const { t } = useTx();
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t("library.train.title")}</h2><p className="muted small" style={{ marginTop: 4 }}>{t("library.train.sub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b stack" style={{ gap: 16 }}>
        <DropPick file={UP.av ? "past_stream_1206.mp4" : null} meta="6:42 · 412 MB" icon="film" drop={t("library.train.drop")} fmt={t("library.train.fmt")} onPick={() => { UP.av = true; render(); }} onClear={() => { UP.av = false; render(); }} />
        <div className="notice"><Icon n="info" /><div><b>{t("library.train.noWait")}</b>{t("library.train.noWaitBody")}</div></div>
      </div>
      <div className="modal-f"><span /><button className="btn primary" disabled={!UP.av} onClick={() => { closeOverlay(); UP.av = false; S.trainStarted = true; save(); render(); toast(m("library.train.started")); }}>{t("library.train.start")}</button></div>
    </>
  );
}
export const trainAvatarModal = () => { UP.av = false; openModal(() => <TrainAvatarModal />, "sm"); };

/* 形象预览：大图 + 搭配的声音试听一句开场话术 */
const FIT_PROD: Record<string, string> = { "Home & living": "p1", Electronics: "p5", Beauty: "p8" };
function HostPreview({ id }: { id: string }) {
  const { t, label } = useTx();
  const playing = usePlaying();
  useEffect(() => () => stopAudio(), []);
  const h = ([...hostsAll(), ...ownHosts()].find((x) => x.id === id) || HOSTS[0]!);
  const v = VOICES.find((x) => x.id === PAIR[h.id]) || VOICES[0]!;
  const sc = SCRIPTS[(FIT_PROD[h.fit] || "p1") as keyof typeof SCRIPTS];
  const on = playing === v.id;
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{label(h.name)}</h2><p className="muted small" style={{ marginTop: 4 }}>{label(h.style)}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b lp-b">
        <div className="b6-stage lp-stage">
          <img src={h.img!} alt="" />
          <button className={`avplay ${on ? "on" : ""}`} onClick={() => playVoice(v.id)} aria-label={t("builder.av.previewAv")}><Icon n={on ? "pause" : "play"} /></button>
          {sc && <div className="avcap">{`“${sc.open}”`}</div>}
        </div>
        <dl className="kv lp-kv">
          <dt>{t("library.looks.pvVoice")}</dt><dd>{`${label(v.name)} · ${label(v.accent)}`}</dd>
          <dt>{t("library.looks.pvFit")}</dt><dd>{label(h.fit)}</dd>
        </dl>
      </div>
      <div className="modal-f"><span /><button className="btn primary" onClick={() => { closeOverlay(); runAct(`useHost:${h.id}`); }}>{t("library.looks.useInLive")}</button></div>
    </>
  );
}
registerAction("hostPreview", (id) => openModal(() => <HostPreview id={id} />, "sm lp-m"));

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

export function LooksPage() {
  useApp();
  const { t, label } = useTx();
  // 训练中的放最前，然后公共主播，最后是复刻好的分身（和原来的顺序一致）
  const own = ownHosts();
  const all = [...own.filter((h) => h.id === "you"), ...hostsAll().filter((h) => h.kind !== "Clone"), ...own.filter((h) => h.id !== "you")] as Array<(typeof HOSTS)[number] & { progress?: number }>;
  return (
    <Shell active="avatars" sub="looks">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.looks.title")}</h1><p className="muted"><Removed /></p></div>
          <button className="btn primary lg" onClick={() => runAct("trainAvatar")}><Icon n="upload" />{t("library.looks.createCustom")}</button>
        </div>
        <Tabs on="looks" />
        <div className="lib-grid">
          {all.map((h) => (
            <div className="lib-card" key={h.id}>
              <div className="img">
                {h.img ? <img src={h.img} alt="" /> : (
                  <div className="ph"><div>
                    <Icon n="user" />
                    <p style={{ marginTop: 8 }}>{t("library.looks.stillFrame")}</p>
                    <div className="progress" data-train="" style={{ marginTop: 12, width: 140 }}><i style={{ width: `${h.progress}%` }} /></div>
                    <p className="small" style={{ marginTop: 6 }}>{t("library.looks.progress", { n: h.progress ?? 0 })}</p>
                  </div></div>
                )}
                <span className={`badge pill ${h.kind === "Custom" ? "warn" : ""}`} style={h.kind === "Custom" ? undefined : { background: "rgb(255 255 255)" }}>{t(h.kind === "Custom" ? "library.looks.training" : h.kind === "Clone" ? "library.looks.cloneTag" : "library.looks.public")}</span>
              </div>
              <div className="meta">
                <b style={{ fontSize: 15 }}>{label(h.name)}</b>
                <div className="small muted">{label(h.style)}</div>
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn sm" disabled={!h.img} onClick={() => runAct(`hostPreview:${h.id}`)}>{t("library.looks.preview")}</button>
                  <button className="btn sm" disabled={!h.img} onClick={() => runAct(`useHost:${h.id}`)}>{t("library.looks.useInLive")}</button>
                </div>
              </div>
            </div>
          ))}
          <button className="lib-card create" onClick={() => runAct("trainAvatar")}>
            <div className="img"><div className="ph"><Icon n="plus" /><p style={{ marginTop: 8 }}><b>{t("library.looks.trainCustom")}</b><br />{t("library.looks.upload1to10")}</p></div></div>
            <div className="meta small muted">{t("library.looks.takesHours")}</div>
          </button>
        </div>
      </div>
    </Shell>
  );
}

export function VoicesPage() {
  const st = useApp();
  const { t, label } = useTx();
  const playing = usePlaying();
  const vpg = paged("voices", VOICES as typeof VOICES);
  return (
    <Shell active="avatars" sub="voices">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.looks.title")}</h1><p className="muted"><Removed /></p></div>
          <button className="btn primary lg" onClick={() => runAct("cloneVoice")}><Icon n="mic" />{t("library.voices.createCustom")}</button>
        </div>
        <Tabs on="voices" />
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
