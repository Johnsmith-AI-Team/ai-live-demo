"use client";

/* 商品库 / 知识库共用的小部件：完整度环、撤销条、批量选择、标签输入、自动长高的文本框、打字效果 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/icon";
import { useTx, type Msg } from "../../lib/i18n";
import { currentOverlay } from "../../lib/overlay";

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

/** 浮在底部的条（撤销、批量操作）对着内容区居中：左边有侧栏，对着整个窗口居中会偏左 */
function useCx(on: boolean) {
  const [cx, setCx] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!on) return;
    const el = document.querySelector<HTMLElement>(".shell > .main");
    const upd = () => { const r = el?.getBoundingClientRect(); setCx(r ? r.left + r.width / 2 : null); };
    upd();
    if (!el) return;
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [on]);
  return cx === null ? undefined : { left: cx };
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
  const at = useCx(!!u);
  if (!u) return null;
  return createPortal(
    <div className="kn-undo" key={u.id} style={at}>
      <Icon n="check" /><span data-no-i18n="1">{tx(u.text)}</span>
      <button className="kn-undo-b" onClick={() => { const f = u.undo; U = null; clearTimeout(timer); emit(); f(); }}><Icon n="undo" />{t("kb.undo")}</button>
      <i className="kn-undo-p" />
    </div>,
    document.body,
  );
}

/* ---------- 批量选择（通用问答、通用知识共用） ---------- */
export type Pick = { sel: string[]; last: string };
/** 点一下选中或取消；按住 Shift 再点，把上次点的那条到这条之间的都选上。ids 是眼下列表里的顺序 */
export function pickToggle(P: Pick, ids: string[], id: string, shift: boolean) {
  const a = ids.indexOf(P.last), b = ids.indexOf(id);
  if (shift && a >= 0 && b >= 0 && a !== b) P.sel = [...new Set([...P.sel, ...ids.slice(Math.min(a, b), Math.max(a, b) + 1)])];
  else P.sel = P.sel.includes(id) ? P.sel.filter((x) => x !== id) : [...P.sel, id];
  P.last = id;
}
/** 行首 / 卡片角上的勾选框：平时不显示，鼠标移上去或已经在选的时候才出现（样式里控制） */
export function Ck({ on, onPick }: { on: boolean; onPick: (shift: boolean) => void }) {
  const { t } = useTx();
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={t("kb.sel.pick")} className={`kn-ck ${on ? "on" : ""}`}
      onMouseDown={(e: MouseEvent) => { if (e.shiftKey) e.preventDefault(); }}
      onClick={(e) => { e.stopPropagation(); onPick(e.shiftKey); }}><Icon n="check" /></button>
  );
}
/** 选了东西之后从底部升上来的操作条：已选几项、全选、各页自己的操作、退出。Esc 也能退出 */
export function BulkBar({ n, all, onAll, onClear, children }: { n: number; all: boolean; onAll: () => void; onClear: () => void; children: ReactNode }) {
  const { t } = useTx();
  // 退出时留 0.2s 做收起动画，这期间照着最后一次的样子画
  const [live, setLive] = useState(n > 0);
  const keep = useRef({ n, all, children });
  if (n) keep.current = { n, all, children };
  if (n && !live) setLive(true);
  useEffect(() => {
    if (n) return;
    const h = setTimeout(() => setLive(false), 200);
    return () => clearTimeout(h);
  }, [n]);
  useEffect(() => {
    if (!n) return;
    const on = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape" && !currentOverlay() && !document.querySelector("body > .menu")) onClear(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });
  const at = useCx(n > 0 || live);
  if (!n && !live) return null;
  const k = keep.current;
  return createPortal(
    <div className={`kn-bulk ${n ? "" : "out"}`} style={at} role="toolbar" aria-label={t("kb.sel.n", { n: k.n })}>
      <span className="kn-bulk-n num" key={k.n}>{t("kb.sel.n", { n: k.n })}</span>
      {k.all ? null : <button className="kn-bulk-b" onClick={onAll}>{t("kb.sel.all")}</button>}
      <i className="kn-bulk-d" />
      {k.children}
      <button className="kn-bulk-x" aria-label={t("kb.sel.exit")} title={t("kb.sel.exit")} onClick={onClear}><Icon n="close" /></button>
    </div>,
    document.body,
  );
}
/** 操作条上的一个操作 */
export function BulkBtn({ icon, danger, onClick, children }: { icon?: string; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return <button className={`kn-bulk-b ${danger ? "danger" : ""}`} onClick={onClick}>{icon ? <Icon n={icon} /> : null}{children}</button>;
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
