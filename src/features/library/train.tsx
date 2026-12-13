"use client";

/* 训练复刻主播：可以分几段上传。每段传完自动检查画面，合计时长够了才能开始训练。
   原型里点一下当作从电脑选了示例视频；真把视频文件拖进来，用的是真实的文件名、大小和时长。
   开始训练后：传上来的视频进复刻主播的片段库（跟着主播一起训练，训练中就能绑到商品上），
   然后直接接着用复刻主播建一场直播。片段库里「换训练视频」也用这个窗口（重新训练）。 */
import { type CSSProperties, useEffect, useRef } from "react";
import { Icon } from "../../components/icon";
import { registerAction, runAct } from "../../lib/actions";
import { m, useTx } from "../../lib/i18n";
import { type Clip as LibClip, clipsFor } from "../../lib/model";
import { closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { money0, pfName, REPLAYS, replayDate, replayPf } from "../home/own-host";
import { fitScene, render, repaint, S, save, useVersion } from "../../lib/store";

type Why = "two" | "short" | "big";
/** bg：检查画面时顺带识别的背景，绿幕的开播可以换场景，实景的沿用视频背景 */
type Clip = { id: string; name: string; dur: number; mb: number; st: "up" | "chk" | "ok" | "bad"; pg: number; why?: Why; k: number; src?: string; out?: boolean; t0?: number; bg: "green" | "real"; rp?: string };

const MIN = 180, GOOD = 300, MAXN = 50, SHORT = 20;
/* 示例视频按这个顺序给：先两段不够 3 分钟，再来一段多人的被跳过，再来一段长的够了 */
const SAMPLES: Array<[string, number, number, Why?]> = [
  ["studio_intro.mov", 98, 164], ["unboxing_take2.mp4", 52, 88], ["team_live_1120.mp4", 190, 236, "two"],
  ["past_stream_1206.mp4", 402, 412], ["evening_live_1128.mp4", 275, 318], ["qna_clip.mp4", 14, 21, "short"],
];
/** 换训练视频：哪位主播、多少已训练的片段会跟着重练、开始时做什么 */
export type Retrain = { host: string; n: number; onStart: (vids: Array<{ n: string; d: number }>) => void };
const TR = { list: [] as Clip[], n: 0, dc: 0, hov: "", timer: 0 as unknown as ReturnType<typeof setInterval> | 0, re: null as Retrain | null, bg: null as "green" | "real" | null };
/** 示例里只有棚拍那段是绿幕；真拖进来的视频原型认不出，按实景算 */
const bgOfName = (name: string) => (/studio|green/i.test(name) ? "green" : "real");
/** 整位主播的背景：每段都是绿幕才能换场景，混了实景就跟着视频走；用户改过以用户的为准 */
/** 训练视频默认就是通用片段（会议 6.9）：检查到手里拿着东西（开箱、试用这类），提示补一段空手的 */
const holds = (name: string) => /unbox|hold|haul|demo|try|product/i.test(name);
const detBg = () => { const u = used(); return u.length && u.every((c) => c.bg === "green") ? "green" : "real"; };
const finalBg = () => TR.bg || detBg();

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const live = () => TR.list.filter((c) => !c.out);
const used = () => live().filter((c) => c.st === "ok");
const busy = () => live().filter((c) => c.st === "up" || c.st === "chk");
const sum = (l: Clip[]) => l.reduce((a, c) => a + c.dur, 0);
const uid = () => "tr" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* 上传和检查：一个计时器推进所有片段；弹窗关了也继续传，再打开还在。
   刷新用 repaint：redrawOverlay 会把弹层里的入场动画重播、关掉过渡，进度一跳一闪 */
function tick() {
  const t = Date.now();
  TR.list.forEach((c) => {
    if (c.st === "up") {
      c.pg = Math.min(100, c.pg + 100 / ((c.rp ? 2.4 : Math.min(6, Math.max(2.6, c.mb / 80))) * 8));
      if (c.pg >= 100) { c.st = "chk"; c.t0 = t; }
    } else if (c.st === "chk" && t - (c.t0 || t) > 1100) {
      c.st = c.why || (c.dur && c.dur < SHORT) ? "bad" : "ok";
      if (c.st === "bad" && !c.why) c.why = "short";
    }
  });
  if (!busy().length && TR.timer) { clearInterval(TR.timer); TR.timer = 0; }
  repaint();
}
const pump = () => { if (!TR.timer) TR.timer = setInterval(tick, 125); };

function pickSample() {
  if (live().length >= MAXN) { toast(m("library.train.maxN", { n: MAXN })); return; }
  const take = TR.n === 0 ? 2 : 1;
  for (let i = 0; i < take && live().length < MAXN; i++) {
    const [name, dur, mb, why] = SAMPLES[TR.n % SAMPLES.length]!;
    const r = Math.floor(TR.n / SAMPLES.length);
    TR.list.push({ id: uid(), name: r ? name.replace(/(\.\w+)$/, `_${r + 1}$1`) : name, dur, mb, st: "up", pg: 0, why, k: TR.n % SAMPLES.length, bg: bgOfName(name) });
    TR.n++;
  }
  pump(); repaint();
}

/* 会议议题 5：从店铺的往期直播里挑。拉回放（不用本地上传），再从整场里截出单人正脸能用的部分 */
const rpIn = (id: string) => live().some((c) => c.rp === id);
function addReplay(id: string) {
  const r = REPLAYS.find((x) => x.id === id); if (!r || rpIn(id)) return;
  if (live().length >= MAXN) { toast(m("library.train.maxN", { n: MAXN })); return; }
  TR.list.push({ id: uid(), name: `${r.title} · ${replayDate(r)}`, dur: r.cut, mb: 0, st: "up", pg: 0, k: r.k, bg: "real", rp: r.id });
  pump(); repaint();
}
registerAction("trainReplay", (id) => { trainAvatarModal(); addReplay(id); });
function rpMenu(el: Element) {
  openMenu(el, REPLAYS.filter((r) => !rpIn(r.id)).map((r) => ({ on: () => addReplay(r.id),
    label: <span className="tr-rpm"><img src="assets/host-clone.svg" alt="" className={`k${r.k}`} /><span className="grow"><b data-no-i18n="1">{r.title}</b><i>{`${replayDate(r)} · ${money0(r.sales)}`}</i></span></span> })), { cls: "tr-rpmenu" });
}

function addFiles(fl: FileList) {
  const all = [...fl], vids = all.filter((f) => /^video\//.test(f.type) || /\.(mp4|mov)$/i.test(f.name));
  if (!vids.length) { toast(m("library.train.onlyVid")); return; }
  const room = MAXN - live().length;
  if (room <= 0) { toast(m("library.train.maxN", { n: MAXN })); return; }
  vids.slice(0, room).forEach((f, i) => {
    const src = URL.createObjectURL(f), mb = Math.max(1, Math.round(f.size / 1048576));
    const c: Clip = { id: uid(), name: f.name, dur: 0, mb, st: "up", pg: 0, k: (TR.n + i) % SAMPLES.length, src, why: f.size > 2 * 1024 ** 3 ? "big" : undefined, bg: bgOfName(f.name) };
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true;
    v.onloadedmetadata = () => { c.dur = Number.isFinite(v.duration) ? Math.round(v.duration) : Math.round(mb * 0.9); if (c.st === "ok" && c.dur < SHORT) { c.st = "bad"; c.why = "short"; } repaint(); };
    v.onerror = () => { c.dur = Math.round(mb * 0.9); repaint(); };
    v.src = src;
    TR.list.push(c);
  });
  if (vids.length > room || all.length > vids.length) toast(m(vids.length > room ? "library.train.maxN" : "library.train.onlyVid", { n: MAXN }));
  pump(); repaint();
}

function removeClip(id: string) {
  const c = TR.list.find((x) => x.id === id); if (!c) return;
  c.out = true; if (TR.hov === id) TR.hov = "";
  repaint();
  setTimeout(() => { TR.list = TR.list.filter((x) => x !== c); if (c.src) URL.revokeObjectURL(c.src); repaint(); }, 260);
}
const hover = (id: string) => () => { if (TR.hov !== id) { TR.hov = id; repaint(); } };

const clear = () => { TR.list.forEach((c) => c.src && URL.revokeObjectURL(c.src)); TR.list = []; TR.n = 0; TR.hov = ""; TR.bg = null; };
/** 训练开始时记下背景：识别结果进 hostDet，用户改过的进 hostBg */
function keepBg(hid: string) {
  const det = detBg(), fin = finalBg();
  S.hostDet = { ...S.hostDet, [hid]: det };
  const o = { ...S.hostBg }; if (fin !== det) o[hid] = fin; else delete o[hid]; S.hostBg = o;
  S.drafts.filter((d) => d.host === hid && d.live !== "live" && d.live !== "ended").forEach(fitScene);
}
/** 传上来的视频进片段库：跟着主播一起训练（tr），练好一起变成就绪。新客的片段库只有自己传的这些 */
function toLibrary(u: Clip[]) {
  const st = S as unknown as { clips?: Record<string, LibClip[]>; clipSeed?: Record<string, number> };
  if (S.kind !== "returning" && !st.clips?.you) { (st.clips ||= {}).you = []; (st.clipSeed ||= {}).you = 1; }
  const lib = clipsFor("you"), k = Date.now().toString(36);
  u.slice().reverse().forEach((c, i) => lib.unshift({ id: `tv${k}${i}`, name: c.name, dur: mmss(c.dur), st: "training", tr: true, pid: null, mb: c.mb }));
}
function startTraining() {
  const u = used(), total = sum(u), vids = u.map((c) => ({ n: c.name, d: c.dur })), re = TR.re;
  closeOverlay();
  TR.re = null;
  keepBg(re ? re.host : "you");
  if (re) { clear(); re.onStart(vids); return; }
  S.trainStarted = true;
  S.trainClips = vids;
  toLibrary(u); clear();
  save(); render();
  const msg = m("library.train.startedN", { n: u.length, time: mmss(total) });
  // 在主播页开始的留在主播页；别的入口直接接着用复刻主播建一场直播，不用再回首页找下一步
  if (location.hash.startsWith("#/avatars")) { toast(msg, { label: m("library.train.useNow"), on: () => runAct("useHost:you") }); return; }
  toast(msg);
  // 在某场直播的「主播和声音」里点的从视频复刻：这场直接换成复刻主播
  if (location.hash.startsWith("#/builder/")) { runAct("setHost:you"); return; }
  if (!S.drafts.some((d) => d.host === "you")) runAct("useHost:you");
}

/* 缩略图：真实文件用视频第一秒；示例用复刻占位图换几种光线，多人那段放两个人 */
function Thumb({ c }: { c: Clip }) {
  if (c.src) return <video src={c.src + "#t=1"} muted preload="metadata" />;
  if (c.why === "two") return <span className="tr-two"><img src="assets/host-clone.svg" alt="" /><img src="assets/host-clone.svg" alt="" /></span>;
  return <img src="assets/host-clone.svg" alt="" className={`k${c.k}`} />;
}

function Ring({ pg }: { pg: number }) {
  const C = 2 * Math.PI * 9;
  return (
    <svg className="tr-ring" viewBox="0 0 22 22" aria-hidden="true">
      <circle cx="11" cy="11" r="9" />
      <circle cx="11" cy="11" r="9" className="on" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - pg / 100) }} />
    </svg>
  );
}

function Row({ c, i }: { c: Clip; i: number }) {
  const { t } = useTx();
  const meta = c.rp ? (c.st === "up" ? t("library.train.rpPull", { n: Math.floor(c.pg) }) : c.st === "chk" ? t("library.train.rpChk") : `${t("library.train.rpOk", { time: mmss(c.dur) })} · ${t("library.train.bg." + c.bg)}`)
    : c.st === "up" ? `${t("library.train.upPct", { n: Math.floor(c.pg) })} · ${c.mb} MB`
    : c.st === "chk" ? t("library.train.checking")
    : c.st === "bad" ? t("library.train.why." + c.why)
    : `${c.mb} MB · ${t("library.train.okMeta")} · ${t("library.train.bg." + c.bg)}`;
  return (
    <div className={`tr-row ${c.st} ${c.out ? "out" : ""} ${TR.hov === c.id ? "hi" : ""}`} style={{ ["--i" as string]: i }} onMouseEnter={hover(c.id)} onMouseLeave={hover("")}>
      <span className="tr-th"><Thumb c={c} />{c.dur ? <em className="num">{mmss(c.dur)}</em> : null}{c.rp ? <i className="tr-rpb"><Icon n="video" /></i> : null}</span>
      <span className="tr-tx"><b className="ellipsis" data-no-i18n="1">{c.name}</b><i>{meta}</i></span>
      <span className="tr-st">
        {c.st === "up" ? <Ring pg={c.pg} /> : c.st === "chk" ? <span className="tr-spin" /> : c.st === "ok" ? <span className="tr-ok"><Icon n="check" /></span> : <span className="tr-bad"><Icon n="alert" /></span>}
      </span>
      <button className="btn xs icon ghost" aria-label={t("library.up.remove")} onClick={() => removeClip(c.id)}><Icon n="close" /></button>
      {c.st === "up" ? <span className="tr-pg" style={{ width: `${c.pg}%` }} /> : null}
    </div>
  );
}

/* 背景识别：有检查完的视频就出来，说清开播时背景能不能换；识别错了一键改，再点改回 */
function BgBar() {
  const { t } = useTx();
  const n = used().length, bg = finalBg(), man = !!TR.bg && TR.bg !== detBg();
  return (
    <div className={`tr-bgbar ${n ? "on" : ""}`} inert={!n}>
      <div>
        <div className="tr-bgr" data-bg={bg}>
          <span className="tr-bgi" key={bg}><Icon n={bg === "real" ? "lock" : "image"} /></span>
          <span className="grow"><b key={bg}>{t("library.train.bgIs." + bg)}</b><i>{t(man ? "library.train.bgMan" : "library.train.bgAuto")}</i></span>
          <button className="btn xs ghost" onClick={() => { const o = bg === "green" ? "real" : "green"; TR.bg = o === detBg() ? null : o; repaint(); }}>{t(bg === "green" ? "library.train.toReal" : "library.train.toGreen")}</button>
        </div>
        {used().some((c) => holds(c.name)) ? (
          <div className="tr-bgr tr-hold">
            <span className="tr-bgi"><Icon n="box" /></span>
            <span className="grow"><b>{t("library.train.holdT")}</b><i>{t("library.train.holdS")}</i></span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* 合计时长：每段一截，正在传的是斜纹；3 分钟能训练，5 分钟效果更好 */
function Meter() {
  const { t } = useTx();
  const total = sum(used()), pend = busy(), segs = live().filter((c) => c.st !== "bad");
  const scale = Math.max(600, (total + sum(pend)) * 1.08);
  const pct = (s: number) => `${(s / scale) * 100}%`;
  const lvl = total >= GOOD ? "good" : total >= MIN ? "ok" : "need";
  const msg = lvl === "good" ? t("library.train.good") : pend.length ? t("library.train.pend", { time: mmss(sum(pend)) }) : lvl === "ok" ? t("library.train.canGood", { time: mmss(GOOD - total) }) : t("library.train.need", { time: mmss(MIN - total) });
  return (
    <div className={`tr-m ${lvl}`}>
      <div className="tr-mh">
        <span className="small muted">{t("library.train.total")}</span>
        <b className="num">{mmss(total)}</b>
        <span className="grow" />
        <span className="tr-ms" key={lvl + (pend.length ? "p" : "")}>{lvl === "good" ? <Icon n="check" /> : null}{msg}</span>
      </div>
      <div className="tr-bar">
        {segs.map((c) => <i key={c.id} className={`${c.st} ${TR.hov === c.id ? "hi" : ""} ${c.out ? "out" : ""}`} style={{ width: c.out ? 0 : pct(c.dur || 30) }} title={`${c.name} · ${mmss(c.dur)}`} onMouseEnter={hover(c.id)} onMouseLeave={hover("")} />)}
        <span className={`tr-tk ${total >= MIN ? "on" : ""}`} style={{ left: pct(MIN) }}><em>{t("library.train.tk", { n: 3 })}</em></span>
        <span className={`tr-tk ${total >= GOOD ? "on" : ""}`} style={{ left: pct(GOOD) }}><em>{t("library.train.tk", { n: 5 })}</em></span>
      </div>
    </div>
  );
}

function TrainAvatarModal() {
  useVersion();
  const { t } = useTx();
  useEffect(() => {
    // 拖到弹窗外面松手时，别让浏览器直接打开视频
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stop); window.addEventListener("drop", stop);
    return () => { window.removeEventListener("dragover", stop); window.removeEventListener("drop", stop); TR.dc = 0; };
  }, []);
  const list = TR.list, has = list.length > 0, pend = busy(), u = used();
  const box = useRef<HTMLDivElement>(null), seen = useRef(list.length);
  useEffect(() => {
    if (list.length > seen.current) box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
    seen.current = list.length;
  });
  const ready = sum(u) >= MIN && !pend.length;
  const isFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types || []).includes("Files");
  const dnd = {
    onDragEnter: (e: React.DragEvent) => { if (!isFiles(e)) return; e.preventDefault(); TR.dc++; if (TR.dc === 1) repaint(); },
    onDragOver: (e: React.DragEvent) => { if (isFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } },
    onDragLeave: (e: React.DragEvent) => { if (!isFiles(e)) return; TR.dc = Math.max(0, TR.dc - 1); if (!TR.dc) repaint(); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); TR.dc = 0; if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files); else repaint(); },
  };
  const drag = TR.dc > 0, re = TR.re, rpOn = re ? null : replayPf();
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t(re ? "library.train.reTitle" : "library.train.title")}</h2><p className="muted small" style={{ marginTop: 4 }}>{re ? t("library.train.reSub", { n: re.n }) : t("library.train.sub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className={`modal-b tr-b ${drag ? "drag" : ""} ${has ? "has" : ""}`} {...dnd}>
        {has ? (
          <>
            <Meter />
            <div className="tr-list" ref={box}>{list.map((c, i) => <Row key={c.id} c={c} i={i} />)}</div>
            <div className={`tr-adds ${rpOn && REPLAYS.some((r) => !rpIn(r.id)) ? "two" : ""}`}>
              <button type="button" className="tr-add" onClick={pickSample} disabled={live().length >= MAXN}>
                <Icon n="plus" /><b>{t("library.train.add")}</b><span className="small muted">{t("library.train.addHint", { n: live().length, max: MAXN })}</span>
              </button>
              {rpOn && REPLAYS.some((r) => !rpIn(r.id)) ? <button type="button" className="tr-add rp" onClick={(e) => rpMenu(e.currentTarget)}><Icon n="video" /><b>{t("library.train.rpAdd")}</b><Icon n="chevd" /></button> : null}
            </div>
            <div className="tr-dz" aria-hidden="true"><Icon n="upload" />{t("library.train.dropHere")}</div>
          </>
        ) : (
          <>
            {rpOn ? (
              <div className="tr-rps">
                <div className="tr-rph"><span className="small muted">{t("library.train.rpHead", { pf: pfName(rpOn) })}</span></div>
                <div className="tr-rpl">{REPLAYS.slice(0, 4).map((r, i) => (
                  <button key={r.id} type="button" className="tr-rp" style={{ "--i": i } as CSSProperties} onClick={() => addReplay(r.id)}>
                    <span className="tr-rpi"><img src="assets/host-clone.svg" alt="" className={`k${r.k}`} /><em className="num">{t("home.own.mins", { n: r.mins })}</em></span>
                    <b className="ellipsis" data-no-i18n="1">{r.title}</b><i className="num">{`${replayDate(r)} · ${money0(r.sales)}`}</i>
                  </button>
                ))}</div>
                <div className="tr-or"><span>{t("library.train.rpOr")}</span></div>
              </div>
            ) : null}
            <button type="button" className={`tr-drop ${drag ? "drag" : ""} ${rpOn ? "slim" : ""}`} onClick={pickSample}>
              <span className="tr-fan" aria-hidden="true"><i><img src="assets/host-clone.svg" alt="" /></i><i><img src="assets/host-clone.svg" alt="" /></i><i><img src="assets/host-clone.svg" alt="" /><Icon n="play" /></i></span>
              <span className="tr-dt"><b>{drag ? t("library.train.dropHere") : t("library.train.drop")}</b>{drag ? null : ` ${t("library.train.browse")}`}</span>
              <span className="small muted">{t("library.train.fmt")}</span>
            </button>
            <ul className="tr-req">
              {(["r1", "r2", "r3", "r4"] as const).map((k, i) => <li key={k} style={{ ["--i" as string]: i }}><Icon n={["user", "eye", "chat", "film"][i]!} />{t("library.train." + k)}</li>)}
            </ul>
          </>
        )}
      </div>
      <BgBar />
      <div className="modal-f">
        <span className="tr-note small muted"><Icon n="clock" />{t("library.train.eta")}</span>
        <button className={`btn primary tr-go ${ready ? "ready" : ""}`} disabled={!ready} onClick={startTraining}>
          {pend.length ? t("library.train.uploading", { n: pend.length }) : ready ? t(re ? "library.train.reStartN" : "library.train.startN", { n: u.length }) : t(re ? "library.train.reStart" : "library.train.start")}
        </button>
      </div>
    </>
  );
}

export const trainAvatarModal = (re?: Retrain) => {
  // 换了用途（首次训练 ↔ 换训练视频）就清掉上次没开始的
  if ((re?.host || "") !== (TR.re?.host || "")) clear();
  TR.re = re || null; TR.dc = 0; TR.hov = "";
  openModal(() => <TrainAvatarModal />, "sm tr-mod");
};
