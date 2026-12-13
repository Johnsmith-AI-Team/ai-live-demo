"use client";

/* 商品详情抽屉（商品页点一行打开）：知识 / 直播 / 信息；知识编辑器也给「商品知识」页用 */
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { money, prodOf, type Product } from "../../lib/model";
import { closeOverlay, openDrawer } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, S, save } from "../../lib/store";
import { openCreate } from "../create";
import { CHANGED, know, type Know } from "../sections/core";
import { CloseX } from "../sections/ui";
import { ProdImg } from "./common";
import { fillOf, hasUpd, KFIELDS, kb, platformId, usedIn } from "./kb-data";
import { AutoTa, Ring, SavedPill, Skel, typeOut, undoToast, useSaved } from "./kb-ui";

type F = (typeof KFIELDS)[number];
type Busy = Partial<Record<F, "skel" | "type">>;

/** 一件商品的知识：本地副本 + 写回 S.know；AI 补全先骨架再逐字打出来 */
export function useKnow(pid: string) {
  const [v, setV] = useState<Know>(() => ({ ...know(pid) }));
  const [busy, setBusy] = useState<Busy>({});
  const stops = useRef<Array<() => void>>([]);
  // 半路离开（换商品、停止补全、关抽屉）：停掉动画，没打完的直接写全
  const pend = useRef<Partial<Record<F, string>>>({});
  const dirty = useRef(false);
  const [saved, ping] = useSaved();
  useEffect(() => () => {
    stops.current.forEach((f) => f());
    const left = Object.entries(pend.current) as Array<[F, string]>;
    if (left.length) { left.forEach(([f, s]) => { know(pid)[f] = s; }); save(); }
  }, [pid]);
  const set = (f: F, val: string) => { know(pid)[f] = val; dirty.current = true; setV((o) => ({ ...o, [f]: val })); };
  const commit = () => { if (!dirty.current) return; dirty.current = false; save(); repaint(); ping(); };
  const fill = (fs: readonly F[], done?: () => void) => {
    const src = fillOf(pid);
    if (!fs.length) { done?.(); return; }
    fs.forEach((f) => { pend.current[f] = src[f]; });
    setBusy((b) => ({ ...b, ...Object.fromEntries(fs.map((f) => [f, "skel"])) }));
    let left = fs.length;
    const h = setTimeout(() => {
      setBusy((b) => ({ ...b, ...Object.fromEntries(fs.map((f) => [f, "type"])) }));
      fs.forEach((f) => stops.current.push(typeOut(src[f], (s) => set(f, s), () => {
        delete pend.current[f];
        setBusy((b) => { const n = { ...b }; delete n[f]; return n; });
        if (--left === 0) { commit(); done?.(); }
      })));
    }, 420);
    stops.current.push(() => clearTimeout(h));
  };
  return { v, busy, set, commit, fill, saved };
}

/** 空着时的最少行数：卖点、问答长一些 */
const ROWS: Record<F, number> = { points: 3, specs: 2, faq: 4, avoid: 2 };
/** 大编辑器两列：卖点、问答占整行，规格和不念并排 */
const BIG: readonly F[] = ["points", "specs", "avoid", "faq"];

export function KnowEd({ k, big }: { k: ReturnType<typeof useKnow>; big?: boolean }) {
  const { t } = useTx();
  // 点卡片空白处也能进入编辑
  const focus = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("textarea,button")) return;
    const ta = e.currentTarget.querySelector("textarea"); if (!ta) return;
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  };
  return (
    <div className={`kn-know ${big ? "big" : ""}`}>
      {(big ? BIG : KFIELDS).map((f, i) => {
        const val = k.v[f], b = k.busy[f], ok = !!val.trim();
        return (
          <div key={f} className={`kn-kf f-${f} ${ok ? "ok" : "miss"} ${b ? "busy" : ""}`} style={{ animationDelay: `${i * 40}ms` }} onClick={focus}>
            <div className="kn-kf-h">
              <span className="kn-dot" /><label>{t("kb.k." + f)}</label>
              {!ok && !b ? <button className="kn-ai" onClick={() => k.fill([f])}><Icon n="sparkle" />{t("kb.k.ai")}</button> : null}
            </div>
            {b === "skel" ? <Skel lines={ROWS[f]} /> : (
              <AutoTa value={val} minRows={ROWS[f]} typing={b === "type"} placeholder={t("kb.k.ph." + f)} onChange={(e) => k.set(f, e.target.value)} onBlur={k.commit} />
            )}
          </div>
        );
      })}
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
  const n = KFIELDS.filter((f) => k.v[f].trim()).length, lives = usedIn(pid);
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
            {l}{x === "know" ? <Ring n={n} size={14} /> : x === "lives" ? <em className="num">{lives.length}</em> : null}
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
