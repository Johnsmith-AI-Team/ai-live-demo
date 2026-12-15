"use client";

/* 商品详情抽屉（商品页点一行打开）：知识 / 直播；知识框也给「商品知识」页用。
   价格、库存这些放在顶部，旁边写明从哪来：店铺的跟着店铺走，给「更新」；自己加的就地「编辑」 */
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { PlatMark } from "../../components/plat";
import { ago, money, prodOf, type Product } from "../../lib/model";
import { closeOverlay, openDrawer, openMenu } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, S, save, useVersion } from "../../lib/store";
import { openCreate } from "../create";
import { CHANGED } from "../sections/core";
import { CloseX } from "../sections/ui";
import { ProdImg } from "./common";
import { hasUpd, kb, kDoc, kFull, KMAX, KMIN, kTouched, moreOf, priceOf, setKDoc, setLocal, syncedAt, syncOne, usedIn } from "./kb-data";
import { AutoTa, Ring, SavedPill, Skel, typeOut, undoToast, useSaved } from "./kb-ui";

/** 一件商品的知识（一整段）：直接读写 S.know；AI 补全先骨架再逐字接在后面 */
export function useKnow(pid: string) {
  const v = kDoc(pid), [, force] = useState(0);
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
  const set = (val: string) => { setKDoc(pid, val); dirty.current = true; force((n) => n + 1); };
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
const PD = { tab: "know" as "know" | "lives" };
export function openProd(pid: string, tab: typeof PD.tab = "know") { PD.tab = tab; openDrawer(() => <ProdDrawer pid={pid} />); }

const STATUS: Record<string, string> = { live: "live", preparing: "live", scheduled: "scheduled", ended: "ended", error: "error", none: "draft" };
export const srcKey = (p: Product) => (p.local ? "kb.src." + String(p.local) : "kb.src.shop");

/** 自己加的商品：改名称、规格、价格、库存、SKU，边改边存 */
function LocalPop({ p }: { p: Product }) {
  useVersion();
  const { t } = useTx();
  const [o, setO] = useState({ name: p.name, variant: p.variant || "", price: p.price ? String(p.price) : "", stock: p.stock ? String(p.stock) : "", sku: p.sku || "" });
  const set = (k: keyof typeof o, v: string) => {
    const num = k === "price" || k === "stock", x = num ? v.replace(k === "price" ? /[^\d.]/g : /\D/g, "") : v;
    setO({ ...o, [k]: x });
    // 名称清空的那一刻先不存，离开时还是原来的名字
    if (k === "name" && !x.trim()) return;
    setLocal(p, { [k]: num ? Number(x) || 0 : x.trim() }); repaint();
  };
  const f = (k: keyof typeof o, l: string) => (
    <div className={`field ${k === "price" ? "kn-cur" : ""}`}><label>{t(l)}</label><input className="input" data-no-i18n="1" value={o[k]} placeholder={k === "price" ? "0.00" : k === "stock" ? "0" : undefined} inputMode={k === "price" ? "decimal" : k === "stock" ? "numeric" : undefined} onChange={(e) => set(k, e.target.value)} onBlur={() => { if (k === "name" && !o.name.trim()) setO({ ...o, name: p.name }); }} /></div>
  );
  return <div className="kn-mm">{f("name", "kb.p.fName")}{f("variant", "kb.p.fVariant")}<div className="kn-mm2 three">{f("price", "kb.info.price")}{f("stock", "kb.info.stock")}{f("sku", "kb.info.sku")}</div></div>;
}
export function EditLocal({ p, cls = "kn-src-b" }: { p: Product; cls?: string }) {
  const { t } = useTx();
  return <button className={cls} onClick={(e) => openMenu(e.currentTarget, [], { start: true, cls: "kn-edm", body: () => <LocalPop p={p} /> })}><Icon n="edit" />{t("kb.pd.edit")}</button>;
}

/** 商品从哪来，以及在哪改 */
function Source({ p }: { p: Product }) {
  const { t, tx } = useTx();
  const [busy, setBusy] = useState(false);
  const h = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(h.current), []);
  if (p.local) return <span className="kn-src"><span className="ellipsis">{t(srcKey(p))}</span><EditLocal p={p} /></span>;
  const pf = S.conn.Shopee ? "Shopee" : "TikTok", shop = S.conn.Shopee?.shop || S.conn.TikTok?.shop || t("kb.src.shop"), at = syncedAt(p.id);
  const pull = () => { setBusy(true); h.current = setTimeout(() => { setBusy(false); syncOne(p.id); render(); }, 1100); };
  return (
    <span className="kn-src">
      <PlatMark name={pf} size={14} /><span className="ellipsis">{t("kb.pd.from", { shop })}</span>
      <button className={`kn-src-b ${busy ? "on" : ""}`} disabled={busy} title={t("kb.pd.fromShop")} onClick={pull}><Icon n="refresh" />{busy ? t("kb.p.syncing") : at ? <span key={at}>{t("kb.pd.syncedAt", { t: tx(ago(at)) })}</span> : t("kb.pd.pull")}</button>
    </span>
  );
}

function ProdDrawer({ pid }: { pid: string }) {
  const { t } = useTx();
  const k = useKnow(pid);
  const [tab, setTab] = useState(PD.tab);
  const p = prodOf(pid); if (!p) return null;
  const n = Math.min(k.v.trim().length, KMIN), lives = usedIn(pid);
  const tabs = [["know", t("kb.pd.know")], ["lives", t("kb.pd.lives")]] as const;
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
        <div className="grow kn-pd-g">
          <Source p={p} />
          <h2 data-no-i18n="1">{p.name}</h2>
          <b className="num kn-pd-p" key={priceOf(p)} title={p.local ? undefined : t("kb.pd.fromShop")} data-no-i18n="1">{money(priceOf(p))}</b>
          <span className="small muted ellipsis" data-no-i18n="1">{[p.variant, p.sku].filter(Boolean).join(" · ")}</span>
          <span className={`num small muted kn-pd-q ${p.stock || p.local ? "" : "out"}`}>{p.stock || p.local ? t("kb.pd.stockN", { n: p.stock }) : t("kb.pd.soldOut")}</span>
        </div>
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
        {tab === "know" ? <KnowEd k={k} /> : lives.length ? (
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
        )}
      </div>
      <div className="drawer-f kn-df">
        <button className="btn ghost kn-rm" onClick={remove}><Icon n="trash" />{t("kb.pd.remove")}</button>
        <SavedPill on={k.saved} />
        <button className="btn primary" onClick={() => { closeOverlay(); openCreate({ products: [pid] }); }}><Icon n="video" />{t("kb.pd.useNew")}</button>
      </div>
    </div>
  );
}
