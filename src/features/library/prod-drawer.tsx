"use client";

/* 商品详情抽屉（商品页点一行打开）：知识 / 直播 / 信息；知识框也给「商品知识」页用 */
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { money, prodOf, type Product } from "../../lib/model";
import { closeOverlay, openDrawer } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, S, save } from "../../lib/store";
import { openCreate } from "../create";
import { CHANGED } from "../sections/core";
import { CloseX } from "../sections/ui";
import { ProdImg } from "./common";
import { hasUpd, kb, kDoc, kFull, KMAX, KMIN, kTouched, moreOf, platformId, setKDoc, usedIn } from "./kb-data";
import { AutoTa, Ring, SavedPill, Skel, typeOut, undoToast, useSaved } from "./kb-ui";

/** 一件商品的知识（一整段）：本地副本 + 写回 S.know；AI 补全先骨架再逐字接在后面 */
export function useKnow(pid: string) {
  const [v, setV] = useState(() => kDoc(pid));
  const [busy, setBusy] = useState<"" | "skel" | "type">("");
  const stops = useRef<Array<() => void>>([]);
  // 半路离开（换商品、停止补全、关抽屉）：停掉动画，没打完的直接写全
  const pend = useRef<string | null>(null);
  const dirty = useRef(false);
  const [saved, ping] = useSaved();
  useEffect(() => () => {
    stops.current.forEach((f) => f());
    if (pend.current != null) { setKDoc(pid, pend.current); save(); }
  }, [pid]);
  const set = (val: string) => { setKDoc(pid, val); dirty.current = true; setV(val); };
  // 改完：还没开播的场次里这件商品的话术会提示「依据改过」（会议议题 2）
  const commit = () => { if (!dirty.current) return; dirty.current = false; kTouched(pid); save(); repaint(); ping(); };
  const fill = (done?: () => void) => {
    if (kFull(pid)) { done?.(); return; }
    const base = kDoc(pid).trimEnd(), more = moreOf(pid), head = base ? base + "\n\n" : "";
    pend.current = head + more;
    setBusy("skel");
    const h = setTimeout(() => {
      setBusy("type");
      stops.current.push(typeOut(more, (s) => set(head + s), () => { pend.current = null; setBusy(""); commit(); done?.(); }));
    }, 420);
    stops.current.push(() => clearTimeout(h));
  };
  return { v, busy, set, commit, fill, saved };
}

/** 商品知识框：一个大框，写多少都行；没写够时右上角给「AI 补全」，补的内容接在后面逐字打出来 */
export function KnowEd({ k, big }: { k: ReturnType<typeof useKnow>; big?: boolean }) {
  const { t } = useTx();
  const len = k.v.trim().length, ok = len >= KMIN;
  const body = useRef<HTMLDivElement>(null);
  // AI 在末尾接着写：跟着滚到底
  useEffect(() => { const el = body.current; if (el && k.busy) el.scrollTo({ top: el.scrollHeight, behavior: k.busy === "skel" ? "smooth" : "auto" }); }, [k.v, k.busy]);
  // 点框里空白处也能进入编辑
  const focus = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("textarea,button")) return;
    const ta = e.currentTarget.querySelector("textarea"); if (!ta) return;
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  };
  return (
    <div className={`kn-kd ${big ? "big" : ""} ${ok ? "ok" : "miss"} ${k.busy ? "busy" : ""}`} onClick={focus}>
      <div className="kn-kf-h">
        <span className="kn-dot" /><label>{t("kb.k.doc")}</label>
        <em className="kn-cnt num">{t("kb.k.cnt", { n: k.v.length, max: KMAX })}</em>
        {!ok && !k.busy ? <button className="kn-ai" onClick={() => k.fill()}><Icon n="sparkle" />{t("kb.k.ai")}</button> : null}
      </div>
      <div className="kn-kd-b" ref={body}>
        <AutoTa value={k.v} minRows={8} maxLength={KMAX} readOnly={!!k.busy} typing={k.busy === "type"} placeholder={t("kb.k.ph.doc")} onChange={(e) => k.set(e.target.value)} onBlur={k.commit} />
        {k.busy === "skel" ? <Skel lines={4} /> : null}
      </div>
    </div>
  );
}

/* ---------- 抽屉 ---------- */
const PD = { tab: "know" as "know" | "lives" | "info" };
export function openProd(pid: string, tab: typeof PD.tab = "know") { PD.tab = tab; openDrawer(() => <ProdDrawer pid={pid} />); }

const STATUS: Record<string, string> = { live: "live", preparing: "live", scheduled: "scheduled", ended: "ended", error: "error", none: "draft" };
export const srcKey = (p: Product) => (p.local ? "kb.src." + String(p.local) : "kb.src.shop");

function ProdDrawer({ pid }: { pid: string }) {
  const { t, label } = useTx();
  const k = useKnow(pid);
  const [tab, setTab] = useState(PD.tab);
  const p = prodOf(pid); if (!p) return null;
  const n = Math.min(k.v.trim().length, KMIN), lives = usedIn(pid);
  const shop = S.conn.Shopee?.shop || S.conn.TikTok?.shop || "";
  const tabs = [["know", t("kb.pd.know")], ["lives", t("kb.pd.lives")], ["info", t("kb.pd.info")]] as const;
  const ti = tabs.findIndex(([x]) => x === tab);
  const remove = () => {
    const g = kb().gone; g.push(pid); save(); closeOverlay(); render();
    undoToast(m("kb.pd.removed", { name: p.name }), () => { kb().gone = kb().gone.filter((x) => x !== pid); save(); render(); });
  };
  const chg = hasUpd(pid) ? CHANGED[pid] : undefined;
  return (
    <div className="kn-pd">
      <div className="drawer-h kn-pd-h">
        <ProdImg p={p} cls="kn-pd-img" />
        <div className="grow">
          <span className="kn-src"><Icon n={p.local ? "edit" : "store"} />{p.local ? t(srcKey(p)) : shop || t("kb.src.shop")}</span>
          <h2 data-no-i18n="1">{p.name}</h2>
          <span className="small muted" data-no-i18n="1">{[p.variant, money(p.price)].filter(Boolean).join(" · ")}</span>
        </div>
        <SavedPill on={k.saved} />
        <CloseX onClick={() => closeOverlay()} label={t("common.close")} />
      </div>
      <div className="kn-tabs" style={{ ["--i" as string]: ti }}>
        {tabs.map(([x, l]) => (
          <button key={x} aria-pressed={tab === x} onClick={() => { PD.tab = x; setTab(x); }}>
            {l}{x === "know" ? <Ring n={n} of={KMIN} size={14} /> : x === "lives" ? <em className="num">{lives.length}</em> : null}
          </button>
        ))}
        <i className="kn-tabs-u" />
      </div>
      <div className="drawer-b kn-pd-b" key={tab}>
        {chg ? <div className="kn-chg"><Icon n="refresh" /><span data-no-i18n="1">{chg}</span></div> : null}
        {tab === "know" ? <KnowEd k={k} /> : tab === "lives" ? (
          lives.length ? (
            <div className="kn-lives">
              {lives.map((d, i) => (
                <button key={d.id} className="kn-life" style={{ animationDelay: `${i * 40}ms` }} onClick={() => { closeOverlay(); go(`#/builder/${d.id}/products`); }}>
                  <span className={`kn-st ${STATUS[d.live] || "draft"}`} />
                  <b data-no-i18n="1">{d.name}</b>
                  <span className="muted small">{t("kb.st." + (STATUS[d.live] || "draft"))}</span>
                  <Icon n="chev" />
                </button>
              ))}
            </div>
          ) : (
            <div className="kn-none"><Icon n="video" /><b>{t("kb.pd.noLives")}</b></div>
          )
        ) : (
          <dl className="kn-info">
            {([["price", money(p.price)], ["stock", String(p.stock)], ["sku", p.sku || "—"], ["cat", label(p.theme)], ...(p.local ? [] : [["pid", platformId(p)], ["shop", shop]])] as Array<[string, string]>).map(([a, b], i) => (
              <div key={a} style={{ animationDelay: `${i * 30}ms` }}><dt>{t("kb.info." + a)}</dt><dd data-no-i18n="1">{b}</dd></div>
            ))}
          </dl>
        )}
      </div>
      <div className="drawer-f kn-df">
        <button className="btn ghost kn-rm" onClick={remove}><Icon n="trash" />{t("kb.pd.remove")}</button>
        <button className="btn primary" onClick={() => { closeOverlay(); openCreate({ products: [pid] }); }}><Icon n="video" />{t("kb.pd.useNew")}</button>
      </div>
    </div>
  );
}
