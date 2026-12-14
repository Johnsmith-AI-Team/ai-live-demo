"use client";

/* 复用往期、从复盘再播时，编辑页顶部带上「上一场的建议」：最多 3 条，每条都有数据依据，能一键应用或忽略。
   来源：d.tips = { from: 往期直播内容 id, idx: 第几场, done: 已处理的建议 }。 */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { uiLocale, useTx } from "../../lib/i18n";
import { prodOf } from "../../lib/model";
import { toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { draftOf, render, save } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { m } from "../../lib/i18n";
import { qaOf } from "../control/reply";
import { aiDraft, resModel, resQuestions } from "../result/model";

export type TipsSrc = { from: string; idx: number; done: string[] };
type Tip = { k: string; ic: string; text: string; go: string; act: () => void };

/** 记下这份内容是从哪一场来的，编辑页据此给建议 */
export function setTips(d: Draft, from: string, idx = 0) {
  const src = draftOf(from);
  if (!src || !src.sessions[idx]) return;
  d.tips = { from, idx, done: [] } as TipsSrc;
}

const move = (d: Draft, pid: string, to: "first" | "last") => {
  d.products = d.products.filter((x) => x !== pid);
  if (to === "first") d.products.unshift(pid); else d.products.push(pid);
};

function useTips(d: Draft): { tips: Tip[]; src: Draft | null; when: string } {
  const { t } = useTx();
  const tp = d.tips as TipsSrc | undefined;
  const src = tp ? draftOf(tp.from) : null;
  if (!tp || !src || !src.sessions[tp.idx]) return { tips: [], src: null, when: "" };
  const md = resModel(src, tp.idx), s = md.s;
  const done = (k: string) => { tp.done = [...tp.done, k]; save(d); render(); };
  const out: Tip[] = [];

  // 1. 没答上的问题：AI 能起草的直接加进本场问答，拿不准的留给人写
  const un = resQuestions(md).filter((q) => q.how === "none" && !q.added);
  if (un.length) {
    out.push({
      k: "unans", ic: "chat", text: t("builder.tips.unans", { n: un.length, k: un.reduce((a, q) => a + q.n, 0) }), go: t("builder.tips.unansGo"),
      act: () => {
        let n = 0;
        un.forEach((q) => { const a = aiDraft(q.q); if (a) { qaOf(d).push({ id: "qt" + Math.random().toString(36).slice(2, 8), q: q.q, sim: [], a, prods: [], bag: "", src: "ai" }); n++; } });
        d.ck = null; done("unans"); go(`#/builder/${d.id}/interact`);
        toast(m("builder.tips.added", { n, k: un.length - n }));
      },
    });
  }
  // 2. 卖得最好的商品不在第一个
  const top = md.bySales[0];
  if (top && top.orders > 0 && d.products.includes(top.pid) && d.products[0] !== top.pid) {
    out.push({ k: "top", ic: "up", text: t("builder.tips.top", { name: prodOf(top.pid)?.name || "", n: top.orders }), go: t("builder.tips.topGo"), act: () => { move(d, top.pid, "first"); done("top"); } });
  }
  // 3. 讲得久、转化最低的商品
  const clicks = s.products.reduce((a, p) => a + p.clicks, 0), orders = s.products.reduce((a, p) => a + p.orders, 0), avg = clicks ? orders / clicks : 0;
  const onScreen = (pid: string) => md.seg.filter((x) => x.pid === pid).reduce((a, x) => a + x.b - x.a, 0);
  const weak = [...s.products].filter((p) => p.clicks > 0 && p.pid !== top?.pid && d.products.includes(p.pid)).sort((a, b) => a.orders / a.clicks - b.orders / b.clicks)[0];
  if (weak && avg && weak.orders / weak.clicks < avg * 0.8 && d.products[d.products.length - 1] !== weak.pid) {
    const c = (weak.orders / weak.clicks).toLocaleString(uiLocale(), { style: "percent", maximumFractionDigits: 1 });
    out.push({ k: "weak", ic: "down", text: t("builder.tips.weak", { name: prodOf(weak.pid)?.name || "", min: onScreen(weak.pid), c }), go: t("builder.tips.weakGo"), act: () => { move(d, weak.pid, "last"); done("weak"); } });
  }
  const when = new Date(s.start).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" });
  return { tips: out.filter((x) => !tp.done.includes(x.k)).slice(0, 3), src, when };
}

/** 先播收起动画再真正移除 */
const LEAVE = 260;
/** only：编辑页每一步只出跟这一步有关的建议（问答 → 互动和问答，商品顺序 → 商品）；汇总页不传，全出 */
export function LastTips({ d, only }: { d: Draft; only?: string[] }) {
  const { t } = useTx();
  const r = useTips(d), { src, when } = r, tips = only ? r.tips.filter((x) => only.includes(x.k)) : r.tips;
  const [out, setOut] = useState<string[]>([]);
  if (!src || !tips.length) return null;
  const tp = d.tips as TipsSrc;
  const leave = (keys: string[], then: () => void) => { setOut((o) => [...o, ...keys]); setTimeout(() => { setOut([]); then(); }, LEAVE); };
  const all = tips.every((x) => out.includes(x.k));
  return (
    <section className={`lt ${all ? "out" : ""}`} aria-label={t("builder.tips.title")}>
      <div className="lt-h">
        <span className="lt-i"><Icon n="sparkle" /></span>
        <b>{t("builder.tips.title")}</b>
        <span className="lt-from" data-no-i18n="1">{t("builder.tips.from", { name: src.name, date: when })}</span>
        <span className="grow" />
        <button className="btn sm ghost" onClick={() => leave(tips.map((x) => x.k), () => { tp.done = [...new Set([...tp.done, ...tips.map((x) => x.k)])]; save(d); render(); })}>{t("builder.tips.hideAll")}</button>
      </div>
      <ul className="lt-l">
        {tips.map((x) => (
          <li key={x.k} className={`lt-r ${out.includes(x.k) ? "out" : ""}`}>
            <span className={`lt-ri ${x.k}`}><Icon n={x.ic} /></span>
            <span className="grow" data-no-i18n="1">{x.text}</span>
            <button className="btn sm" onClick={() => (x.k === "unans" ? x.act() : leave([x.k], x.act))}>{x.go}</button>
            <button className="btn sm icon ghost" aria-label={t("builder.tips.ignore")} title={t("builder.tips.ignore")} onClick={() => leave([x.k], () => { tp.done = [...tp.done, x.k]; save(d); render(); })}><Icon n="close" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
