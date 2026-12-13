"use client";

/* Settings（Step 8：套餐与用量、敏感词与白名单、界面语言）；知识库见 kb.tsx */
import { useRef } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { registerAction, runAct } from "../../lib/actions";
import { FLAG_WORDS } from "../../lib/data";
import { m, setLang, uiLocale, useLang, useTx } from "../../lib/i18n";
import { toast } from "../../lib/overlay";
import { now, render, S, save, topUps, useApp } from "../../lib/store";
import { TempBtn } from "../sections/golive";
import { Shell } from "../shell/shell";
import { demoUI, setDemoUI } from "../shell/demo";
import { Sw } from "../sections/ui";

const S8 = { tab: "plan" as "plan" | "acct" | "words" | "lang" | "demo" };
registerAction("s8Tab", (k) => { S8.tab = k as typeof S8.tab; render(); });
registerAction("s8Lang", (l) => setLang(l as "en" | "zh"));
registerAction("s8Rm", (enc) => { const w = decodeURIComponent(enc); S.allow = (S.allow || []).filter((x) => x !== w); save(); render(); toast(m("library.set.removed")); });
function addWord(input: HTMLInputElement | null) {
  const w = input ? input.value.trim().toLowerCase() : "";
  if (!w) return;
  S.allow = [...new Set([...(S.allow || []), w])];
  save(); render(); toast(m("library.set.added"));
  // 原型整页重画后输入框是空的，并重新聚焦
  if (input) { input.value = ""; input.focus(); }
}

function PlanCard() {
  const st = useApp();
  const { t } = useTx();
  const total = st.quotaTotal || 60, left = Math.max(0, st.quotaMins), used = Math.max(0, total - left);
  const p = st.persona;
  const name = p === "new_self" && !st.paid ? "library.set.freeTrial" : p === "new_self" ? "library.set.payg" : p === "new_admin" ? "library.set.business" : "library.set.payg";
  const pct = Math.round((left / total) * 100);
  const df = (ms: number) => new Date(ms).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" });
  // 本周期从 5 天前起算：已用 283 分钟正好是这期间三场直播的时长（2h05m + 1h52m + 46 min），和历史页对得上
  const renew = df(now() + 26 * 86400e3);
  // 明细：从最近的场次往前摊，凑满已用分钟数
  const ses: { d: (typeof st.drafts)[number]; s: (typeof st.drafts)[number]["sessions"][number] }[] = [];
  st.drafts.forEach((d) => (d.sessions || []).forEach((s) => ses.push({ d, s })));
  ses.sort((a, b) => b.s.start - a.s.start);
  let rest = used;
  const rows: { name: string; pf: string | null; t: number; m: number }[] = [];
  for (const x of ses) { if (rest <= 0) break; const mm = Math.min(rest, x.s.mins); rows.push({ name: x.d.name, pf: x.s.platform || x.d.platform, t: x.s.start, m: mm }); rest -= mm; }
  return (
    <>
      <div className="card pad s8-plan">
        <div className="s8-ph">
          <div>
            <span className="eyebrow">{`${t(name)}${p === "new_admin" ? ` · ${t("library.set.byAdvisor")}` : ""}`}</span>
            <div className="s8-big"><b className="num">{left.toLocaleString(uiLocale())}</b><span>{t("library.set.min")}</span></div>
            <span className="small muted">{`${t("library.set.leftOf", { left, total })}${p === "new_self" ? "" : ` · ${t("library.set.renews", { date: renew })}`}`}</span>
          </div>
          {p === "new_admin"
            ? <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => runAct("s6Advisor")}><Icon n="chat" />{t("library.set.advisor")}</button><TempBtn /></div>
            : <button className="btn primary" onClick={() => runAct("s6Buy")}><Icon n="plus" />{t("library.set.addTime")}</button>}
        </div>
        <div className="s8-meter"><i style={{ "--w": `${pct}%` } as React.CSSProperties} /></div>
      </div>
      <div className="card s8-use">
        <div className="s8-uh"><b className="h-card">{t("library.set.where")}</b><span className="small muted">{t("library.set.period", { n: used })}</span></div>
        {rows.length ? (
          <table className="table flat s8-ut">
            <thead><tr><th>{t("library.set.date")}</th><th>{t("library.set.live")}</th><th className="r">{t("library.set.minutes")}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr style={{ cursor: "default" }} key={i}>
                  <td className="num">{df(r.t)}</td>
                  <td><span className="row" style={{ gap: 8 }}><Plat name={r.pf} size={13} /><span data-no-i18n="1">{r.name}</span></span></td>
                  <td className="r num">{r.m}</td>
                </tr>
              ))}
              <tr className="s8-free" style={{ cursor: "default" }}><td /><td>{t("library.set.previews")}</td><td className="r">{t("library.set.free")}</td></tr>
            </tbody>
          </table>
        ) : (
          <div className="s8-empty"><Icon n="clock" /><b>{t("library.set.noUse")}</b><span>{t(p === "new_self" ? "library.set.noUseTrial" : "library.set.onlyLive")}</span></div>
        )}
      </div>
      <div className="card s8-use s8-tops">
        <div className="s8-uh"><b className="h-card">{t("library.set.topups")}</b></div>
        <table className="table flat s8-ut">
          <thead><tr><th>{t("library.set.date")}</th><th>{t("library.set.what")}</th><th className="r">{t("library.set.minutes")}</th><th className="r">{t("library.set.amount")}</th></tr></thead>
          <tbody>
            {topUps().map((r, i) => (
              <tr style={{ cursor: "default" }} key={i} className={i === 0 && now() - r.at < 60e3 ? "s8-new" : ""}>
                <td className="num">{df(r.at)}</td>
                <td>{t("library.set.tk." + r.kind)}{r.owe ? <span className="small muted">{" · " + t("library.set.owe", { n: r.owe })}</span> : null}</td>
                <td className="r num">{"+" + r.mins.toLocaleString(uiLocale())}</td>
                <td className="r num">{r.price ? "$" + r.price : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function WordsCard() {
  const st = useApp();
  const { t } = useTx();
  const ref = useRef<HTMLInputElement>(null);
  const allow = st.allow || [];
  return (
    <>
      <div className="card pad">
        <b className="h-card">{t("library.set.flagged")}</b><p className="small muted s8-sub">{t("library.set.fromRules")}</p>
        <div className="s8-chips">{FLAG_WORDS.map((w) => <span key={w} className={`s8-w ${allow.includes(w) ? "ok" : ""}`} data-no-i18n="1">{w}</span>)}</div>
      </div>
      <div className="card pad">
        <b className="h-card">{t("library.set.allowed")}</b><p className="small muted s8-sub">{t("library.set.wontFlag")}</p>
        <div className="s8-chips">
          {allow.length ? allow.map((w) => (
            <span key={w} className="s8-w ok" data-no-i18n="1">{w}<button onClick={() => runAct(`s8Rm:${encodeURIComponent(w)}`)} aria-label={t("library.set.remove")}><Icon n="close" /></button></span>
          )) : <span className="small muted">{t("library.set.noneAllowed")}</span>}
        </div>
        <div className="s8-add">
          <input ref={ref} className="input" data-s8w="1" placeholder={t("library.set.addPh")} maxLength={30} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWord(ref.current); } }} />
          <button className="btn" onClick={() => addWord(ref.current)}><Icon n="plus" /></button>
        </div>
      </div>
    </>
  );
}

/* 账号：个人资料、账号安全 */
type Dev = { id: string; n: string; at: string; cur?: boolean };
const DEVS: Dev[] = [{ id: "mac", n: "MacBook Pro · Chrome", at: "now", cur: true }, { id: "win", n: "Windows · Desktop app", at: "2d" }, { id: "ipad", n: "iPad · Safari", at: "9d" }];
function AcctCard() {
  const st = useApp();
  const { t } = useTx();
  const gone = (st.devGone as string[] | undefined) || [];
  const devs = DEVS.filter((x) => !gone.includes(x.id));
  const out = (ids: string[]) => { S.devGone = [...gone, ...ids]; save(); render(); toast(m("library.set.acct.signedOut", { n: ids.length })); };
  return (
    <>
      <div className="card pad s8-acct">
        <b className="h-card">{t("library.set.acct.profile")}</b>
        <div className="s8-me">
          <span className="av lg">AL</span>
          <div className="s8-mf">
            <div className="field"><label htmlFor="s8n">{t("library.set.acct.name")}</label><input id="s8n" className="input" data-no-i18n="1" defaultValue={(st.myName as string) || "Alex Lin"} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== ((st.myName as string) || "Alex Lin")) { S.myName = v; save(); toast(m("library.set.acct.saved")); } }} /></div>
            <div className="field"><label>{t("library.set.acct.email")}</label><div className="s8-ro"><span data-no-i18n="1">alex@juniperhome.co</span><span className="tag ok">{t("library.set.acct.verified")}</span></div></div>
            <div className="field"><label>{t("library.set.acct.role")}</label><div className="s8-ro"><span>{t("shell.nav.owner")}</span></div></div>
          </div>
        </div>
      </div>
      <div className="card pad s8-acct">
        <b className="h-card">{t("library.set.acct.security")}</b>
        <div className="s8-sr"><div className="grow"><b>{t("library.set.acct.login")}</b><span className="small muted">{t("library.set.acct.loginSub")}</span></div></div>
        <div className="s8-sr"><div className="grow"><b>{t("library.set.acct.twoFa")}</b><span className="small muted">{t("library.set.acct.twoFaSub")}</span></div><Sw on={!!st.twoFa} label={t("library.set.acct.twoFa")} onClick={() => { S.twoFa = !st.twoFa; save(); render(); toast(m(S.twoFa ? "library.set.acct.twoFaOn" : "library.set.acct.twoFaOff")); }} /></div>
        <div className="s8-sr top"><div className="grow"><b>{t("library.set.acct.devices")}</b>
          <div className="s8-devs">{devs.map((x) => (
            <div key={x.id} className="s8-dev"><Icon n={x.id === "mac" ? "laptop" : x.id === "win" ? "laptop" : "phone"} /><span className="grow" data-no-i18n="1">{x.n}</span><span className="small muted">{x.cur ? t("library.set.acct.thisOne") : t("library.set.acct.ago_" + x.at)}</span>{x.cur ? null : <button className="btn xs ghost" onClick={() => out([x.id])}>{t("library.set.acct.signOut")}</button>}</div>
          ))}</div></div>
          {devs.length > 1 ? <button className="btn sm" onClick={() => out(devs.filter((x) => !x.cur).map((x) => x.id))}>{t("library.set.acct.signOutOthers")}</button> : null}
        </div>
      </div>
    </>
  );
}

function LangCard() {
  const l = useLang();
  const { t } = useTx();
  return (
    <div className="card pad">
      <b className="h-card">{t("library.set.uiLang")}</b><p className="small muted s8-sub">{t("library.set.liveLang")}</p>
      <div className="s8-lang">
        {([["en", "English", "EN"], ["zh", "简体中文", "中"]] as const).map(([k, n, a]) => (
          <button key={k} className={`s8-lo ${l === k ? "on" : ""}`} onClick={() => runAct(`s8Lang:${k}`)}><span>{a}</span><b data-no-i18n="1">{n}</b>{l === k ? <Icon n="check" /> : null}</button>
        ))}
      </div>
    </div>
  );
}

/** 演示控制：评审用，默认收起；和 Shift+D、?demo 是同一个开关 */
function DemoCard() {
  useApp();
  const { t } = useTx();
  const on = demoUI();
  return (
    <div className="card pad s8-dm">
      <div className="grow"><b className="h-card">{t("library.set.demoT")}</b><p className="small muted s8-sub">{t("library.set.demoSub")}</p></div>
      <Sw on={on} onClick={() => setDemoUI(!on)} label={t("library.set.demoT")} />
    </div>
  );
}

export function SettingsPage() {
  useApp();
  const { t } = useTx();
  const tabs = [["plan", "library.set.tabPlan", "gauge"], ["acct", "library.set.tabAcct", "user"], ["words", "library.set.tabWords", "shield"], ["lang", "library.set.tabLang", "globe"], ["demo", "library.set.tabDemo", "play"]] as const;
  return (
    <Shell active="settings">
      <div className="page s8-set pg-narrow">
        <div className="page-head"><div><h1 className="h-page">{t("shell.nav.settings")}</h1></div></div>
        <div className="s8-tabs">{tabs.map(([k, n, ic]) => <button key={k} className={S8.tab === k ? "on" : ""} onClick={() => runAct(`s8Tab:${k}`)}><Icon n={ic} />{t(n)}</button>)}</div>
        <div className="s8-body" key={S8.tab}>{S8.tab === "acct" ? <AcctCard /> : S8.tab === "words" ? <WordsCard /> : S8.tab === "lang" ? <LangCard /> : S8.tab === "demo" ? <DemoCard /> : <PlanCard />}</div>
      </div>
    </Shell>
  );
}

