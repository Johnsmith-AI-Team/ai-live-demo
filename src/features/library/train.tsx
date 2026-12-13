"use client";

/* 训练复刻主播：可以分几段上传。每段传完自动检查画面，合计时长够了才能开始训练。
   原型里点一下当作从电脑选了示例视频；真把视频文件拖进来，用的是真实的文件名、大小和时长。 */
import { useEffect, useRef } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, openModal, toast } from "../../lib/overlay";
import { render, repaint, S, save, useVersion } from "../../lib/store";

type Why = "two" | "short" | "big";
type Clip = { id: string; name: string; dur: number; mb: number; st: "up" | "chk" | "ok" | "bad"; pg: number; why?: Why; k: number; src?: string; out?: boolean; t0?: number };

const MIN = 180, GOOD = 300, MAXN = 10, SHORT = 20;
/* 示例视频按这个顺序给：先两段不够 3 分钟，再来一段多人的被跳过，再来一段长的够了 */
const SAMPLES: Array<[string, number, number, Why?]> = [
  ["studio_intro.mov", 98, 164], ["unboxing_take2.mp4", 52, 88], ["team_live_1120.mp4", 190, 236, "two"],
  ["past_stream_1206.mp4", 402, 412], ["evening_live_1128.mp4", 275, 318], ["qna_clip.mp4", 14, 21, "short"],
];
const TR = { list: [] as Clip[], n: 0, dc: 0, hov: "", timer: 0 as unknown as ReturnType<typeof setInterval> | 0 };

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
      c.pg = Math.min(100, c.pg + 100 / (Math.min(6, Math.max(2.6, c.mb / 80)) * 8));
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
    TR.list.push({ id: uid(), name: r ? name.replace(/(\.\w+)$/, `_${r + 1}$1`) : name, dur, mb, st: "up", pg: 0, why, k: TR.n % SAMPLES.length });
    TR.n++;
  }
  pump(); repaint();
}

function addFiles(fl: FileList) {
  const all = [...fl], vids = all.filter((f) => /^video\//.test(f.type) || /\.(mp4|mov)$/i.test(f.name));
  if (!vids.length) { toast(m("library.train.onlyVid")); return; }
  const room = MAXN - live().length;
  if (room <= 0) { toast(m("library.train.maxN", { n: MAXN })); return; }
  vids.slice(0, room).forEach((f, i) => {
    const src = URL.createObjectURL(f), mb = Math.max(1, Math.round(f.size / 1048576));
    const c: Clip = { id: uid(), name: f.name, dur: 0, mb, st: "up", pg: 0, k: (TR.n + i) % SAMPLES.length, src, why: f.size > 2 * 1024 ** 3 ? "big" : undefined };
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

function startTraining() {
  const u = used(), total = sum(u);
  closeOverlay();
  S.trainStarted = true;
  S.trainClips = u.map((c) => ({ n: c.name, d: c.dur }));
  save(); render();
  toast(m("library.train.startedN", { n: u.length, time: mmss(total) }));
  TR.list.forEach((c) => c.src && URL.revokeObjectURL(c.src));
  TR.list = []; TR.n = 0; TR.hov = "";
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
  const meta = c.st === "up" ? `${t("library.train.upPct", { n: Math.floor(c.pg) })} · ${c.mb} MB`
    : c.st === "chk" ? t("library.train.checking")
    : c.st === "bad" ? t("library.train.why." + c.why)
    : `${c.mb} MB · ${t("library.train.okMeta")}`;
  return (
    <div className={`tr-row ${c.st} ${c.out ? "out" : ""} ${TR.hov === c.id ? "hi" : ""}`} style={{ ["--i" as string]: i }} onMouseEnter={hover(c.id)} onMouseLeave={hover("")}>
      <span className="tr-th"><Thumb c={c} />{c.dur ? <em className="num">{mmss(c.dur)}</em> : null}</span>
      <span className="tr-tx"><b className="ellipsis" data-no-i18n="1">{c.name}</b><i>{meta}</i></span>
      <span className="tr-st">
        {c.st === "up" ? <Ring pg={c.pg} /> : c.st === "chk" ? <span className="tr-spin" /> : c.st === "ok" ? <span className="tr-ok"><Icon n="check" /></span> : <span className="tr-bad"><Icon n="alert" /></span>}
      </span>
      <button className="btn xs icon ghost" aria-label={t("library.up.remove")} onClick={() => removeClip(c.id)}><Icon n="close" /></button>
      {c.st === "up" ? <span className="tr-pg" style={{ width: `${c.pg}%` }} /> : null}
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
  const drag = TR.dc > 0;
  return (
    <>
      <div className="modal-h">
        <div><h2 style={{ fontSize: 20 }}>{t("library.train.title")}</h2><p className="muted small" style={{ marginTop: 4 }}>{t("library.train.sub")}</p></div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button>
      </div>
      <div className={`modal-b tr-b ${drag ? "drag" : ""} ${has ? "has" : ""}`} {...dnd}>
        {has ? (
          <>
            <Meter />
            <div className="tr-list" ref={box}>{list.map((c, i) => <Row key={c.id} c={c} i={i} />)}</div>
            <button type="button" className="tr-add" onClick={pickSample} disabled={live().length >= MAXN}>
              <Icon n="plus" /><b>{t("library.train.add")}</b><span className="small muted">{t("library.train.addHint", { n: live().length, max: MAXN })}</span>
            </button>
            <div className="tr-dz" aria-hidden="true"><Icon n="upload" />{t("library.train.dropHere")}</div>
          </>
        ) : (
          <>
            <button type="button" className={`tr-drop ${drag ? "drag" : ""}`} onClick={pickSample}>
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
      <div className="modal-f">
        <span className="tr-note small muted"><Icon n="clock" />{t("library.train.eta")}</span>
        <button className={`btn primary tr-go ${ready ? "ready" : ""}`} disabled={!ready} onClick={startTraining}>
          {pend.length ? t("library.train.uploading", { n: pend.length }) : ready ? t("library.train.startN", { n: u.length }) : t("library.train.start")}
        </button>
      </div>
    </>
  );
}

export const trainAvatarModal = () => { TR.dc = 0; TR.hov = ""; openModal(() => <TrainAvatarModal />, "sm tr-mod"); };
