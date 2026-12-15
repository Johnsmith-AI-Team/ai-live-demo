"use client";

/* 右下角演示控制（原型 Step 0 protoBar，Step 7 加「开播演示」，Step 8 加「评审演示」——后两者由对应模块通过 slots 挂进来） */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { m, useLang, useTx } from "../../lib/i18n";
import { closeOverlay, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { demoSections } from "../../lib/slots";
import { bulkDrafts, QUOTA_DEFAULT, render, resetTo, S, save, useApp } from "../../lib/store";
import type { Persona, Runtime } from "../../lib/types";
import { LangSwitch } from "./shell";
import { mount } from "../../lib/mount";

const PERSONAS: Persona[] = ["new_self", "new_admin", "returning"];

export function setPersona(p: Persona) {
  const many = S.manyHosts;
  resetTo(p);
  if (many) { bulk(true); save(); }
  closeOverlay(true);
  go("#/home");
  render();
  toast(m("demo.v15.demo_persona_" + p));
}
export function setRuntime(r: Runtime) {
  S.runtime = r; save(); render();
  toast(m("demo.v15.demo_runtime_" + r));
}
function setQuota(n: "default" | number) {
  S.quotaMins = n === "default" ? QUOTA_DEFAULT[S.persona] : n;
  save(); render();
  toast(S.quotaMins > 0 ? m("demo.v15.quota_left", { n: S.quotaMins }) : m("demo.v15.quota_empty"));
}
function setAnalytics(on: boolean) {
  S.officialAnalytics = on; save(); render();
  toast(m(on ? "demo.v15.demo_analytics_on" : "demo.v15.demo_analytics_off"));
}
/** 数据很多：主播多一批，直播内容多 40 个（带往期场次）；关掉时整批删掉 */
function bulk(on: boolean) {
  S.manyHosts = on;
  S.drafts = S.drafts.filter((d) => !d.bulk);
  // 直播内容只给老用户加，新客首页保持「还没有内容」
  if (on && S.kind === "returning") S.drafts.push(...bulkDrafts());
}
function setMany(on: boolean) {
  bulk(on); save(); render();
  toast(m(on ? "demo.v15.demo_bulk_on" : "demo.v15.demo_bulk_off"));
}
registerAction("v15Persona", (p) => setPersona(p as Persona));
registerAction("v15Runtime", (r) => setRuntime(r as Runtime));
registerAction("v15ToggleRuntime", () => setRuntime(S.runtime === "web" ? "electron" : "web"));

export function DemoBar() {
  const st = useApp();
  const lang = useLang();
  const { t } = useTx();
  const [open, setOpen] = useState(false);
  const v = (k: string) => t("demo.v15." + k);
  if (!open) {
    return (
      <div className="v15-demo-wrap">
        <button className="v15-demo-pill" aria-label={v("demo_btn")} onClick={() => setOpen(true)}>
          <Icon n="settings" /><span className="dp-t"><span>{v("demo_btn")}</span><span className="sep">|</span><span>{v("demo_runtime_" + st.runtime)}</span><span className="sep">|</span><span>{lang === "zh" ? "中文" : "EN"}</span></span>
        </button>
      </div>
    );
  }
  const chip = (on: boolean, label: string, f: () => void, key?: string) => <button key={key} className={`v15-chip ${on ? "on" : ""}`} onClick={f}>{label}</button>;
  return (
    <div className="v15-demo-wrap">
      <div className="v15-demo-card">
        <div className="between">
          <b style={{ fontSize: 13 }}>{v("demo_title")}</b>
          <button className="btn xs ghost" onClick={() => setOpen(false)}>{v("demo_close")}</button>
        </div>
        {demoSections("top").map(({ C }, i) => <C key={i} />)}
        <div className="v15-demo-sec">
          <span className="v15-demo-lbl">{v("demo_persona")}</span>
          <div className="v15-demo-chips">{PERSONAS.map((p) => chip(st.persona === p, v("demo_persona_" + p), () => setPersona(p), p))}</div>
        </div>
        <div className="v15-demo-sec">
          <span className="v15-demo-lbl">{v("demo_runtime")}</span>
          <div className="v15-demo-chips">{chip(st.runtime === "web", v("demo_runtime_web"), () => setRuntime("web"))}{chip(st.runtime === "electron", v("demo_runtime_electron"), () => setRuntime("electron"))}</div>
        </div>
        <div className="v15-demo-sec">
          <span className="v15-demo-lbl">{v("demo_quota")}</span>
          <div className="v15-demo-chips">{chip(st.quotaMins > 0, v("demo_quota_ok"), () => setQuota("default"))}{chip(st.quotaMins === 0, v("demo_quota_zero"), () => setQuota(0))}</div>
        </div>
        <div className="v15-demo-sec">
          <span className="v15-demo-lbl">{v("demo_analytics")}</span>
          <div className="v15-demo-chips">{chip(st.officialAnalytics, v("demo_analytics_on"), () => setAnalytics(true))}{chip(!st.officialAnalytics, v("demo_analytics_off"), () => setAnalytics(false))}</div>
        </div>
        <div className="v15-demo-sec">
          <span className="v15-demo-lbl">{v("demo_hosts")}</span>
          <div className="v15-demo-chips">{chip(!st.manyHosts, v("demo_hosts_few"), () => setMany(false))}{chip(!!st.manyHosts, v("demo_hosts_many"), () => setMany(true))}</div>
        </div>
        {demoSections("bottom").map(({ C }, i) => <C key={i} />)}
        <div className="between" style={{ paddingTop: 6, borderTop: "1px solid var(--border)" }}>
          <LangSwitch lang={lang} />
          <button className="btn xs ghost" onClick={() => setPersona(st.persona || "returning")}><Icon n="refresh" />{` ${v("demo_reset")}`}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------- 演示控件默认收起 ----------
   客户看到的界面里不出现演示用的东西（右下角演示面板、侧栏运行环境切换、「二期」标签）。
   评审时在 设置 › 演示 打开，或按 Shift+D、网址带 ?demo 呼出；再按一次收起。状态记在本机。 */
const DEMO_KEY = "xx.demoUI";
function applyDemo(on: boolean) {
  document.documentElement.classList.toggle("demo-on", on);
  try { localStorage.setItem(DEMO_KEY, on ? "1" : "0"); } catch { /* 无痕模式 */ }
}
/** 设置 › 演示 里的开关用：读当前状态、打开或收起（和 Shift+D 同一份状态） */
export const demoUI = () => typeof document !== "undefined" && document.documentElement.classList.contains("demo-on");
export function setDemoUI(on: boolean) { applyDemo(on); render(); toast(m(on ? "demo.v15.demo_shown" : "demo.v15.demo_hidden")); }
mount("demo", (signal) => {
  const q = new URLSearchParams(location.search);
  let on = false;
  try { on = localStorage.getItem(DEMO_KEY) === "1"; } catch { /* 无痕模式 */ }
  if (q.has("demo")) on = q.get("demo") !== "0";
  applyDemo(on);
  window.addEventListener("keydown", (e) => {
    if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.code !== "KeyD") return;
    const a = document.activeElement as HTMLElement | null;
    if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    e.preventDefault();
    setDemoUI(!document.documentElement.classList.contains("demo-on"));
  }, { signal });
});

// 对照脚本（scripts/compare.mjs）用：切换演示角色
if (typeof window !== "undefined") (window as unknown as { __setPersona: typeof setPersona }).__setPersona = setPersona;
