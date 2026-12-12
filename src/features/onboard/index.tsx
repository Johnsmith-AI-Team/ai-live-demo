"use client";

/* 自助注册新客的进场（原型 Step 1）：登录或注册（Google / 邮箱验证码 / 邮箱密码）→ 欢迎页 3 问（品牌名、平台、市场与直播语言，可跳过）→ 首页。
   整屏页面，不带侧栏。新邮箱验证通过即建号，密码可以之后在设置里补。 */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { m, useTx } from "../../lib/i18n";
import { toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, S, save, useApp } from "../../lib/store";
import { Select } from "../../components/select";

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

type Onboard = { stage: string; platforms?: string[]; market?: string; liveLang?: string; skipped?: boolean; via?: string; signIn?: string };
const ob = () => S.onboard as Onboard;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const Logo = () => <div className="s1-logo"><span className="brand-mark">XX</span><b>Xiaoxiao</b></div>;
const GoogleG = () => (
  <svg className="s1-g" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/* ---------- 登录或注册 ---------- */
const AU = { mode: "code" as "code" | "pwd", step: "email" as "email" | "code", email: "alex@juniperhome.co", pwd: "", show: false, code: Array(6).fill("") as string[], err: "", busy: "", left: 0, done: false, out: false };
const okEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
let tick = 0;
function countdown() {
  AU.left = 60; clearInterval(tick);
  tick = window.setInterval(() => { AU.left = Math.max(0, AU.left - 1); if (!AU.left) clearInterval(tick); repaint(); }, 1000);
}

/** 登录成功：按钮先打勾，卡片淡出，再进欢迎页 */
async function signedIn(via: string) {
  AU.busy = ""; AU.done = true; repaint();
  await wait(520);
  AU.out = true; repaint();
  await wait(380);
  clearInterval(tick);
  S.onboard = { stage: "welcome", platforms: [], market: "SG", signIn: via };
  Object.assign(AU, { step: "email", code: Array(6).fill(""), pwd: "", err: "", done: false, out: false, left: 0 });
  save(); go("#/welcome");
}
async function google() {
  if (AU.busy) return;
  AU.busy = "google"; AU.err = ""; repaint();
  await wait(1100);
  signedIn("google");
}
async function sendCode() {
  if (AU.busy) return;
  if (!okEmail(AU.email)) { AU.err = "email"; repaint(); document.getElementById("s1-email")?.focus(); return; }
  AU.busy = "send"; AU.err = ""; repaint();
  await wait(700);
  AU.busy = ""; AU.step = "code"; AU.code = Array(6).fill(""); countdown(); repaint();
}
async function verify() {
  const c = AU.code.join("");
  if (c.length < 6 || AU.busy) return;
  AU.busy = "verify"; AU.err = ""; repaint();
  await wait(650);
  // 演示：000000 当作错误验证码
  if (c === "000000") { AU.busy = ""; AU.err = "code"; AU.code = Array(6).fill(""); repaint(); (document.querySelector(".s1-otp input") as HTMLInputElement | null)?.focus(); return; }
  signedIn("code");
}
async function pwdLogin() {
  if (AU.busy) return;
  if (!okEmail(AU.email)) { AU.err = "email"; repaint(); document.getElementById("s1-email")?.focus(); return; }
  if (!AU.pwd) { AU.err = "pwd"; repaint(); document.getElementById("s1-pwd")?.focus(); return; }
  AU.busy = "pwd"; AU.err = ""; repaint();
  await wait(800);
  signedIn("password");
}

function Otp() {
  const { t } = useTx();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { refs.current[0]?.focus(); }, []);
  const set = (i: number, v: string) => {
    const d = v.replace(/\D/g, "");
    if (d.length > 1) { // 粘贴整串
      d.slice(0, 6).split("").forEach((x, k) => { if (i + k < 6) AU.code[i + k] = x; });
      refs.current[Math.min(5, i + d.length)]?.focus();
    } else {
      AU.code[i] = d;
      if (d && i < 5) refs.current[i + 1]?.focus();
    }
    if (AU.err === "code") AU.err = "";
    repaint();
    if (AU.code.join("").length === 6) verify();
  };
  return (
    <div className={`s1-otp ${AU.err === "code" ? "bad" : ""} ${AU.busy === "verify" ? "busy" : ""}`} role="group" aria-label={t("onboard.codeTitle")}>
      {AU.code.map((x, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={x} inputMode="numeric" autoComplete={i ? "off" : "one-time-code"} maxLength={i ? 1 : 6}
          aria-label={`${i + 1}`} disabled={AU.busy === "verify" || AU.done}
          onChange={(e) => set(i, e.target.value)} onFocus={(e) => e.target.select()}
          onKeyDown={(e) => { if (e.key === "Backspace" && !AU.code[i] && i) { refs.current[i - 1]?.focus(); AU.code[i - 1] = ""; repaint(); } if (e.key === "ArrowLeft" && i) refs.current[i - 1]?.focus(); if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus(); }} />
      ))}
    </div>
  );
}

/** 主按钮：忙时转圈，成功时打勾 */
function Go({ busy, label, busyLabel, on }: { busy: boolean; label: string; busyLabel: string; on: () => void }) {
  const { t } = useTx();
  return (
    <button className={`btn primary lg s1-wide s1-go ${busy ? "busy" : ""} ${AU.done ? "ok" : ""}`} onClick={on} disabled={busy || AU.done}>
      {AU.done ? <><Icon n="check" />{t("onboard.signedIn")}</> : busy ? <><i className="s1-spin" />{busyLabel}</> : label}
    </button>
  );
}

/** 左侧展示：数字人直播间，评论和回复循环冒出来 */
const CHAT: [string, string][] = [["Maya", "Is the mug dishwasher safe?"], ["Mia", "Yes! Dishwasher and microwave safe."], ["Leo", "Does the kettle work on induction?"], ["Mia", "It does, on every stovetop."], ["Ana", "Just ordered two 🎉"]];
function Art() {
  const { t } = useTx();
  const [n, setN] = useState(2);
  useEffect(() => { const id = window.setInterval(() => setN((x) => x + 1), 1900); return () => clearInterval(id); }, []);
  const msgs = Array.from({ length: 3 }, (_, k) => { const i = n - 2 + k; return { i, c: CHAT[((i % CHAT.length) + CHAT.length) % CHAT.length]! }; });
  return (
    <div className="s1-art" aria-hidden="true">
      <div className="s1-glow" />
      <div className="s1-stage">
        <div className="s1-phone">
          <img src="assets/host-0.jpg" alt="" />
          <div className="s1-top"><span className="s1-live"><i />LIVE</span><span className="s1-view"><Icon n="eye" />1,284</span></div>
          <div className="s1-chat" data-no-i18n="1">
            {msgs.map(({ i, c }) => <div key={i} className={`s1-msg ${c[0] === "Mia" ? "me" : ""}`}><b>{c[0]}</b><span>{c[1]}</span></div>)}
          </div>
          <div className="s1-prod" data-no-i18n="1"><img src="assets/prod-p1.jpg" alt="" /><span className="grow"><b>Stoneware mug</b><i>$24</i></span><span className="s1-buy">Buy</span></div>
        </div>
        <div className="s1-float s1-f1"><Icon n="check" /><span>{t("onboard.artF1")}</span></div>
        <div className="s1-float s1-f2"><b className="num">+38</b><span>{t("onboard.artF2")}</span></div>
      </div>
      <div className="s1-art-t"><b>{t("onboard.artTitle")}</b><span>Shopee · TikTok Shop</span></div>
    </div>
  );
}

export function SignupPage() {
  useApp();
  const { t } = useTx();
  useEffect(() => () => clearInterval(tick), []);
  const code = AU.mode === "code";
  const field = (id: string, lbl: string, el: ReactNode, err?: string) => (
    <div className="field"><label htmlFor={id}>{lbl}</label>{el}{err ? <span className="small s1-err">{err}</span> : null}</div>
  );
  const email = field("s1-email", t("onboard.email"),
    <input id="s1-email" className={`input ${AU.err === "email" ? "s1-bad" : ""}`} type="email" autoComplete="email" placeholder={t("onboard.emailPh")} value={AU.email}
      onChange={(e) => { AU.email = e.target.value; if (AU.err === "email") AU.err = ""; repaint(); }} onKeyDown={(e) => { if (e.key !== "Enter") return; if (code) sendCode(); else document.getElementById("s1-pwd")?.focus(); }} />,
    AU.err === "email" ? t("onboard.emailErr") : "");
  const body = AU.step === "code" ? (
    <div className="s1-pane" key="code">
      <button className="s1-back" onClick={() => { AU.step = "email"; AU.err = ""; clearInterval(tick); repaint(); }}><Icon n="back" />{t("onboard.changeEmail")}</button>
      <h1 className="s1-h">{t("onboard.codeTitle")}</h1>
      <p className="s1-sub">{t("onboard.codeSent")}<b data-no-i18n="1">{AU.email.trim()}</b></p>
      <Otp />
      <div className="s1-otp-f">
        {AU.err === "code" ? <span className="s1-err">{t("onboard.codeErr")}</span> : AU.busy === "verify" ? <span className="muted"><i className="s1-spin dark" />{t("onboard.verifying")}</span> : <span className="muted v15-demo-x">{t("onboard.demoCode")}</span>}
        <span className="grow" />
        {AU.left ? <span className="muted num">{t("onboard.resendIn", { n: AU.left })}</span> : <button className="link" onClick={() => { countdown(); repaint(); toast(m("onboard.resent")); }}>{t("onboard.resend")}</button>}
      </div>
      <button className="link small s1-alt" onClick={() => { AU.mode = "pwd"; AU.step = "email"; AU.err = ""; clearInterval(tick); repaint(); }}>{t("onboard.usePwd")}</button>
    </div>
  ) : (
    <div className="s1-pane" key="email">
      <h1 className="s1-h">{t("onboard.authTitle")}</h1>
      <p className="s1-sub"><span className="s1-pill"><Icon n="sparkle" />{t("onboard.trial")}</span></p>
      <button className={`btn lg s1-wide s1-google ${AU.busy === "google" ? "busy" : ""}`} onClick={google} disabled={!!AU.busy || AU.done}>
        {AU.busy === "google" ? <i className="s1-spin dark" /> : AU.done ? <Icon n="check" /> : <GoogleG />}<span>{AU.busy === "google" ? t("onboard.googleBusy") : AU.done ? t("onboard.signedIn") : t("onboard.google")}</span>
      </button>
      <div className="s1-or"><span>{t("onboard.or")}</span></div>
      <div className="seg s1-tabs" role="tablist" style={{ ["--i" as string]: code ? 0 : 1 }}>
        <i className="s1-tab-ind" />
        <button role="tab" aria-selected={code} onClick={() => { AU.mode = "code"; AU.err = ""; repaint(); }}>{t("onboard.tabCode")}</button>
        <button role="tab" aria-selected={!code} onClick={() => { AU.mode = "pwd"; AU.err = ""; repaint(); }}>{t("onboard.tabPwd")}</button>
      </div>
      <div className="stack s1-fields">
        {email}
        {!code && field("s1-pwd", t("onboard.password"),
          <div className="s1-pw">
            <input id="s1-pwd" className={`input ${AU.err === "pwd" ? "s1-bad" : ""}`} type={AU.show ? "text" : "password"} autoComplete="current-password" placeholder={t("onboard.pwdPh")} value={AU.pwd}
              onChange={(e) => { AU.pwd = e.target.value; if (AU.err === "pwd") AU.err = ""; repaint(); }} onKeyDown={(e) => { if (e.key === "Enter") pwdLogin(); }} />
            <button type="button" className="s1-eye" aria-label={t(AU.show ? "onboard.hidePwd" : "onboard.showPwd")} onClick={() => { AU.show = !AU.show; repaint(); }}><Icon n={AU.show ? "eyeoff" : "eye"} /></button>
          </div>, AU.err === "pwd" ? t("onboard.pwdErr") : "")}
      </div>
      {code
        ? <Go busy={AU.busy === "send"} label={t("onboard.sendCode")} busyLabel={t("onboard.sending")} on={sendCode} />
        : <Go busy={AU.busy === "pwd"} label={t("onboard.signInBtn")} busyLabel={t("onboard.signingIn")} on={pwdLogin} />}
      {!code && <button className="link small s1-alt" onClick={() => { if (!okEmail(AU.email)) { AU.err = "email"; repaint(); return; } toast(m("onboard.forgotToast", { email: AU.email.trim() })); }}>{t("onboard.forgot")}</button>}
    </div>
  );
  return (
    <div className="s1-split">
      <Art />
      <div className="s1-side">
        <div className={`s1-form ${AU.out ? "out" : ""}`}>
          <Logo />
          {body}
          <p className="s1-terms">{t("onboard.terms0")}<a className="link" onClick={() => toast(m("onboard.termsToast"))}>{t("onboard.terms")}</a>{t("onboard.and")}<a className="link" onClick={() => toast(m("onboard.termsToast"))}>{t("onboard.privacy")}</a></p>
        </div>
      </div>
    </div>
  );
}

/* ---------- 欢迎页：3 问 ---------- */
const WL = { brand: "", err: false, prep: -1 };
export function WelcomePage() {
  const st = useApp();
  const { t, label } = useTx();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { const id = setTimeout(() => ref.current?.focus(), 650); return () => clearTimeout(id); }, []);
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
  // 进入工作台：卡片里换成三行准备进度，逐行打勾，再进首页
  const finish = async () => {
    if (WL.prep >= 0) return;
    const b = WL.brand.trim();
    if (!b) { WL.err = true; repaint(); ref.current?.focus(); return; }
    S.brandName = b;
    const x = ob(), mm = MARKETS.find((q) => q.id === (x.market || "SG"))!;
    x.liveLang = x.liveLang || mm.lang;
    for (let i = 0; i <= 3; i++) { WL.prep = i; repaint(); await wait(i ? 640 : 320); }
    x.stage = "done"; WL.prep = -1; WL.brand = ""; save(); go("#/home");
  };
  const pfBtn = (id: string, lbl: string) => (
    <button className="s1-opt" aria-pressed={pf.includes(id)} onClick={() => setPf(id)}>
      <span className="s1-opt-ic">{id === "none" ? "?" : <PlatMark name={id} size={20} />}</span><span className="s1-opt-l">{lbl}</span>
      <span className="s1-tick"><Icon n="check" /></span>
    </button>
  );
  const prep = WL.prep >= 0;
  const steps = [t("onboard.prep1", { brand: WL.brand.trim() || "—" }), t("onboard.prep2", { market: label(mk.name) }), t("onboard.prep3")];
  return (
    <div className="s1-wel">
      <div className="s1-blob b1" /><div className="s1-blob b2" /><div className="s1-dots" />
      <div className={`s1-wcard ${prep ? "prep" : ""}`}>
        {prep ? (
          <div className="s1-prep">
            <div className="s1-ring"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" /><circle className="arc" cx="24" cy="24" r="20" style={{ strokeDashoffset: 126 - (126 * Math.min(3, WL.prep)) / 3 }} /></svg>{WL.prep >= 3 ? <Icon n="check" /> : null}</div>
            <h1 className="s1-h">{t("onboard.prep")}</h1>
            <div className="s1-prep-l">
              {steps.map((s, i) => <div key={i} className={`s1-pl ${WL.prep > i ? "ok" : WL.prep === i ? "on" : ""}`}><span className="s1-pl-i">{WL.prep > i ? <Icon n="check" /> : <i className="s1-spin dark" />}</span><span data-no-i18n="1">{s}</span></div>)}
            </div>
          </div>
        ) : (
          <>
            <div className="between s1-w0"><Logo /><button className="btn sm ghost" onClick={skip}>{t("onboard.skip")}</button></div>
            <div className="s1-w1"><h1 className="s1-hi">{t("onboard.hi", { name: "Alex" })}</h1><p className="s1-sub">{t("onboard.hiSub")}</p></div>
            <div className="s1-q s1-w2"><b>{t("onboard.q1")}</b>
              <input ref={ref} className={`input ${WL.err ? "s1-bad" : ""}`} id="s1-brand" placeholder={t("onboard.brandPh")} value={WL.brand} autoComplete="organization"
                onChange={(e) => { WL.brand = e.target.value; if (WL.err && e.target.value.trim()) WL.err = false; repaint(); }} onKeyDown={(e) => { if (e.key === "Enter") finish(); }} />
              {WL.err ? <span className="small s1-err">{t("onboard.brandErr")}</span> : null}
            </div>
            <div className="s1-q s1-w3"><div className="between"><b>{t("onboard.whereSell")}</b><span className="small muted">{t("onboard.pickOne")}</span></div>
              <div className="s1-opts">{pfBtn("Shopee", "Shopee")}{pfBtn("TikTok", "TikTok Shop")}{pfBtn("none", t("onboard.notSure"))}</div>
            </div>
            <div className="s1-q s1-w4"><b>{t("onboard.whichMarket")}</b>
              <div className="grid-2 s1-grid">
                <div className="field"><label>{t("onboard.market")}</label>
                  <Select value={mk.id} onChange={(v) => { const x = MARKETS.find((q) => q.id === v)!; ob().market = x.id; ob().liveLang = x.lang; save(); render(); }} options={MARKETS.map((x) => ({ v: x.id, l: label(x.name) }))} />
                </div>
                <div className="field"><label>{t("onboard.liveLanguage")}</label>
                  <Select noI18n value={lang} onChange={(v) => { ob().liveLang = v; save(); repaint(); }} options={LIVE_LANGS.map((l) => ({ v: l, l }))} />
                </div>
              </div>
            </div>
            <button className="btn primary lg s1-wide s1-w5" onClick={finish}>{t("onboard.goWorkspace")}<Icon n="chev" /></button>
          </>
        )}
      </div>
    </div>
  );
}
