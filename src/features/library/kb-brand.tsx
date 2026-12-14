"use client";

/* 知识库 › 品牌资料：左边一张卡从上往下填，右边实时看主播会怎么说；称呼和语气四选一，也能自己写 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../../components/icon";
import { HOSTS, VOICES } from "../../lib/data";
import { useTx } from "../../lib/i18n";
import { voiceOf } from "../../lib/model";
import { hostOf, repaint, S, save, useApp } from "../../lib/store";
import { Shell } from "../shell/shell";
import { onStopAudio, stopAudio } from "./audio";
import { CALLS, CUSTOM, kb, pvLines, STORY, TONES, type Brand, type PvSeg } from "./kb-data";
import { AutoTa, ChipsEd, SavedPill, Skel, typeOut, useSaved } from "./kb-ui";

/** 四选一外加「自定义」：一排五块，选中的那块描边加深、右边出对勾；选自定义时下面展开一行输入框，
 *  写的字单独存，切回预设也不丢；空着离开就退回刚才的预设 */
function Opts<T extends string>({ list, value, on, text, raw, cus, onCus, ph, max }: { list: readonly T[]; value: string; on: (v: string) => void; text: (v: T) => string; raw?: boolean; cus: string; onCus: (s: string) => void; ph: string; max: number }) {
  const { t } = useTx();
  const isCus = value === CUSTOM;
  const inp = useRef<HTMLInputElement>(null);
  const prev = useRef<string>(isCus ? list[0]! : value);
  const want = useRef(false);
  // 点了自定义：这一帧渲染完就把光标放进输入框（不等下一帧，后台标签页里 rAF 会被挂起）
  useLayoutEffect(() => { if (want.current && isCus) { want.current = false; inp.current?.focus(); } });
  const pick = (v: string) => {
    if (v !== CUSTOM) prev.current = v;
    want.current = v === CUSTOM;
    on(v);
  };
  return (
    <div className="kn-optw">
      <div className="kn-opts" role="radiogroup">
        {list.map((x) => (
          <button key={x} role="radio" aria-checked={value === x} className={value === x ? "on" : ""} data-no-i18n={raw ? "1" : undefined} onClick={() => pick(x)}>
            {text(x)}<Icon n="check" />
          </button>
        ))}
        <button role="radio" aria-checked={isCus} aria-label={isCus && cus.trim() ? `${t("kb.b.custom")}: ${cus.trim()}` : undefined} className={`cus ${isCus ? "on" : ""} ${isCus && cus.trim() ? "has" : ""}`} onClick={() => pick(CUSTOM)}>
          {isCus && cus.trim() ? <span data-no-i18n="1">{cus.trim()}</span> : <><Icon n="edit" cls="pen" />{t("kb.b.custom")}</>}<Icon n="check" />
        </button>
      </div>
      <div className={`kn-cus ${isCus ? "open" : ""}`} aria-hidden={!isCus}>
        <div>
          <input ref={inp} className="input" data-no-i18n="1" maxLength={max} value={cus} placeholder={ph} tabIndex={isCus ? 0 : -1} onChange={(e) => onCus(e.target.value)} onBlur={() => { if (isCus && !cus.trim()) on(prev.current); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }} />
          <em className="kn-cnt num">{cus.length}/{max}</em>
        </div>
      </div>
    </div>
  );
}

/* ---------- 预览试听：读开场和回复，正在读的那句逐词点亮 ---------- */
let say = { i: -1, c: -1 };
let sayT: ReturnType<typeof setTimeout> | undefined;
const saySubs = new Set<() => void>();
const setSay = (i: number, c = -1) => { say = { i, c }; saySubs.forEach((f) => f()); };
onStopAudio(() => { clearTimeout(sayT); if (say.i >= 0) setSay(-1); });
const useSay = () => useSyncExternalStore((f) => { saySubs.add(f); return () => saySubs.delete(f); }, () => say, () => say);
const RATE: Record<string, [number, number]> = { warm: [0.98, 1], lively: [1.1, 1.12], calm: [0.9, 0.95], expert: [1, 1] };
function sayAll(texts: string[], synth: string | undefined, tone: string) {
  stopAudio();
  const [rate, pitch] = RATE[tone] || [1, 1];
  const words = texts.join(" ").split(/\s+/).length;
  sayT = setTimeout(() => setSay(-1), (words * 380) / rate + 2500); // 没有语音或事件不回来时兜底
  setSay(0);
  if (typeof speechSynthesis === "undefined") return;
  const vs = speechSynthesis.getVoices(), mt = vs.find((x) => x.name.startsWith(synth || "\u0000")) || vs.find((x) => x.lang.startsWith("en"));
  texts.forEach((tx, i) => {
    const u = new SpeechSynthesisUtterance(tx);
    if (mt) u.voice = mt;
    u.rate = rate; u.pitch = pitch;
    u.onstart = () => setSay(i);
    u.onboundary = (e) => { if (say.i === i) setSay(i, e.charIndex); };
    if (i === texts.length - 1) u.onend = () => { clearTimeout(sayT); setSay(-1); };
    speechSynthesis.speak(u);
  });
}

const plain = (segs: PvSeg[]) => segs.map((s) => s.t).join("");
/** 一句话拆成词：换了内容整句重排时逐词浮现；试听时读到哪儿亮到哪儿 */
function Words({ segs, c }: { segs: PvSeg[]; c: number }) {
  let off = 0, n = 0;
  return (
    <>
      {segs.map((s, si) => {
        const kids = s.t.split(/(\s+)/).map((p, pi) => {
          const o = off; off += p.length;
          if (!p.trim()) return p;
          return <span key={pi} className={`w ${c >= 0 && o > c ? "dim" : ""}`} style={{ ["--i" as string]: n++ }}>{p}</span>;
        });
        return s.k ? <mark key={si} data-k={s.k}>{kids}</mark> : <span key={si}>{kids}</span>;
      })}
    </>
  );
}

function Preview({ b, name }: { b: Brand; name: string }) {
  const { t } = useTx();
  const sy = useSay();
  const [n, setN] = useState(0);
  const L = pvLines(b, name, n), sig = JSON.stringify(L);
  // 打字时不每个字都重排，停一下再换
  const [shown, setShown] = useState(L);
  useEffect(() => { const h = setTimeout(() => setShown(JSON.parse(sig)), 260); return () => clearTimeout(h); }, [sig]);
  const d = S.drafts.find((x) => x.host && hostOf(x.host)?.img);
  const h = (d && hostOf(d.host)) || HOSTS[0]!, v = (d && voiceOf(d.voice)) || VOICES[0]!;
  const cus = b.tone === CUSTOM, toneTx = cus ? (b.toneX || "").trim() : "";
  const on = sy.i >= 0;
  const play = () => (on ? stopAudio() : sayAll([plain(shown.open), plain(shown.reply)], (v as { synth?: string }).synth, b.tone));
  const bub = (i: number, lab: string, segs: PvSeg[]) => (
    <div className={`kn-pv-b ${sy.i === i ? "say" : ""}`}>
      <em>{t(lab)}</em>
      <p data-no-i18n="1" key={plain(segs)}><Words segs={segs} c={sy.i === i ? sy.c : -1} /></p>
    </div>
  );
  return (
    <aside className="kn-pv card">
      <div className="kn-pv-h">
        <b>{t("kb.b.pv")}</b>
        <button className={`btn sm kn-pv-play ${on ? "on" : ""}`} onClick={play}><Icon n={on ? "stop" : "play"} />{t(on ? "kb.b.pvStop" : "kb.b.pvListen")}</button>
      </div>
      <div className="kn-pv-who">
        <span className={`kn-pv-av ${on ? "on" : ""}`}>{h.img ? <img src={h.img} alt="" /> : null}</span>
        <b data-no-i18n="1">{h.name}</b>
        <span className="kn-pv-tone" data-no-i18n={toneTx ? "1" : undefined} key={b.tone + toneTx}>{toneTx || t(cus ? "kb.b.custom" : "kb.tone." + b.tone)}</span>
        {on ? <i className="kn-eq"><b /><b /><b /><b /></i> : null}
      </div>
      <div className="kn-pv-th">
        {bub(0, "kb.b.pvOpen", shown.open)}
        <div className="kn-pv-q" data-no-i18n="1" key={shown.q}><span>S</span><b>sam.k</b>{shown.q}</div>
        {bub(1, "kb.b.pvReply", shown.reply)}
      </div>
      <div className="kn-pv-f">
        <button className="kn-ai" onClick={() => setN((x) => x + 1)}><Icon n="shuffle" />{t("kb.b.pvMore")}</button>
        {shown.thin ? <span>{t("kb.b.pvHint")}</span> : null}
      </div>
    </aside>
  );
}

export function BrandPage() {
  const st = useApp();
  const { t } = useTx();
  const b = kb().brand;
  const [saved, ping] = useSaved();
  const [busy, setBusy] = useState<"" | "skel" | "type">("");
  const [, force] = useState(0);
  const upd = (fn: (x: Brand) => void) => { fn(b); save(); ping(); force((n) => n + 1); };
  const draft = () => {
    setBusy("skel");
    setTimeout(() => { setBusy("type"); typeOut(STORY(st.brandName || "", b.keys), (s) => { b.story = s; force((n) => n + 1); }, () => { setBusy(""); save(); ping(); }); }, 600);
  };
  const name = st.brandName || "";
  return (
    <Shell active="kb" sub="brand">
      <div className="page kn-page kn-bp">
        <div className="page-head kn-bw">
          <div><h1 className="h-page">{t("shell.nav.brand")}</h1></div>
          <SavedPill on={saved} />
        </div>
        <div className="kn-bl kn-bw">
          <div className="kn-bf card">
            <div className="kn-row2">
              <div className="field kf-name"><label>{t("kb.b.name")}</label><input className="input" data-no-i18n="1" value={name} placeholder="Juniper Home" onChange={(e) => { S.brandName = e.target.value; save(); ping(); repaint(); }} /></div>
              <div className="field kf-line"><label>{t("kb.b.line")}<em className="kn-cnt num">{b.line.length}/80</em></label><input className="input" data-no-i18n="1" maxLength={80} value={b.line} placeholder={t("kb.b.linePh")} onChange={(e) => upd((x) => { x.line = e.target.value; })} /></div>
            </div>
            <div className="field kf-story">
              <label className="kn-lab">{t("kb.b.story")}{busy ? null : <button className="kn-ai" onClick={draft}><Icon n="sparkle" />{t(b.story.trim() ? "kb.b.rewrite" : "kb.b.draft")}</button>}</label>
              {busy === "skel" ? <div className="kn-ta-sk"><Skel lines={5} /></div> : <AutoTa value={b.story} minRows={6} typing={busy === "type"} placeholder={t("kb.b.storyPh")} onChange={(e) => upd((x) => { x.story = e.target.value; })} />}
            </div>
            <div className="field kf-keys"><label>{t("kb.b.keys")}</label><ChipsEd value={b.keys} ph={t("kb.b.keysPh")} onChange={(v) => upd((x) => { x.keys = v; })} /></div>
            <div className="kn-bv">
              <div className="kn-bv-r kf-call"><label>{t("kb.b.call")}</label>
                <Opts list={CALLS} value={b.call} raw text={(c) => c} on={(c) => upd((x) => { x.call = c; })} cus={b.callX || ""} onCus={(s) => upd((x) => { x.callX = s; })} ph={t("kb.b.callPh")} max={24} />
              </div>
              <div className="kn-bv-r kf-tone"><label>{t("kb.b.tone")}</label>
                <Opts list={TONES} value={b.tone} text={(x) => t("kb.tone." + x)} on={(v) => upd((y) => { y.tone = v; })} cus={b.toneX || ""} onCus={(s) => upd((y) => { y.toneX = s; })} ph={t("kb.b.tonePh")} max={40} />
              </div>
            </div>
          </div>
          <Preview b={b} name={name} />
        </div>
      </div>
    </Shell>
  );
}
