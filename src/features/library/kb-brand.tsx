"use client";

/* 知识库 › 品牌资料：只放品牌本身的事实（名字、一句话、故事、关键词），AI 讲到品牌时照着说。
   版式：顶部名片；下面左边是故事，把卡片剩下的高度占满（和商品知识一样一屏放完，底下不留一大片空白），右边一栏放关键词。
   故事还空着时「AI 起草」在框中间，写了字以后退到右上角变成「重写」。
   主播怎么称呼观众、用什么语气是「怎么说话」，只在写话术时起作用，挪到了每场的话术页（sections/talk.tsx），这里的 Opts 也给那边用 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { repaint, S, save, useApp } from "../../lib/store";
import { Shell } from "../shell/shell";
import { CUSTOM, kb, STORY, type Brand } from "./kb-data";
import { AutoTa, ChipsEd, SavedPill, Skel, typeOut, useSaved } from "./kb-ui";
import { Uses } from "./kb-uses";

/** 几个预设外加一块「自定义」：自定义那块点一下就地变成输入框，回车或点别处保存、Esc 放弃；
 *  写过的字单独存，切回预设也还在，再点它就选回来；选中时再点一下是改字；清空保存就退回刚才的预设 */
export function Opts<T extends string>({ list, value, on, text, raw, cus, ph, max }: { list: readonly T[]; value: string; on: (v: string, x?: string) => void; text: (v: T) => string; raw?: boolean; cus: string; ph: string; max: number }) {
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
  const mark = ((name || "Brand").match(/\b[A-Za-z0-9]/g) || ["B"]).slice(0, 2).join("").toUpperCase();
  return (
    <Shell active="kb" sub="brand">
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.brand")}</h1><div className="kn-sub"><Uses pg="brand" /></div></div>
          <SavedPill on={saved} />
        </div>
        <div className="kn-bf card">
          {/* 顶部像一张名片：品牌标、名字、一句话，都能就地改 */}
          <div className="kn-bh">
            <span className="kn-bm" aria-hidden="true">{mark}</span>
            <div className="kn-bh-t">
              <input className="kn-bn" data-no-i18n="1" aria-label={t("kb.b.name")} value={name} placeholder="Juniper Home" onChange={(e) => { S.brandName = e.target.value; save(); ping(); repaint(); }} />
              <span className="kn-bl-w"><input className="kn-bl" data-no-i18n="1" aria-label={t("kb.b.line")} maxLength={80} value={b.line} placeholder={t("kb.b.linePh")} onChange={(e) => upd((x) => { x.line = e.target.value; })} /><em className="kn-cnt num">{b.line.length}/80</em></span>
            </div>
          </div>
          <div className="kn-bb">
            <div className="field">
              <label className="kn-lab">{t("kb.b.story")}{busy || !b.story.trim() ? null : <button className="kn-ai" onClick={draft}><Icon n="sparkle" />{t("kb.b.rewrite")}</button>}</label>
              <div className="kn-bsw">
                {busy === "skel" ? <div className="kn-ta-sk"><Skel lines={4} /></div> : <AutoTa fill value={b.story} minRows={4} typing={busy === "type"} placeholder={t("kb.b.storyPh")} onChange={(e) => upd((x) => { x.story = e.target.value; })} />}
                {!busy && !b.story.trim() ? <button className="kn-ai kn-bai" onClick={draft}><Icon n="sparkle" />{t("kb.b.draft")}</button> : null}
              </div>
            </div>
            <div className="field"><label>{t("kb.b.keys")}{b.keys.length ? <em className="kn-cnt num">{b.keys.length}</em> : null}</label><ChipsEd value={b.keys} ph={t("kb.b.keysPh")} onChange={(v) => upd((x) => { x.keys = v; })} /></div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
