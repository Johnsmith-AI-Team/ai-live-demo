"use client";

/* 知识库 › 品牌资料：一张卡铺满，从上往下填；最下面定主播怎么称呼观众、用什么语气，可以选也可以自己写 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { repaint, S, save, useApp } from "../../lib/store";
import { Shell } from "../shell/shell";
import { CALLS, CUSTOM, kb, STORY, TONES, type Brand } from "./kb-data";
import { AutoTa, ChipsEd, SavedPill, Skel, typeOut, useSaved } from "./kb-ui";

/** 几个预设外加一块「自定义」：自定义那块点一下就地变成输入框，回车或点别处保存、Esc 放弃；
 *  写过的字单独存，切回预设也还在，再点它就选回来；选中时再点一下是改字；清空保存就退回刚才的预设 */
function Opts<T extends string>({ list, value, on, text, raw, cus, ph, max }: { list: readonly T[]; value: string; on: (v: string, x?: string) => void; text: (v: T) => string; raw?: boolean; cus: string; ph: string; max: number }) {
  const { t } = useTx();
  const isCus = value === CUSTOM, has = !!cus.trim();
  const [ed, setEd] = useState(false);
  const [txt, setTxt] = useState("");
  const edR = useRef(false), inp = useRef<HTMLInputElement>(null);
  const prev = useRef<string>(isCus ? list[0]! : value);
  useEffect(() => { if (value !== CUSTOM) prev.current = value; }, [value]);
  useLayoutEffect(() => { if (ed) inp.current?.focus(); }, [ed]);
  const start = () => { edR.current = true; setTxt(cus); setEd(true); };
  const done = (keep: boolean) => {
    if (!edR.current) return;
    edR.current = false; setEd(false);
    if (!keep) return;
    const v = txt.trim();
    if (v) on(CUSTOM, v);
    else if (has || isCus) on(isCus ? prev.current : value, "");
  };
  const tap = () => (!has ? start() : isCus ? start() : on(CUSTOM));
  return (
    <div className="kn-opts" role="radiogroup">
      {list.map((x) => (
        <button key={x} role="radio" aria-checked={value === x} className={value === x ? "on" : ""} data-no-i18n={raw ? "1" : undefined} onClick={() => on(x)}>{text(x)}</button>
      ))}
      {ed ? (
        <span className="kn-opt-in" data-v={txt || ph}>
          <input ref={inp} data-no-i18n="1" aria-label={t("kb.b.custom")} maxLength={max} value={txt} placeholder={ph} onChange={(e) => setTxt(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === "Enter") done(true); else if (e.key === "Escape") { e.stopPropagation(); done(false); } }} />
        </span>
      ) : (
        <button role="radio" aria-checked={isCus} aria-label={has ? `${t("kb.b.custom")}: ${cus.trim()}` : undefined} title={isCus ? t("kb.b.customEdit") : undefined} className={`cus ${isCus ? "on" : ""} ${has ? "has" : ""}`} onClick={tap}>
          {has ? <><span data-no-i18n="1">{cus.trim()}</span>{isCus ? <Icon n="edit" /> : null}</> : <><Icon n="plus" />{t("kb.b.custom")}</>}
        </button>
      )}
    </div>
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
        <div className="kn-bf card">
          <div className="kn-row2">
            <div className="field"><label>{t("kb.b.name")}</label><input className="input" data-no-i18n="1" value={name} placeholder="Juniper Home" onChange={(e) => { S.brandName = e.target.value; save(); ping(); repaint(); }} /></div>
            <div className="field"><label>{t("kb.b.line")}<em className="kn-cnt num">{b.line.length}/80</em></label><input className="input" data-no-i18n="1" maxLength={80} value={b.line} placeholder={t("kb.b.linePh")} onChange={(e) => upd((x) => { x.line = e.target.value; })} /></div>
          </div>
          <div className="field">
            <label className="kn-lab">{t("kb.b.story")}{busy ? null : <button className="kn-ai" onClick={draft}><Icon n="sparkle" />{t(b.story.trim() ? "kb.b.rewrite" : "kb.b.draft")}</button>}</label>
            {busy === "skel" ? <div className="kn-ta-sk"><Skel lines={4} /></div> : <AutoTa value={b.story} minRows={4} typing={busy === "type"} placeholder={t("kb.b.storyPh")} onChange={(e) => upd((x) => { x.story = e.target.value; })} />}
          </div>
          <div className="field"><label>{t("kb.b.keys")}</label><ChipsEd value={b.keys} ph={t("kb.b.keysPh")} onChange={(v) => upd((x) => { x.keys = v; })} /></div>
          <div className="kn-bv">
            <div className="kn-bv-r"><label>{t("kb.b.call")}</label>
              <Opts list={CALLS} value={b.call} raw text={(c) => c} cus={b.callX || ""} ph={t("kb.b.callPh")} max={24} on={(c, s) => upd((x) => { x.call = c; if (s !== undefined) x.callX = s; })} />
            </div>
            <div className="kn-bv-r"><label>{t("kb.b.tone")}</label>
              <Opts list={TONES} value={b.tone} text={(x) => t("kb.tone." + x)} cus={b.toneX || ""} ph={t("kb.b.tonePh")} max={40} on={(v, s) => upd((y) => { y.tone = v; if (s !== undefined) y.toneX = s; })} />
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
