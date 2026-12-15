"use client";

/* 弹层：模态框、右侧抽屉、浮动菜单、轻提示。
   与原型一致：同一时间只有一个弹层；换内容时复用同一个外框（不重播进场动画）；轻提示同时只留一条。 */
import { type CSSProperties, Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../components/icon";
import { type Msg, useTx } from "./i18n";
import { morphBack } from "./morph";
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
export function openModal(view: () => ReactNode, cls = "") { closeMenu(); dropGhost(); bumpSeq("modal"); overlay = { type: "modal", view, cls, seq: ovSeq }; emit(); }
export function openDrawer(view: () => ReactNode) { closeMenu(); dropGhost(); bumpSeq("drawer"); overlay = { type: "drawer", view, seq: ovSeq }; emit(); }

/* 收起动画：关掉的那一刻内容已经从树上拿走，留一份静态的影子淡出去；马上又开了别的弹层就不留 */
let ghost: HTMLElement | null = null;
const dropGhost = () => { ghost?.remove(); ghost = null; };
function leaveGhost() {
  dropGhost();
  const el = document.getElementById("overlay");
  if (!el?.firstElementChild || document.visibilityState !== "visible" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const g = el.cloneNode(true) as HTMLElement, a = el.querySelectorAll("*"), b = g.querySelectorAll("*");
  a.forEach((x, i) => { if (x.scrollTop || x.scrollLeft) g.dataset.sc = "1"; b[i]!.removeAttribute("id"); (b[i] as HTMLElement).style?.removeProperty("view-transition-name"); });
  // 有些弹窗的尺寸写在 #overlay 下面，影子不能带这个 id，尺寸直接写死
  const box = el.lastElementChild as HTMLElement, gb = g.lastElementChild as HTMLElement;
  gb.style.width = box.offsetWidth + "px"; gb.style.height = box.offsetHeight + "px"; gb.style.maxWidth = gb.style.maxHeight = "none";
  g.removeAttribute("id"); g.className = "ov-out"; g.setAttribute("aria-hidden", "true"); g.inert = true;
  document.body.appendChild(g);
  if (g.dataset.sc) a.forEach((x, i) => { if (x.scrollTop || x.scrollLeft) { b[i]!.scrollTop = x.scrollTop; b[i]!.scrollLeft = x.scrollLeft; } });
  ghost = g;
  setTimeout(() => { if (ghost === g) dropGhost(); else g.remove(); }, 220);
}

const closeGuards: Array<() => boolean> = [];
const closeHooks: Array<(was: Overlay) => void> = [];
/** 关闭前拦截（返回 true 表示已处理，不关）：原型 Step 0 店铺授权的 SKU 核对步骤 */
export const guardClose = (fn: () => boolean) => closeGuards.push(fn);
/** 关闭后附加动作：停止试听、停止预览等 */
export const onClose = (fn: (was: Overlay) => void) => closeHooks.push(fn);
export function closeOverlay(force = false) {
  if (!force && closeGuards.some((g) => g())) return;
  const was = overlay;
  if (was) leaveGhost();
  overlay = null;
  emit();
  closeHooks.forEach((h) => h(was));
}

/** 用户自己关（点关闭、点空白、按 Esc）：画面是从某张卡飞进来的就飞回去 */
export const dismissOverlay = () => morphBack(() => closeOverlay());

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
          <div className="scrim" onClick={dismissOverlay} />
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
type ToastAct = { label: Msg; on: () => void };
let toastMsg: { id: number; text: ToastText; act?: ToastAct } | null = null;
const toastSubs = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** 轻提示；传 Msg（m("ns.key") / lb("…")）会按当前语言翻译 */
export function toast(text: ToastText, act?: ToastAct) {
  toastMsg = { id: Date.now() + Math.random(), text, act };
  toastSubs.forEach((f) => f());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastMsg = null; toastSubs.forEach((f) => f()); }, act ? 5000 : 2600);
}
export function ToastRoot() {
  const t = useSyncExternalStore((f) => { toastSubs.add(f); return () => toastSubs.delete(f); }, () => toastMsg, () => null);
  const { tx } = useTx();
  if (!t) return null;
  const x = t.text as unknown;
  const isMsg = Array.isArray(x) || (!!x && typeof x === "object" && ("k" in (x as object) || "l" in (x as object)));
  const a = t.act;
  return createPortal(<div className={`toast ${a ? "has-act" : ""}`} key={t.id}><Icon n="check" />{isMsg ? tx(x as Msg) : (x as ReactNode)}{a ? <button className="toast-a" onClick={() => { toastMsg = null; toastSubs.forEach((f) => f()); a.on(); }}>{tx(a.label)}</button> : null}</div>, document.body);
}

/* ---------- 浮动菜单（也用作自定义下拉框、日期时间面板） ---------- */
export type MenuItem = "-" | { label: ReactNode; on: () => void; disabled?: boolean; why?: string; danger?: boolean; on2?: boolean };
type MenuOpts = {
  /** 菜单左边和锚点左边对齐（侧栏、下拉框用），默认右对齐 */
  start?: boolean; cls?: string;
  /** 最小宽度跟锚点一样宽（下拉框） */
  match?: boolean;
  /** 打开后把焦点放到第几项（下拉框放到当前选中项） */
  focus?: number;
  /** 自定义内容（日期时间面板），给了就不渲染 items */
  body?: () => ReactNode;
};
let menu: ({ anchor: DOMRect; el: HTMLElement | null; items: MenuItem[] } & MenuOpts) | null = null;
const menuSubs = new Set<() => void>();
export function openMenu(anchor: Element, items: MenuItem[], opts: MenuOpts = {}) {
  // 再点一次同一个按钮就收起
  if (menu && menu.el === anchor) { closeMenu(); return; }
  menu?.el?.removeAttribute("aria-expanded");
  menu = { anchor: anchor.getBoundingClientRect(), el: anchor as HTMLElement, items, ...opts };
  if (opts.match || opts.body) anchor.setAttribute("aria-expanded", "true");
  menuSubs.forEach((f) => f());
}
export function closeMenu(refocus = false) {
  if (!menu) return;
  const el = menu.el;
  el?.removeAttribute("aria-expanded");
  menu = null;
  menuSubs.forEach((f) => f());
  if (refocus && el && el.isConnected) el.focus();
}
export const menuOpen = () => !!menu;
export function MenuRoot() {
  const mn = useSyncExternalStore((f) => { menuSubs.add(f); return () => menuSubs.delete(f); }, () => menu, () => null);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean } | null>(null);
  useLayoutEffect(() => {
    if (!mn || !ref.current) { setPos(null); return; }
    const r = mn.anchor, w = ref.current.offsetWidth, h = ref.current.offsetHeight;
    const up = r.bottom + h + 8 > window.innerHeight && r.top - h - 6 > 8;
    setPos({ left: mn.start ? Math.max(8, Math.min(window.innerWidth - w - 12, r.left)) : Math.max(8, Math.min(window.innerWidth - w - 12, r.right - w)), top: up ? r.top - h - 6 : Math.max(8, Math.min(r.bottom + 6, window.innerHeight - h - 8)), up });
  }, [mn]);
  useEffect(() => {
    if (!mn || !ref.current) return;
    // 下拉框：焦点放到当前选中项并滚到可见
    if (mn.focus != null) {
      const bs = ref.current.querySelectorAll<HTMLButtonElement>(":scope > button");
      const b = bs[Math.max(0, mn.focus)] || bs[0];
      if (b) { b.focus({ preventScroll: true }); const box = ref.current; box.scrollTop = Math.max(0, b.offsetTop - box.clientHeight / 2 + b.offsetHeight / 2); }
    }
  }, [mn, pos]);
  useEffect(() => {
    if (!mn) return;
    // 点菜单外面关掉（原型在 document 的 click 里处理）
    const off = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !(mn.el && mn.el.contains(e.target as Node))) closeMenu(); };
    // Esc 只关菜单，不再往下传（避免同时关掉下面的弹窗或退出画室）；上下键在选项间移动
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(true); return; }
      if (e.key === "Tab") { closeMenu(); return; }
      if (!ref.current || mn.body) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        const bs = [...ref.current.querySelectorAll<HTMLButtonElement>(":scope > button:not(:disabled)")];
        if (!bs.length) return;
        e.preventDefault(); e.stopImmediatePropagation();
        const i = bs.indexOf(document.activeElement as HTMLButtonElement);
        const n = e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : e.key === "ArrowDown" ? (i + 1) % bs.length : (i <= 0 ? bs.length - 1 : i - 1);
        bs[n]!.focus(); bs[n]!.scrollIntoView({ block: "nearest" });
      }
    };
    const t = setTimeout(() => document.addEventListener("click", off), 0);
    window.addEventListener("keydown", key, true);
    return () => { clearTimeout(t); document.removeEventListener("click", off); window.removeEventListener("keydown", key, true); };
  }, [mn]);
  if (!mn) return null;
  const style: CSSProperties = pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" };
  if (mn.match) style.minWidth = Math.round(mn.anchor.width);
  return createPortal(
    <div className={`menu ${mn.cls || ""} ${pos?.up ? "up" : ""}`} ref={ref} style={style} role={mn.match ? "listbox" : "menu"}>
      {mn.body ? mn.body() : mn.items.map((i, k) =>
        i === "-" ? <hr key={k} /> : (
          <button key={k} type="button" disabled={i.disabled} title={i.disabled ? i.why || "" : undefined} className={`${i.danger ? "btn danger" : ""}${i.on2 ? " on" : ""}`} style={i.danger ? { color: "var(--danger)" } : undefined}
            role={mn.match ? "option" : "menuitem"} aria-selected={mn.match ? !!i.on2 : undefined}
            onClick={() => { closeMenu(!!mn.match); i.on(); render(); }}>
            {i.label}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
