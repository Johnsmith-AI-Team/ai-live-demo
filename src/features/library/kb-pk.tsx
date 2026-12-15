"use client";

/* 知识库 › 商品知识：左边商品列表，右边编辑；↑↓ 换商品；一键补全逐件走一遍。
   列表里只标要处理的：没写够的带进度环和「待补全」，写够的什么也不放（都完整时不再是一整列对勾） */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { money, prodOf } from "../../lib/model";
import { toast } from "../../lib/overlay";
import { render, useApp } from "../../lib/store";
import { Shell } from "../shell/shell";
import { ProdImg } from "./common";
import { kb, kFull, kLen, KMIN, libProds, priceOf, usedIn } from "./kb-data";
import { Ring, SavedPill } from "./kb-ui";
import { Uses } from "./kb-uses";
import { EditLocal, KnowEd, openProd, useKnow } from "./prod-drawer";

const PK = { sel: "", q: "", f: "all" as "all" | "todo", run: null as null | { list: string[]; i: number } };

function step() {
  const r = PK.run; if (!r) return;
  r.i++;
  if (r.i >= r.list.length) { PK.run = null; render(); toast(m("kb.pk.doneN", { n: r.list.length })); return; }
  PK.sel = r.list[r.i]!; render();
}

/** 行尾的状态：没写够是进度环；刚补全的绿色对勾闪一下就退场；本来就完整的不放东西 */
function Mark({ len }: { len: number }) {
  const miss = len < KMIN;
  const [prev, setPrev] = useState(miss);
  const [bye, setBye] = useState(false);
  if (prev !== miss) { setPrev(miss); setBye(prev && !miss); }
  useEffect(() => { if (!bye) return; const h = setTimeout(() => setBye(false), 2000); return () => clearTimeout(h); }, [bye]);
  if (miss) return <Ring n={len} of={KMIN} />;
  return bye ? <span className="kn-pi-ok"><Ring n={KMIN} of={KMIN} /></span> : null;
}

function Editor({ pid }: { pid: string }) {
  const { t } = useTx();
  const k = useKnow(pid);
  const p = prodOf(pid)!, lv = usedIn(pid).length;
  const auto = !!PK.run && PK.run.list[PK.run.i] === pid;
  useEffect(() => { if (auto) k.fill(() => setTimeout(step, 260)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="kn-pe card">
      <div className="kn-pe-h">
        <ProdImg p={p} cls="kn-pe-img" />
        <div className="grow"><b data-no-i18n="1">{p.name}</b><span className="small muted" data-no-i18n="1">{[p.variant, p.sku, money(priceOf(p))].filter(Boolean).join(" · ")}</span></div>
        <SavedPill on={k.saved} />
        {p.local ? <EditLocal p={p} cls="btn sm ghost" /> : null}
        {lv ? <button className="btn sm ghost" onClick={() => openProd(pid, "lives")}>{t("kb.pk.usedIn", { n: lv })}<Icon n="chev" /></button> : null}
      </div>
      <KnowEd k={k} big />
    </section>
  );
}

export function PkPage() {
  useApp();
  const { t } = useTx();
  kb();
  const lib = libProds(), todo = lib.filter((p) => !kFull(p.id));
  // 最后一件也补全了：筛选回到「全部」，筛选条跟着收起来
  if (!todo.length && PK.f === "todo") PK.f = "all";
  const allOk = !!lib.length && !todo.length;
  const q = PK.q.trim().toLowerCase();
  const list = (PK.f === "todo" && !PK.run ? todo : lib).filter((p) => !q || `${p.name} ${p.sku}`.toLowerCase().includes(q));
  const sel = list.find((p) => p.id === PK.sel)?.id || list[0]?.id || "";
  const listRef = useRef<HTMLDivElement>(null);
  const [hl, setHl] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-pid="${sel}"]`);
    setHl(el ? [el.offsetTop, el.offsetHeight] : null);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [sel, list.length]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const tg = e.target as HTMLElement;
      if (tg.closest("input,textarea,[contenteditable],#overlay") || PK.run) return;
      const i = list.findIndex((p) => p.id === sel), j = Math.max(0, Math.min(list.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      if (j !== i) { e.preventDefault(); PK.sel = list[j]!.id; render(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });
  const run = () => {
    if (PK.run) { PK.run = null; render(); return; }
    const l = todo.map((p) => p.id); if (!l.length) return;
    PK.f = "all"; PK.q = ""; PK.run = { list: l, i: 0 }; PK.sel = l[0]!; render();
  };
  return (
    <Shell active="kb" sub="pk">
      <div className="page kn-page">
        <div className="page-head">
          <div><h1 className="h-page">{t("shell.nav.pk")}</h1><div className="kn-sub"><p className={`muted ${allOk ? "kn-allok" : ""}`}>{allOk ? <Icon n="check" /> : null}{t("kb.pk.sub", { a: lib.length - todo.length, n: lib.length })}</p><Uses pg="pk" pid={sel || undefined} /></div></div>
          {/* 都完整了就不留一个按不动的按钮，副标题上的对勾已经说了 */}
          {todo.length || PK.run ? (
            <button className={`btn primary lg kn-run ${PK.run ? "on" : ""}`} onClick={run}>
              {PK.run ? <><span className="kn-spin" />{t("kb.pk.running", { i: PK.run.i + 1, n: PK.run.list.length })}<span className="kn-stop">{t("kb.pk.stop")}</span></> : <><Icon n="sparkle" />{t("kb.pk.fillN", { n: todo.length })}</>}
            </button>
          ) : null}
        </div>
        {!lib.length ? (
          <div className="kn-empty card"><span className="kn-empty-ic"><Icon n="box" /></span><b>{t("kb.pk.emptyT")}</b><a className="btn primary" href="#/products"><Icon n="plus" />{t("kb.p.addBtn")}</a></div>
        ) : (
          <div className="kn-pk">
            <aside className="kn-pl card">
              <div className="kn-pl-t">
                <label className="search"><Icon n="search" /><input className="input" value={PK.q} placeholder={t("kb.p.search")} onChange={(e) => { PK.q = e.target.value; render(); }} /></label>
                {todo.length ? <div className="seg kn-seg sm">{(["all", "todo"] as const).map((x) => <button key={x} aria-pressed={PK.f === x} onClick={() => { PK.f = x; render(); }}>{t("kb.p.f." + x)}<em className="num">{x === "all" ? lib.length : todo.length}</em></button>)}</div> : null}
              </div>
              <div className="kn-pl-l" ref={listRef}>
                {hl ? <i className="kn-pl-hl" style={{ transform: `translateY(${hl[0]}px)`, height: hl[1] }} /> : null}
                {list.map((p) => { const len = kLen(p.id), miss = len < KMIN; return (
                  <button key={p.id} data-pid={p.id} className={`kn-pi ${p.id === sel ? "on" : ""}`} onClick={() => { if (!PK.run) { PK.sel = p.id; render(); } }}>
                    <ProdImg p={p} />
                    <span className="grow"><b data-no-i18n="1">{p.name}</b>{miss ? <i className="miss">{t("kb.p.miss")}</i> : <i data-no-i18n="1">{p.variant}</i>}</span>
                    <Mark len={Math.min(len, KMIN)} />
                  </button>
                ); })}
                {!list.length ? <p className="kn-pl-no">{t("kb.p.noMatch")}</p> : null}
              </div>
              <div className="kn-pl-k"><kbd>↑</kbd><kbd>↓</kbd>{t("kb.pk.keys")}</div>
            </aside>
            {sel ? <Editor key={sel + (PK.run ? ":r" : "")} pid={sel} /> : <section className="kn-pe card kn-pe-none"><Icon n="check" /></section>}
          </div>
        )}
      </div>
    </Shell>
  );
}
