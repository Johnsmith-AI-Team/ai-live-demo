"use client";

/* 外壳：左侧导航（展开 248px / 收起成 56px 图标栏，按当前页只展开所在分组），左下额度、运行环境、语言、平台授权、设置、通知。
   对应原型 nav.js + Step 0（额度 / 环境 / 语言 / 铃铛）+ Step 1（品牌名、平台授权挪到左下）。 */
import { type ReactNode, useEffect, useState } from "react";
import { Icon } from "../../components/icon";
import { runAct } from "../../lib/actions";
import { m, setLang, useLang, useTx } from "../../lib/i18n";
import { closeOverlay, openMenu, openModal, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, S, save, useApp } from "../../lib/store";
import { homeNeeds } from "../home/needs";
import { openSearch } from "./search";
import { openNotifications } from "./notifications";

type NavChild = { id: string; href: string };
type NavItem = { id: string; icon: string; href?: string; children?: NavChild[] };
// 原型 pages.js 的 NAV，经 Step 1 调整：Live 下为 Live content / Calendar / History；平台授权挪到左下
const NAV: NavItem[] = [
  { id: "home", icon: "home", href: "#/home" },
  { id: "live", icon: "video", children: [{ id: "content", href: "#/live" }, { id: "calendar", href: "#/calendar" }, { id: "history", href: "#/history" }] },
  { id: "avatars", icon: "user", children: [{ id: "looks", href: "#/avatars/looks" }, { id: "voices", href: "#/avatars/voices" }] },
  { id: "products", icon: "box", href: "#/products" },
  { id: "kb", icon: "book", children: [{ id: "brand", href: "#/kb/brand" }, { id: "pk", href: "#/kb/pk" }, { id: "faq", href: "#/kb/faq" }, { id: "gk", href: "#/kb/gk" }] },
];

// 手动开合过的分组；换页后重置，默认只展开当前所在分组
const navManual: Record<string, boolean> = {};
if (typeof window !== "undefined") window.addEventListener("hashchange", () => { for (const k in navManual) delete navManual[k]; });

// 原型就地切 .nv-c，不整页重绘（焦点、菜单都不动）；不在带侧栏的页面才整页画
export function toggleNav() {
  S.navCollapsed = !S.navCollapsed;
  save();
  if (document.querySelector(".shell.nv1")) repaint(); else render();
}

function useNavShortcut() {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "\\") { e.preventDefault(); toggleNav(); } };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, []);
}

export function Shell({ active, sub, children }: { active: string; sub?: string | null; children: ReactNode }) {
  const st = useApp();
  const { t } = useTx();
  const lang = useLang();
  const [, setTick] = useState(0);
  useNavShortcut();

  const needs = homeNeeds().length;
  const live = st.drafts.filter((d) => d.live === "live").length;
  const badges: Record<string, { full: ReactNode; dot: string; tip: string }> = {};
  if (needs) badges.home = { full: <span className="nb-count">{needs}</span>, dot: "home", tip: t(needs === 1 ? "shell.nav.needs1" : "shell.nav.needsN", { n: needs }) };
  if (live) badges.live = { full: <span className="nb-live"><i />{t("shell.nav.liveBadge", { n: live })}</span>, dot: "live", tip: t("shell.nav.liveNow", { n: live }) };

  const isOpen = (n: NavItem) => (n.id in navManual ? navManual[n.id]! : n.id === active);
  const lbl = (id: string) => t(`shell.nav.${id}`);

  const brand = st.brandName || t("shell.nav.workspace");
  const mark = ((st.brandName || "Your workspace").match(/\b[A-Za-z0-9]/g) || ["X"]).slice(0, 2).join("").toUpperCase();
  const unread = (st.notifications || []).filter((n) => !n.read).length;
  const low = st.quotaMins <= 0;
  const pct = Math.min(100, Math.round((st.quotaMins / (st.quotaTotal || 60)) * 100));
  const connWarn = st.persona === "returning" && !!st.conn.Shopee && !st.shopeeRefreshed;
  const collapseLbl = t(st.navCollapsed ? "shell.nav.expand" : "shell.nav.collapse");

  return (
    <div className={`shell nv1 ${st.navCollapsed ? "nv-c" : ""}`}>
      <aside className="side">
        <div className="nv-top">
          <div className="nv-ws" role="button" title={brand} onClick={(e) => wsMenu(e.currentTarget, brand, mark)}>
            <img className="nv-logo" src="assets/logo.svg" alt="" width={32} height={32} />
            <div className="nv-txt"><b data-no-i18n="1">{brand}</b><span>{t("shell.nav.brandWorkspace")}</span></div>
            <span className="nv-hide"><Icon n="chevd" /></span>
          </div>
          <button className="nv-col" onClick={toggleNav} aria-label={collapseLbl} title={t(st.navCollapsed ? "shell.nav.expandTitle" : "shell.nav.collapseTitle")}><Icon n="panel" /></button>
        </div>
        <button className="nv-search" title={t("shell.nav.searchTitle")} onClick={openSearch}>
          <Icon n="search" /><span className="nv-lbl">{t("shell.nav.search")}</span><kbd className="nv-hide">⌘K</kbd>
        </button>
        <nav className="nav" aria-label={t("shell.nav.main")}>
          {NAV.map((n) => {
            const b = badges[n.id], on = n.id === active;
            const href = n.href || n.children![0]!.href;
            const fly = (
              <div className="nv-fly" role="menu">
                <div className="nv-fly-h"><b>{lbl(n.id)}</b>{b && <span>{b.tip}</span>}</div>
                {n.children?.map((c) => <a key={c.id} role="menuitem" href={c.href} className={on && c.id === sub ? "on" : ""}>{lbl(c.id)}</a>)}
              </div>
            );
            const row = (
              <a className={`nav-item ${on ? (n.children ? "parent-on" : "active") : ""}`} href={href} aria-label={lbl(n.id)}>
                <Icon n={n.icon} /><span className="nv-lbl">{lbl(n.id)}</span><span className="nv-badge">{b?.full}</span>{b && <span className={`rb ${b.dot}`} />}
              </a>
            );
            if (!n.children) return <div className="nv-ri" key={n.id}>{row}{fly}</div>;
            const open = isOpen(n);
            return (
              <div className="nv-ri" data-group={n.id} key={n.id}>
                <div className="nv-gh">
                  {row}
                  <button className={`nv-tg ${open ? "open" : ""}`} aria-label={t("shell.nav.showPages", { label: lbl(n.id) })} aria-expanded={open}
                    onClick={() => { navManual[n.id] = !open; setTick((x) => x + 1); }}><Icon n="chevd" /></button>
                </div>
                <div className={`nv-subw ${open ? "open" : ""}`}>
                  <div className="nav-sub">{n.children.map((c) => <a key={c.id} href={c.href} className={on && c.id === sub ? "active" : ""} tabIndex={open ? 0 : -1}>{lbl(c.id)}</a>)}</div>
                </div>
                {fly}
              </div>
            );
          })}
        </nav>
        <div className="nv-foot">
          <div className={`v15-side-meta ${low ? "low" : ""}`}>
            <div className="v15-meta-row">
              <span className="small" style={{ fontSize: "11.5px", fontWeight: 600, color: low ? "var(--danger)" : "var(--fg-2)" }}>{t(st.persona === "new_self" ? "demo.v15.quota_trial" : "demo.v15.quota_plan")}</span>
              <span className="num" style={{ fontSize: "11.5px", fontWeight: 650, color: low ? "var(--danger)" : "var(--fg)" }}>{low ? t("demo.v15.quota_empty") : t("demo.v15.quota_left", { n: st.quotaMins })}</span>
            </div>
            <div className="v15-qbar"><i style={{ width: `${pct}%` }} /></div>
            <div className="v15-meta-row" style={{ marginTop: 2 }}>
              <button className={`v15-env-chip ${st.runtime === "electron" ? "electron" : ""}`} onClick={() => runAct("v15ToggleRuntime")} title={t(st.runtime === "electron" ? "demo.v15.env_electronTip" : "demo.v15.env_webTip")}>
                <Icon n={st.runtime === "electron" ? "laptop" : "globe"} /><span>{t("demo.v15.env_" + st.runtime)}</span>
              </button>
              <LangSwitch lang={lang} label={t("shell.nav.language")} />
            </div>
          </div>
          <div className="nv-ri">
            <a className={`nav-item ${active === "connections" ? "active" : ""}`} href="#/connections" aria-label={lbl("connections")}>
              <Icon n="link" /><span className="nv-lbl">{lbl("connections")}</span>
              <span className="nv-badge">{connWarn && <span className="nb-warn" title={t("shell.nav.expiring")} />}</span>{connWarn && <span className="rb connections" />}
            </a>
            <div className="nv-fly"><div className="nv-fly-h"><b>{lbl("connections")}</b></div></div>
          </div>
          <div className="nv-ri">
            <a className={`nav-item ${active === "settings" ? "active" : ""}`} href="#/settings" aria-label={lbl("settings")}><Icon n="settings" /><span className="nv-lbl">{lbl("settings")}</span></a>
            <div className="nv-fly"><div className="nv-fly-h"><b>{lbl("settings")}</b></div></div>
          </div>
          <div className="nv-ri">
            <a className="nav-item" aria-label={t("shell.nav.helpAria")} onClick={(e) => helpMenu(e.currentTarget)}><Icon n="help" /><span className="nv-lbl">{lbl("help")}</span></a>
            <div className="nv-fly"><div className="nv-fly-h"><b>{lbl("help")}</b></div></div>
          </div>
          <div className="nv-me">
            <div className="av" title="Alex Lin">AL</div>
            <div className="nv-txt"><b>Alex Lin</b><span>{t("shell.nav.owner")}</span></div>
            <button className="btn sm icon ghost nv-hide v15-bell-btn" aria-label={t("shell.nav.notifications")} onClick={openNotifications}>
              <Icon n="bell" />{unread ? <span className="v15-bell-count num">{unread}</span> : null}
            </button>
          </div>
        </div>
      </aside>
      <div className="main">{children}</div>
    </div>
  );
}

export function LangSwitch({ lang, label }: { lang: string; label?: string }) {
  return (
    <div className="v15-lang" role={label ? "group" : undefined} aria-label={label}>
      <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>EN</button>
      <button className={lang === "zh" ? "on" : ""} onClick={() => setLang("zh")}>中文</button>
    </div>
  );
}

/* ---------- 工作区菜单、帮助菜单、快捷键 ---------- */
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const modKey = () => (isMac() ? "⌘" : "Ctrl");
/** 菜单在 MenuRoot 里渲染，文字用小组件跟着语言走 */
function T({ k }: { k: string }) { const { t } = useTx(); return <>{t(k)}</>; }
function wsMenu(el: Element, brand: string, mark: string) {
  openMenu(el, [
    { label: <span className="mn-ws"><span className="brand-mark">{mark}</span><span className="grow"><b data-no-i18n="1">{brand}</b><i>{<T k="shell.ws.only" />}</i></span><Icon n="check" /></span>, on: () => {} },
    "-",
    { label: <><Icon n="settings" />{<T k="shell.ws.settings" />}</>, on: () => go("#/settings") },
    { label: <><Icon n="link" />{<T k="shell.ws.connections" />}</>, on: () => go("#/connections") },
  ], { start: true, cls: "mn-side" });
}
function helpMenu(el: Element) {
  const t = (k: string) => m("shell." + k);
  openMenu(el, [
    { label: <><Icon n="search" /><span className="grow">{<T k="shell.help.search" />}</span><kbd>{`${modKey()} K`}</kbd></>, on: () => openSearch() },
    { label: <><Icon n="book" />{<T k="shell.help.center" />}</>, on: () => toast(t("toast.help")) },
    { label: <><Icon n="keyboard" />{<T k="shell.help.shortcuts" />}</>, on: () => openModal(() => <Shortcuts />, "sm mn-keys") },
    "-",
    { label: <><Icon n="chat" />{<T k="shell.help.contact" />}</>, on: () => toast(t("help.contactToast")) },
  ], { start: true, cls: "mn-side" });
}
function Shortcuts() {
  const { t } = useTx();
  const k = (x: string) => t("shell.keys." + x);
  const mod = modKey();
  const row = (keys: string[], what: string) => <div className="kb-r" key={what}><span>{what}</span><span className="kb-k">{keys.map((x) => <kbd key={x}>{x}</kbd>)}</span></div>;
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 19 }}>{k("title")}</h2><button className="btn sm icon ghost" aria-label={t("common.close")} onClick={() => closeOverlay()}><Icon n="close" /></button></div>
      <div className="modal-b kb-b">
        <span className="eyebrow">{k("general")}</span>
        {row([mod, "K"], k("search"))}{row([mod, "\\"], k("nav"))}{row(["Esc"], k("close"))}
        <span className="eyebrow">{k("studio")}</span>
        {row([mod, "Z"], k("undo"))}{row([mod, "D"], k("dup"))}{row(["Delete"], k("del"))}{row(["← ↑ → ↓"], k("move"))}{row(["Shift", "← ↑ → ↓"], k("moveFar"))}
      </div>
    </>
  );
}

