"use client";

/* 知识库 › 品牌资料：左边填，右边实时看到主播会怎么开场 */
import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { repaint, S, save, useApp } from "../../lib/store";
import { Shell } from "../shell/shell";
import { CALLS, kb, opener, STORY, TONES, type Brand } from "./kb-data";
import { AutoTa, ChipsEd, SavedPill, Skel, typeOut, useSaved } from "./kb-ui";

/** 预览台词：内容停下 0.35s 后重新打一遍 */
function useTyped(full: string) {
  const [s, setS] = useState(full);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    let stop = () => {};
    const h = setTimeout(() => { stop = typeOut(full, setS); }, 350);
    return () => { clearTimeout(h); stop(); };
  }, [full]);
  return [s, s.length < full.length] as const;
}

function Preview({ b, name }: { b: Brand; name: string }) {
  const { t } = useTx();
  const full = opener(b, name);
  const [s, typing] = useTyped(full);
  const keys = [name, ...b.keys].filter(Boolean).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = keys.length ? s.split(new RegExp(`(${keys.join("|")})`, "gi")) : [s];
  return (
    <aside className="kn-bp">
      <div className="kn-bp-card">
        <div className="kn-bp-top"><span className="kn-bp-av"><img src="assets/host-0.jpg" alt="" /><i /></span><span className="kn-bp-live"><i />{t("kb.b.live")}</span></div>
        <p className="kn-bp-say" data-no-i18n="1">“{parts.map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x))}{typing ? <span className="kn-caret" /> : null}”</p>
        <div className="kn-bp-eq" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 97) % 600}ms` }} />)}</div>
      </div>
      <div className="kn-bp-meta">
        <span><Icon n="chat" />{t("kb.b.call")} · <b data-no-i18n="1">{b.call}</b></span>
        <span><Icon n="volume" />{t("kb.b.tone")} · <b>{t("kb.tone." + b.tone)}</b></span>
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
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.brand")}</h1></div>
          <SavedPill on={saved} />
        </div>
        <div className="kn-brand">
          <div className="kn-bf card">
            <div className="kn-row2">
              <div className="field"><label>{t("kb.b.name")}</label><input className="input" data-no-i18n="1" value={name} placeholder="Juniper Home" onChange={(e) => { S.brandName = e.target.value; save(); ping(); repaint(); }} /></div>
              <div className="field"><label>{t("kb.b.line")}<em className="kn-cnt num">{b.line.length}/80</em></label><input className="input" data-no-i18n="1" maxLength={80} value={b.line} placeholder={t("kb.b.linePh")} onChange={(e) => upd((x) => { x.line = e.target.value; })} /></div>
            </div>
            <div className="field">
              <label className="kn-lab">{t("kb.b.story")}{busy ? null : <button className="kn-ai" onClick={draft}><Icon n="sparkle" />{t(b.story.trim() ? "kb.b.rewrite" : "kb.b.draft")}</button>}</label>
              {busy === "skel" ? <Skel lines={3} /> : <AutoTa value={b.story} typing={busy === "type"} placeholder={t("kb.b.storyPh")} onChange={(e) => upd((x) => { x.story = e.target.value; })} />}
            </div>
            <div className="field"><label>{t("kb.b.keys")}</label><ChipsEd value={b.keys} ph={t("kb.b.keysPh")} onChange={(v) => upd((x) => { x.keys = v; })} /></div>
            <div className="kn-row2">
              <div className="field"><label>{t("kb.b.call")}</label>
                <div className="chips">{CALLS.map((c) => <button key={c} className="chip" aria-pressed={b.call === c} data-no-i18n="1" onClick={() => upd((x) => { x.call = c; })}>{c}</button>)}</div>
              </div>
              <div className="field"><label>{t("kb.b.tone")}</label>
                <div className="seg kn-seg">{TONES.map((x) => <button key={x} aria-pressed={b.tone === x} onClick={() => upd((y) => { y.tone = x; })}>{t("kb.tone." + x)}</button>)}</div>
              </div>
            </div>
          </div>
          <Preview b={b} name={name} />
        </div>
      </div>
    </Shell>
  );
}
