"use client";

/* 自定义下拉框和日期时间选择：替换原生 select / datetime-local / time，外观和全站一致。
   弹层复用 overlay 里的浮动菜单（定位、点外面关闭、Esc、上下键）。 */
import { type CSSProperties, type ReactNode, useState } from "react";
import { closeMenu, openMenu } from "../lib/overlay";
import { uiLocale, useTx } from "../lib/i18n";
import { Icon } from "./icon";

export type Opt = { v: string; l: ReactNode; sub?: ReactNode; disabled?: boolean };

export function Select({ value, options, onChange, className = "", style, placeholder, ariaLabel, id, title, noI18n }: {
  value: string | number | null | undefined; options: Opt[]; onChange: (v: string) => void;
  className?: string; style?: CSSProperties; placeholder?: ReactNode; ariaLabel?: string; id?: string; title?: string; noI18n?: boolean;
}) {
  const v = value == null ? "" : String(value);
  const cur = options.find((o) => o.v === v);
  const open = (el: HTMLElement) => {
    const idx = Math.max(0, options.findIndex((o) => o.v === v));
    openMenu(el, options.map((o) => ({
      label: <span className="sel-i"><span className="grow"><span className="sel-l">{o.l}</span>{o.sub ? <i>{o.sub}</i> : null}</span>{o.v === v ? <Icon n="check" /> : <span className="sel-sp" />}</span>,
      on: () => { if (o.v !== v) onChange(o.v); }, disabled: o.disabled, on2: o.v === v,
    })), { start: true, match: true, focus: idx, cls: "sel-menu" });
  };
  return (
    <button type="button" id={id} className={`select csel ${className}`} style={style} title={title} aria-label={ariaLabel} aria-haspopup="listbox" data-no-i18n={noI18n ? "1" : undefined}
      onClick={(e) => open(e.currentTarget)}
      onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(e.currentTarget); } }}>
      <span className={`csel-v ${cur ? "" : "ph"}`}>{cur ? cur.l : placeholder}</span>
      <Icon n="chevd" cls="csel-c" />
    </button>
  );
}

/* ---------- 日期时间：按钮显示格式化后的时间，弹出月历 + 时刻列表 ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parse = (s: string | null | undefined) => { const d = s ? new Date(s) : new Date(NaN); return isNaN(d.getTime()) ? null : d; };
export const SLOTS = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
export const fmtSlot = (hm: string) => { const [h, m] = hm.split(":").map(Number); const d = new Date(2026, 0, 1, h, m); return d.toLocaleTimeString(uiLocale(), { hour: "numeric", minute: "2-digit" }); };

function DtPanel({ value, min, onChange }: { value: string; min?: string; onChange: (v: string) => void }) {
  const { t } = useTx();
  const base = parse(value) || parse(min) || new Date();
  const [sel, setSel] = useState<Date>(base);
  const [view, setView] = useState(() => new Date(base.getFullYear(), base.getMonth(), 1));
  const minD = parse(min);
  const set = (d: Date) => { setSel(d); onChange(isoOf(d)); };
  const first = new Date(view.getFullYear(), view.getMonth(), 1), start = new Date(first); start.setDate(1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); return x; });
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const today = new Date();
  const dayOff = (x: Date) => !!minD && new Date(x.getFullYear(), x.getMonth(), x.getDate(), 23, 59) < minD;
  const slotOff = (hm: string) => { if (!minD) return false; const [h, m] = hm.split(":").map(Number); return new Date(sel.getFullYear(), sel.getMonth(), sel.getDate(), h, m) < minD; };
  const curHm = `${pad(sel.getHours())}:${pad(sel.getMinutes() - (sel.getMinutes() % 15))}`;
  const wk = Array.from({ length: 7 }, (_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(uiLocale(), { weekday: "narrow" }));
  return (
    <div className="dtp" onClick={(e) => e.stopPropagation()}>
      <div className="dtp-cal">
        <div className="dtp-h">
          <button type="button" className="btn xs icon ghost" aria-label={t("common.prev")} onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}><Icon n="back" /></button>
          <b>{view.toLocaleDateString(uiLocale(), { year: "numeric", month: "long" })}</b>
          <button type="button" className="btn xs icon ghost" aria-label={t("common.next")} onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}><Icon n="chev" /></button>
        </div>
        <div className="dtp-g">
          {wk.map((w, i) => <span key={"w" + i} className="dtp-w">{w}</span>)}
          {days.map((x) => (
            <button type="button" key={x.toDateString()} disabled={dayOff(x)} className={`dtp-d${x.getMonth() !== view.getMonth() ? " out" : ""}${same(x, sel) ? " on" : ""}${same(x, today) ? " today" : ""}`}
              onClick={() => { const n = new Date(x.getFullYear(), x.getMonth(), x.getDate(), sel.getHours(), sel.getMinutes()); set(minD && n < minD ? new Date(minD.getTime() + (15 - (minD.getMinutes() % 15)) * 60e3) : n); }}>
              {x.getDate()}
            </button>
          ))}
        </div>
      </div>
      <div className="dtp-t">
        <span className="dtp-tl">{t("common.time")}</span>
        <div className="dtp-ts" ref={(el) => { if (el && !el.dataset.done) { el.dataset.done = "1"; const on = el.querySelector<HTMLElement>(".on"); if (on) el.scrollTop = on.offsetTop - el.clientHeight / 2 + on.offsetHeight / 2; } }}>
          {SLOTS.map((hm) => (
            <button type="button" key={hm} disabled={slotOff(hm)} className={hm === curHm ? "on" : ""} onClick={() => { const [h, m] = hm.split(":").map(Number); set(new Date(sel.getFullYear(), sel.getMonth(), sel.getDate(), h, m)); closeMenu(true); }}>{fmtSlot(hm)}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DateTimeField({ value, min, onChange, id, className = "" }: { value: string | null | undefined; min?: string; onChange: (v: string) => void; id?: string; className?: string }) {
  const { t } = useTx();
  const d = parse(value);
  const txt = d ? d.toLocaleString(uiLocale(), { month: "short", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" }) : t("common.pickTime");
  return (
    <button type="button" id={id} className={`select csel dtf ${className}`} aria-haspopup="dialog"
      onClick={(e) => openMenu(e.currentTarget, [], { start: true, cls: "dtp-menu", body: () => <DtPanel value={value || ""} min={min} onChange={onChange} /> })}>
      <Icon n="calendar" cls="dtf-ic" /><span className={`csel-v ${d ? "" : "ph"}`}>{txt}</span><Icon n="chevd" cls="csel-c" />
    </button>
  );
}
