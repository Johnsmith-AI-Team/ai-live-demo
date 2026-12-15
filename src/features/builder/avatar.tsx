"use client";

/* ① 主播与声音（原型 v15-s3）：我的 / 公共主播分组（只为好找），按名称和性别找；声音按直播语言过滤；
   声音行原地「调音」。画面怎么播看主播身上有什么：有几件商品有专属片段、背景能不能换（实景跟着视频走），
   每位主播都在右侧写清楚；自己的主播可以「管理短片段」、改背景识别结果。直播中锁定（v15-s7）。 */
import { type CSSProperties, Fragment, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { HOSTS, PRODUCTS, VOICES } from "../../lib/data";
import { lb, m, type Msg, useTx } from "../../lib/i18n";
import { addClipLink, type Clip, clipSecs, dropAsk, dropClipLink, isClone, linksOf, mainClip, prodOf, setGeneral, textOf, voiceOf, whatOf } from "../../lib/model";
import { closeOverlay, openDrawer, openMenu, openModal, toast } from "../../lib/overlay";
import { blankDraft, type HostBg, hostBg, hostOf, now, sceneOf, render, repaint, retrainHost, retrainPct, S, save, trainPct, useVersion } from "../../lib/store";
import { trainAvatarModal } from "../library/train";
import { undoToast } from "../library/kb-ui";
import { playVoice, usePlaying } from "../library/audio";
import { A, type BD, clipProds, clipsOf, clipStats, cloneHosts, cur, type Host, isLive, LANGS, PAIR, publicHosts, setHostBg } from "./data";
import { Select } from "../../components/select";
import { openTimeline } from "../sections/timeline";
import { ClipFrame, ClipTag, ProdImg } from "./art";
import { openClipBind } from "./clip-bind";
import { Room } from "../create/room";
import { hostVars } from "./host-at";
import { go } from "../../lib/router";
import { AvBadge, AvCap, AvFilter, AVF, fkConfirmSwitch, hasFk, HostFoot } from "../fk";
import { AvLocked } from "../fk/mode";

// 原型滑条：拖动时只改旁边的数字，松手（原生 change）才整页重绘
const onRelease = (el: HTMLInputElement | null) => {
  if (el && !el.dataset.rel) { el.dataset.rel = "1"; el.addEventListener("change", () => render()); }
};

type Voice = (typeof VOICES)[number] & { lang?: string };

/* 试听：只亮被点的那个按钮（原型 playVoice(id, btn)） */
let pk: string | null = null;
const pkSubs = new Set<() => void>();
type Tune = { rate?: number; vol?: number };
function play(id: string, key: string, o?: Tune) { pk = key; pkSubs.forEach((f) => f()); playVoice(id, o); }
function usePlayKey(id: string, key: string) {
  const p = usePlaying();
  const k = useSyncExternalStore((f) => { pkSubs.add(f); return () => pkSubs.delete(f); }, () => pk, () => null);
  return p === id && k === key;
}
function VPlay({ id, k, cls, label, o, text }: { id: string; k: string; cls: string; label: string; o?: Tune; text?: string }) {
  const on = usePlayKey(id, k);
  return <button className={`${cls}${on ? " on" : ""}`} onClick={(e) => { e.stopPropagation(); play(id, k, o); }} aria-label={label}><Icon n={on ? "pause" : "play"} />{text ? <span>{text}</span> : null}{text ? <i className="b6-eq" aria-hidden="true"><i /><i /><i /></i> : null}</button>;
}
/** 按当前设置试听：再点一下停 */
function TunePlay({ id, o, text }: { id: string; o: Tune; text: string }) {
  const on = usePlayKey(id, "tune");
  return <button className={`btn sm${on ? " on" : ""}`} onClick={() => play(id, "tune", o)}><Icon n={on ? "pause" : "play"} />{text}</button>;
}

export function SecHead({ title, desc }: { title: string; desc: string }) {
  return <div className="h4"><div><h1>{title}</h1><p>{desc}</p></div><div className="row" /></div>;
}

const LIM = 10;
/** 复刻主播还在训练：先换成同性别的公共主播和默认声音，训练好了再换回来 */
export function swapToPublic(d: BD) {
  const g = hostOf(d.host)?.gender === "M" ? "jordan" : "mia";
  d.host = g; d.voice = PAIR[g] || d.voice; d.voiceManual = false; save(d); render();
  toast(m("builder.av.switchedPublic", { name: hostOf(g)?.name || g }));
}
const lockAv = (d: BD) => { if (isLive(d)) { toast(m("builder.live.lockAv")); return true; } return false; };

/** 片段统计要在清单之前算（原型先出这一节再出清单；清单会触发 Step 5 补商品片段） */
export const avatarStats = (d: BD) => { const h = (hostOf(d.host) || HOSTS[0]!) as Host; return isClone(h) ? clipStats(h.id) : null; };
export function AvatarSection({ d, st }: { d: BD; st: ReturnType<typeof avatarStats> }) {
  const { t, label } = useTx();
  const h = (hostOf(d.host) || HOSTS[0]!) as Host;
  const v = (voiceOf(d.voice) || voiceOf(PAIR[h.id]))! as Voice;
  const match = (x: Host) => (!A.q || x.name.toLowerCase().includes(A.q.toLowerCase())) && (A.g === "all" || x.gender === A.g);
  const tile = (x: Host) => (
    <button key={x.id} className={`b6-k ${d.host === x.id ? "on" : ""}`} title={label(x.name)} onClick={() => setHost(x.id)}>
      <div className={`aph ${x.img ? "" : "tr"}`}>
        {x.img ? <img src={x.img} alt="" loading="lazy" /> : <><Icon n="clock" /><span data-train="">{t("builder.av.training", { n: x.progress ?? 0 })}</span><i className="b6-pg"><i style={{ width: `${x.progress ?? 0}%` }} /></i></>}
        {d.host === x.id && <span className="cm-tick"><Icon n="check" /></span>}
        {isClone(x) && x.img ? <AvBadge hid={x.id} /> : null}
      </div>
      <b>{label(x.name)}</b>
      {/* 复刻 D1：自己的主播标出有复刻视频的商品数 */}
      <span className="b6-km">{isClone(x) ? (x.img && hasFk(x.id) ? <AvCap hid={x.id} /> : x.img ? t("builder.av.noCap") : null) : label(x.style)}</span>
    </button>
  );
  const fkN = cloneHosts().filter((x) => hasFk(x.id)).length;
  const pub = publicHosts().filter(match).filter(() => !AVF.on), mine = cloneHosts().filter(match).filter((x) => !AVF.on || hasFk(x.id));
  const filt = !!A.q || A.g !== "all" || AVF.on;
  // 用视频创建：就地打开训练窗口，开始训练后这场直接换成新主播；放在「我的主播」标题右边，不占一格
  const add = <button key="add" className="btn sm ghost b6-add" onClick={() => runAct("trainAvatar")}><Icon n="plus" />{t("builder.av.fromVideo")}</button>;
  // 每组默认两行（4 列 8 个，宽屏 5 列 10 个），多了点「全部」展开；筛选时全部列出，没有结果的组不出
  const group = (k: string, title: string, l: Host[], lead?: ReactNode) => {
    // 还没有自己的主播时不在这里推：先用通用主播开起来，商品要拿着、穿着讲时再引导（商品步「讲解画面」）
    if (!l.length && (filt || k === "mine")) return null;
    const n = l.length, more = !filt && n > LIM, open = filt || !!A.all[k];
    let items = l;
    const i = l.findIndex((x) => x.id === d.host);
    if (more && !open && i >= LIM) items = [l[i]!, ...l.filter((_, j) => j !== i)];
    return (
      <section className="b6-sec" id={"b6-" + k}>
        <div className="s3-grp"><b className="h-card">{title}</b><span className="b6-n num">{l.length}</span><span className="grow" />
          {more && <button className={`b6-more ${n <= LIM + 2 ? "upto12" : ""}`} aria-expanded={open} onClick={() => { A.all[k] = !open; render(); }}>{open ? t("builder.av.less") : t("builder.av.allN", { n: l.length })}<Icon n="chev" /></button>}
          {!filt ? lead : null}
        </div>
        {l.length ? <div className={`b6-grid ${more && !open ? "clamp" : ""}`}>{items.map(tile)}</div> : null}
      </section>
    );
  };
  // 这场用的主播在哪组，哪组排前面；都不在就有自己的主播时「我的」在前
  const inMine = cloneHosts().some((x) => x.id === d.host), inPub = publicHosts().some((x) => x.id === d.host);
  const order: Array<"mine" | "pub"> = inMine || (!inPub && cloneHosts().length) ? ["mine", "pub"] : ["pub", "mine"];
  const G = { pub: { title: t("builder.av.public"), l: pub, lead: undefined as ReactNode }, mine: { title: t("builder.av.mine"), l: mine, lead: add as ReactNode } };
  const line = d.products.length && d.scripts[d.products[0]!] ? d.scripts[d.products[0]!]!.open : t("builder.av.hi");
  const rate = d.voiceRate || 1, vol = d.voiceVol || 100;
  const mism = h.gender !== v.gender;
  // 右侧预览：这位主播站在这场的场景里（和「画面和贴片」同一套竖屏画面）；背景跟着视频走的自己的主播，就用视频里的背景
  const real = isClone(h) && hostBg(h.id) === "real", scn = real ? "own" : d.scene || "kitchen";
  const talk = usePlayKey(v.id, "stage");
  return (
    <>
      <SecHead title={t("builder.av.title")} desc={t("builder.av.desc")} />
      <div className={`ws b6-av${isLive(d) ? " s7-lockc" : ""}`}>
        <div className="b6-pick">{d.mode === "fk" ? <AvLocked d={d} onNewAi={() => runAct("create")} /> : <>
          <div className="s3-af">
            <div className="search s3-as"><Icon n="search" /><input className="input" placeholder={t("builder.av.search")} value={A.q} onChange={(e) => { A.q = e.target.value; render(); }} onKeyDown={(e) => { if (e.key === "Escape" && A.q) { e.stopPropagation(); A.q = ""; render(); } }} />
              {A.q && <button className="b6-qx" aria-label={t("builder.av.clearSearch")} onClick={() => { A.q = ""; render(); }}><Icon n="close" /></button>}</div>
            <div className="seg sm">{([["all", "all"], ["F", "female"], ["M", "male"]] as const).map(([k, n]) => <button key={k} aria-pressed={A.g === k} onClick={() => { A.g = k; render(); }}>{t("builder.av." + n)}</button>)}</div>
            <AvFilter n={fkN} />
            <span className="grow" />
            <a className="link small" href="#/avatars/looks">{t("builder.av.manage")}</a>
          </div>
          {filt && !pub.length && !mine.length ? (
            <div className="b6-none"><Icon n="search" /><b>{t("builder.av.noMatch")}</b><button className="btn sm" onClick={() => { A.q = ""; A.g = "all"; AVF.on = false; render(); }}>{t("builder.av.clearFilter")}</button></div>
          ) : <>{order.map((k) => <Fragment key={k}>{group(k, G[k].title, G[k].l, G[k].lead)}</Fragment>)}</>}
        </>}</div>
        <aside className="card insp b6-insp">
          <div className={`b6-stage b6-room${talk ? " on" : ""}`}>
            <div className="b6-phn" key={h.id + scn} data-room="hero">
              <Room id={scn} fmt="p" host={h.img ? h.id : null} at={h.id === d.host ? hostVars(d) : undefined} />
              {h.img ? <span className="b6-sub" data-no-i18n="1">{line}</span> : <div className="avph" data-train=""><Icon n="clock" /><span>{t("builder.av.training", { n: h.progress ?? 0 })}</span></div>}
            </div>
            <div className="b6-ctx">
              {real ? <span className="s4-chip b6-scn"><Icon n="lock" /><b>{t("builder.av.bgReal")}</b></span>
                : <button type="button" className="s4-chip b6-scn" onClick={() => go(`#/builder/${d.id}/visuals`)}><Icon n="image" /><b>{label(sceneOf(scn)?.name || scn)}</b></button>}
              <span className="grow" />
              {h.img ? <VPlay id={v.id} k="stage" cls="s4-chip b6-lis" label={t("builder.av.previewAv")} text={t("builder.av.listen")} /> : null}
            </div>
          </div>
          <div className="b6-who"><b>{label(h.name)}</b><span className="muted small">{label(h.style)}</span></div>
          {mism && <div className="notice danger b6-n"><Icon n="alert" /><div className="grow"><b>{t("builder.av.mismatch")}</b></div><button className="btn sm" onClick={pair}>{t("builder.av.usePaired")}</button></div>}
          {h.status !== "Ready" && <div className="notice warn b6-n" data-train=""><Icon n="clock" /><div className="grow"><b>{t("builder.av.stillTraining", { n: h.progress ?? 0 })}</b>{` ${t("builder.av.needed")}`}</div><button className="btn sm" onClick={() => swapToPublic(d)}>{t("builder.av.usePublic")}</button></div>}
          <div className="b6-vw">
            <div className="b6-vh small muted between"><span>{t("builder.av.voice")}</span><span>{label(d.liveLang || "English")}</span></div>
            <div className={`b6-v ${A.vopen ? "open" : ""}`}>
              <VPlay id={v.id} k="row" cls="vplay" label={t("builder.av.playVoice")} o={{ rate, vol }} />
              <b className="grow ellipsis" title={label(v.name)}>{label(v.name)}</b>
              {(rate !== 1 || vol !== 100) && <span className="s3-tv num">{`${rate.toFixed(1)}× · ${vol}%`}</span>}
              <button className={`btn sm ghost ${A.tune ? "on" : ""}`} aria-expanded={A.tune} onClick={() => { A.tune = !A.tune; A.vopen = false; render(); }}>{t("builder.av.tune")}</button>
              <button className="btn sm" aria-expanded={A.vopen} onClick={() => { A.vopen = !A.vopen; A.tune = false; A.vlang = null; A.vq = ""; render(); }}>{t("builder.av.change")}</button>
            </div>
            {A.tune && (
              <div className="s3-tune">
                <label><span>{t("builder.av.speed")}</span><input type="range" min="0.5" max="2" step="0.1" value={rate} onChange={(e) => { d.voiceRate = Number(e.target.value); save(d); repaint(); }} ref={onRelease} /><b className="num">{`${rate.toFixed(1)}×`}</b></label>
                <label><span>{t("builder.av.volume")}</span><input type="range" min="50" max="120" step="5" value={vol} onChange={(e) => { d.voiceVol = Number(e.target.value); save(d); repaint(); }} ref={onRelease} /><b className="num">{`${vol}%`}</b></label>
                <div className="row">
                  <TunePlay id={v.id} o={{ rate, vol }} text={t("builder.av.playTuned")} />
                  <button className="btn sm ghost" disabled={rate === 1 && vol === 100} onClick={() => { delete d.voiceRate; delete d.voiceVol; save(d); render(); }}>{t("builder.av.reset")}</button>
                </div>
                {rate !== 1 && d.products.some((p) => /⟦c:/.test(textOf(d.scripts[p]))) && (
                  <div className="s3-rateN"><Icon n="info" /><span className="grow">{t("builder.av.rateTl")}</span><button className="btn xs" onClick={() => openTimeline(d.products.find((p) => /⟦c:/.test(textOf(d.scripts[p]))))}><Icon n="layers" />{t("scripts.timeline")}</button></div>
                )}
              </div>
            )}
            {A.vopen && <VoicePop d={d} h={h} />}
          </div>
          <HostCaps d={d} h={h} own={!!st} />
        </aside>
      </div>
    </>
  );
}

/** 这位主播的画面：几件商品有专属片段、背景能不能换。两张小卡并排；自己的主播点卡片管理片段、改背景识别结果 */
function HostCaps({ d, h, own }: { d: BD; h: Host; own: boolean }) {
  const { t } = useTx();
  const bgRef = useRef<HTMLButtonElement>(null);
  const cp = own ? clipProds(h.id) : new Set<string>(), n = cp.size;
  const inLive = d.products.filter((p) => cp.has(p)).length;
  const bg = hostBg(h.id) || "green", man = !!S.hostBg?.[h.id];
  // 从「画面和贴片」点「去改主播」过来：背景这张卡亮一下
  useEffect(() => {
    if (!A.bgGo) return; A.bgGo = false;
    const el = bgRef.current; if (!el) return;
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse");
  });
  const pick = (k: HostBg) => { if (k === bg) return; setHostBg(h.id, k); render(); toast(m(k === "green" ? "builder.av.bgToGreen" : "builder.av.bgToReal")); };
  const bgMenu = (el: Element) => openMenu(el, (["green", "real"] as const).map((k) => ({
    on2: bg === k, on: () => pick(k),
    label: <span className="b6-bgm"><span className="b6-bgi" data-bg={k}><Icon n={k === "real" ? "lock" : "image"} /></span><span className="grow"><b>{t("builder.av.bgHow." + k)}</b><i>{t("builder.av.bgOpt." + k)}</i></span>{bg === k ? <Icon n="check" /> : null}</span>,
  })), { cls: "b6-bgmenu" });
  const film = own ? (n ? t("builder.av.capN", { n }) : t("builder.av.cap0")) : t("builder.av.capPub");
  const filmSub = !own ? t("builder.av.capPubSub") : !n ? t("builder.av.cap0Sub") : d.products.length ? t("builder.av.capLive", { k: inLive, m: d.products.length }) : t("builder.av.capNSub");
  const body = (ic: string, title: string, sub: string, act?: string) => (
    <>
      <span className="b6-ci" key={ic}><Icon n={ic} /></span>
      {act ? <span className="b6-cact">{act}<Icon n="chev" /></span> : null}
      <b>{title}</b><span className="small muted">{sub}</span>
    </>
  );
  const bgBody = body(bg === "real" ? "lock" : "image", t(bg === "real" ? "builder.av.bgReal" : "builder.av.bgGreen"),
    own ? `${t("builder.av.bgHow." + bg)} · ${t(man ? "builder.av.bgMan" : "builder.av.bgAuto")}` : t("builder.av.bgPub"), own ? t("builder.av.bgFix") : undefined);
  return (
    <div className="b6-caps">
      {own
        ? <button type="button" className="b6-cap" data-k="film" onClick={() => openClips()}>{body("film", film, filmSub, t("builder.av.manageShort"))}<HostFoot hid={h.id} /></button>
        : <div className="b6-cap" data-k="film">{body("film", film, filmSub)}</div>}
      {own
        ? <button type="button" ref={bgRef} className="b6-cap" data-bg={bg} aria-haspopup="menu" onClick={(e) => bgMenu(e.currentTarget)}>{bgBody}</button>
        : <div className="b6-cap" data-bg={bg}>{bgBody}</div>}
    </div>
  );
}

/** 收藏过的声音在选声音时排前面 */
const fav = (id: string) => ((S.favVoices as string[] | undefined) || []).includes(id);
function VoicePop({ d, h }: { d: BD; h: Host }) {
  const { t, label } = useTx();
  const lang = A.vlang || d.liveLang || "English";
  let list = (VOICES as Voice[]).filter((x) => x.lang === lang);
  const none = !list.length; if (none) list = (VOICES as Voice[]).slice();
  const pr = PAIR[h.id];
  list = list.filter((x) => !A.vq || x.name.toLowerCase().includes(A.vq.toLowerCase()))
    .sort((a, b) => Number(b.id === pr) - Number(a.id === pr) || Number(fav(b.id)) - Number(fav(a.id)) || Number(a.gender !== h.gender) - Number(b.gender !== h.gender));
  return (
    <div className="card b6-pop" ref={fitPop}>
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
            {x.id === pr ? <span className="ptag"><Icon n="link" />{t("builder.av.paired")}</span> : fav(x.id) ? <span className="ptag b6-fav">{t("builder.av.favTag")}</span> : h.gender !== x.gender ? <span className="ptag b6-off">{t("builder.av.noMatchTag")}</span> : null}
            {d.voice === x.id && <span className="nm ok"><Icon n="check" /></span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 选择声音浮层正好盖住上面的主播大图（不露半张脸、不被截断）；Esc、点外面收起 */
let popOff: (() => void) | null = null;
function fitPop(el: HTMLDivElement | null) {
  popOff?.(); popOff = null;
  if (!el) return;
  const vw = el.parentElement, st = el.closest(".b6-insp")?.querySelector(".b6-stage");
  if (vw && st) el.style.height = `${Math.max(300, vw.getBoundingClientRect().top - st.getBoundingClientRect().top - 8)}px`;
  const close = () => { A.vopen = false; render(); };
  const down = (e: PointerEvent) => { if (vw && !vw.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(".menu, .select-pop, [role=listbox]")) close(); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  document.addEventListener("pointerdown", down, true); document.addEventListener("keydown", key);
  popOff = () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key); };
}

/* ---------- 换主播、换声音 ---------- */
function pair() { const d = cur(); if (!d || lockAv(d)) return; d.voice = PAIR[d.host!] || d.voice; d.voiceManual = false; save(d); render(); }
function pick(id: string) { const d = cur(); if (!d || lockAv(d)) return; d.voice = id; d.voiceManual = id !== PAIR[d.host!]; save(d); A.vopen = false; render(); }
/* 换主播（会议 6.7）：片段存在主播身上，换回来全都在，所以不拦；换完一条提示说清这场的结果，能撤销 */
type Snap = { host: string | null; voice: string | null; voiceManual?: boolean; scene: string; sceneWas?: string };
const snap = (d: BD): Snap => ({ host: d.host, voice: d.voice, voiceManual: d.voiceManual, scene: d.scene, sceneWas: d.sceneWas });
/** 这场里有这位主播片段的商品 */
const withClips = (d: BD, hid: string | null) => { const h = hostOf(hid || ""); if (!h || !isClone(h)) return new Set<string>(); const s = clipProds(h.id); return new Set(d.products.filter((p) => s.has(p))); };
const setHostBase = (d: BD, id: string, keepVoice = false) => {
  const was = snap(d), before = withClips(d, d.host);
  d.host = id; if (PAIR[id] && !keepVoice) { d.voice = PAIR[id]!; d.voiceManual = false; }
  save(d); render(); switchNote(d, was, before);
};
function switchNote(d: BD, was: Snap, before: Set<string>) {
  const after = withClips(d, d.host), name = lb(hostOf(d.host)?.name || "");
  const lost = [...before].filter((p) => !after.has(p)).length, gain = [...after].filter((p) => !before.has(p)).length;
  const bits: Msg[] = [];
  if (lost) bits.push(m("builder.av.swLost", { n: lost }));
  if (gain) bits.push(m("builder.av.swGain", { n: gain, name }));
  if (d.scene !== was.scene) bits.push(d.scene === "own" ? m("builder.av.swBgOwn", { name }) : m("builder.av.swBgBack"));
  if (!bits.length) return;
  undoToast(bits.flatMap((b, i) => (i ? [m("builder.av.swSep"), b] : [b])), () => {
    Object.assign(d, was); save(d); render(); toast(m("builder.av.swUndone", { name: lb(hostOf(was.host || "")?.name || "") }));
  });
}
let pendingHost: string | null = null;
/** 手动选过声音时换主播：问一句用哪个声音（这是真要选的，不是提醒） */
function HostModal() {
  useVersion();
  const { t, label } = useTx();
  const d = cur(); if (!d || !pendingHost) return null;
  const to = hostOf(pendingHost)!;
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
  const d = cur(); if (!d || d.host === id || lockAv(d) || d.mode === "fk") return;
  // 复刻 D1：用了复刻视频的商品换主播后会变回 AI 主播，先问一句
  if (fkConfirmSwitch(d, id, () => setHostGo(d, id))) return;
  setHostGo(d, id);
}
function setHostGo(d: BD, id: string) {
  pendingHost = id;
  if (d.voiceManual && PAIR[id] && PAIR[id] !== d.voice) return openModal(() => <HostModal />, "sm");
  setHostBase(d, id); pendingHost = null;
}
function hostOk(mode: string) {
  const d = cur(), id = pendingHost; pendingHost = null; closeOverlay(); if (!d || !id) return;
  setHostBase(d, id, mode === "keep");
}
registerAction("setHost", setHost);
registerAction("s3Pair", pair);
registerAction("s3Pick", pick);
registerAction("voice", (id) => play(id, "act"));

/* ---------- 片段库（宽抽屉：左边按「在哪播」导航，右边一屏紧凑网格） ----------
   一段片段的过程：上传中 → 待训练 →（提交训练）训练中 → 审核中 → 已就绪；训练失败写原因，可重新训练。
   原型里没有真上传和训练：进度按时间模拟，刷新后照样接着走。 */
// f 左边选中的一项：all 全部 / unlinked 没关联商品 / gen 通用片段 / p:商品；more 展开「还没有片段」的商品
const C = { f: "all", v: 0, pv: "", opt: false, hid: "", q: "", more: false };
/** 片段库对应的主播：从「主播」页打开时是那位主播，从配置页打开时是这场的主播 */
const libHost = () => hostOf(C.hid || cur()?.host || "");
/** 从「主播」页打开时没有直播：用一份只用来画画面的草稿（场景按主播背景） */
const LIBD = new Map<string, BD>();
function libDraft(hid: string): BD {
  const real = cur(); if (real && real.host === hid) return real;
  let d = LIBD.get(hid);
  if (!d) { d = blankDraft({ id: "_lib_" + hid, host: hid, sample: false }) as BD; LIBD.set(hid, d); }
  d.scene = hostBg(hid) === "real" ? "own" : "kitchen";
  return d;
}
// 片段库只重画抽屉，不刷新整页（与原型 clipsRedraw 一致）
const clipSubs = new Set<() => void>();
const redrawClips = () => { C.v++; clipSubs.forEach((f) => f()); };
const useClipsV = () => useSyncExternalStore((f) => { clipSubs.add(f); return () => { clipSubs.delete(f); }; }, () => C.v, () => 0);
const ST_CLS: Record<Clip["st"], string> = { ready: "ok", review: "todo", failed: "warn", notcloned: "muted-d", uploading: "todo", training: "todo" };
const busy = (c: Clip) => c.st === "uploading" || c.st === "training" || c.st === "review";
const linkP = (c: Clip) => linksOf(c).filter((k) => k.startsWith("p:")).map((k) => k.slice(2));
const inF = (c: Clip, f: string) => f === "all" || (f === "unlinked" ? c.st === "ready" && !linksOf(c).length && !c.general : f === "training" ? busy(c) : f === "gen" ? !!c.general : f.startsWith("p:") ? linkP(c).includes(f.slice(2)) : c.st === f);
// 要处理的排前面：刚上传、待训练、失败、训练中，最后是能用的
const RANK: Record<Clip["st"], number> = { uploading: 0, notcloned: 1, failed: 2, training: 3, review: 3, ready: 4 };
const nameOf = (c: Clip) => c.name.replace(/\.(mp4|mov)$/i, "");

/* 模拟进度：上传约 3 秒，训练约 8 秒，审核约 3 秒（界面上按真实时长显示剩余时间） */
let pumpT: ReturnType<typeof setInterval> | null = null;
function pump() {
  if (pumpT) return;
  pumpT = setInterval(() => {
    const h = libHost();
    const l = h ? clipsOf(h.id) : [];
    let live = false, done = 0;
    l.forEach((c) => {
      if (c.st === "uploading") { c.pg = Math.min(100, (c.pg || 0) + 16 + Math.random() * 10); if (c.pg >= 100) { c.st = "notcloned"; delete c.pg; } else live = true; }
      else if (c.st === "training" && c.auto) { c.pg = Math.min(100, (c.pg || 0) + 5 + Math.random() * 4); if (c.pg >= 100) { c.st = "review"; c.pg = 0; } live = true; }
      else if (c.st === "review" && c.auto) { c.pg = (c.pg || 0) + 18; if (c.pg >= 100) { c.st = "ready"; delete c.pg; delete c.auto; done++; } else live = true; }
    });
    if (done) toast(m("builder.clips.readyN", { n: done }));
    save(); redrawClips();
    if (!live && pumpT) { clearInterval(pumpT); pumpT = null; }
  }, 500);
}

function ClipsDrawer() {
  useClipsV(); useVersion();
  const { t, label } = useTx();
  const h = libHost(); if (!h) return null;
  const d = libDraft(h.id), l = clipsOf(h.id);
  if (l.some((c) => c.st === "uploading" || c.auto)) pump();
  const cnt = (k: string) => l.filter((c) => inF(c, k)).length;
  const used = l.reduce((a, c) => a + c.mb, 0) / 1024;
  const pv = C.pv === "main" ? mainClip(h.id) : l.find((c) => c.id === C.pv);
  // 左边的商品：这场的商品按讲的顺序，再是别的有片段的商品；从「主播」页打开时没有直播，只列有片段的商品
  const live = C.hid ? [] : d.products.filter((p) => prodOf(p));
  const rest = [...new Set(l.flatMap(linkP))].filter((p) => !live.includes(p) && prodOf(p));
  // 选中的商品已经不在左边了（片段都解除了关联）：回到全部
  const f = C.f.startsWith("p:") && ![...live, ...rest].includes(C.f.slice(2)) ? "all" : C.f;
  const prod = f.startsWith("p:") ? prodOf(f.slice(2)) : undefined;
  const q = C.q.trim().toLowerCase();
  const hit = (c: Clip) => !q || [c.name, whatOf(c), ...linkP(c).map((p) => prodOf(p)?.name || "")].some((x) => x.toLowerCase().includes(q));
  const shown = l.filter((c) => inF(c, f) && hit(c)).sort((x, y) => RANK[x.st] - RANK[y.st]);
  // 还不能用的单独一组放最上面，下面那组卡片就都一个样
  const need = shown.filter((c) => c.st !== "ready"), ok = shown.filter((c) => c.st === "ready");
  const todo = need.filter((c) => c.st === "notcloned");
  // 这场的商品：有片段的直接列，没片段的收起来
  const has = live.filter((p) => cnt("p:" + p)), none = live.filter((p) => !cnt("p:" + p));
  const moreOn = C.more || (!!prod && none.includes(prod.id));
  const reopen = () => { const k = C.f; openClips(C.hid || undefined); C.f = k; };
  const pick = () => { if (prod) openClipBind("p:" + prod.id, { d, back: reopen }); };
  const mainOn = !setGeneral(h.id);
  // 从片段这头关联商品时列哪些：有直播列这场的，没有就列全部商品
  const linkable = live.length ? live : PRODUCTS.map((p) => p.id);
  const nav = (k: string, ic: ReactNode, text: ReactNode, n?: number | string, cls = "") => (
    <button key={k} className={`s3-ni ${cls}`} aria-current={f === k ? "true" : undefined} onClick={() => { C.f = k; C.q = ""; redrawClips(); }}>
      {ic}<span className="grow ellipsis">{text}</span>{n !== undefined ? <i className="num">{n}</i> : null}
    </button>
  );
  const pnav = (pid: string) => { const p = prodOf(pid)!, n = cnt("p:" + pid); return nav("p:" + pid, <ProdImg p={p} cls="s3-npi" />, <span data-no-i18n="1">{p.name}</span>, n || undefined, n ? "" : "none"); };
  const files = (e: { dataTransfer: DataTransfer }) => [...e.dataTransfer.types].includes("Files");
  const card = (c: Clip, i: number) => <ClipCard key={c.id} d={d} c={c} i={i} prods={linkable} gv={f === "gen"} at={prod?.id} />;
  return (
    <div className="s3-clips" data-drop-t={t("builder.clips.dropHere")}
      onDragOver={(e) => { if (!files(e)) return; e.preventDefault(); e.currentTarget.dataset.drop = "1"; }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) delete e.currentTarget.dataset.drop; }}
      onDrop={(e) => { if (!files(e)) return; e.preventDefault(); delete e.currentTarget.dataset.drop; upload([...e.dataTransfer.files].filter((x) => /\.mp4$/i.test(x.name)).map((x) => x.name)); }}>
      <div className="drawer-h s3-lh">
        <div className="grow"><h2>{t("builder.clips.title", { name: label(h.name) })}</h2><p>{t("builder.clips.sub")}</p></div>
        <button className="btn primary" onClick={() => upload()}><Icon n="upload" />{t("builder.clips.upload")}</button>
        <button className="btn icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className="s3-lib">
        <aside className="s3-side">
          <nav className="s3-nav">
            {nav("all", <Icon n="film" />, t("builder.clips.nav.all"), l.length)}
            {nav("unlinked", <Icon n="link" />, t("builder.clips.nav.unlinked"), cnt("unlinked"))}
            {nav("gen", <Icon n="layers" />, t("builder.clips.general"))}
            {live.length ? <p className="s3-nl">{t("builder.clips.nav.live")}</p> : null}
            {has.map(pnav)}
            {none.length ? (
              <button className="s3-ni s3-nmore" aria-expanded={moreOn} onClick={() => { C.more = !moreOn; if (!C.more && prod && none.includes(prod.id)) C.f = "all"; redrawClips(); }}>
                <Icon n="chevd" /><span className="grow ellipsis">{t("builder.clips.moreProds", { n: none.length })}</span>
              </button>
            ) : null}
            {moreOn ? none.map(pnav) : null}
            {rest.length ? <><p className="s3-nl">{t(live.length ? "builder.clips.nav.other" : "builder.clips.nav.prods")}</p>{rest.map(pnav)}</> : null}
          </nav>
          <div className="s3-sf">
            <div className="s3-tv" data-train="">
              <span className="s3-sfl">{t("builder.clips.main")}</span>
              <button className="btn xs ghost" onClick={replaceMain}>{t("builder.clips.swap")}</button>
              <b className="ellipsis">{mainVid(h.id, t)}</b>
              <span className="ellipsis">{t("builder.av.bgHow." + (hostBg(h.id) || "real"))}{h.status !== "Ready" && S.retrain && (S.retrain as Record<string, unknown>)[h.id] ? <span className="s3-rt">{" · " + t("builder.clips.retraining", { n: retrainPct(h.id) })}</span> : null}</span>
            </div>
            <div className="s3-cap"><div className="s3-meter"><i style={{ width: `${Math.min(100, (used / 5) * 100)}%` }} /></div><span>{t("builder.clips.store", { gb: used.toFixed(1) })}</span></div>
          </div>
        </aside>
        <section className="s3-pane">
          <div className="s3-ph">
            {prod ? <ProdImg p={prod} cls="s3-phi" /> : null}
            <div className="grow">
              <h3>{prod ? <span data-no-i18n="1">{prod.name}</span> : f === "gen" ? t("builder.clips.general") : f === "all" || f === "unlinked" ? t("builder.clips.nav." + f) : t("builder.clips.f." + f)}</h3>
              {f === "gen" || f === "unlinked" ? <p>{t(f === "gen" ? "builder.clips.genSub" : "builder.clips.looseSub")}</p> : null}
            </div>
            {f === "gen" || !cnt(f) ? null : <div className="search s3-q"><Icon n="search" /><input className="input sm" placeholder={t("builder.clips.search")} value={C.q} onChange={(e) => { C.q = e.target.value; redrawClips(); }} /></div>}
            {/* 会议议题 1.2：按名字批量匹配片段和商品，片段在主播身上管 */}
            {live.length && (f === "all" || f === "unlinked") ? <button className="btn sm" onClick={() => runAct("s5Match:clips")}><Icon n="wand" />{t("builder.clips.autoMatch")}</button> : null}
            {prod && cnt(f) ? <button className="btn sm" onClick={pick}><Icon n="link" />{t("builder.clips.linkTo")}</button> : null}
          </div>
          <div className="s3-pb">
            {f === "gen" ? (
              <>
                <div className="s3-cgrid" key="gen"><MainCard d={d} hid={h.id} on={mainOn} />{shown.map(card)}</div>
                <p className="s3-how"><Icon n="info" />{t("builder.clips.genHow")}</p>
              </>
            ) : shown.length ? (
              <>
                {need.length ? (
                  <>
                    <div className="s3-sh">
                      <b>{t("builder.clips.secTodo")}</b><i className="num">{need.length}</i><span className="grow" />
                      {todo.length ? <button className={`btn xs ghost ${C.opt ? "on" : ""}`} aria-expanded={C.opt} onClick={() => { C.opt = !C.opt; redrawClips(); }}><Icon n="settings" />{t("builder.clips.opts")}</button> : null}
                      {todo.length > 1 ? <button className="btn xs" title={t("builder.clips.todoEta", { n: Math.max(5, todo.length * 4) })} onClick={() => train(todo.map((c) => c.id))}>{t("builder.clips.trainAll")}</button> : null}
                    </div>
                    {C.opt && todo.length ? (
                      <div className="s3-optrow">
                        {(["key", "sync", "multi"] as const).map((k) => (
                          <label key={k} className="row s3-opt"><input type="checkbox" defaultChecked={!!((S.clipOpts as Record<string, boolean>) || {})[k]} onChange={(e) => { S.clipOpts = Object.assign({}, S.clipOpts, { [k]: e.target.checked }); save(); }} />{t("builder.clips.opt." + k)}</label>
                        ))}
                      </div>
                    ) : null}
                    <div className="s3-cgrid">{need.map(card)}</div>
                  </>
                ) : null}
                {need.length && ok.length ? <div className="s3-sh"><b>{t("builder.clips.secReady")}</b><i className="num">{ok.length}</i></div> : null}
                {ok.length ? <div className="s3-cgrid" key={f}>{ok.map(card)}</div> : null}
              </>
            ) : q ? <p className="s3-none">{t("builder.clips.noMatch", { q: C.q.trim() })}</p>
              : prod ? <div className="s3-empty"><ProdImg p={prod} cls="s3-ei" /><b>{t("builder.clips.gNone")}</b><p>{t("builder.clips.gEmpty")}</p><button className="btn sm" onClick={pick}><Icon n="link" />{t("builder.clips.linkTo")}</button></div>
              : f === "all" ? <div className="s3-empty"><span className="s3-ei"><Icon n="upload" /></span><b>{t("builder.clips.gNone")}</b><p>{t("builder.clips.upHint")}</p><button className="btn sm primary" onClick={() => upload()}><Icon n="upload" />{t("builder.clips.upload")}</button></div>
              : <p className="s3-none">{t("builder.clips.none")}</p>}
          </div>
        </section>
      </div>
      {pv ? <ClipPreview d={d} c={pv} list={shown.filter((x) => x.st !== "uploading")} /> : null}
    </div>
  );
}

/** 训练视频：没设通用片段时就播它（会议 6.9）。只出现在「通用片段」里，和设成通用的那段并排，哪段在用一眼能看出来 */
function MainCard({ d, hid, on }: { d: BD; hid: string; on: boolean }) {
  const { t } = useTx();
  const c = mainClip(hid);
  return (
    <div className={`s3-clip st-ready s3-mainc ${on ? "on" : ""}`}>
      <button className="s3-cth" onClick={() => { C.pv = "main"; redrawClips(); }} aria-label={t("builder.clips.preview")}>
        <span className="s3-cfr"><ClipFrame d={d} c={c} t={1} /></span>
        <span className="s3-cplay"><Icon n="play" /></span>
        <span className="s3-cst muted-d"><Icon n="video" />{t("builder.clips.main")}</span>
        <span className="s3-cdur num">{c.dur}</span>
      </button>
      <div className="s3-cn"><b className="ellipsis" title={c.name} data-no-i18n="1">{nameOf(c)}</b></div>
      <div className="s3-cact">
        {on ? <span className="s3-cdef"><Icon n="check" />{t("builder.clips.mainDefault")}</span>
          : <button className="btn xs" onClick={() => { clipsOf(hid).forEach((x) => { delete x.general; }); save(); redrawClips(); toast(m("builder.clips.mainBack")); }}>{t("builder.clips.useMain")}</button>}
      </div>
    </div>
  );
}
/** 从片段这头关联商品：点一下关联，再点一下取消 */
function linkMenu(el: Element, c: Clip, prods: string[]) {
  openMenu(el, prods.filter((pid) => prodOf(pid)).map((pid) => {
    const p = prodOf(pid)!, on = linkP(c).includes(pid);
    return { label: <span className="s3-lm"><ProdImg p={p} cls="s3-lmi" /><span data-no-i18n="1">{p.name}</span>{on ? <Icon n="check" /> : null}</span>,
      on: () => { if (on) dropClipLink(c, "p:" + pid); else addClipLink(c, "p:" + pid); save(); redrawClips(); toast(m(on ? "builder.clips.unlinkedFrom" : "builder.clips.linkedTo", { name: p.name })); } };
  }), { cls: "s3-lmenu", start: true });
}
function ClipCard({ d, c, i, prods, gv, at }: { d: BD; c: Clip; i: number; prods: string[]; gv: boolean; at?: string }) {
  const { t } = useTx();
  const lk = linksOf(c), p = c.pid ? prodOf(c.pid) : undefined;
  const pg = Math.round(c.tr ? trainPct() : c.pg || 0);
  const stTxt = c.st === "uploading" ? t("builder.clips.upPct", { n: pg }) : c.st === "training" ? t("builder.clips.trainPct", { n: pg }) : t("builder.clips.f." + c.st);
  // 名字下面一行：能用的写它在哪播，别的写现在卡在哪
  const sub = c.st === "failed" ? <span className="s3-cwhy">{c.why === "Face not clear in 0:12–0:18" ? t("builder.clips.whyFace") : c.why}</span>
    : c.st === "training" ? <span>{c.tr ? t("builder.clips.withHost") : t("builder.clips.left", { n: Math.max(1, Math.ceil(((100 - pg) / 100) * 12)) })}</span>
    : c.st === "review" ? <span>{t("builder.clips.reviewing")}</span>
    : c.st === "notcloned" || c.st === "uploading" ? <span>{t("builder.clips.notTrained")}</span>
    : c.general ? (gv ? null : <span>{t("builder.clips.general")}</span>)
    : p ? <button className="s3-cp" onClick={(e) => linkMenu(e.currentTarget, c, prods)}><ProdImg p={p} cls="s3-cpi" /><span className="ellipsis" data-no-i18n="1">{p.name}</span>{lk.length > 1 ? <i className="num">{`+${lk.length - 1}`}</i> : null}</button>
    : lk[0] ? <span>{t("builder.clips.k" + lk[0].slice(0, 1))}</span>
    : <button className="s3-cp s3-cadd" onClick={(e) => linkMenu(e.currentTarget, c, prods)}><Icon n="plus" />{t("builder.clips.linkProd")}</button>;
  const op = (o: string) => () => clipOp(o, c.id);
  // 名字下面那行就是「在哪播」，点它改关联的商品。还不能用的片段各带一个同样大小的按钮，其余操作都在「⋯」里
  const act = c.st === "uploading" ? <button className="btn xs" onClick={op("del")}>{t("builder.clips.cancelUp")}</button>
    : c.st === "notcloned" ? <button className="btn xs" onClick={() => train([c.id])}>{t("builder.clips.clone")}</button>
    : c.st === "failed" ? <button className="btn xs" onClick={op("retry")}>{t("builder.clips.retry")}</button>
    : c.st === "training" && !c.tr ? <button className="btn xs" onClick={op("withdraw")}>{t("builder.clips.cancelTrain")}</button>
    : c.st === "review" ? <button className="btn xs" onClick={op("withdraw")}>{t("builder.clips.withdraw")}</button>
    : gv && c.general ? <span className="s3-cdef"><Icon n="check" />{t("builder.clips.mainDefault")}</span> : null;
  const mi = (n: string, text: string, danger?: boolean) => <span className="s5-mi" style={danger ? { color: "var(--danger)" } : undefined}><Icon n={n} /><span>{text}</span></span>;
  const more = (e: { currentTarget: Element }) => { const el = e.currentTarget; openMenu(el, [
    ...(c.st !== "uploading" ? [{ label: mi("play", t("builder.clips.preview")), on: () => { C.pv = c.id; redrawClips(); } }] : []),
    ...(c.st === "ready" && !c.general ? [{ label: mi("link", t("builder.clips.linkProd")), on: () => linkMenu(el, c, prods) }] : []),
    ...(at && linkP(c).includes(at) ? [{ label: mi("close", t("builder.clips.unlinkHere")), on: () => { dropClipLink(c, "p:" + at); save(); redrawClips(); toast(m("builder.clips.unlinkedFrom", { name: prodOf(at)?.name || "" })); } }] : []),
    ...(c.st === "ready" ? [{ label: mi("layers", t(c.general ? "builder.clips.unsetGeneral" : "builder.clips.setGeneral")), on: op("general") }] : []),
    "-" as const,
    { label: mi("trash", t("builder.clips.del"), true), on: op("del") },
  ], { start: true }); };
  return (
    <div className={`s3-clip st-${c.st}`} style={{ "--i": Math.min(i, 14) } as CSSProperties}>
      <button className="s3-cth" disabled={c.st === "uploading"} onClick={() => { C.pv = c.id; redrawClips(); }} aria-label={t("builder.clips.preview")}>
        <span className="s3-cfr"><ClipFrame d={d} c={c} t={Math.min(2, clipSecs(c) / 3)} pid={c.pid} /></span>
        {c.st !== "uploading" ? <span className="s3-cplay"><Icon n="play" /></span> : null}
        {/* 能用是常态，不挂标签；只有还不能用的才写状态 */}
        {c.st !== "ready" ? <span className={`s3-cst ${ST_CLS[c.st]}`}>{busy(c) ? <i className="s3-spin" /> : <i className="s3-dot" />}{stTxt}</span> : null}
        {c.general && gv ? <span className="s3-cgen">{t("builder.clips.general")}</span> : null}
        <span className="s3-cdur num">{c.dur}</span>
        {busy(c) ? <span className="s3-cpg"><i style={{ width: `${c.st === "review" ? 100 : pg}%` }} className={c.st === "review" ? "rv" : ""} /></span> : null}
      </button>
      <div className="s3-cn"><b className="ellipsis" title={c.name} data-no-i18n="1">{nameOf(c)}</b><button className="btn xs icon ghost" aria-label={t("scripts.more")} onClick={more}><Icon n="more" /></button></div>
      {sub ? <span className="s3-csub">{sub}</span> : null}
      {act || c.st !== "ready" ? <div className="s3-cact">{act}</div> : null}
    </div>
  );
}

/* 预览：抽屉里放大播放；←/→ 换一段，空格播放暂停，Esc 关 */
function ClipPreview({ d, c, list }: { d: BD; c: Clip; list: Clip[] }) {
  const { t } = useTx();
  const [st, setSt] = useState({ id: c.id, t: 0, on: true });
  const cur0 = st.id === c.id ? st : { id: c.id, t: 0, on: true };
  const dur = clipSecs(c);
  const close = () => { C.pv = ""; redrawClips(); };
  const go = (k: number) => { const i = list.findIndex((x) => x.id === c.id), n = list[(i + k + list.length) % list.length]; if (n) { C.pv = n.id; redrawClips(); } };
  useEffect(() => {
    if (!cur0.on) return;
    const iv = setInterval(() => setSt((s) => (s.id !== c.id ? { id: c.id, t: 0, on: true } : { ...s, t: s.t + 0.1 >= dur ? 0 : s.t + 0.1 })), 100);
    return () => clearInterval(iv);
  }, [cur0.on, c.id, dur]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.("input,textarea");
      if (typing && e.key !== "Escape") return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (typing) { (typing as HTMLElement).blur(); return; } close(); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); go(e.key === "ArrowLeft" ? -1 : 1); }
      else if (e.key === " ") { e.preventDefault(); setSt((s) => ({ ...s, id: c.id, on: !s.on })); }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  });
  const lk = linksOf(c);
  return (
    <div className="s3-pv" onClick={close}>
      <div className="s3-pvb" onClick={(e) => e.stopPropagation()}>
        <button className="btn sm icon ghost s3-pvx" onClick={close} aria-label={t("common.close")} title="Esc"><Icon n="close" /></button>
        <div className="s3-pvs">
          <div className="s4-stage s3-pvst"><div className="s4-bg"><ClipFrame d={d} c={c} t={cur0.t} pid={c.pid} /></div><ClipTag c={c} t={cur0.t} /></div>
          {list.length > 1 ? <><button className="s3-pvn l" onClick={() => go(-1)} aria-label="←"><Icon n="chev" /></button><button className="s3-pvn r" onClick={() => go(1)} aria-label="→"><Icon n="chev" /></button></> : null}
        </div>
        <div className="s3-pvc">
          <button className="btn sm icon tl-play" onClick={() => setSt({ ...cur0, on: !cur0.on })} aria-label={t(cur0.on ? "scripts.tl.pauseBtn" : "scripts.tl.play")}><Icon n={cur0.on ? "pause" : "play"} /></button>
          <input type="range" className="tl-zoom s3-pvr" min={0} max={dur} step={0.1} value={cur0.t} style={{ ["--p" as string]: (cur0.t / dur) * 100 + "%" }} onChange={(e) => setSt({ id: c.id, t: Number(e.target.value), on: false })} aria-label={t("builder.clips.preview")} />
          <span className="num small muted">{c.dur}</span>
        </div>
        <div className="s3-pvi">
          <b data-no-i18n="1">{nameOf(c)}</b>
          <span className={`sdot ${ST_CLS[c.st]}`}><i />{c.st === "training" ? t("builder.clips.trainPct", { n: Math.round(c.pg || 0) }) : t("builder.clips.f." + c.st)}</span>
          <span className="small muted">{lk.length ? lk.map((k) => elLabel(d, k, t)).join(" · ") : c.general ? t("builder.clips.general") : t("builder.clips.notLinked")}</span>
        </div>
        {!c.general && !c.main ? <ClipWhat c={c} /> : null}
      </div>
    </div>
  );
}
/** 片段拍的是什么（被问到时按这个挑）、记下的问法（以后这么问都播它） */
function ClipWhat({ c }: { c: Clip }) {
  const { t } = useTx();
  const auto = c.what === undefined;
  return (
    <div className="s3-pvw">
      <label className="s3-pvwl"><span>{t("builder.clips.what")}</span>{auto ? <i>{t("builder.clips.whatAuto")}</i> : null}</label>
      <input className="input sm" data-no-i18n="1" value={whatOf(c)} maxLength={60} placeholder={t("builder.clips.whatPh")} onChange={(e) => { c.what = e.target.value; save(); redrawClips(); }} />
      <p className="small muted">{t("builder.clips.whatHint")}</p>
      {c.asks?.length ? (
        <div className="s3-asks">
          <span className="s3-pvwl"><span>{t("builder.clips.asks")}</span></span>
          <div className="s6-sims">{c.asks.map((a) => <span key={a} className="s6-sim" data-no-i18n="1">{a}<button aria-label={t("scripts.remove")} onClick={() => { dropAsk(c, a); save(); redrawClips(); toast(m("builder.clips.askDropped")); }}><Icon n="close" /></button></span>)}</div>
        </div>
      ) : null}
    </div>
  );
}
const elLabel = (d: BD, k: string, t: (k: string) => string) => {
  const [ty, id] = [k.slice(0, 1), k.slice(2)];
  if (ty === "p") return prodOf(id)?.name || id;
  return `${t("builder.clips.k" + ty)}`;
};

function openClips(hid?: string, at?: string) {
  const id = hid || cur()?.host || ""; if (!isClone(hostOf(id))) { closeOverlay(); return; }
  // 从商品表点进来：直接停在这件商品上
  C.hid = hid || ""; C.f = at ? "p:" + at : "all"; C.pv = ""; C.q = ""; C.more = false; openDrawer(() => <ClipsDrawer />);
}
/** 提交训练：按当前训练设置，进入训练中 */
function train(ids: string[]) {
  const h = libHost(); if (!h || !ids.length) return;
  clipsOf(h.id).forEach((c) => { if (ids.includes(c.id)) { c.st = "training"; c.pg = 0; c.auto = true; delete c.why; } });
  toast(m("builder.clips.sentN", { n: ids.length })); C.opt = false; save(); redrawClips(); pump();
}
function clipOp(o: string, id: string) {
  const h = libHost(); if (!h) return;
  const l = clipsOf(h.id), c = l.find((x) => x.id === id); if (!c) return;
  if (o === "withdraw") { c.st = "notcloned"; delete c.pg; delete c.auto; toast(m("builder.clips.withdrawn")); }
  if (o === "retry") { c.st = "training"; c.pg = 0; c.auto = true; delete c.why; toast(m("builder.clips.retrying")); pump(); }
  if (o === "general") { const on = !c.general; l.forEach((x) => { delete x.general; }); if (on) { c.general = true; c.pid = null; c.links = []; } else toast(m("builder.clips.mainBack")); }
  if (o === "del") {
    const at = l.indexOf(c); l.splice(at, 1); if (C.pv === id) C.pv = "";
    if (c.st === "uploading") toast(m("builder.clips.deleted"));
    else undoToast(m("builder.clips.deletedName", { name: c.name }), () => { l.splice(Math.min(at, l.length), 0, c); save(); redrawClips(); });
  }
  save(); redrawClips();
}
/** 上传：没拖文件进来时按顺序起名（原型模拟） */
function upload(names?: string[]) {
  const h = libHost(); if (!h) return;
  const l = clipsOf(h.id), list = names && names.length ? names : [`Clip_${String(l.length + 1).padStart(2, "0")}.mp4`];
  list.forEach((n, i) => l.unshift({ id: "c" + Date.now() + i, name: n, dur: `0:${String(12 + ((l.length * 7) % 30)).padStart(2, "0")}`, st: "uploading", pg: 0, pid: null, mb: 40 + ((l.length * 13) % 60) }));
  C.f = "all";
  C.q = "";
  save(); redrawClips(); pump();
}
/* 换训练视频：用训练窗口重新选（可以多段）；开始后主播重新训练，已训练的片段跟着重练 */
type Vid = { n: string; d: number };
const mmss = (x: number) => `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, "0")}`;
const vidsOf = (id: string): Vid[] | null => ((S.trainVids as Record<string, Vid[]> | undefined) || {})[id] || (id === "you" && (S.trainClips as Vid[] | undefined)?.length ? (S.trainClips as Vid[]) : null);
function mainVid(id: string, t: (k: string, v?: Record<string, string | number>) => string) {
  const v = vidsOf(id);
  if (!v) return ((S.mainVid as Record<string, string> | undefined) || {})[id] || "Alex_Live_1202_full.mp4 · 08:42";
  const tot = mmss(v.reduce((a, x) => a + x.d, 0));
  return v.length > 1 ? t("builder.clips.vidsN", { name: v[0]!.n, n: v.length, more: v.length - 1, time: tot }) : `${v[0]!.n} · ${tot}`;
}
function replaceMain() {
  const h = libHost(); if (!h) return;
  const redo = (c: Clip) => c.st !== "notcloned" && c.st !== "uploading" && !c.tr;
  trainAvatarModal({ host: h.id, n: clipsOf(h.id).filter(redo).length, onStart: (vids) => {
    // 第一次还没练完的复刻主播：按新视频从头练；练好的：重新训练
    if (h.id === "you" && !S.trainDone) S.train = { t0: now(), p0: 4 }; else retrainHost(h.id);
    clipsOf(h.id).forEach((c) => { if (redo(c)) { c.st = "training"; c.pg = 0; c.auto = true; delete c.why; } });
    S.trainVids = { ...((S.trainVids as Record<string, Vid[]>) || {}), [h.id]: vids };
    save(); render(); pump(); openClips(C.hid || undefined);
    toast(m("builder.clips.rToast"));
  } });
}
registerAction("s3Clips", () => openClips());
registerAction("openClips", (hid) => openClips(hid || undefined));
registerAction("openClipsAt", (pid) => openClips(undefined, pid));
