"use client";

/* 复刻视频（Jason 2026-12-15）：和「形象」「声音」同级的一页，片段不再藏在主播的右侧抽屉里。
   两种视频：
   - 商品视频：主播拿着某件商品讲解。参与训练主播，也让这件商品能被复刻。属于一位主播 + 一件商品，没打商品标签的显示「未关联」。
   - 通用视频：只有主播、不拿商品，用来训练形象和声音（训练视频、设成通用的片段、这里新传的通用视频）。
   状态只留一个「可以使用」：练好了就同时能训练、能复刻，不分两种。
   每段商品视频写清 AI 能改什么：声音、话术（AI 重做口型）都能改；背景只有绿幕拍的才能换，否则保留原背景。
   地址：#/avatars/videos（商品视频）、#/avatars/videos/general（通用视频）；?avatar=<主播>&product=<商品> 是筛选。
   创建直播里的片段抽屉（主播和声音 → 管理、商品表 真人讲解）这一轮不动。 */
import { type CSSProperties, useEffect } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { PRODUCTS } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { addClipLink, type Clip, clipsFor, dropClipLink, isClone, linksOf, mainClip, prodOf, type Product } from "../../lib/model";
import { closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { blankDraft, hostBg, hostOf, ownHosts, render, S, save, trainPct, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { ClipThumb } from "../builder/art";
import { HOSTIMG, Room } from "../create/room";
import { Select } from "../../components/select";
import { Shell } from "../shell/shell";
import { DropPick, ProdImg, Removed } from "./common";
import { undoToast } from "./kb-ui";

type Host = { id: string; name: string; kind?: string; status?: string; progress?: number };
type Gen = Clip & { hid: string; use: "train" | "fallback" | "general" };

/* ---------- 数据 ---------- */
/** 自己的主播（复刻主播）：公共主播没有复刻视频 */
export const fkHosts = () => (ownHosts() as unknown as Host[]).filter((h) => isClone(h));
const isProdVid = (c: Clip) => !c.general && !c.main;
const prodsOf = (c: Clip) => linksOf(c).filter((k) => k.startsWith("p:")).map((k) => k.slice(2));
/** 一位主播的商品视频 */
export const prodVids = (hid: string) => clipsFor(hid).filter(isProdVid);
/** 一件商品在哪些主播下有视频（上传中的不算） */
export function vidsOfProduct(pid: string) {
  return fkHosts().map((h) => ({ h, n: prodVids(h.id).filter((c) => c.st !== "uploading" && prodsOf(c).includes(pid)).length })).filter((x) => x.n > 0);
}
/** 视频背景：上传时自动识别，绿幕拍的才能换背景。原型里按片段 id 固定算一个结果 */
const hashOf = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
export const greenOf = (hid: string, c: Clip & { gs?: boolean }) => c.gs ?? (hostBg(hid) === "green" ? hashOf(hid + c.id) % 3 !== 0 : hashOf(hid + c.id) % 4 === 0);
/** 通用视频：训练视频、设成通用的那段、这页新传的 */
function genVids(hid: string): Gen[] {
  const tv = (S.trainVids as Record<string, { n: string; d: number }[]> | undefined)?.[hid];
  const h = hostOf(hid) as Host | undefined, tr = !!h && h.status !== undefined && h.status !== "Ready";
  const mmss = (x: number) => `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, "0")}`;
  const train: Gen[] = tv?.length
    ? tv.map((v, i) => ({ id: "tv" + i, name: v.n, dur: mmss(v.d), st: tr ? "training" : "ready", pid: null, mb: Math.round(v.d * 0.8), hid, use: "train" }))
    : [{ ...mainClip(hid), st: tr ? "training" : "ready", mb: 412, hid, use: "train" }];
  const flag = clipsFor(hid).filter((c) => c.general).map((c) => ({ ...c, hid, use: "fallback" as const }));
  const up = (gen()[hid] || []).map((c) => ({ ...c, hid, use: "general" as const }));
  return [...up, ...train, ...flag];
}
const gen = () => (S.fkGen = (S.fkGen as Record<string, Clip[]> | undefined) || {}) as Record<string, Clip[]>;

/* ---------- 状态：只分「还不能用」和「可以使用」 ---------- */
type St = "uploading" | "todo" | "training" | "failed" | "ready";
/** 主播自己还在训练：它的视频也跟着在训练，练好才可以使用 */
const hostTr = (hid?: string) => { const h = hid ? (hostOf(hid) as Host | undefined) : undefined; return !!h && h.status !== undefined && h.status !== "Ready"; };
const stOf = (c: Clip, hid?: string): St => (c.st === "ready" && hostTr(hid) ? "training" : c.st === "uploading" ? "uploading" : c.st === "notcloned" ? "todo" : c.st === "training" || c.st === "review" ? "training" : c.st === "failed" ? "failed" : "ready");
const RANK: Record<St, number> = { uploading: 0, failed: 1, todo: 2, training: 3, ready: 4 };
const ST_CLS: Record<St, string> = { uploading: "todo", todo: "muted-d", training: "todo", failed: "warn", ready: "ok" };

/* ---------- 地址里的筛选 ---------- */
const qs = () => new URLSearchParams(location.hash.split("?")[1] || "");
export function videosHref(o: { tab?: "general"; avatar?: string | null; product?: string | null } = {}) {
  const p = new URLSearchParams();
  if (o.avatar) p.set("avatar", o.avatar);
  if (o.product) p.set("product", o.product);
  const q = p.toString();
  return `#/avatars/videos${o.tab ? "/" + o.tab : ""}${q ? "?" + q : ""}`;
}
registerAction("fkVideos", (arg) => { const [avatar, product] = (arg || "").split("|"); go(videosHref({ avatar: avatar || null, product: product || null })); });

/* 页内状态：搜索、只看要处理 / 未关联、展开的未关联 */
const V = { q: "", f: "all" as "all" | "todo" | "unlinked", more: {} as Record<string, boolean>, shut: {} as Record<string, boolean> };

/* ---------- 模拟进度：上传 → 训练 → 可以使用 ---------- */
let pumpT: ReturnType<typeof setInterval> | null = null;
function pump() {
  if (pumpT) return;
  pumpT = setInterval(() => {
    let live = false, done = 0;
    const step = (c: Clip) => {
      if (c.st === "uploading") { c.pg = Math.min(100, (c.pg || 0) + 18 + Math.random() * 10); if (c.pg >= 100) { c.st = "training"; c.pg = 0; c.auto = true; } live = true; }
      else if ((c.st === "training" || c.st === "review") && c.auto) { c.pg = Math.min(100, (c.pg || 0) + 9 + Math.random() * 6); if (c.pg >= 100) { c.st = "ready"; delete c.pg; delete c.auto; done++; } else live = true; }
    };
    fkHosts().forEach((h) => { clipsFor(h.id).forEach(step); (gen()[h.id] || []).forEach(step); });
    if (done) toast(m("library.videos.readyN", { n: done }));
    save(); render();
    if (!live && pumpT) { clearInterval(pumpT); pumpT = null; }
  }, 600);
}

function trainNow(hid: string, ids: string[]) {
  clipsFor(hid).forEach((c) => { if (ids.includes(c.id)) { c.st = "training"; c.pg = 0; c.auto = true; delete c.why; } });
  save(); render(); pump(); toast(m("library.videos.sentN", { n: ids.length }));
}
function delVid(hid: string, c: Clip, general = false) {
  const l = general ? gen()[hid] || [] : clipsFor(hid), at = l.indexOf(c); if (at < 0) return;
  l.splice(at, 1); save(); render();
  undoToast(m("library.videos.deleted", { name: c.name }), () => { l.splice(Math.min(at, l.length), 0, c); save(); render(); });
}
function linkMenu(el: Element, c: Clip) {
  openMenu(el, (PRODUCTS as Product[]).filter((p) => !p.local).map((p) => {
    const on = prodsOf(c).includes(p.id);
    return { label: <span className="s3-lm"><ProdImg p={p} cls="s3-lmi" /><span data-no-i18n="1">{p.name}</span>{on ? <Icon n="check" /> : null}</span>,
      on: () => { if (on) dropClipLink(c, "p:" + p.id); else addClipLink(c, "p:" + p.id); save(); render(); toast(m(on ? "builder.clips.unlinkedFrom" : "builder.clips.linkedTo", { name: p.name })); } };
  }), { cls: "s3-lmenu", start: true });
}

/* ---------- 小部件 ---------- */
const HUES = ["rgb(59 79 216)", "rgb(196 98 45)", "rgb(31 128 120)", "rgb(150 70 160)", "rgb(90 110 40)"];
/** 主播小头像：用主播形象本身（场景里的人，裁成圆形看头肩）；还没形象的显示占位 */
export function AvBadge({ h, size = 26 }: { h: Host; size?: number }) {
  const { label } = useTx();
  const i = Math.max(0, fkHosts().findIndex((x) => x.id === h.id));
  const name = label(h.name);
  const has = !!(HOSTIMG[h.id] || (h as { img?: string | null }).img);
  return (
    <span className={`fk-av pic ${has ? "" : "none"}`} title={name} style={{ "--h": HUES[i % HUES.length], width: size, height: size } as CSSProperties}>
      {has ? <Room id={hostBg(h.id) === "real" ? "own" : "kitchen"} fmt="p" host={h.id} /> : <Icon n="user" />}
    </span>
  );
}
const thumbDraft = new Map<string, Draft>();
function tdOf(hid: string): Draft {
  let d = thumbDraft.get(hid);
  if (!d) { d = blankDraft({ id: "_fk_" + hid, host: hid, sample: false }); thumbDraft.set(hid, d); }
  d.scene = hostBg(hid) === "real" ? "own" : "kitchen";
  return d;
}
function Status({ c, hid }: { c: Clip; hid?: string }) {
  const { t } = useTx();
  const s = stOf(c, hid), pg = Math.round(c.pg || 0);
  const txt = s === "uploading" ? t("library.videos.st.uploading", { n: pg }) : s === "training" ? (c.auto ? t("library.videos.st.trainingPct", { n: pg }) : t("library.videos.st.training")) : t("library.videos.st." + s);
  return <span className={`sdot ${ST_CLS[s]}`}>{s === "uploading" || (s === "training" && c.auto) ? <i className="s3-spin" /> : <i />}{txt}</span>;
}
/** AI 能改什么：声音、话术都能；背景看是不是绿幕 */
function AiCan({ green }: { green: boolean }) {
  const { t } = useTx();
  return (
    <span className="fk-ai">
      <span className="on" title={t("library.videos.ai.voiceTip")}><Icon n="check" />{t("library.videos.ai.voice")}</span>
      <span className="on" title={t("library.videos.ai.scriptTip")}><Icon n="check" />{t("library.videos.ai.script")}</span>
      <span className={green ? "on" : "off"} title={t(green ? "library.videos.ai.bgTip" : "library.videos.ai.keepTip")}>{green ? <Icon n="check" /> : <Icon n="lock" />}{t(green ? "library.videos.ai.bg" : "library.videos.ai.keep")}</span>
    </span>
  );
}

/* ---------- 一行商品视频 ---------- */
function ProdRow({ h, c, i }: { h: Host; c: Clip; i: number }) {
  const { t } = useTx();
  const s = stOf(c, h.id), ps = prodsOf(c), p = ps[0] ? prodOf(ps[0]) : undefined;
  const more = (e: { currentTarget: Element }) => { const el = e.currentTarget; openMenu(el, [
    ...(s !== "uploading" ? [{ label: <span className="s5-mi"><Icon n="link" /><span>{t(p ? "library.videos.changeProd" : "builder.clips.linkProd")}</span></span>, on: () => linkMenu(el, c) }] : []),
    "-" as const,
    { label: <span className="s5-mi" style={{ color: "var(--danger)" }}><Icon n="trash" /><span>{t("builder.clips.del")}</span></span>, on: () => delVid(h.id, c) },
  ], { start: true }); };
  const act = s === "todo" ? <button className="btn xs" onClick={() => trainNow(h.id, [c.id])}>{t("library.videos.train")}</button>
    : s === "failed" ? <button className="btn xs" onClick={() => trainNow(h.id, [c.id])}>{t("builder.clips.retry")}</button> : null;
  return (
    <tr className={`fk-r st-${s}`} style={{ "--i": Math.min(i, 14) } as CSSProperties}>
      <td><div className="name"><ClipThumb d={tdOf(h.id)} c={c} pid={c.pid} /><div><b className="ellipsis" data-no-i18n="1" title={c.name}>{c.name.replace(/\.(mp4|mov)$/i, "")}</b><span className="sub num">{`${c.dur} · ${c.mb} MB`}</span></div></div></td>
      <td>{p ? (
        <button className="fk-p" onClick={(e) => linkMenu(e.currentTarget, c)} title={t("library.videos.changeProd")}><ProdImg p={p} /><span className="ellipsis" data-no-i18n="1">{p.name}</span>{ps.length > 1 ? <i className="num">{`+${ps.length - 1}`}</i> : null}</button>
      ) : s === "uploading" ? <span className="faint">—</span> : (
        <button className="fk-p none" onClick={(e) => linkMenu(e.currentTarget, c)}><Icon n="plus" />{t("library.videos.unlinked")}</button>
      )}</td>
      <td><AiCan green={greenOf(h.id, c)} /></td>
      <td><div className="fk-st"><Status c={c} hid={h.id} />{c.st === "failed" && c.why ? <span className="fk-why">{c.why === "Face not clear in 0:12–0:18" ? t("builder.clips.whyFace") : c.why}</span> : null}</div></td>
      <td className="fk-act">{act}<button className="btn xs icon ghost" aria-label={t("scripts.more")} onClick={more}><Icon n="more" /></button></td>
    </tr>
  );
}

/* ---------- 一位主播的商品视频 ---------- */
function HostGroup({ h, pf }: { h: Host; pf: string | null }) {
  const { t, label } = useTx();
  const all = prodVids(h.id);
  const k = V.q.trim().toLowerCase();
  const hit = (c: Clip) => !k || [c.name, ...prodsOf(c).map((p) => prodOf(p)?.name || "")].some((x) => x.toLowerCase().includes(k));
  const rows = all.filter((c) => (!pf || prodsOf(c).includes(pf)) && hit(c)
    && (V.f === "all" || (V.f === "todo" ? stOf(c, h.id) !== "ready" : !prodsOf(c).length && stOf(c) !== "uploading")))
    .sort((a, b) => RANK[stOf(a, h.id)] - RANK[stOf(b, h.id)] || (prodsOf(a).length ? 0 : 1) - (prodsOf(b).length ? 0 : 1));
  const linked = rows.filter((c) => prodsOf(c).length || stOf(c) === "uploading"), loose = rows.filter((c) => !linked.includes(c));
  const showLoose = V.f === "unlinked" || V.more[h.id] || loose.length <= 2;
  const nProds = new Set(all.flatMap(prodsOf)).size, ready = all.filter((c) => stOf(c, h.id) === "ready").length;
  const tr = h.status !== undefined && h.status !== "Ready";
  if (!rows.length && (pf || k || V.f !== "all")) return null;
  return (
    <section className={`fk-g ${V.shut[h.id] ? "shut" : ""}`} id={"fkg-" + h.id}>
      <div className="fk-gh">
        <button className="btn xs icon ghost fk-gx" aria-expanded={!V.shut[h.id]} aria-label={label(h.name)} onClick={() => { V.shut[h.id] = !V.shut[h.id]; render(); }}><Icon n="chevd" /></button>
        <AvBadge h={h} size={40} />
        <div className="grow"><b>{label(h.name)}</b><span>{t("library.videos.gSub", { n: all.length, p: nProds, r: ready })}{tr ? <span className="fk-tr">{" · " + t("library.videos.hostTraining", { n: h.id === "you" ? trainPct() : h.progress ?? 0 })}</span> : null}</span></div>
        <button className="btn sm" onClick={() => openUpload({ kind: "product", hid: h.id, pid: pf })}><Icon n="upload" />{t("library.videos.uploadHere")}</button>
      </div>
      {V.shut[h.id] ? null : rows.length ? (
        <div className="table-wrap fk-tw"><table className="table fk-t">
          <thead><tr><th>{t("library.videos.col.video")}</th><th>{t("library.videos.col.product")}</th><th>{t("library.videos.col.ai")}</th><th>{t("library.videos.col.status")}</th><th aria-hidden="true" /></tr></thead>
          <tbody>
            {linked.map((c, i) => <ProdRow key={c.id} h={h} c={c} i={i} />)}
            {loose.length && !showLoose ? (
              <tr className="fk-more"><td colSpan={5}><button className="link" onClick={() => { V.more[h.id] = true; render(); }}><Icon n="chevd" />{t("library.videos.moreLoose", { n: loose.length })}</button></td></tr>
            ) : null}
            {showLoose ? loose.map((c, i) => <ProdRow key={c.id} h={h} c={c} i={linked.length + i} />) : null}
          </tbody>
        </table></div>
      ) : <div className="fk-empty"><p>{t("library.videos.gEmpty")}</p></div>}
    </section>
  );
}

/* ---------- 通用视频 ---------- */
function GeneralList({ hosts }: { hosts: Host[] }) {
  const { t, label } = useTx();
  const k = V.q.trim().toLowerCase();
  const rows = hosts.flatMap((h) => genVids(h.id).map((c) => ({ h, c }))).filter(({ c }) => !k || c.name.toLowerCase().includes(k));
  return (
    <div className="table-wrap fk-tw"><table className="table fk-t">
      <thead><tr><th>{t("library.videos.col.video")}</th><th>{t("library.videos.col.avatar")}</th><th>{t("library.videos.col.use")}</th><th>{t("library.videos.col.status")}</th><th aria-hidden="true" /></tr></thead>
      <tbody>
        {rows.map(({ h, c }, i) => (
          <tr key={h.id + c.id} className="fk-r" style={{ "--i": Math.min(i, 14) } as CSSProperties}>
            <td><div className="name"><ClipThumb d={tdOf(h.id)} c={c} /><div><b className="ellipsis" data-no-i18n="1" title={c.name}>{c.name.replace(/\.(mp4|mov)$/i, "")}</b><span className="sub num">{c.mb ? `${c.dur} · ${c.mb} MB` : c.dur}</span></div></div></td>
            <td><button className="fk-p" onClick={() => go(videosHref({ tab: "general", avatar: h.id }))}><AvBadge h={h} size={22} /><span>{label(h.name)}</span></button></td>
            <td className="sub">{t("library.videos.use." + c.use)}</td>
            <td><Status c={c} /></td>
            <td className="fk-act">{c.use === "general" ? <button className="btn xs icon ghost" aria-label={t("builder.clips.del")} onClick={() => delVid(h.id, (gen()[h.id] || []).find((x) => x.id === c.id)!, true)}><Icon n="trash" /></button> : null}</td>
          </tr>
        ))}
        {!rows.length ? <tr className="kn-nor"><td colSpan={5}>{t("library.videos.noMatch")}</td></tr> : null}
      </tbody>
    </table></div>
  );
}

/* ---------- 上传：选类型、主播、商品（商品视频才有，可以先不选） ---------- */
const UP = { kind: "product" as "product" | "general", hid: "", pid: "", file: false };
function openUpload(o: { kind?: "product" | "general"; hid?: string | null; pid?: string | null } = {}) {
  const hs = fkHosts();
  Object.assign(UP, { kind: o.kind || "product", hid: o.hid || hs.find((h) => h.status === "Ready")?.id || hs[0]?.id || "", pid: o.pid || "", file: false });
  openModal(() => <UploadModal />, "sm fk-upm");
}
registerAction("fkUpload", (k) => openUpload({ kind: k === "general" ? "general" : "product" }));
function UploadModal() {
  useApp();
  const { t, label } = useTx();
  const hs = fkHosts();
  const fname = UP.kind === "general" ? "Alex_Greeting_02.mp4" : (prodOf(UP.pid)?.name.split(" ").filter((x) => x.length > 2).join("_") || "Product") + "_Demo_01.mp4";
  const start = () => {
    const now = Date.now().toString(36);
    const c: Clip = { id: "fk" + now, name: fname, dur: UP.kind === "general" ? "1:12" : "3:48", st: "uploading", pg: 0, pid: null, mb: UP.kind === "general" ? 96 : 286 };
    if (UP.kind === "general") (gen()[UP.hid] ||= []).unshift(c);
    else { if (UP.pid) addClipLink(c, "p:" + UP.pid); clipsFor(UP.hid).unshift(c); }
    closeOverlay(); save();
    go(videosHref({ tab: UP.kind === "general" ? "general" : undefined, avatar: UP.hid }));
    render(); pump();
    toast(m(UP.kind === "product" && !UP.pid ? "library.videos.upLoose" : "library.videos.upStarted"));
  };
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t("library.videos.upTitle")}</h2><p className="muted small" style={{ marginTop: 4 }}>{t("library.videos.upSub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="modal-b stack fk-upb" style={{ gap: 16 }}>
        <div className="field"><label>{t("library.videos.upKind")}</label>
          <div className="seg full">
            {(["product", "general"] as const).map((k) => <button key={k} aria-pressed={UP.kind === k} onClick={() => { UP.kind = k; render(); }}>{t("library.videos.tab." + k)}</button>)}
          </div>
          <p className="small muted" style={{ marginTop: 6 }}>{t("library.videos.kindHint." + UP.kind)}</p>
        </div>
        <div className="field"><label>{t("library.videos.col.avatar")}</label>
          <Select value={UP.hid} onChange={(v) => { UP.hid = v; render(); }} options={hs.map((h) => ({ v: h.id, l: label(h.name) }))} />
        </div>
        {UP.kind === "product" ? (
          <div className="field"><label>{t("library.videos.col.product")} <span className="faint">{t("library.videos.optional")}</span></label>
            <Select value={UP.pid} placeholder={t("library.videos.pickLater")} onChange={(v) => { UP.pid = v; render(); }} noI18n
              options={[{ v: "", l: t("library.videos.pickLater") }, ...(PRODUCTS as Product[]).filter((p) => !p.local).map((p) => ({ v: p.id, l: p.name }))]} />
            {!UP.pid ? <p className="small muted" style={{ marginTop: 6 }}>{t("library.videos.looseHint")}</p> : null}
          </div>
        ) : null}
        <DropPick file={UP.file ? fname : null} meta={UP.kind === "general" ? "1:12 · 96 MB" : "3:48 · 286 MB"} icon="video" drop={t("library.videos.drop")} fmt={t("library.videos.fmt")} onPick={() => { UP.file = true; render(); }} onClear={() => { UP.file = false; render(); }} />
        {UP.kind === "product" ? <p className="small muted fk-gsn"><Icon n="info" />{t("library.videos.gsNote")}</p> : null}
      </div>
      <div className="modal-f"><span /><button className="btn primary" disabled={!UP.file || !UP.hid} onClick={start}>{t("library.videos.upStart")}</button></div>
    </>
  );
}

/* ---------- 页面 ---------- */
export function VideosPage({ tab }: { tab?: string }) {
  useApp();
  const { t, label } = useTx();
  const general = tab === "general";
  const q = qs(), af = q.get("avatar"), pf = general ? null : q.get("product");
  const all = fkHosts();
  const hosts = af ? all.filter((h) => h.id === af) : all;
  const pfP = pf ? prodOf(pf) : undefined;
  useEffect(() => { if (all.some((h) => [...clipsFor(h.id), ...(gen()[h.id] || [])].some((c) => c.auto || c.st === "uploading"))) pump(); });
  // 数字跟着主播筛选走
  const pv = hosts.flatMap((h) => prodVids(h.id));
  const pvh = hosts.flatMap((h) => prodVids(h.id).map((c) => stOf(c, h.id)));
  const cnt = { all: pv.length, todo: pvh.filter((x) => x !== "ready").length, unlinked: pv.filter((c) => !prodsOf(c).length && stOf(c) !== "uploading").length };
  // 主播多的时候：按视频数从多到少排，最常用的在前
  const nOf = (hs: Host[]) => hs.reduce((a, h) => a + (general ? genVids(h.id).length : prodVids(h.id).length), 0);
  const sorted = [...all].sort((a, b) => nOf([b]) - nOf([a]));
  const href = (o: { avatar?: string | null; product?: string | null }) => videosHref({ tab: general ? "general" : undefined, avatar: "avatar" in o ? o.avatar : af, product: "product" in o ? o.product : pf });
  return (
    <Shell active="avatars" sub="videos">
      <div className="page fk-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("library.looks.title")}</h1><p className="muted"><Removed /></p></div>
          <button className="btn primary lg" onClick={() => openUpload({ kind: general ? "general" : "product", hid: af, pid: pf })}><Icon n="upload" />{t("library.videos.upload")}</button>
        </div>
        <HostTabs on="videos" />
        <div className="fk-intro">
          <div className="seg fk-kind">
            <button aria-pressed={!general} onClick={() => go(videosHref({ avatar: af }))}>{t("library.videos.tab.product")}<em className="num">{pv.length}</em></button>
            <button aria-pressed={general} onClick={() => go(videosHref({ tab: "general", avatar: af }))}>{t("library.videos.tab.general")}<em className="num">{hosts.reduce((a, h) => a + genVids(h.id).length, 0)}</em></button>
          </div>
          <p className="small muted">{t(general ? "library.videos.genAbout" : "library.videos.prodAbout")}</p>
        </div>
        <div className="fk-tools">
          <label className="search kn-q"><Icon n="search" /><input className="input" value={V.q} onChange={(e) => { V.q = e.target.value; render(); }} placeholder={t(general ? "library.videos.searchGen" : "library.videos.search")} /></label>
          {!general ? (
            <div className="seg kn-seg">
              {(["all", "todo", "unlinked"] as const).map((x) => <button key={x} aria-pressed={V.f === x} onClick={() => { V.f = x; render(); }}>{t("library.videos.f." + x)}<em className="num">{cnt[x]}</em></button>)}
            </div>
          ) : null}
        </div>
        {all.length > 1 ? (
          <div className="fk-avs" role="tablist" aria-label={t("library.videos.byAvatar")}>
            <button role="tab" aria-selected={!af} className={`fk-avc all ${!af ? "on" : ""}`} onClick={() => go(href({ avatar: null }))}><span className="fk-stack fk-avc-s">{sorted.slice(0, 3).map((h) => <AvBadge key={h.id} h={h} size={24} />)}</span><span className="fk-avc-t"><b>{t("library.videos.allAvatars")}</b><i className="num">{t("library.videos.nVids", { n: nOf(all) })}</i></span></button>
            {sorted.map((h) => {
              const tr = h.status !== undefined && h.status !== "Ready";
              return (
                <button key={h.id} role="tab" aria-selected={af === h.id} className={`fk-avc ${af === h.id ? "on" : ""}`} onClick={() => go(href({ avatar: af === h.id ? null : h.id }))}>
                  <AvBadge h={h} size={32} />
                  <span className="fk-avc-t"><b>{label(h.name)}</b><i className="num">{tr ? <span className="fk-tr">{t("library.videos.hostTraining", { n: h.id === "you" ? trainPct() : h.progress ?? 0 })}</span> : t("library.videos.nVids", { n: nOf([h]) })}</i></span>
                </button>
              );
            })}
            <span className="fk-avs-n small muted">{t("library.videos.sortNote")}</span>
          </div>
        ) : null}
        {pfP ? (
          <div className="fk-chips">
            <span className="small muted">{t("library.videos.showing")}</span>
            {pfP ? <span className="fk-chip"><ProdImg p={pfP} cls="fk-chi" /><span data-no-i18n="1">{pfP.name}</span><button aria-label={t("library.videos.clearF")} onClick={() => go(href({ product: null }))}><Icon n="close" /></button></span> : null}
          </div>
        ) : null}
        {!all.length ? (
          <div className="table-wrap"><div className="empty"><Icon n="film" /><h3 className="h-sec">{t("library.videos.emptyT")}</h3><p className="muted">{t("library.videos.emptyB")}</p><button className="btn primary" onClick={() => runAct("trainAvatar")}>{t("library.looks.createCustom")}</button></div></div>
        ) : general ? <GeneralList hosts={hosts} /> : (
          <>
            {(af ? hosts : sorted).map((h) => <HostGroup key={h.id} h={h} pf={pf} />)}
            {hosts.every((h) => !prodVids(h.id).some((c) => (!pf || prodsOf(c).includes(pf)))) ? <p className="fk-none">{t("library.videos.noMatch")}</p> : null}
          </>
        )}
      </div>
    </Shell>
  );
}

/** 主播页的三个标签：形象 / 声音 / 复刻视频 */
export function HostTabs({ on }: { on: "looks" | "voices" | "videos" }) {
  const { t } = useTx();
  const tab = (k: "looks" | "voices" | "videos", href: string, text: string) => <button aria-selected={on === k ? "true" : undefined} onClick={on === k ? undefined : () => go(href)}>{text}</button>;
  return (
    <div className="tabs">
      {tab("looks", "#/avatars/looks", t("library.looks.tabLooks"))}
      {tab("voices", "#/avatars/voices", t("library.looks.tabVoices"))}
      {tab("videos", "#/avatars/videos", t("library.videos.nav"))}
    </div>
  );
}

/* ---------- 商品表里的「复刻视频」列：有几位主播有这件商品的视频，点开跳到筛好的列表 ---------- */
export function ProdVidCell({ pid }: { pid: string }) {
  const { t, label } = useTx();
  const l = vidsOfProduct(pid);
  if (!l.length) return <span className="faint">—</span>;
  const n = l.reduce((a, x) => a + x.n, 0);
  // 一位主播也弹同一个小窗：先看清是谁的、几段、能不能换背景，再决定去不去列表（以前一位主播会直接跳走，看起来像点不了）
  const open = (e: { currentTarget: Element; stopPropagation: () => void }) => {
    e.stopPropagation();
    openMenu(e.currentTarget, [
      { label: <span className="fk-mh">{t("library.videos.popT", { n })}</span>, on: () => {}, disabled: true },
      ...l.map(({ h, n: k }) => {
        const cs = prodVids(h.id).filter((c) => c.st !== "uploading" && prodsOf(c).includes(pid));
        const g = cs.filter((c) => greenOf(h.id, c)).length, kept = cs.length - g;
        return { label: (
          <span className="fk-mi big"><AvBadge h={h} size={32} />
            <span className="grow"><b>{label(h.name)}</b>
              <span className="fk-mis">
                <i className="num">{t("library.videos.nVids", { n: k })}{cs[0] ? ` · ${cs.map((c) => c.dur).join(", ")}` : ""}</i>
                {g ? <span className="fk-lk partial"><Icon n="layers" />{t("library.videos.popGs", { n: g })}</span> : null}
                {kept ? <span className="fk-lk locked"><Icon n="lock" />{t("library.videos.popKept", { n: kept })}</span> : null}
              </span>
            </span><Icon n="chev" /></span>
        ), on: () => go(videosHref({ avatar: h.id, product: pid })) };
      }),
      "-" as const,
      { label: <span className="fk-mi"><Icon n="film" /><span className="grow">{t("library.videos.seeAll")}</span></span>, on: () => go(videosHref({ product: pid })) },
    ], { start: true, cls: "fk-menu" });
  };
  return (
    <button className="fk-pv" onClick={open} aria-haspopup="menu">
      <span className="fk-stack">{l.slice(0, 3).map(({ h }) => <AvBadge key={h.id} h={h} size={22} />)}</span>
      <span className="num">{t("library.videos.nVids", { n })}</span><Icon n="chevd" />
    </button>
  );
}
