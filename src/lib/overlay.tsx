"use client";

/* 弹层：模态框、右侧抽屉、浮动菜单、轻提示。
   与原型一致：同一时间只有一个弹层；换内容时复用同一个外框（不重播进场动画）；轻提示同时只留一条。 */
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../components/icon";
import { type Msg, useTx } from "./i18n";
import { dropFocus, markRedraw, render, repaint, runRedrawFx, useVersion } from "./store";

type Overlay = { type: "modal" | "drawer"; view: () => ReactNode; cls?: string; seq: number } | null;
let overlay: Overlay = null;
const subs = new Set<() => void>();
// r2 开关弹层只重画 #overlay：弹层里的焦点丢掉，页面上的焦点保留
const emit = () => { dropFocus("#overlay"); subs.forEach((f) => f()); };
const useOverlay = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => overlay, () => null);
export const currentOverlay = () => overlay;

/** 只重画弹层（原型 openModal / xxDraw / drawOverlay）：不跑整页重绘前的钩子，页面上的焦点、换页淡入等都不动；
 *  弹层里的焦点会丢（原型整块换了 innerHTML） */
export function redrawOverlay() { dropFocus("#overlay"); markRedraw("overlay"); repaint(); }

/** 放在树的最前面：每次提交后先跑「整块重建」的模拟（见 store.ts runRedrawFx） */
export function RedrawFx() {
  useVersion();
  useOverlay();
  useLayoutEffect(() => { runRedrawFx(); });
  return null;
}

/** view 是函数：每次刷新都会重新取，弹层里的内容跟着状态走 */
// 原型：弹层已开且类型相同就原地换内容；从无到有（包括同一刻先关再开）或模态框↔抽屉互换时整块重画，入场动画重播
let ovSeq = 0;
const bumpSeq = (type: "modal" | "drawer") => { if (!overlay || overlay.type !== type) ovSeq++; else { dropFocus("#overlay"); markRedraw("overlay"); } };
export function openModal(view: () => ReactNode, cls = "") { closeMenu(); bumpSeq("modal"); overlay = { type: "modal", view, cls, seq: ovSeq }; emit(); }
export function openDrawer(view: () => ReactNode) { closeMenu(); bumpSeq("drawer"); overlay = { type: "drawer", view, seq: ovSeq }; emit(); }

const closeGuards: Array<() => boolean> = [];
const closeHooks: Array<(was: Overlay) => void> = [];
/** 关闭前拦截（返回 true 表示已处理，不关）：原型 Step 0 店铺授权的 SKU 核对步骤 */
export const guardClose = (fn: () => boolean) => closeGuards.push(fn);
/** 关闭后附加动作：停止试听、停止预览等 */
export const onClose = (fn: (was: Overlay) => void) => closeHooks.push(fn);
export function closeOverlay(force = false) {
  if (!force && closeGuards.some((g) => g())) return;
  const was = overlay;
  overlay = null;
  emit();
  closeHooks.forEach((h) => h(was));
}

export function OverlayRoot() {
  const ov = useOverlay();
  useVersion(); // 状态变了弹层内容跟着重算（原型 render() 会重画弹层）
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = ref.current?.querySelector<HTMLElement>("[autofocus],[data-autofocus]");
    f?.focus();
  }, [ov?.seq]);
  return (
    <div id="overlay" ref={ref}>
      {ov && (
        <Fragment key={ov.seq}>
          <div className="scrim" onClick={() => closeOverlay()} />
          {ov.type === "drawer" ? (
            <aside className="drawer" role="dialog" aria-modal="true">{ov.view()}</aside>
          ) : (
            <div className={`modal ${ov.cls || ""}`} role="dialog" aria-modal="true">{ov.view()}</div>
          )}
        </Fragment>
      )}
    </div>
  );
}

/* ---------- 轻提示 ---------- */
type ToastText = ReactNode | Exclude<Msg, string>;
let toastMsg: { id: number; text: ToastText } | null = null;
const toastSubs = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** 轻提示；传 Msg（m("ns.key") / lb("…")）会按当前语言翻译 */
export function toast(text: ToastText) {
  toastMsg = { id: Date.now() + Math.random(), text };
  toastSubs.forEach((f) => f());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastMsg = null; toastSubs.forEach((f) => f()); }, 2600);
}
export function ToastRoot() {
  const t = useSyncExternalStore((f) => { toastSubs.add(f); return () => toastSubs.delete(f); }, () => toastMsg, () => null);
  const { tx } = useTx();
  if (!t) return null;
  const x = t.text as unknown;
  const isMsg = Array.isArray(x) || (!!x && typeof x === "object" && ("k" in (x as object) || "l" in (x as object)));
  return createPortal(<div className="toast" key={t.id}><Icon n="check" />{isMsg ? tx(x as Msg) : (x as ReactNode)}</div>, document.body);
}

/* ---------- 浮动菜单 ---------- */
export type MenuItem = "-" | { label: ReactNode; on: () => void; disabled?: boolean; why?: string; danger?: boolean };
let menu: { anchor: DOMRect; items: MenuItem[]; start?: boolean; cls?: string } | null = null;
const menuSubs = new Set<() => void>();
/** start：菜单左边和锚点左边对齐（侧栏里的菜单用），默认右对齐 */
export function openMenu(anchor: Element, items: MenuItem[], opts: { start?: boolean; cls?: string } = {}) {
  menu = { anchor: anchor.getBoundingClientRect(), items, ...opts };
  menuSubs.forEach((f) => f());
}
export function closeMenu() {
  if (!menu) return;
  menu = null;
  menuSubs.forEach((f) => f());
}
export function MenuRoot() {
  const mn = useSyncExternalStore((f) => { menuSubs.add(f); return () => menuSubs.delete(f); }, () => menu, () => null);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!mn || !ref.current) { setPos(null); return; }
    const r = mn.anchor, w = ref.current.offsetWidth, h = ref.current.offsetHeight;
    setPos({ left: mn.start ? Math.max(8, Math.min(window.innerWidth - w - 12, r.left)) : Math.min(window.innerWidth - w - 12, r.right - w), top: r.bottom + h + 8 > window.innerHeight ? r.top - h - 6 : r.bottom + 6 });
  }, [mn]);
  useEffect(() => {
    if (!mn) return;
    // 点菜单外面关掉（原型在 document 的 click 里处理）
    const off = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) closeMenu(); };
    // Esc 只关菜单，不再往下传（避免同时关掉下面的弹窗或退出画室）
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(); } };
    const t = setTimeout(() => document.addEventListener("click", off), 0);
    window.addEventListener("keydown", esc, true);
    return () => { clearTimeout(t); document.removeEventListener("click", off); window.removeEventListener("keydown", esc, true); };
  }, [mn]);
  if (!mn) return null;
  return createPortal(
    <div className={`menu ${mn.cls || ""}`} ref={ref} style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}>
      {mn.items.map((i, k) =>
        i === "-" ? <hr key={k} /> : (
          <button key={k} disabled={i.disabled} title={i.disabled ? i.why || "" : undefined} className={i.danger ? "btn danger" : ""} style={i.danger ? { color: "var(--danger)" } : undefined}
            onClick={() => { closeMenu(); i.on(); render(); }}>
            {i.label}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
