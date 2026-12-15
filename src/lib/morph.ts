"use client";

/* 同一个直播间在页面之间连着走：点模板卡 → 创建弹窗 → 配置 → 检查 → 开播，画面从原来的位置飞到新位置。
   画面标 data-room：hero 是这一页的主画面（能当终点），card 是列表里的小画面（只当起点）；整张卡标 data-roomcard，点卡上任何地方都算。
   用浏览器自带的 View Transitions；不支持、关了动效、页面在后台时就直接切换，功能不受影响。 */
import { flushSync } from "react-dom";
import { mount } from "./mount";
import { S } from "./store";

type VT = { ready: Promise<void>; finished: Promise<void> };
type Doc = Document & { startViewTransition?: (f: () => void | Promise<void>) => VT };
const NAME = "view-transition-name";
/** 有主画面的页面：只有去这些地方才飞，其余照常切页 */
const HERO = /^#\/(builder\/[^/]+\/(avatar|visuals|review)|control\/)/;
const ID = /#\/(?:builder|control)\/([^/]+)/;

let busy = false;
let note: { el: Element; t: number } | null = null;

const can = () => typeof document !== "undefined" && !!(document as Doc).startViewTransition && document.visibilityState === "visible" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const seen = (el: Element | null | undefined): el is HTMLElement => {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 8 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
};
/** 这一页（有弹层就是弹层里）的主画面 */
export const hero = () => {
  const ov = document.querySelector("#overlay > .modal, #overlay > .drawer");
  return [...(ov || document).querySelectorAll('[data-room="hero"]')].find((e) => seen(e) && !e.closest(".ov-out"));
};
const from = () => (note && performance.now() - note.t < 900 && seen(note.el) ? note.el : hero());
const name = (el: Element | null | undefined, on: boolean) => { (el as HTMLElement | null | undefined)?.style[on ? "setProperty" : "removeProperty"](NAME, "room"); };

/** 带着画面做一次切换：fn 里改状态或跳页；to 指定落点（不给就找新页面的主画面） */
export function morph(fn: () => void, src: Element | null | undefined = from(), to?: () => Element | null | undefined) {
  if (busy || !seen(src) || !can()) { fn(); return; }
  busy = true;
  let dst: Element | null | undefined;
  name(src, true);
  const vt = (document as Doc).startViewTransition!(async () => {
    name(src, false);
    const h = location.hash;
    try { flushSync(fn); } catch (e) { setTimeout(() => { throw e; }); }
    // fn 里跳了页：等新页面画出来再拍落点
    if (location.hash !== h) await new Promise<void>((ok) => { const f = () => { window.removeEventListener("hashchange", f); ok(); }; window.addEventListener("hashchange", f); setTimeout(f, 250); });
    dst = to ? to() : hero();
    if (seen(dst)) name(dst, true);
  });
  vt.ready.catch(() => {});
  vt.finished.catch(() => {}).finally(() => { name(dst, false); busy = false; });
}

/** 从一张小卡打开弹窗；关弹窗时画面飞回那张卡 */
let home: Element | null = null;
export function morphOpen(el: Element | null | undefined, open: () => void) { home = el || null; morph(open, el); }
/** 关弹窗时用：有来处就飞回去，没有就直接关 */
export function morphBack(close: () => void) {
  const el = home, src = hero(); home = null;
  if (!el || !src || !src.closest("#overlay") || !seen(el)) { close(); return; }
  morph(close, src, () => el);
}

export function initMorph() {
  mount("morph", (signal) => {
    document.addEventListener("click", (e) => {
      const t = e.target as Element | null;
      const el = t?.closest?.("[data-roomcard]")?.querySelector("[data-room]") || t?.closest?.("[data-room]");
      note = el ? { el, t: performance.now() } : null;
    }, { capture: true, signal });
    // 换页：先拦下来拍旧画面，再把同一个事件原样发出去，各处的监听不用改
    let pass = false;
    window.addEventListener("hashchange", (e) => {
      if (pass || busy) return;
      // 从某一场回到卡片墙：飞回它自己那张卡
      const id = location.hash === "#/live" && S.listLayout === "cards" ? ID.exec((e as HashChangeEvent).oldURL)?.[1] : undefined;
      if (!id && !HERO.test(location.hash)) return;
      const src = id ? hero() : from(); if (!src || !can()) return;
      e.stopImmediatePropagation();
      const ev = { oldURL: (e as HashChangeEvent).oldURL, newURL: (e as HashChangeEvent).newURL };
      morph(() => { pass = true; try { window.dispatchEvent(new HashChangeEvent("hashchange", ev)); } finally { pass = false; } }, src, id ? () => document.querySelector(`[data-roomid="${id}"]`) : undefined);
    }, { capture: true, signal });
  });
}
