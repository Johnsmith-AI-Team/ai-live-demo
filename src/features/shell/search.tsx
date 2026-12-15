"use client";

/* 侧栏搜索 / ⌘K：在直播内容、商品、主播和页面里找，键盘上下选、回车打开 */
import { type ReactNode, useEffect, useRef } from "react";
import { Icon } from "../../components/icon";
import { Plat } from "../../components/plat";
import { runAct } from "../../lib/actions";
import { PRODUCTS } from "../../lib/data";
import { removedProds } from "../sections/core";
import { openProd } from "../library/prod-drawer";
import { kb } from "../library/kb-data";
import { uiLocale, useTx } from "../../lib/i18n";
import { money } from "../../lib/model";
import { closeOverlay, currentOverlay, openModal } from "../../lib/overlay";
import { go, route } from "../../lib/router";
import { hostPic, hostsAll, repaint, S, useVersion } from "../../lib/store";
import { mount } from "../../lib/mount";

type Hit = { key: string; group: string; title: string; sub?: ReactNode; img?: string | null; icon?: string; right?: ReactNode; run: () => void };
const Q = { q: "", i: 0 };

const PAGES: [string, string, string][] = [
  ["home", "home", "#/home"], ["content", "video", "#/live"], ["calendar", "calendar", "#/calendar"], ["history", "clock", "#/history"],
  ["looks", "user", "#/avatars/looks"], ["voices", "mic", "#/avatars/voices"], ["products", "box", "#/products"],
  ["kb", "book", "#/kb/brand"], ["connections", "link", "#/connections"], ["settings", "settings", "#/settings"],
];

function useHits(): Hit[] {
  const { t, label } = useTx();
  const q = Q.q.trim().toLowerCase();
  const has = (...xs: (string | null | undefined)[]) => !q || xs.some((x) => x && x.toLowerCase().includes(q));
  const leave = (f: () => void) => () => { closeOverlay(true); f(); };
  const st = (live?: string) =>
    live === "live" ? <span className="sdot danger"><i />{t("lists.st.live")}</span>
      : live === "error" ? <span className="sdot danger"><i />{t("lists.st.attn")}</span>
        : live === "scheduled" ? <span className="sdot s2-sched"><i />{t("lists.st.scheduled")}</span> : null;
  const lives: Hit[] = S.drafts.filter((d) => has(d.name, d.shop, d.platform)).slice(0, q ? 6 : 4).map((d) => ({
    key: "d" + d.id, group: q ? "lives" : "recent", title: d.name, img: hostPic(d.host),
    sub: d.platform ? <Plat name={d.platform} size={12} label={d.shop || d.platform} /> : t("lists.noPlatformYet"),
    right: st(d.live),
    run: leave(() => (d.live === "live" ? go(`#/control/${d.id}`) : runAct(`qv:${d.id}`))),
  }));
  const pages: Hit[] = PAGES.filter(([id]) => has(t(`shell.nav.${id}`), id)).slice(0, q ? 4 : 5).map(([id, icon, href]) => ({
    key: "p" + id, group: "pages", title: t(`shell.nav.${id}`), icon, run: leave(() => go(href)),
  }));
  if (!q) return [...lives, ...pages];
  // 移出商品库的不再搜到；点商品直接打开它的详情
  const prods: Hit[] = PRODUCTS.filter((p) => !removedProds().includes(p.id) && has(p.name, p.sku, p.variant)).slice(0, 5).map((p) => ({
    key: "r" + p.id, group: "products", title: p.name, img: p.img, sub: `${p.variant} · ${p.sku}`, right: <span className="small muted num">{money(p.price)}</span>,
    run: leave(() => { go("#/products"); setTimeout(() => openProd(p.id), 260); }),
  }));
  const hosts: Hit[] = hostsAll().filter((h) => (h.kind !== "Clone" || S.kind === "returning") && has(h.name, h.style, label(h.name), label(h.style))).map((h) => ({
    key: "h" + h.id, group: "avatars", title: label(h.name), img: h.img, sub: label(h.style), run: leave(() => { go("#/avatars/looks"); setTimeout(() => runAct("hostPreview:" + h.id), 260); }),
  }));
  // 知识库：通用问答、通用知识
  const k = kb();
  const know: Hit[] = [
    ...k.faq.filter((f) => has(f.q, f.a, ...(f.sim || []))).slice(0, 3).map((f) => ({ key: "f" + f.id, group: "kb", title: f.q, icon: "chat", sub: f.a, run: leave(() => go("#/kb/faq")) })),
    ...k.docs.filter((x) => has(x.t, x.body)).slice(0, 2).map((x) => ({ key: "g" + x.id, group: "kb", title: x.t, icon: "book", sub: x.body.slice(0, 80), run: leave(() => go("#/kb/gk")) })),
  ];
  // 直播记录：按名称找到的场次，点开复盘
  const hist: Hit[] = S.drafts.flatMap((d) => (d.sessions || []).map((x, i) => ({ d, x, i }))).filter(({ d }) => has(d.name)).sort((a, b) => b.x.start - a.x.start).slice(0, 3).map(({ d, x, i }) => ({
    key: "s" + d.id + i, group: "history", title: d.name, icon: "clock",
    sub: new Date(x.start).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" }), right: <span className="small muted num">{money(x.sales || 0)}</span>,
    run: leave(() => go(`#/result/${d.id}/${i}`)),
  }));
  return [...lives, ...prods, ...hosts, ...know, ...hist, ...pages];
}

function Search() {
  useVersion();
  const { t } = useTx();
  const hits = useHits();
  const inp = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  if (Q.i >= hits.length) Q.i = Math.max(0, hits.length - 1);
  useEffect(() => { inp.current?.focus(); }, []);
  useEffect(() => { list.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); });
  const move = (n: number) => { if (!hits.length) return; Q.i = (Q.i + n + hits.length) % hits.length; repaint(); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter") { e.preventDefault(); hits[Q.i]?.run(); }
  };
  let last = "";
  return (
    <>
      <div className="cmdk-h">
        <Icon n="search" />
        <input ref={inp} value={Q.q} placeholder={t("shell.cmdk.ph")} onChange={(e) => { Q.q = e.target.value; Q.i = 0; repaint(); }} onKeyDown={key} aria-label={t("shell.nav.search")} />
        <kbd>esc</kbd>
      </div>
      <div className="cmdk-b" ref={list}>
        {!hits.length ? <div className="cmdk-empty"><Icon n="search" /><span>{t("shell.cmdk.none", { q: Q.q.trim() })}</span></div> : hits.map((h, i) => {
          const head = h.group !== last ? <div className="cmdk-g" key={"g" + h.group}>{t("shell.cmdk." + h.group)}</div> : null;
          last = h.group;
          return [head, (
            <button key={h.key} className={`cmdk-i ${i === Q.i ? "on" : ""}`} onMouseMove={() => { if (Q.i !== i) { Q.i = i; repaint(); } }} onClick={h.run}>
              {h.img ? <img src={h.img} alt="" /> : <span className="cmdk-ic"><Icon n={h.icon || "chev"} /></span>}
              <span className="cmdk-t"><b data-no-i18n="1">{h.title}</b>{h.sub ? <span>{h.sub}</span> : null}</span>
              {h.right}
              <span className="cmdk-go"><Icon n="chev" /></span>
            </button>
          )];
        })}
      </div>
      <div className="cmdk-f"><span><kbd>↑</kbd><kbd>↓</kbd>{t("shell.cmdk.move")}</span><span><kbd>↵</kbd>{t("shell.cmdk.open")}</span></div>
    </>
  );
}

export function openSearch() {
  Q.q = ""; Q.i = 0;
  openModal(() => <Search />, "cmdk");
}

mount("search", (signal) => {
  document.addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k" || e.shiftKey || e.altKey) return;
    if (!document.querySelector(".shell") && !["builder", "control", "result"].includes(route()[0] || "")) return;
    e.preventDefault();
    const ov = currentOverlay();
    if (ov && document.querySelector(".modal.cmdk")) closeOverlay();
    else if (!ov) openSearch();
  }, { signal });
});
