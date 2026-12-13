"use client";

/* 知识库 › 品牌资料：左边写品牌，右边定主播怎么称呼观众、用什么语气 */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { repaint, S, save, useApp } from "../../lib/store";
import { Shell } from "../shell/shell";
import { CALLS, kb, STORY, TONES, type Brand } from "./kb-data";
import { AutoTa, ChipsEd, SavedPill, Skel, typeOut, useSaved } from "./kb-ui";

/** 四选一的小方块：选中的那块描边加深、右上角出对勾 */
function Opts<T extends string>({ list, value, on, text, raw }: { list: readonly T[]; value: string; on: (v: T) => void; text: (v: T) => string; raw?: boolean }) {
  return (
    <div className="kn-opts" role="radiogroup">
      {list.map((x) => (
        <button key={x} role="radio" aria-checked={value === x} className={value === x ? "on" : ""} data-no-i18n={raw ? "1" : undefined} onClick={() => on(x)}>
          {text(x)}<Icon n="check" />
        </button>
      ))}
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
        <div className="page-head kn-bw">
          <div><h1 className="h-page">{t("shell.nav.brand")}</h1></div>
          <SavedPill on={saved} />
        </div>
        <div className="kn-brand kn-bw">
          <div className="kn-bf card">
            <div className="kn-row2">
              <div className="field"><label>{t("kb.b.name")}</label><input className="input" data-no-i18n="1" value={name} placeholder="Juniper Home" onChange={(e) => { S.brandName = e.target.value; save(); ping(); repaint(); }} /></div>
              <div className="field"><label>{t("kb.b.line")}<em className="kn-cnt num">{b.line.length}/80</em></label><input className="input" data-no-i18n="1" maxLength={80} value={b.line} placeholder={t("kb.b.linePh")} onChange={(e) => upd((x) => { x.line = e.target.value; })} /></div>
            </div>
            <div className="field">
              <label className="kn-lab">{t("kb.b.story")}{busy ? null : <button className="kn-ai" onClick={draft}><Icon n="sparkle" />{t(b.story.trim() ? "kb.b.rewrite" : "kb.b.draft")}</button>}</label>
              {busy === "skel" ? <div className="kn-ta-sk"><Skel lines={5} /></div> : <AutoTa value={b.story} minRows={7} typing={busy === "type"} placeholder={t("kb.b.storyPh")} onChange={(e) => upd((x) => { x.story = e.target.value; })} />}
            </div>
            <div className="field"><label>{t("kb.b.keys")}</label><ChipsEd value={b.keys} ph={t("kb.b.keysPh")} onChange={(v) => upd((x) => { x.keys = v; })} /></div>
          </div>
          <aside className="kn-bv card">
            <div className="field"><label>{t("kb.b.call")}</label>
              <Opts list={CALLS} value={b.call} raw text={(c) => c} on={(c) => upd((x) => { x.call = c; })} />
            </div>
            <div className="field"><label>{t("kb.b.tone")}</label>
              <Opts list={TONES} value={b.tone} text={(x) => t("kb.tone." + x)} on={(v) => upd((y) => { y.tone = v; })} />
            </div>
          </aside>
        </div>
      </div>
    </Shell>
  );
}
