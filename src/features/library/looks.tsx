"use client";

/* Avatars：Looks / Voices（原型 pages.js pageLooks / pageVoices / trainAvatarModal，Step 8「Use in a live」带主播进创建） */
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { CUSTOM_HOST, HOSTS, VOICES } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { render, S, save, useApp } from "../../lib/store";
import { openCreate } from "../create";
import { Shell } from "../shell/shell";
import { playVoice, usePlaying } from "./audio";
import "./voices-data";
import { Removed } from "./common";

function TrainAvatarModal() {
  const { t } = useTx();
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t("library.train.title")}</h2><p className="muted small" style={{ marginTop: 4 }}>{t("library.train.sub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b stack" style={{ gap: 16 }}>
        <div className="stub" style={{ padding: 36 }}>
          <Icon n="upload" />
          <p style={{ marginTop: 8, color: "var(--fg)" }}><b>{t("library.train.drop")}</b>{` ${t("library.train.browse")}`}</p>
          <p className="small">{t("library.train.fmt")}</p>
        </div>
        <div className="notice"><Icon n="info" /><div><b>{t("library.train.noWait")}</b>{t("library.train.noWaitBody")}</div></div>
      </div>
      <div className="modal-f"><span /><button className="btn primary" onClick={() => toast(m("library.train.started"))}>{t("library.train.start")}</button></div>
    </>
  );
}
export const trainAvatarModal = () => openModal(() => <TrainAvatarModal />, "sm");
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
  const all = [CUSTOM_HOST, ...HOSTS] as Array<(typeof HOSTS)[number] & { progress?: number }>;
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
                    <div className="progress" style={{ marginTop: 12, width: 140 }}><i style={{ width: `${h.progress}%` }} /></div>
                    <p className="small" style={{ marginTop: 6 }}>{t("library.looks.progress", { n: h.progress ?? 0 })}</p>
                  </div></div>
                )}
                <span className={`badge pill ${h.kind === "Custom" ? "warn" : ""}`} style={h.kind === "Custom" ? undefined : { background: "rgb(255 255 255)" }}>{t(h.kind === "Custom" ? "library.looks.training" : h.kind === "Clone" ? "library.looks.cloneTag" : "library.looks.public")}</span>
              </div>
              <div className="meta">
                <b style={{ fontSize: 15 }}>{label(h.name)}</b>
                <div className="small muted">{label(h.style)}</div>
                <div className="row" style={{ marginTop: 12 }}>
                  <button className="btn sm" disabled={!h.img} onClick={() => toast(m("library.looks.previewToast"))}>{t("library.looks.preview")}</button>
                  <button className="btn sm" onClick={() => runAct(`useHost:${h.id}`)}>{t("library.looks.useInLive")}</button>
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
  useApp();
  const { t, label } = useTx();
  const playing = usePlaying();
  return (
    <Shell active="avatars" sub="voices">
      <div className="page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.voices.title")}</h1><p className="muted"><Removed /></p></div>
          <button className="btn primary lg" onClick={() => toast(m("library.voices.cloneToast"))}><Icon n="mic" />{t("library.voices.createCustom")}</button>
        </div>
        <Tabs on="voices" />
        <div className="table-wrap"><table className="table">
          <thead><tr><th style={{ width: 60 }} /><th>{t("library.voices.voice")}</th><th>{t("library.voices.accent")}</th><th>{t("library.voices.tone")}</th><th>{t("library.voices.gender")}</th><th>{t("library.voices.type")}</th><th /></tr></thead>
          <tbody>
            {VOICES.map((v) => (
              <tr style={{ cursor: "default" }} key={v.id}>
                <td><button className={`play ${playing === v.id ? "on" : ""}`} onClick={() => playVoice(v.id)} aria-label={t("library.voices.play", { name: label(v.name) })}><Icon n={playing === v.id ? "pause" : "play"} /></button></td>
                <td><b>{label(v.name)}</b></td>
                <td>{label(v.accent)}</td>
                <td>{label(v.tone)}</td>
                <td>{t(v.gender === "F" ? "library.voices.female" : "library.voices.male")}</td>
                <td><span className="tag">{t("library.looks.public")}</span></td>
                <td><div className="actions">{(() => { const fav = (S.favVoices || []).includes(v.id); return <button className={`btn sm ${fav ? "s8-fav" : ""}`} aria-pressed={fav} onClick={() => { S.favVoices = fav ? (S.favVoices || []).filter((x) => x !== v.id) : [...(S.favVoices || []), v.id]; save(); render(); if (!fav) toast(m("library.voices.savedToast")); }}>{fav ? <><Icon n="check" />{t("library.voices.saved")}</> : t("library.voices.save")}</button>; })()}</div></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </Shell>
  );
}
