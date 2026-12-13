"use client";

/* ① 主播与声音（原型 v15-s3）：我的 / 公共主播分组（只为好找），按名称和性别找；声音按直播语言过滤；
   声音行原地「调音」。画面怎么播看主播身上有什么：有几件商品有专属片段、背景能不能换（实景跟着视频走），
   每位主播都在右侧写清楚；自己的主播可以「管理短片段」、改背景识别结果。直播中锁定（v15-s7）。 */
import { type CSSProperties, Fragment, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { HOSTS, VOICES } from "../../lib/data";
import { lb, m, type Msg, useTx } from "../../lib/i18n";
import { type Clip, clipSecs, dropAsk, isClone, linksOf, mainClip, prodOf, setGeneral, textOf, voiceOf, whatOf } from "../../lib/model";
import { closeOverlay, openDrawer, openMenu, openModal, toast } from "../../lib/overlay";
import { blankDraft, type HostBg, hostBg, hostOf, now, render, repaint, retrainHost, retrainPct, S, save, trainPct, useVersion } from "../../lib/store";
import { trainAvatarModal } from "../library/train";
import { undoToast } from "../library/kb-ui";
import { playVoice, usePlaying } from "../library/audio";
import { A, type BD, clipProds, clipsOf, clipStats, cloneHosts, cur, type Host, isLive, LANGS, PAIR, publicHosts, setHostBg } from "./data";
import { Select } from "../../components/select";
import { openTimeline } from "../sections/timeline";
import { ClipFrame, ClipTag, ProdImg } from "./art";
import { openClipBind } from "./clip-bind";
import { OwnCard, pitchOn } from "../home/own-host";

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
function VPlay({ id, k, cls, label, o }: { id: string; k: string; cls: string; label: string; o?: Tune }) {
  const on = usePlayKey(id, k);
  return <button className={`${cls}${on ? " on" : ""}`} onClick={(e) => { e.stopPropagation(); play(id, k, o); }} aria-label={label}><Icon n={on ? "pause" : "play"} /></button>;
}
/** 按当前设置试听：再点一下停 */
function TunePlay({ id, o, text }: { id: string; o: Tune; text: string }) {
  const on = usePlayKey(id, "tune");
  return <button className={`btn sm${on ? " on" : ""}`} onClick={() => play(id, "tune", o)}><Icon n={on ? "pause" : "play"} />{text}</button>;
}

export function SecHead({ title, desc }: { title: string; desc: string }) {
  return <div className="h4"><div><h1>{title}</h1><p>{desc}</p></div><div className="row" /></div>;
}

const LIM = 8;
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
        {isClone(x) && clipProds(x.id).size ? <span className="b6-cc" title={t("builder.av.capN", { n: clipProds(x.id).size })}><Icon n="film" /><b className="num">{clipProds(x.id).size}</b></span> : null}
      </div>
      <b>{label(x.name)}</b>
    </button>
  );
  const pub = publicHosts().filter(match), mine = cloneHosts().filter(match);
  const filt = !!A.q || A.g !== "all";
  // 从视频复刻：就地打开训练窗口，开始训练后这场直接换成复刻主播
  const add = <button key="add" className="b6-k add" onClick={() => runAct("trainAvatar")}><div className="aph tr"><Icon n="plus" /><span>{t("builder.av.fromVideo")}</span></div><b>{t("builder.av.newAvatar")}</b></button>;
  // 每组默认两行（4 列 8 个，宽屏 5 列 10 个），多了点「全部」展开；筛选时全部列出，没有结果的组不出
  const group = (k: string, title: string, l: Host[], lead?: ReactNode) => {
    if (filt && !l.length) return null;
    const n = l.length + (lead && !filt ? 1 : 0), more = !filt && n > LIM, open = filt || !!A.all[k];
    let items = l;
    const i = l.findIndex((x) => x.id === d.host);
    if (more && !open && i >= LIM - (lead ? 1 : 0)) items = [l[i]!, ...l.filter((_, j) => j !== i)];
    return (
      <section className="b6-sec" id={"b6-" + k}>
        <div className="s3-grp"><b className="h-card">{title}</b><span className="b6-n num">{l.length}</span><span className="grow" />
          {more && <button className={`b6-more ${n <= LIM + 2 ? "upto10" : ""}`} aria-expanded={open} onClick={() => { A.all[k] = !open; render(); }}>{open ? t("builder.av.less") : t("builder.av.allN", { n: l.length })}<Icon n="chev" /></button>}
        </div>
        {k === "mine" && !filt && !l.length && pitchOn("host") ? <OwnCard spot="host" />
          : <div className={`b6-grid ${more && !open ? "clamp" : ""}`}>{!filt && lead}{items.map(tile)}</div>}
      </section>
    );
  };
  // 有复刻主播就排在前面（公共主播多了也不会被压到底下）；分组标题旁可以一点跳过去
  const order: Array<"mine" | "pub"> = cloneHosts().length ? ["mine", "pub"] : ["pub", "mine"];
  const G = { pub: { title: t("builder.av.public"), l: pub, lead: undefined as ReactNode }, mine: { title: t("builder.av.mine"), l: mine, lead: add as ReactNode } };
  const shown = order.filter((k) => !filt || G[k].l.length);
  const at = useSpy(shown);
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
            {shown.length > 1 && (
              <nav className="b6-jump" aria-label={t("builder.av.jumpTo")}>
                {shown.map((k) => <button key={k} className={at === k ? "on" : ""} aria-current={at === k ? "true" : undefined} onClick={() => jumpTo(k)}>{G[k].title}<span className="num">{G[k].l.length}</span></button>)}
              </nav>
            )}
            <span className="grow" />
            <a className="link small" href="#/avatars/looks">{t("builder.av.manage")}</a>
          </div>
          {filt && !pub.length && !mine.length ? (
            <div className="b6-none"><Icon n="search" /><b>{t("builder.av.noMatch")}</b><button className="btn sm" onClick={() => { A.q = ""; A.g = "all"; render(); }}>{t("builder.av.clearFilter")}</button></div>
          ) : <>{order.map((k) => <Fragment key={k}>{group(k, G[k].title, G[k].l, G[k].lead)}</Fragment>)}</>}
        </div>
        <aside className="card insp b6-insp">
          <div className="b6-stage">
            {h.img ? <img src={h.img} alt="" /> : <div className="avph" data-train=""><Icon n="clock" /><span>{t("builder.av.training", { n: h.progress ?? 0 })}</span></div>}
            <VPlay id={v.id} k="stage" cls="avplay" label={t("builder.av.previewAv")} />
            <div className="avcap">{`“${line}”`}</div>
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
              {mism && <span className="ptag b6-off">{t("builder.av.noMatchTag")}</span>}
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
        ? <button type="button" className="b6-cap" data-k="film" onClick={() => openClips()}>{body("film", film, filmSub, t("builder.av.manageShort"))}</button>
        : <div className="b6-cap" data-k="film">{body("film", film, filmSub)}</div>}
      {own
        ? <button type="button" ref={bgRef} className="b6-cap" data-bg={bg} aria-haspopup="menu" onClick={(e) => bgMenu(e.currentTarget)}>{bgBody}</button>
        : <div className="b6-cap" data-bg={bg}>{bgBody}</div>}
    </div>
  );
}

/** 收藏过的声音在选声音时排前面 */
const fav = (id: string) => ((S.favVoices as string[] | undefined) || []).includes(id);
/** 主播分组锚点：点了平滑滚过去；滚动时亮当前看到的那组 */
function jumpTo(k: string) {
  const el = document.getElementById("b6-" + k); if (!el) return;
  spyHold = Date.now() + 900; spyAt = k; spySubs.forEach((f) => f());
  el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}
let spyAt: string | null = null, spyHold = 0;
const spySubs = new Set<() => void>();
function useSpy(keys: string[]) {
  const at = useSyncExternalStore((f) => { spySubs.add(f); return () => spySubs.delete(f); }, () => spyAt, () => null);
  const sig = keys.join();
  useEffect(() => {
    const calc = (e?: Event) => {
      if (Date.now() < spyHold) return;
      const ks = sig.split(","); let cur = ks[0]!;
      // 只看装着主播列表的那个滚动区（声音列表自己滚动不算）
      if (e?.target instanceof HTMLElement && !e.target.contains(document.getElementById("b6-" + ks[0]))) return;
      for (const k of ks) { const el = document.getElementById("b6-" + k); if (el && el.getBoundingClientRect().top < 200) cur = k; }
      // 滚到底了：最后一组再短也算看到了
      const sc = (e?.target instanceof HTMLElement ? e.target : document.scrollingElement) as HTMLElement | null;
      if (e && sc && sc.scrollHeight > sc.clientHeight + 8 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) cur = ks[ks.length - 1]!;
      if (cur !== spyAt) { spyAt = cur; spySubs.forEach((f) => f()); }
    };
    calc();
    window.addEventListener("scroll", calc, true);
    return () => window.removeEventListener("scroll", calc, true);
  }, [sig]);
  return at && keys.includes(at) ? at : keys[0];
}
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
  const d = cur(); if (!d || d.host === id || lockAv(d)) return;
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

/* ---------- 片段库（75% 宽抽屉） ----------
   一段片段的过程：上传中 → 待训练 →（提交训练）训练中 → 审核中 → 已就绪；训练失败写原因，可重新训练。
   原型里没有真上传和训练：进度按时间模拟，刷新后照样接着走。 */
const C = { f: "all", v: 0, pv: "", opt: false, hid: "", at: "" };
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
const inF = (c: Clip, f: string) => f === "all" || (f === "unlinked" ? c.st === "ready" && !linksOf(c).length && !c.general : f === "training" ? busy(c) : c.st === f);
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
  const tabs = ["all", "notcloned", "training", "ready", "failed", "unlinked"];
  const shown = l.filter((c) => inF(c, C.f));
  const used = l.reduce((a, c) => a + c.mb, 0) / 1024;
  const todo = l.filter((c) => c.st === "notcloned");
  const pv = C.pv === "main" ? mainClip(h.id) : l.find((c) => c.id === C.pv);
  /* 按商品分组（会议 6.8）：通用片段 → 这场的商品 → 其他商品 → 没关联商品；一段关联了几件商品就出现在几组里 */
  const linkP = (c: Clip) => linksOf(c).filter((k) => k.startsWith("p:")).map((k) => k.slice(2));
  const live = C.hid ? [] : d.products, pids = [...new Set(shown.flatMap(linkP))];
  const order = [...live.filter((p) => C.f === "all" || pids.includes(p)), ...pids.filter((p) => !live.includes(p))].filter((p) => prodOf(p));
  const reopen = () => { const f = C.f; openClips(C.hid || undefined); C.f = f; };
  const gen = shown.filter((c) => c.general), loose = shown.filter((c) => !c.general && !linkP(c).length);
  const showMain = C.f === "all" || C.f === "ready", mainOn = !setGeneral(h.id);
  const upTile = C.f === "all" || C.f === "notcloned" ? (
    <button key="up" className="s3-up" onClick={() => upload()}>
      <span className="s3-upi"><Icon n="upload" /></span><b>{t("builder.clips.upload")}</b><span className="small muted">{t("builder.clips.upHint").split(" · ").map((x, i) => <span key={i}>{x}<br /></span>)}</span>
    </button>
  ) : null;
  let gi = 0;
  const grp = (k: string, head: ReactNode, items: ReactNode[], empty?: ReactNode) => (
    <section key={k} className={`s3-pg ${C.at && k === "p" + C.at ? "at" : ""}`} data-pg={k} style={{ "--gi": gi++ } as CSSProperties}>
      <div className="s3-gh">{head}</div>
      {items.length ? <div className="s3-cgrid">{items}</div> : empty}
    </section>
  );
  return (
    <div className="s3-clips" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload([...e.dataTransfer.files].filter((f) => /\.mp4$/i.test(f.name)).map((f) => f.name)); }}>
      <div className="drawer-h">
        <div className="between"><div><h2 style={{ fontSize: 20 }}>{t("builder.clips.title", { name: label(h.name) })}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
        <div className="s3-cbar">
          <div className="s3-cap"><span className="small">{t("builder.clips.cap", { n: l.length, gb: used.toFixed(1) })}</span><div className="bar2"><i style={{ width: `${Math.min(100, (used / 5) * 100)}%` }} /></div></div>
          <span className="grow" />
          {/* 会议议题 1.2：「批量匹配片段」从商品表挪到这里，片段在主播身上管 */}
          {live.length ? <button className="btn" onClick={() => runAct("s5Match:clips")}><Icon n="link" />{t("scripts.matchClips")}</button> : null}
          <button className="btn primary" onClick={() => upload()}><Icon n="upload" />{t("builder.clips.upload")}</button>
        </div>
      </div>
      <div className="drawer-b">
        {todo.length ? (
          <div className="s3-todo">
            <span className="s3-todoi"><Icon n="sparkle" /></span>
            <div className="grow"><b>{t("builder.clips.todoN", { n: todo.length })}</b><span className="small muted">{t("builder.clips.todoEta", { n: Math.max(5, todo.length * 4) })}</span></div>
            <button className={`btn sm ghost ${C.opt ? "on" : ""}`} aria-expanded={C.opt} onClick={() => { C.opt = !C.opt; redrawClips(); }}><Icon n="settings" />{t("builder.clips.opts")}</button>
            <button className="btn sm primary" onClick={() => train(todo.map((c) => c.id))}>{t("builder.clips.trainAll")}</button>
          </div>
        ) : null}
        {todo.length && C.opt ? (
          <div className="s3-optrow">
            {(["key", "sync", "multi"] as const).map((k) => (
              <label key={k} className="row s3-opt"><input type="checkbox" defaultChecked={!!((S.clipOpts as Record<string, boolean>) || {})[k]} onChange={(e) => { S.clipOpts = Object.assign({}, S.clipOpts, { [k]: e.target.checked }); save(); }} />{t("builder.clips.opt." + k)}</label>
            ))}
          </div>
        ) : null}
        <div className="seg sm s3-cf">{tabs.map((k) => <button key={k} aria-pressed={C.f === k} onClick={() => { C.f = k; redrawClips(); }}>{t("builder.clips.f." + k)}<i>{cnt(k)}</i></button>)}</div>
        <div className="s3-pgs" key={C.f}>
          {showMain || gen.length ? grp("gen", <><span className="s3-gi"><Icon n="layers" /></span><span className="grow"><b>{t("builder.clips.general")}</b><i>{t("builder.clips.genSub")}</i></span></>,
            [...(showMain ? [<MainCard key="main" d={d} hid={h.id} on={mainOn} />] : []), ...gen.map((c) => <ClipCard key={c.id} d={d} c={c} />)]) : null}
          {order.map((pid) => {
            const p = prodOf(pid)!, cs = shown.filter((c) => linkP(c).includes(pid));
            return grp("p" + pid, <><ProdImg p={p} cls="s3-gpi" /><span className="grow"><b data-no-i18n="1">{p.name}</b><i>{cs.length ? t("builder.clips.gN", { n: cs.length }) : t("builder.clips.gNone")}</i></span>
              {live.includes(pid) ? <span className="s3-glive">{t("builder.clips.inLive")}</span> : null}
              <button className="btn xs ghost" onClick={() => openClipBind("p:" + pid, { d, back: reopen })}><Icon n="link" />{t("builder.clips.linkTo")}</button></>,
            cs.map((c) => <ClipCard key={c.id} d={d} c={c} />), <p className="s3-gempty"><Icon n="info" />{t("builder.clips.gEmpty")}</p>);
          })}
          {loose.length || upTile ? grp("loose", <><span className="s3-gi"><Icon n="link" /></span><span className="grow"><b>{t("builder.clips.loose")}</b><i>{t("builder.clips.looseSub")}</i></span></>,
            [...(upTile ? [upTile] : []), ...loose.map((c) => <ClipCard key={c.id} d={d} c={c} />)]) : null}
        </div>
        {!shown.length && C.f !== "all" && C.f !== "notcloned" ? <p className="small muted">{t("builder.clips.none")}</p> : null}
        <div className="s3-main" data-train=""><div className="grow"><b>{t("builder.clips.main")}</b><span className="small muted">{mainVid(h.id, t)}{` · ${t("builder.av.bgHow." + (hostBg(h.id) || "real"))}`}{h.status !== "Ready" && S.retrain && (S.retrain as Record<string, unknown>)[h.id] ? <span className="s3-rt">{" · " + t("builder.clips.retraining", { n: retrainPct(h.id) })}</span> : null}</span></div><button className="btn sm ghost danger" onClick={replaceMain}>{t("builder.clips.replace")}</button></div>
      </div>
      {pv ? <ClipPreview d={d} c={pv} list={shown.filter((x) => x.st !== "uploading")} /> : null}
    </div>
  );
}

/** 训练视频：没设通用片段时就播它（会议 6.9） */
function MainCard({ d, hid, on }: { d: BD; hid: string; on: boolean }) {
  const { t } = useTx();
  const c = mainClip(hid);
  return (
    <div className={`s3-clip st-ready s3-mainc ${on ? "on" : ""}`}>
      <button className="s3-cth" onClick={() => { C.pv = "main"; redrawClips(); }} aria-label={t("builder.clips.preview")}>
        <span className="s3-cfr"><ClipFrame d={d} c={c} t={1} /></span>
        <span className="s3-cplay"><Icon n="play" /></span>
        <span className="s3-cst ok"><Icon n="video" />{t("builder.clips.main")}</span>
        <span className="s3-cdur num">{c.dur}</span>
      </button>
      <b className="ellipsis" title={c.name} data-no-i18n="1">{nameOf(c)}</b>
      <span className="small muted ellipsis s3-csub"><span>{t(on ? "builder.clips.mainOn" : "builder.clips.mainOff")}</span></span>
      <div className="row s3-cact">
        {on ? <span className="s3-cdef"><Icon n="check" />{t("builder.clips.mainDefault")}</span>
          : <button className="btn xs" onClick={() => { clipsOf(hid).forEach((x) => { delete x.general; }); save(); redrawClips(); toast(m("builder.clips.mainBack")); }}>{t("builder.clips.useMain")}</button>}
      </div>
    </div>
  );
}
function ClipCard({ d, c }: { d: BD; c: Clip }) {
  const { t } = useTx();
  const lk = linksOf(c), p = c.pid ? prodOf(c.pid) : undefined, first = p ? p.name : lk[0] ? t("builder.clips.k" + lk[0].slice(0, 1)) : "";
  const pg = Math.round(c.tr ? trainPct() : c.pg || 0);
  const stTxt = c.st === "uploading" ? t("builder.clips.upPct", { n: pg }) : c.st === "training" ? t("builder.clips.trainPct", { n: pg }) : t("builder.clips.f." + c.st);
  const sub = c.st === "failed" ? <span className="s3-cwhy">{c.why === "Face not clear in 0:12–0:18" ? t("builder.clips.whyFace") : c.why}</span>
    : c.st === "training" ? <span>{c.tr ? t("builder.clips.withHost") : t("builder.clips.left", { n: Math.max(1, Math.ceil(((100 - pg) / 100) * 12)) })}</span>
    : c.st === "review" ? <span>{t("builder.clips.reviewing")}</span>
    : c.st === "notcloned" || c.st === "uploading" ? <span>{t("builder.clips.notTrained")}</span>
    : <span>{lk.length > 1 ? t("builder.clips.linkedN", { name: first, n: lk.length - 1 }) : lk.length ? t("builder.clips.linked", { name: first }) : c.general ? t("builder.clips.general") : t("builder.clips.notLinked")}{!c.general && whatOf(c) ? <i className="s3-cw" data-no-i18n="1">{" · " + whatOf(c)}</i> : null}{c.asks?.length ? <i className="s3-cak"><Icon n="chat" />{c.asks.length}</i> : null}</span>;
  const op = (o: string) => () => clipOp(o, c.id);
  const act = c.st === "uploading" ? <button className="btn xs ghost" onClick={op("del")}>{t("builder.clips.cancelUp")}</button>
    : c.st === "notcloned" ? <button className="btn xs primary" onClick={() => train([c.id])}>{t("builder.clips.clone")}</button>
    : c.st === "training" ? (c.tr ? null : <button className="btn xs ghost" onClick={op("withdraw")}>{t("builder.clips.cancelTrain")}</button>)
    : c.st === "review" ? <button className="btn xs ghost" onClick={op("withdraw")}>{t("builder.clips.withdraw")}</button>
    : c.st === "failed" ? <button className="btn xs" onClick={op("retry")}><Icon n="refresh" />{t("builder.clips.retry")}</button>
    : <button className={`btn xs ${c.general ? "on" : ""}`} onClick={op("general")}>{t(c.general ? "builder.clips.unsetGeneral" : "builder.clips.setGeneral")}</button>;
  return (
    <div className={`s3-clip st-${c.st}`}>
      <button className="s3-cth" disabled={c.st === "uploading"} onClick={() => { C.pv = c.id; redrawClips(); }} aria-label={t("builder.clips.preview")}>
        <span className="s3-cfr"><ClipFrame d={d} c={c} t={Math.min(2, clipSecs(c) / 3)} pid={c.pid} /></span>
        {c.st !== "uploading" ? <span className="s3-cplay"><Icon n="play" /></span> : null}
        <span className={`s3-cst ${ST_CLS[c.st]}`}>{c.st === "training" || c.st === "uploading" || c.st === "review" ? <i className="s3-spin" /> : c.st === "failed" ? <Icon n="alert" /> : c.st === "ready" ? <Icon n="check" /> : null}{stTxt}</span>
        {c.general ? <span className="s3-cgen">{t("builder.clips.general")}</span> : null}
        <span className="s3-cdur num">{c.dur}</span>
        {busy(c) ? <span className="s3-cpg"><i style={{ width: `${c.st === "review" ? 100 : pg}%` }} className={c.st === "review" ? "rv" : ""} /></span> : null}
      </button>
      <b className="ellipsis" title={c.name} data-no-i18n="1">{nameOf(c)}</b>
      <span className="small muted ellipsis s3-csub">{sub}</span>
      <div className="row s3-cact">
        {act}
        <button className="btn xs icon ghost" aria-label={t("scripts.more")} onClick={(e) => openMenu(e.currentTarget, [
          ...(c.st !== "uploading" ? [{ label: <span className="s5-mi"><Icon n="play" /><span>{t("builder.clips.preview")}</span></span>, on: () => { C.pv = c.id; redrawClips(); } }] : []),
          { label: <span className="s5-mi" style={{ color: "var(--danger)" }}><Icon n="trash" /><span>{t("builder.clips.del")}</span></span>, on: op("del") },
        ])}><Icon n="more" /></button>
      </div>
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
  C.hid = hid || ""; C.f = "all"; C.pv = ""; C.at = at || ""; openDrawer(() => <ClipsDrawer />);
  // 从商品表点进来：滚到这件商品那一组并闪一下
  if (at) setTimeout(() => {
    const el = document.querySelector(`.s3-pg[data-pg="p${at}"]`);
    el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setTimeout(() => { C.at = ""; }, 2400);
  }, 320);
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
  if (C.f !== "all" && C.f !== "notcloned") C.f = "all";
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
