"use client";

/* 自助注册新客的进场（原型 Step 1）：注册页（顺手填品牌名）→ 1 屏 2 问（平台、市场与直播语言，可跳过）→ 首页。
   整屏页面，不带侧栏。 */
import { useEffect, useRef } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { m, useTx } from "../../lib/i18n";
import { toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, S, save, useApp } from "../../lib/store";

/** 市场与直播语言（框架文档里的 10 个目标地区） */
export const MARKETS = [
  { id: "SG", name: "Singapore", lang: "English" },
  { id: "MY", name: "Malaysia", lang: "Bahasa Melayu" },
  { id: "PH", name: "Philippines", lang: "English" },
  { id: "TH", name: "Thailand", lang: "ไทย" },
  { id: "ID", name: "Indonesia", lang: "Bahasa Indonesia" },
  { id: "VN", name: "Vietnam", lang: "Tiếng Việt" },
  { id: "TW", name: "Taiwan", lang: "繁體中文" },
  { id: "JP", name: "Japan", lang: "日本語" },
  { id: "BR", name: "Brazil", lang: "Português" },
  { id: "MX", name: "Mexico", lang: "Español" },
];
export const LIVE_LANGS = ["English", "Bahasa Melayu", "Bahasa Indonesia", "ไทย", "Tiếng Việt", "Filipino", "繁體中文", "日本語", "Português", "Español"];

type Onboard = { stage: string; platforms?: string[]; market?: string; liveLang?: string; skipped?: boolean; via?: string };
const ob = () => S.onboard as Onboard;

function signup() {
  const v = ((S._s1brand as string) || "").trim();
  if (!v) { S._s1err = true; render(); document.getElementById("s1-brand")?.focus(); return; }
  S.brandName = v; delete S._s1brand; S._s1err = false;
  S.onboard = { stage: "welcome", platforms: [], market: "SG" };
  save(); go("#/welcome");
}

const Logo = () => <div className="s1-logo"><span className="brand-mark">XX</span><b>Xiaoxiao</b></div>;

export function SignupPage() {
  const st = useApp();
  const { t } = useTx();
  const ref = useRef<HTMLInputElement>(null);
  const err = !!st._s1err;
  const val = (st._s1brand as string) || "";
  // 与原型一致：每次渲染时还没填就把光标放进品牌名
  useEffect(() => { if (ref.current && !S._s1brand) ref.current.focus(); });
  return (
    <div className="s1-auth"><div className="s1-auth-card">
      <Logo />
      <h1 className="s1-h">{t("onboard.createAccount")}</h1>
      <div className="stack" style={{ gap: 14, marginTop: 18 }}>
        <div className="field"><label>{t("onboard.workEmail")}</label><input className="input" value="alex@juniperhome.co" disabled readOnly /></div>
        <div className="field"><label>{t("onboard.brandName")}</label>
          <input ref={ref} className={`input ${err ? "s1-bad" : ""}`} id="s1-brand" placeholder={t("onboard.brandPh")} value={val} autoComplete="off"
            onChange={(e) => { S._s1brand = e.target.value; if (S._s1err && e.target.value.trim()) S._s1err = false; repaint(); }}
            onKeyDown={(e) => { if (e.key === "Enter") signup(); }} />
          {err ? <span className="small s1-err">{t("onboard.brandErr")}</span> : null}
        </div>
      </div>
      <div className="s1-trial"><Icon n="sparkle" /><b>{t("onboard.trial")}</b></div>
      <button className="btn primary lg s1-wide" onClick={signup}>{t("onboard.create")}</button>
      <p className="small muted s1-center">{`${t("onboard.haveAccount")} `}<a className="link" onClick={() => toast(m("onboard.signInToast"))}>{t("onboard.signIn")}</a></p>
    </div></div>
  );
}

export function WelcomePage() {
  const st = useApp();
  const { t, label } = useTx();
  const o = st.onboard as Onboard | undefined;
  if (!o) return null;
  const pf = o.platforms || [];
  const mk = MARKETS.find((x) => x.id === (o.market || "SG"))!;
  const lang = o.liveLang || mk.lang;
  const setPf = (id: string) => {
    let l = ob().platforms || [];
    if (id === "none") l = l.includes("none") ? [] : ["none"];
    else { l = l.filter((x) => x !== "none"); l = l.includes(id) ? l.filter((x) => x !== id) : l.concat(id); }
    ob().platforms = l; save(); render();
  };
  const skip = () => { S.onboard = Object.assign(ob(), { stage: "done", skipped: true }); save(); go("#/home"); toast(m("onboard.skipped")); };
  const finish = () => {
    const x = ob(), mm = MARKETS.find((q) => q.id === (x.market || "SG"))!;
    x.liveLang = x.liveLang || mm.lang; x.stage = "done"; save(); go("#/home");
    toast(m("onboard.savedMatch", { market: { l: mm.name } }));
  };
  const pfBtn = (id: string, lbl: string) => (
    <button className="s1-opt" aria-pressed={pf.includes(id)} onClick={() => setPf(id)}>
      {id === "none" ? <><span className="s1-opt-ic">?</span><span>{lbl}</span></> : <Plat name={id} label={lbl} />}
      <span className="s1-tick"><Icon n="check" /></span>
    </button>
  );
  return (
    <div className="s1-auth"><div className="s1-auth-card wide">
      <div className="between"><Logo /><button className="btn sm ghost" onClick={skip}>{t("onboard.skip")}</button></div>
      <h1 className="s1-h">{t("onboard.twoQuestions")}</h1>
      <div className="s1-q"><div className="between"><b>{t("onboard.whereSell")}</b><span className="small muted">{t("onboard.pickOne")}</span></div>
        <div className="s1-opts">{pfBtn("Shopee", "Shopee")}{pfBtn("TikTok", "TikTok Shop")}{pfBtn("none", t("onboard.notSure"))}</div>
      </div>
      <div className="s1-q"><b>{t("onboard.whichMarket")}</b>
        <div className="grid-2 s1-grid">
          <div className="field"><label>{t("onboard.market")}</label>
            <select className="select" value={mk.id} onChange={(e) => { const x = MARKETS.find((q) => q.id === e.target.value)!; ob().market = x.id; ob().liveLang = x.lang; save(); render(); }}>
              {MARKETS.map((x) => <option key={x.id} value={x.id}>{label(x.name)}</option>)}
            </select>
          </div>
          <div className="field"><label>{t("onboard.liveLanguage")}</label>
            <select className="select" data-no-i18n="1" value={lang} onChange={(e) => { ob().liveLang = e.target.value; save(); repaint(); }}>
              {LIVE_LANGS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </div>
        </div>
      </div>
      <button className="btn primary lg s1-wide" onClick={finish}>{t("onboard.goWorkspace")}</button>
    </div></div>
  );
}
