"use client";

/* 商品库 / 知识库共用的小部件：完整度环、撤销条、标签输入、自动长高的文本框、打字效果 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/icon";
import { useTx, type Msg } from "../../lib/i18n";

/** 完整度环：n / of，满了变实心对勾 */
export function Ring({ n, of = 4, size = 18 }: { n: number; of?: number; size?: number }) {
  const r = 7, c = 2 * Math.PI * r, full = n >= of;
  return (
    <span className={`kn-ring ${full ? "full" : n ? "part" : "none"}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r={r} className="kn-ring-t" />
        <circle cx="9" cy="9" r={r} className="kn-ring-v" style={{ strokeDasharray: c, strokeDashoffset: c * (1 - n / of) }} />
      </svg>
      {full ? <Icon n="check" /> : null}
    </span>
  );
}

/* ---------- 撤销条 ---------- */
let U: { id: number; text: Msg; undo: () => void } | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
const emit = () => subs.forEach((f) => f());
export function undoToast(text: Msg, undo: () => void) {
  U = { id: Date.now(), text, undo };
  clearTimeout(timer);
  timer = setTimeout(() => { U = null; emit(); }, 5200);
  emit();
}
export function UndoBar() {
  const u = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => U, () => null);
  const { t, tx } = useTx();
  if (!u) return null;
  return createPortal(
    <div className="kn-undo" key={u.id}>
      <Icon n="check" /><span data-no-i18n="1">{tx(u.text)}</span>
      <button className="kn-undo-b" onClick={() => { const f = u.undo; U = null; clearTimeout(timer); emit(); f(); }}><Icon n="undo" />{t("kb.undo")}</button>
      <i className="kn-undo-p" />
    </div>,
    document.body,
  );
}

/** 输入框左右抖一下（空着提交时） */
export function shake(el: Element | null | undefined) {
  if (!el) return;
  el.classList.remove("kn-shake"); void (el as HTMLElement).offsetWidth; el.classList.add("kn-shake");
  (el as HTMLElement).focus?.();
}

/** 逐字打出来：总时长控制在 ~0.9s 内 */
export function typeOut(full: string, step: (s: string) => void, done?: () => void) {
  const per = Math.max(1, Math.ceil(full.length / 45));
  let i = 0;
  const h = setInterval(() => {
    i = Math.min(full.length, i + per);
    step(full.slice(0, i));
    if (i >= full.length) { clearInterval(h); done?.(); }
  }, 20);
  return () => clearInterval(h);
}

/** 内容多高就多高的文本框；minRows 是空着时至少几行高 */
export function AutoTa(p: TextareaHTMLAttributes<HTMLTextAreaElement> & { typing?: boolean; minRows?: number; fill?: boolean }) {
  const { typing, className, minRows = 1, fill, style, ...rest } = p;
  const ref = useRef<HTMLTextAreaElement>(null);
  // fill：高度跟着容器走（和旁边一栏对齐），内容多了在框里滚动
  useLayoutEffect(() => { const el = ref.current; if (!el || fill) return; el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; });
  return <textarea ref={ref} rows={1} data-no-i18n="1" className={`input kn-ta ${fill ? "fill" : ""} ${typing ? "typing" : ""} ${className || ""}`} style={{ ...style, ["--r" as string]: minRows }} {...rest} />;
}

/** 标签输入：回车或逗号添加，退格删最后一个 */
export function ChipsEd({ value, onChange, ph, cls = "" }: { value: string[]; onChange: (v: string[]) => void; ph: string; cls?: string }) {
  const { t } = useTx();
  const [q, setQ] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const add = () => { const v = q.trim().replace(/,$/, ""); if (!v) return; if (!value.includes(v)) { onChange([...value, v]); setFresh(v); } setQ(""); };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); }
    else if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div className={`kn-chips ${cls}`} onClick={(e) => (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}>
      {value.map((v) => (
        <span key={v} className={`kn-chip ${fresh === v ? "in" : ""}`} data-no-i18n="1">{v}
          <button type="button" aria-label={t("kb.remove")} onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== v)); }}><Icon n="close" /></button>
        </span>
      ))}
      <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} onBlur={add} placeholder={value.length ? "" : ph} data-no-i18n="1" />
    </div>
  );
}

/** 识别中的骨架 */
export function Skel({ lines = 3 }: { lines?: number }) {
  return <span className="kn-skel">{Array.from({ length: lines }, (_, i) => <i key={i} style={{ width: `${92 - i * 18}%` }} />)}</span>;
}

/** 列表进场：每行错开一点（超过 12 行不再加延迟） */
export const stag = (i: number) => ({ animationDelay: `${Math.min(i, 12) * 28}ms` });

/** 「已保存」轻提示：改完 0.6s 后出现，停留 1.6s */
export function useSaved(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  const h = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(h.current), []);
  const ping = () => { clearTimeout(h.current); setOn(false); h.current = setTimeout(() => { setOn(true); h.current = setTimeout(() => setOn(false), 1600); }, 600); };
  return [on, ping];
}
export function SavedPill({ on }: { on: boolean }) {
  const { t } = useTx();
  return <span className={`kn-saved ${on ? "on" : ""}`} aria-live="polite"><Icon n="check" />{t("kb.saved")}</span>;
}
