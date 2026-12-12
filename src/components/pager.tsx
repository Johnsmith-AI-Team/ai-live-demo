"use client";

/* 列表分页：表格底栏 / 卡片列表下方共用。
   每个列表一份页码和每页条数（本次打开期间记住）；筛选、排序、切 tab 时回到第 1 页。 */
import type { ReactNode } from "react";
import { useTx } from "../lib/i18n";
import { render } from "../lib/store";
import { Icon } from "./icon";
import { Select } from "./select";

const SIZES = [10, 20, 50];
const PG: Record<string, { p: number; n: number; sig: string }> = {};

export type Paged<T> = { rows: T[]; k: string; page: number; size: number; pages: number; total: number };

/** 取当前页。sig 是筛选条件拼成的串，变了就回第 1 页；总数变少时把页码夹回范围内 */
export function paged<T>(k: string, list: T[], sig = ""): Paged<T> {
  const s = (PG[k] ||= { p: 0, n: SIZES[0]!, sig });
  if (s.sig !== sig) { s.sig = sig; s.p = 0; }
  const pages = Math.max(1, Math.ceil(list.length / s.n));
  if (s.p > pages - 1) s.p = pages - 1;
  return { rows: list.slice(s.p * s.n, s.p * s.n + s.n), k, page: s.p, size: s.n, pages, total: list.length };
}

/** 页码按钮：不超过 7 格，首尾常驻，中间用 … 省略 */
function slots(p: number, n: number): number[] {
  if (n <= 7) return Array.from({ length: n }, (_, i) => i);
  if (p <= 3) return [0, 1, 2, 3, 4, -1, n - 1];
  if (p >= n - 4) return [0, -1, n - 5, n - 4, n - 3, n - 2, n - 1];
  return [0, -1, p - 1, p, p + 1, -2, n - 1];
}

function go(k: string, p: number) {
  PG[k]!.p = p;
  render();
  // 从底部翻页时，把列表顶部带回视野
  const el = document.querySelector(`[data-pg="${k}"]`);
  const top = el ? el.getBoundingClientRect().top : 0;
  if (el && top < 64) window.scrollBy({ top: top - 88, behavior: "smooth" });
}

/** rangeKey：多页时「第 a–b 条，共 n 条」；allKey：只有一页时「共 n 条」 */
export function Pager({ pg, info, rangeKey = "common.pg.range", allKey = "common.pg.all", solo }: { pg: Paged<unknown>; info?: ReactNode; rangeKey?: string; allKey?: string; solo?: boolean }) {
  const { t } = useTx();
  const { k, page, pages, size, total } = pg;
  const a = total ? page * size + 1 : 0, b = Math.min(total, page * size + size);
  return (
    <div className={`pg ${solo ? "pg-solo" : ""}`}>
      <span className="pg-info">{t(pages > 1 ? rangeKey : allKey, { a, b, total })}{info ? <span className="pg-x">{info}</span> : null}</span>
      <span className="grow" />
      {total > SIZES[0]! && (
        <Select className="pg-size" value={size} ariaLabel={t("common.pg.size")} onChange={(v) => { PG[k]!.n = Number(v); PG[k]!.p = 0; render(); }}
          options={SIZES.map((n) => ({ v: String(n), l: t("common.pg.perPage", { n }) }))} />
      )}
      {pages > 1 && (
        <nav className="pager pg-nav" aria-label={t("common.pg.nav")}>
          <button className="pg-arr" disabled={page === 0} aria-label={t("common.pg.prev")} onClick={() => go(k, page - 1)}><Icon n="back" /></button>
          {slots(page, pages).map((x, i) => (x < 0
            ? <span key={"g" + i} className="pg-gap" aria-hidden="true">…</span>
            : <button key={x} className="num" aria-current={x === page ? "page" : undefined} onClick={() => go(k, x)}>{x + 1}</button>))}
          <button className="pg-arr" disabled={page >= pages - 1} aria-label={t("common.pg.next")} onClick={() => go(k, page + 1)}><Icon n="chev" /></button>
        </nav>
      )}
    </div>
  );
}
