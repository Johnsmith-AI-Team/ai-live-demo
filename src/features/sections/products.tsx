"use client";

/* ③ 商品与话术（原型 builder2 B2.products → builder3 空状态 → v15-s3 示例商品 → v15-s5 改写后的最终版本）
   商品页签：搜索、4 种筛选、多选删除、清空重选、点行开商品知识抽屉；复刻主播多出「关联片段」列和「批量匹配」
   话术页签：整段富文本（停顿胶囊、发音标注、近景标记）、敏感词、一键全部沿用确认 */
import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { FLAG_WORDS, SCRIPTS } from "../../lib/data";
import { useTx } from "../../lib/i18n";
import { customVis, flagged, money, plain, prodOf, scriptText, textOf, unconfirmed, voiceOf } from "../../lib/model";
import { closeOverlay, currentOverlay, openMenu, toast } from "../../lib/overlay";
import { m } from "../../lib/i18n";
import { go, route } from "../../lib/router";
import { onBeforeRender, render, repaint, S, save, useApp } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { openConnect } from "../shell/overlays";
import { runAct } from "../../lib/actions";
import { openClipBind } from "../builder/clip-bind";
import { clipOfP, cloneOn, cur, draftScript, isLive, isLocal, P5, probs, removedProds, setText, SRC_LABEL, UI } from "./core";
import { openAi, openBatchAi, openComp, openFind, openPick, openStrat, openTimeline, pauseEd, sayEd, sayNew, tokenMenu, flagMenu } from "./product-overlays";
import { Chip, Head, PImg, Sw, Thumb } from "./ui";
import { Basis } from "./basis";
import { FitTag, ShotBand, ShotCell, showShots, ShotStrip } from "../shots/bits";
import { TalkBtn } from "./talk";
import { FkCell, fkEnsureScript, fkMissing, fkOf, origScript, ScriptFit } from "../fk";
import { hostOf } from "../../lib/store";
import { ProdModeBar, ProdModeBtns } from "../fk/mode";

type T = ReturnType<typeof useTx>;

/* ---------- 状态胶囊（s5 chipFor） ---------- */
export function ChipFor({ d, pid }: { d: Draft; pid: string }) {
  const { t, label } = useTx();
  const pr = probs(d, pid), s = d.scripts[pid];
  if (!s || !s.enabled) return <Chip k="todo">{label("Off")}</Chip>;
  if (pr.length) return <Chip k="warn">{label(pr[0])}</Chip>;
  // 示例商品：能预览，开播前要换成店铺里的商品，不显示「已就绪」
  if (d.sample) return <Chip k="pre">{t("scripts.sample.chip")}</Chip>;
  if (s.ready === false) return <Chip k="pre">{label(s.carried ? "From last live · check it" : "Draft · check it")}</Chip>;
  return <Chip k="ok">{t("scripts.readyMark")}</Chip>;
}

/* ---------- 动画：切页签时内容淡入（原型 render 包装：.s5-pane 加 .in、.s5-rows 加 .stag，同一页内重绘不重播） ---------- */
/* 类名直接加在 DOM 上（React 不管这两个类），之后同一页签内重绘保留；切页签时 key 变化换新元素再加 */
// 原型下一次整页重绘就换成了没有这两个类的新节点；这里在下一次重绘前摘掉，之后新出现的行不会再错位淡入
// 换页时路由订阅会先把页面画出来，紧接着同一轮里才跑整页 render；同一轮里加上的不摘
let paneFresh = false;
onBeforeRender(() => { if (paneFresh) return; document.querySelector(".s5-pane")?.classList.remove("in"); document.querySelector(".s5-rows")?.classList.remove("stag"); });
function usePaneAnim(key: string) {
  useLayoutEffect(() => {
    paneFresh = true; setTimeout(() => { paneFresh = false; }, 0);
    document.querySelector(".s5-pane")?.classList.add("in");
    document.querySelector(".s5-rows")?.classList.add("stag");
  }, [key]);
}

/* 会议议题 1：「卖什么、什么顺序」和「主播说什么」是两个决定，拆成「商品」「话术」两节，各管各的 */
export function ProductsSection({ d }: { d: Draft; view?: string }) {
  useApp();
  const tx = useTx(), { t } = tx;
  usePaneAnim("products");
  return (
    <>
      <Head title={tx.label("Products")} desc="">
        {/* 走查：没商品时空状态里已有「添加商品」，页头不重复；有商品后这一步的主按钮是底栏「下一步」，这里是普通按钮；直播中商品清单锁定，不显示 */}
        {isLive(d) ? null : d.mode === "fk" ? <ProdModeBtns d={d} add={(fk) => openPick(false, fk)} /> : d.products.length ? <button className="btn" onClick={() => openPick()}><Icon n="plus" />{t("scripts.addProducts")}</button> : null}
      </Head>
      {/* 复刻 D2：真人讲解直播的商品步说清每件商品播自己的视频 */}
      {d.mode === "fk" ? <ProdModeBar d={d} /> : <ShotBand d={d} />}
      <div className="s5-pane" data-t="products"><ProductsTab d={d} tx={tx} /></div>
    </>
  );
}
export function ScriptsSection({ d }: { d: Draft; view?: string }) {
  useApp();
  const tx = useTx(), { t } = tx;
  const once = useRef(false);
  if (!once.current) {
    once.current = true;
    // 进来先停在第一条有问题的（敏感词、没写、商品页变了）；从商品步点「检查话术」进来的保留它选的那条
    const bad = d.products.find((p) => probs(d, p).some((x) => x !== "Clip failed"));
    if (bad && !UI.fresh.includes(UI.sel || "")) UI.sel = bad;
  }
  if (UI.fresh.length) UI.fresh = [];
  usePaneAnim("scripts");
  return (
    <>
      <Head title={tx.label("Scripts")} desc="">
        {d.products.length ? <><TalkBtn d={d} onRedo={() => openBatchAi("all")} /><button className="btn" onClick={() => openStrat()}><Icon n="settings" />{t("scripts.strategy")}</button><button className="btn" onClick={() => openBatchAi()}><Icon n="sparkle" />{t("scripts.writeAiAll")}</button>
          <button className="btn icon" aria-label={t("scripts.more")} onClick={(e) => openMenu(e.currentTarget, [{ label: <span className="s5-mi"><Icon n="search" /><span>{t("scripts.fr.title")}</span></span>, on: () => openFind() }])}><Icon n="more" /></button></> : null}
      </Head>
      <div className="s5-pane" data-t="scripts"><ScriptsTab d={d} tx={tx} /></div>
    </>
  );
}

/* ---------- 空状态 / 示例商品提示（builder2 b2products → builder3 → v15-s3） ---------- */
function SampleBanner({ d, t }: { d: Draft; t: T["t"] }) {
  if (!d.sample) return null;
  const conn = !!(d.platform && S.conn[d.platform] && d.shop);
  return (
    <div className={`notice ${conn ? "" : "warn"}`} style={{ marginBottom: 14 }}>
      <Icon n={conn ? "info" : "store"} />
      <div className="grow"><b>{t(conn ? "scripts.sample.replaceT" : "scripts.sample.usingT")}</b>{t(conn ? "scripts.sample.replaceD" : "scripts.sample.usingD")}</div>
      <button className={`btn sm ${conn ? "primary" : ""}`} onClick={() => (conn ? openPick() : connectFor(d))}>{t(conn ? "scripts.sample.choose" : "scripts.sample.connect")}</button>
    </div>
  );
}
export function connectFor(d: Draft) {
  openConnect(d.platform || "Shopee", (p, o) => {
    d.platform = p; d.shop = o.shop; d.region = o.region; save(d); render();
    if (route()[2] === "products" && d.sample) openPick();
  });
}
function EmptyProducts({ d, t }: { d: Draft; t: T["t"] }) {
  const sampleBtn = !S.firstLive ? <button className="btn" onClick={() => trySample()}><Icon n="sparkle" />{t("scripts.trySample")}</button> : null;
  const prev = d.prevProducts as string[] | undefined;
  if (prev) {
    return (
      <div className="card"><div className="empty"><Icon n="box" /><p><b>{t("scripts.pickForLive")}</b></p><p className="muted small">{t("scripts.prevBack", { from: String(d.prevFrom || "") })}</p>
        <button className="btn primary" onClick={() => openPick()}><Icon n="plus" />{t("scripts.addProducts")}</button>{sampleBtn}</div></div>
    );
  }
  // 空的时候没有可替换的示例商品，「替换示例商品」提示和下面的「添加商品」是同一件事，不再出
  return (
    <>
      <div className="card"><div className="empty"><Icon n="box" /><p className="muted">{t("scripts.noProducts")}</p><button className="btn primary" onClick={() => openPick()}><Icon n="plus" />{t("scripts.addProducts")}</button>{sampleBtn}</div></div>
    </>
  );
}
function trySample() {
  const d = cur(); if (!d) return;
  d.products = ["p1", "p2", "p3"]; d.sample = true;
  d.products.forEach((id) => { if (!d.scripts[id]) d.scripts[id] = Object.assign({ enabled: true, weight: 60, loops: 2 }, SCRIPTS[id as keyof typeof SCRIPTS]); });
  save(d); render(); toast(m("scripts.sampleAdded"));
}

/* ---------- 商品页签 ---------- */
function ProductsTab({ d, tx }: { d: Draft; tx: T }) {
  const { t, label } = tx;
  if (P5.did !== d.id) { P5.did = d.id; P5.q = ""; P5.f = "all"; P5.sel = []; }
  if (!d.products.length) return <EmptyProducts d={d} t={t} />;
  const clone = cloneOn(d), shots = showShots(d);
  // 会议议题 1.2：商品步只回答「卖什么、什么顺序」；话术、画面的列和筛选挪去话术步，复刻主播只读显示有没有真人讲解
  const fl: Record<string, (p: string) => boolean> = {
    all: () => true,
    noclip: (p) => !clipOfP(d, p),
    // 复刻 D1：用复刻视频 / 用 AI 主播
    fk: (p) => !!fkOf(d, p),
    ai: (p) => !fkOf(d, p),
    gone: (p) => removedProds().includes(p),
  };
  const cnt = (k: string) => d.products.filter(fl[k]!).length;
  if (!fl[P5.f] || P5.f === "noclip" || (!clone && (P5.f === "fk" || P5.f === "ai")) || (P5.f === "gone" && !cnt("gone"))) P5.f = "all";
  const q = P5.q.toLowerCase();
  const fresh = UI.fresh.filter((x) => d.products.includes(x));
  const list = d.products.filter((pid) => { const p = prodOf(pid)!; return fl[P5.f]!(pid) && (!q || p.name.toLowerCase().includes(q) || (p.sku || "").toLowerCase().includes(q)); });
  P5.sel = P5.sel.filter((x) => d.products.includes(x));
  const chips: Array<[string, string]> = [["all", "chipAll"], ...(clone ? ([["fk", "fk.prod.chipFk"], ["ai", "fk.prod.chipAi"]] as Array<[string, string]>) : []), ...(cnt("gone") ? ([["gone", "goneTag"]] as Array<[string, string]>) : [])];
  const miss = clone && d.mode !== "fk" ? fkMissing(d) : [];
  const nSel = P5.sel.length;
  const cols = clone || shots ? "s5-g s5-gp clone" : "s5-g s5-gp";
  const rm1 = (pid: string) => { d.products = d.products.filter((x) => x !== pid); save(d); render(); toast(m("scripts.removedN", { n: 1 })); };
  const allOn = !!list.length && list.every((p) => P5.sel.includes(p));
  const selAll = () => { const all = list.every((x) => P5.sel.includes(x)); P5.sel = all ? P5.sel.filter((x) => !list.includes(x)) : [...new Set([...P5.sel, ...list])]; render(); };
  const rmSel = () => { const n = P5.sel.length; d.products = d.products.filter((p) => !P5.sel.includes(p)); P5.sel = []; save(d); render(); toast(m("scripts.removedN", { n })); };
  return (
    <>
      <SampleBanner d={d} t={t} />
      {fresh.length ? (
        <div className="notice s5-fresh"><Icon n="sparkle" /><div className="grow"><b>{t("scripts.fresh.t", { n: fresh.length })}</b>{t("scripts.fresh.d")}</div>
          <button className="btn sm ghost" onClick={() => { UI.fresh = []; repaint(); }}>{t("scripts.fresh.later")}</button>
          <button className="btn sm" onClick={() => b2script(fresh[0]!)}>{t("scripts.fresh.go")}<Icon n="chev" /></button></div>
      ) : null}
      <div className="s5-tools">
        <div className="search s5-q"><Icon n="search" /><input className="input" placeholder={t("scripts.searchProducts")} value={P5.q} onChange={(e) => { P5.q = e.target.value; render(); }} /></div>
        {chips.length > 1 ? <div className="s5-fcs">{chips.map(([k, n]) => <button key={k} className={`s5-fc ${P5.f === k ? "on" : ""}`} onClick={() => { P5.f = k; render(); }}>{k === "fk" ? <Icon n="film" /> : null}{t(n.startsWith("fk.") ? n : "scripts." + n)}<i className="num">{cnt(k)}</i></button>)}</div> : null}
        <div className="grow" />
        {nSel ? <button className="btn sm ghost danger" onClick={rmSel}><Icon n="trash" />{t("scripts.removeN", { n: nSel })}</button> : (
          <button className="btn sm icon ghost" aria-label={t("scripts.more")} onClick={(e) => openMenu(e.currentTarget, [{ label: t("scripts.clearRepick"), on: () => openPick(true) }])}><Icon n="more" /></button>
        )}
      </div>
      {miss.length && !isLive(d) ? (
        <div className="fk-miss"><Icon n="film" /><span className="grow">{t("fk.prod.missing", { name: label(hostOf(d.host)?.name || ""), n: miss.length })}</span>
          <button className="btn sm" onClick={() => openPick(false, true)}><Icon n="plus" />{t("fk.prod.addThem")}</button></div>
      ) : null}
      <div className="card s5-tbl">
        <div className={`${cols} s5-hd`}><span className={`s5-cb ${allOn ? "on" : ""}`} onClick={selAll}><Icon n="check" /></span><span>#</span><span /><span>{t("scripts.colProduct")}</span>{clone ? <span>{t("fk.prod.col")}</span> : shots ? <span>{t("shots.c.col")}</span> : null}<span /></div>
        <div className="s5-rows">
          {list.length ? list.map((pid) => {
            const p = prodOf(pid)!, i = d.products.indexOf(pid), on = P5.sel.includes(pid);
            return (
              <div key={pid} className={`${cols} s5-r ${on ? "on" : ""}`} style={{ ["--k" as string]: Math.min(i, 12) }}>
                <span className={`s5-cb ${on ? "on" : ""}`} onClick={() => { P5.sel = on ? P5.sel.filter((x) => x !== pid) : [...P5.sel, pid]; render(); }}><Icon n="check" /></span>
                <span className="pnum num">{i + 1}</span><PImg p={p} cls="s5-pi" />
                <span className="s5-pn"><b className="ellipsis" data-no-i18n="1">{p.name}</b><span className="small muted"><span className="num">{p.price ? money(p.price) : "—"}</span>{p.sku ? <> · <span data-no-i18n="1">{p.sku}</span></> : null}{d.sample ? ` · ${t("scripts.sampleTag")}` : ""}{isLocal(p) ? <em className="s5-src">{label(SRC_LABEL[String(p.local)])}</em> : null}</span>{removedProds().includes(pid) ? <span className="s5-gone"><Icon n="alert" />{t("scripts.goneTag")}<button className="link small" onClick={() => rm1(pid)}>{t("scripts.goneRm")}</button></span> : null}</span>
                {/* 复刻主播：只读，点开是片段库里这件商品那一组（片段在主播身上管，会议 6.x） */}
                {/* 复刻 D1：这件商品用哪段真人讲解（同一商品有几段时默认最新的，能换），或者 AI 生成画面 */}
                {clone ? <span><FkCell d={d} pid={pid} /></span> : shots ? <span><ShotCell d={d} pid={pid} /></span> : null}
                <span className="s5-mv">
                  <button className="btn xs icon ghost" disabled={i === 0} onClick={() => moveProd(d, i, -1)} aria-label={t("scripts.moveUp")}><Icon n="chev" /></button>
                  <button className="btn xs icon ghost" disabled={i === d.products.length - 1} onClick={() => moveProd(d, i, 1)} aria-label={t("scripts.moveDown")}><Icon n="chev" /></button>
                </span>
              </div>
            );
          }) : <p className="small muted s5-none">{t("scripts.noMatch")}</p>}
        </div>
      </div>
    </>
  );
}
export function moveProd(d: Draft, i: number, dir: number) {
  const j = i + dir; [d.products[i], d.products[j]] = [d.products[j]!, d.products[i]!]; save(d); render();
}
export function b2script(pid: string) { const d = cur(); UI.sel = pid; if (d) go(`#/builder/${d.id}/scripts`); else render(); }

/* ---------- 话术页签 ---------- */
const TK = /⟦(p|s|c):([^⟧]*)⟧/g;
function EdBody({ text, pid }: { text: string; pid: string }) {
  const allow = S.allow || [];
  const words = ["best ever", "guaranteed", "100%", "cure"].filter((w) => !allow.includes(w));
  const mark = (s: string, k: string) => {
    if (!s) return [];
    const re = words.length ? new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\%]/g, "\\$&")).join("|"), "gi") : null;
    if (!re) return [s];
    const out: React.ReactNode[] = []; let last = 0, mm: RegExpExecArray | null, n = 0;
    while ((mm = re.exec(s))) {
      if (mm.index > last) out.push(s.slice(last, mm.index));
      const w = words.find((x) => x.toLowerCase() === mm![0].toLowerCase())!;
      out.push(<span key={k + n++} className="flag s5-fw" onClick={(e) => flagMenu(w, pid, e.currentTarget)}>{mm[0]}</span>);
      last = re.lastIndex;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  };
  const out: React.ReactNode[] = [];
  let last = 0, i = 0, mm: RegExpExecArray | null; TK.lastIndex = 0;
  while ((mm = TK.exec(text))) {
    out.push(...mark(text.slice(last, mm.index), "m" + i));
    last = TK.lastIndex;
    const k = mm[1], v = mm[2]!, tk = mm[0], idx = i;
    if (k === "p") out.push(<span key={"t" + i} className="s5-tk p" contentEditable={false} data-tk={tk} data-i={i} onClick={() => pauseEd(idx)}><Icon n="pause" /><b className="num">{`${v}s`}</b></span>);
    if (k === "s") { const [w, r] = v.split("|"); out.push(<span key={"t" + i} className="s5-tk s" contentEditable={false} data-tk={tk} data-i={i} title={r} onClick={() => sayEd(idx)}>{w}<i>{r}</i></span>); }
    if (k === "c") out.push(<span key={"t" + i} className="s5-tk c" contentEditable={false} data-tk={tk} data-i={i} onClick={(e) => tokenMenu(idx, e.currentTarget)}><Icon n="video" /><b data-no-i18n="1">{v.split("|")[0]}</b></span>);
    i++;
  }
  out.push(...mark(text.slice(last), "z"));
  return <>{out}</>;
}

/* 编辑器：输入时不重绘（原型同样只在失焦后提交），提交后换 key 让内容按新文本重建 */
export const ED = { gen: 0, dirty: false, needR: false, range: null as Range | null };
export const edEl = () => document.querySelector<HTMLElement>("[data-s5ed]");
function serialize(el: Node): string {
  let s = "";
  el.childNodes.forEach((n) => {
    if (n.nodeType === 3) s += n.textContent;
    else if ((n as HTMLElement).dataset && (n as HTMLElement).dataset.tk) s += (n as HTMLElement).dataset.tk;
    else if ((n as Element).tagName === "BR") s += "\n";
    else { if ((n as Element).tagName === "DIV" || (n as Element).tagName === "P") s += "\n"; s += serialize(n); }
  });
  return s;
}
export function commitEd() {
  const ed = edEl(); if (!ed) return;
  const d = cur(); if (!d) return;
  const pid = ed.dataset.s5ed!, s = d.scripts[pid]!;
  setText(s, serialize(ed).replace(/ /g, " "));
  if (!probs(d, pid).length) s.ready = true;
  ED.gen++;
  save(d);
}
/** 在光标处插入一个标记（停顿 / 发音 / 近景），然后提交并重绘 */
export function insertTk(tk: string) {
  const ed = edEl(); if (!ed) return;
  const node = document.createElement("span"); node.dataset.tk = tk; node.contentEditable = "false";
  let r = ED.range && ed.contains(ED.range.startContainer) ? ED.range : null;
  if (!r) { r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); }
  r.deleteContents(); r.insertNode(document.createTextNode(" ")); r.insertNode(node);
  commitEd(); render();
}
if (typeof document !== "undefined") {
  document.addEventListener("selectionchange", () => { const ed = edEl(), s = getSelection(); if (ed && s && s.rangeCount && ed.contains(s.getRangeAt(0).startContainer)) ED.range = s.getRangeAt(0).cloneRange(); });
  document.addEventListener("click", () => {
    if (!ED.needR) return;
    setTimeout(() => {
      if (!ED.needR || currentOverlay() || document.querySelector("body > .menu")) return;
      const a = document.activeElement; if (a && a.closest && a.closest("[data-s5ed]")) return;
      ED.needR = false; render();
    }, 0);
  });
}

/* 试听（1.0 listen）：r2 只就地换按钮图标，不重绘 */
const LS = { on: false };
function stopAudio() { LS.on = false; if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); repaint(); }
function listen(d: Draft, pid: string) {
  const was = LS.on; if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); LS.on = false;
  if (was) { repaint(); return; }
  LS.on = true; repaint();
  if (typeof speechSynthesis === "undefined") return;
  const u = new SpeechSynthesisUtterance(scriptText(d.scripts[pid]));
  const v = voiceOf(d.voice); const mt = speechSynthesis.getVoices().find((x) => v && x.name.startsWith((v as { synth?: string }).synth || "\u0000"));
  if (mt) u.voice = mt; u.onend = () => stopAudio(); speechSynthesis.speak(u);
}

function ScriptsTab({ d, tx }: { d: Draft; tx: T }) {
  const { t, label } = tx;
  const [, force] = useState(0); void force;
  if (!d.products.length) {
    return <div className="card"><div className="empty"><Icon n="box" /><p className="muted">{t("scripts.needProduct")}</p><button className="btn primary" onClick={() => { go(`#/builder/${d.id}/products`); setTimeout(() => openPick(), 60); }}><Icon n="plus" />{t("scripts.addProducts")}</button></div></div>;
  }
  if (!UI.sel || !d.products.includes(UI.sel)) UI.sel = d.products[0]!;
  const pid = UI.sel, p = prodOf(pid)!;
  if (!d.scripts[pid]) draftScript(d, pid);
  // 复刻 D1：用复刻视频的商品，默认话术是视频里的原话术
  d.products.forEach((x) => { if (d.scripts[x]) fkEnsureScript(d, x, setText); });
  const s = d.scripts[pid]!;
  const bad = d.products.filter((x) => probs(d, x).length), good = d.products.filter((x) => !probs(d, x).length);
  const u = unconfirmed(d), uOk = u.filter((x) => !probs(d, x).length);
  const needFix = (n: number) => t(n === 1 ? "scripts.needFix1" : "scripts.needFixN", { n });
  const toConfirm = (n: number) => t(n === 1 ? "scripts.toConfirm1" : "scripts.toConfirmN", { n });
  // 单条确认：确认完自动跳到下一条待确认的，toast 里能撤销
  const okOne = s.enabled && s.ready === false && !probs(d, pid).length;
  const nextOf = () => { const r = unconfirmed(d).filter((x) => x !== pid && !probs(d, x).length); return r.find((x) => d.products.indexOf(x) > d.products.indexOf(pid)) || r[0]; };
  const nx = okOne ? nextOf() : undefined;
  const confirmOne = () => {
    if (!okOne) return;
    if (ED.dirty) { ED.dirty = false; commitEd(); }
    const was = pid; d.scripts[was]!.ready = true; save(d);
    if (nx) UI.sel = nx;
    render();
    if (nx) setTimeout(() => document.querySelector(".s5-sl .sl.on")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 30);
    toast(m("scripts.confirmedOne", { name: p.name }), { label: m("scripts.confirmUndo"), on: () => { d.scripts[was]!.ready = false; UI.sel = was; save(d); render(); } });
  };
  const confirmAll = () => { let n = 0; unconfirmed(d).forEach((x) => { if (!probs(d, x).length) { d.scripts[x]!.ready = true; n++; } }); save(d); render(); toast(m("scripts.confirmedN", { n })); };
  const cvs = customVis(d);
  // 清单每行：名字 + 大概讲多久；只有要处理的（待确认、有问题、不讲、示例）才出状态，已就绪的不再每行挂一个绿胶囊
  const item = (x: string) => {
    const q = prodOf(x)!, sx = d.scripts[x];
    const ok = !!sx && sx.enabled && sx.ready !== false && !probs(d, x).length && !d.sample;
    const w = sx ? plain(textOf(sx)).split(/\s+/).filter(Boolean).length : 0;
    return (
      <button key={x} className={`sl ${x === pid ? "on" : ""}${sx && !sx.enabled ? " off" : ""}`} onClick={() => { UI.sel = x; render(); }}>
        <span className="pnum num">{d.products.indexOf(x) + 1}</span><Thumb p={q} />
        <span className="grow s5-slt"><b data-no-i18n="1">{q.name}</b>
          <span className="s5-slm">{ok ? <span className="num">{w ? t("scripts.aboutSec", { n: Math.max(1, Math.round(w / 2.6)) }) : "—"}</span> : <ChipFor d={d} pid={x} />}{cvs.includes(x) ? <i className="s5-vmk" title={t("scripts.visCustomTip")}><Icon n="layers" />{t("scripts.custom")}</i> : null}{fkOf(d, x) ? <i className="s5-vmk fk-slm"><Icon n="film" />{t("fk.sc.tag")}</i> : null}</span>
        </span>
      </button>
    );
  };
  const text = textOf(s), words = plain(text).split(/\s+/).filter(Boolean).length;
  const fl = flagged(plain(text));
  const hitN = d.products.reduce((n, x) => { const sx = d.scripts[x]; return n + (sx && sx.enabled ? flagged(plain(textOf(sx))).length : 0); }, 0);
  const c = clipOfP(d, pid);
  const changed = (s as { changed?: string }).changed;
  const kNew = !!(s as { kNew?: boolean }).kNew;
  const pvis = !!((d.vis as { product?: Record<string, unknown> } | undefined)?.product || {})[pid];
  return (
    <>
      {u.length || bad.length ? (
        <div className="s5-cbar"><span className="s5-cbi"><Icon n={bad.length ? "alert" : "check"} /></span>
          <div className="grow"><b>{uOk.length ? toConfirm(uOk.length) : needFix(bad.length)}</b>{uOk.length && bad.length ? <span className="small muted">{needFix(bad.length)}</span> : null}</div>
          {hitN > 1 ? <button className="btn" onClick={() => openComp()}><Icon n="alert" />{t("scripts.comp.all", { n: hitN })}</button> : null}
          {uOk.length ? <button className="btn primary" onClick={confirmAll}><Icon n="check" />{t("scripts.confirmAll", { n: uOk.length })}</button> : null}
        </div>
      ) : null}
      <div className="ws l s5-ws">
        <div className="card sllist s5-sl">
          {bad.length ? <><div className="s5-lh warn"><Icon n="alert" />{t("scripts.needsFix")}<i className="num">{bad.length}</i></div>{bad.map(item)}<div className="s5-lh">{t("scripts.chipAll")}<i className="num">{good.length}</i></div></> : null}
          {good.map(item)}
        </div>
        <div className="card pad s5-sc">
          <div className="between">
            <div className="row"><Thumb p={p} /><div><b className="h-card" data-no-i18n="1">{p.name}</b><div className="small muted">{words ? t("scripts.aboutSec", { n: Math.max(1, Math.round(words / 2.6)) }) : "—"}{c ? <> · <Icon n="video" /><span data-no-i18n="1">{c.name.replace(/\.(mp4|mov)$/i, "")}</span></> : null}</div></div></div>
            <div className="row kb-hr"><Basis pid={pid} /><button className={`btn sm ${LS.on ? "on" : ""}`} onClick={() => listen(d, pid)}>{LS.on ? <Icon n="pause" /> : <><Icon n="volume" />{t("scripts.listen")}</>}</button></div>
          </div>
          {changed ? (
            <div className="notice warn s5-nt"><Icon n="info" /><div className="grow"><b>{label("Product page changed")}</b><span data-no-i18n="1">{changed}</span></div>
              <button className="btn sm" onClick={() => { delete (s as { changed?: string }).changed; save(d); render(); }}>{t("scripts.keepScript")}</button>
              <button className="btn sm primary" onClick={() => openAi(pid)}><Icon n="sparkle" />{t("scripts.updateAi")}</button></div>
          ) : null}
          {kNew && !changed ? (
            <div className="notice s5-nt kb-new"><Icon n="book" /><div className="grow"><b>{t("scripts.kb.newT")}</b><span>{t("scripts.kb.newD")}</span></div>
              <button className="btn sm" onClick={() => { delete (s as { kNew?: boolean }).kNew; save(d); render(); }}>{t("scripts.keepScript")}</button>
              <button className="btn sm primary" onClick={() => openAi(pid)}><Icon n="sparkle" />{t("scripts.kb.rewrite")}</button></div>
          ) : null}
          {c && c.st === "failed" ? (
            <div className="notice warn s5-nt"><Icon n="video" /><div className="grow"><b>{label("Clip failed")}</b><span data-no-i18n="1">{`${c.name} · ${c.why || ""}`}</span></div><button className="btn sm" onClick={() => openClipBind("p:" + pid)}>{t("scripts.replace")}</button></div>
          ) : null}
          <ScriptFit d={d} pid={pid} onRestore={() => { setText(s, origScript(pid)); s.ready = false; ED.gen++; save(d); render(); }} onAi={() => openAi(pid)} />
          <div className="s5-tb" onMouseDown={(e) => { if ((e.target as Element).closest(".s5-tbb")) e.preventDefault(); }}>
            <button className="s5-tbb" onClick={() => insertTk("⟦p:1.0⟧")}><Icon n="pause" />{t("scripts.addPause")}</button>
            <button className="s5-tbb" onClick={() => sayNew()}><Icon n="mic" />{t("scripts.pronunciation")}</button>
            <button className="s5-tbb" onClick={(e) => closeUpMenu(d, pid, e.currentTarget, t)}><Icon n="video" />{t("scripts.closeUp")}</button>
            {/* 会议议题 1.3：这件商品讲解时的画面，从商品表挪到这里，和近景标记放一起 */}
            <button className={`s5-tbb s5-tvis ${pvis ? "on" : ""}`} onClick={() => { if (ED.dirty) { ED.dirty = false; commitEd(); } runAct("s4Open:product:" + pid); }}><Icon n="layers" />{t("scripts.visT")}<em>{pvis ? t("scripts.custom") : t("scripts.visGeneral")}</em><Icon n="chev" /></button>
            <i className="s5-sep" />
            <button className="s5-tbb" onClick={() => openAi(pid)}><Icon n="sparkle" />{t("scripts.writeAi")}</button>
            <div className="grow" />
            <button className="s5-tbb" onClick={() => { if (ED.dirty) { ED.dirty = false; commitEd(); } openTimeline(pid); }}><Icon n="layers" />{t("scripts.timeline")}</button>
          </div>
          <div key={pid + ":" + ED.gen + ":" + text} className="s5-ed" contentEditable suppressContentEditableWarning spellCheck={false} data-s5ed={pid} data-ph={t("scripts.edPh")} data-no-i18n="1"
            onInput={() => { ED.dirty = true; }} onKeyDown={(e) => { if (okOne && e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); confirmOne(); } }} onBlur={() => { if (ED.dirty) { ED.dirty = false; commitEd(); ED.needR = true; } }}>
            <EdBody text={text} pid={pid} />
          </div>
          {d.sample ? null : <ShotStrip key={pid} d={d} pid={pid} />}
          <div className="between s5-sf">
            <label className="row small" style={{ gap: 8 }}><Sw on={!!s.enabled} label={t("scripts.present")} onClick={() => { s.enabled = !s.enabled; save(d); render(); }} />{t("scripts.present")}</label>
            <span className="row s5-cf">
              {s.enabled && fl.length ? <button className="s5-flg" onClick={() => jumpFlag(pid)}><Icon n="alert" />{t(fl.length === 1 ? "scripts.flagged1" : "scripts.flaggedN", { n: fl.length })}<em>{t("scripts.fixIt")}</em></button>
                : s.ready === false && !probs(d, pid).length ? <ChipFor d={d} pid={pid} /> : s.enabled && !probs(d, pid).length ? <span className="s5-okd"><Icon n="check" />{t("scripts.confirmedTag")}</span> : null}
              {okOne && <button className="btn sm primary s5-c1" onClick={confirmOne} title="⌘↵"><Icon n="check" />{t(nx ? "scripts.confirmNext" : "scripts.confirm1")}</button>}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

/** 底部「N 个敏感词 · 处理」：滚到文中第一个标出的词，在它上面打开替换 / 白名单浮层 */
function jumpFlag(pid: string) {
  if (ED.dirty) { ED.dirty = false; commitEd(); }
  setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`.s5-ed[data-s5ed="${pid}"] .s5-fw`); if (!el) return;
    const w = FLAG_WORDS.find((x) => x.toLowerCase() === (el.textContent || "").toLowerCase()); if (!w) return;
    el.scrollIntoView({ block: "nearest" });
    flagMenu(w, pid, el);
  }, 30);
}

function closeUpMenu(d: Draft, pid: string, el: Element, t: T["t"]) {
  const c = clipOfP(d, pid);
  const opts: Array<[string, string]> = [...(c ? ([[c.name.replace(/\.(mp4|mov)$/i, ""), c.name.replace(/\.(mp4|mov)$/i, "")]] as Array<[string, string]>) : []), ["Detail shot", t("scripts.cu.detail")], ["In use", t("scripts.cu.inUse")], ["Packaging", t("scripts.cu.pack")]];
  openMenu(el, opts.map(([v, n]) => ({ label: <span className="s5-mi"><Icon n="video" /><span>{n}</span></span>, on: () => insertTk(`⟦c:${v}⟧`) })));
}

export { closeOverlay };
