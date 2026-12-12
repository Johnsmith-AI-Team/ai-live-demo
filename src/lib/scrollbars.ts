/* 全局悬浮滚动条
   原生滚动条全部隐藏（不再占页面宽度）。鼠标移进可滚动的区域、或者正在滚动时，
   在区域右侧（横向是底部）浮出一条细滚动条，停一会儿自动淡出；可以拖动。
   整页的滚动条只在滚动时、或鼠标贴近窗口右边缘时出现，免得一直挂着。 */

type Axis = "y" | "x";
const EDGE = 16, IDLE = 900, MIN = 28, PAD = 3;

let el: Element | null = null;
let hover = false, drag: { axis: Axis; from: number; start: number; k: number } | null = null;
let hideT = 0, raf = 0;
const bars = {} as Record<Axis, HTMLDivElement>;

const root = () => document.scrollingElement || document.documentElement;
const isRoot = (e: Element) => e === root() || e === document.body;

const locked = () => [document.documentElement, document.body].some((x) => getComputedStyle(x).overflowY === "hidden");
function canScroll(e: Element, axis: Axis) {
  if (isRoot(e)) {
    const r = root();
    if (locked()) return false;
    return axis === "y" ? r.scrollHeight > innerHeight + 1 : r.scrollWidth > innerWidth + 1;
  }
  const c = getComputedStyle(e), ov = axis === "y" ? c.overflowY : c.overflowX;
  if (ov !== "auto" && ov !== "scroll") return false;
  return axis === "y" ? e.scrollHeight > e.clientHeight + 1 : e.scrollWidth > e.clientWidth + 1;
}

/** 从指针下面的元素往上找第一个能滚的区域；找不到就是整页（同一个元素上连续移动时直接用上次的结果） */
let lastT: EventTarget | null = null, lastS: Element | null = null, lastAt = 0;
function scrollerAt(t: EventTarget | null): Element {
  if (t === lastT && lastS && performance.now() - lastAt < 400) return lastS;
  lastT = t; lastAt = performance.now();
  lastS = find(t);
  return lastS;
}
function find(t: EventTarget | null): Element {
  for (let e = t instanceof Element ? t : null; e && !isRoot(e) && e !== document.documentElement; e = e.parentElement) {
    if (canScroll(e, "y") || canScroll(e, "x")) return e;
  }
  return root();
}

function box(e: Element) {
  if (isRoot(e)) return { top: 0, left: 0, w: innerWidth, h: innerHeight, sh: root().scrollHeight, sw: root().scrollWidth, st: root().scrollTop, sl: root().scrollLeft };
  const r = e.getBoundingClientRect();
  return { top: r.top + e.clientTop, left: r.left + e.clientLeft, w: e.clientWidth, h: e.clientHeight, sh: e.scrollHeight, sw: e.scrollWidth, st: e.scrollTop, sl: e.scrollLeft };
}

function place() {
  raf = 0;
  if (!el || !el.isConnected) { show(false); el = null; return; }
  if (!canScroll(el, "y") && !canScroll(el, "x")) { show(false); return; }
  const b = box(el);
  (["y", "x"] as Axis[]).forEach((axis) => {
    const bar = bars[axis], ok = canScroll(el!, axis);
    bar.classList.toggle("off", !ok);
    if (!ok) return;
    const view = axis === "y" ? b.h : b.w, full = axis === "y" ? b.sh : b.sw, pos = axis === "y" ? b.st : b.sl;
    const track = view - PAD * 2, len = Math.max(MIN, (track * view) / full), at = ((track - len) * pos) / Math.max(1, full - view);
    if (axis === "y") bar.style.cssText = `top:${b.top + PAD + at}px;left:${b.left + b.w - 12}px;height:${len}px`;
    else bar.style.cssText = `left:${b.left + PAD + at}px;top:${b.top + b.h - 12}px;width:${len}px`;
  });
}
const schedule = () => { if (!raf) raf = requestAnimationFrame(place); };

function show(on: boolean) {
  bars.y?.classList.toggle("on", on);
  bars.x?.classList.toggle("on", on);
}
function idle(ms = IDLE) {
  clearTimeout(hideT);
  hideT = window.setTimeout(() => { if (!hover && !drag) show(false); }, ms);
}
function target(e: Element) {
  if (el !== e) { el = e; place(); }
  else schedule();
  show(true);
}

/* 页面内容变了（换页、下拉框收起、弹层关掉）：滚动条跟着的区域可能已经没了、不能滚了、或者已经不在鼠标下面，
   这时立刻收起，不等下一次移动鼠标 */
let px = -1, py = -1, mo = 0;
function recheck() {
  mo = 0;
  if (drag || !bars.y) return;
  if (!bars.y.classList.contains("on") && !bars.x.classList.contains("on")) return;
  if (!el || !el.isConnected) { show(false); el = null; lastS = null; return; }
  if (!canScroll(el, "y") && !canScroll(el, "x")) { show(false); return; }
  if (!isRoot(el) && px >= 0) {
    const under = document.elementFromPoint(px, py);
    if (!under || (!under.closest(".xsb") && find(under) !== el)) { show(false); return; }
  }
  schedule();
}
const onMutate = () => { if (!mo) mo = requestAnimationFrame(recheck); };
// 换页时程序会把页面滚回顶部（App 里的 scrollTo），这一下不算用户在滚，别把滚动条又叫出来
let quiet = 0;
const onHash = () => { clearTimeout(hideT); show(false); el = null; lastS = null; lastT = null; quiet = performance.now() + 450; };

function onMove(ev: PointerEvent) {
  px = ev.clientX; py = ev.clientY;
  if (drag || ev.pointerType === "touch") return;
  if ((ev.target as Element | null)?.closest?.(".xsb")) { hover = true; clearTimeout(hideT); return; }
  hover = false;
  const s = scrollerAt(ev.target);
  if (!isRoot(s)) { target(s); clearTimeout(hideT); return; }
  // 整页：贴近右边缘（或底边）才出
  const near = (canScroll(s, "y") && ev.clientX > innerWidth - EDGE) || (canScroll(s, "x") && ev.clientY > innerHeight - EDGE);
  if (near) { target(s); clearTimeout(hideT); return; }
  if (el && !isRoot(el)) { idle(500); return; }
  if (bars.y.classList.contains("on")) idle(500);
}

function onScroll(ev: Event) {
  if (drag) { schedule(); return; }
  if (performance.now() < quiet) return;
  const t = ev.target === document ? root() : (ev.target as Element);
  if (!(t instanceof Element) || !(canScroll(t, "y") || canScroll(t, "x"))) return;
  target(t);
  idle();
}

function down(axis: Axis) {
  return (ev: PointerEvent) => {
    if (!el) return;
    ev.preventDefault();
    const b = box(el), view = axis === "y" ? b.h : b.w, full = axis === "y" ? b.sh : b.sw;
    const len = parseFloat(axis === "y" ? bars.y.style.height : bars.x.style.width) || MIN;
    drag = { axis, from: axis === "y" ? ev.clientY : ev.clientX, start: axis === "y" ? b.st : b.sl, k: (full - view) / Math.max(1, view - PAD * 2 - len) };
    bars[axis].setPointerCapture(ev.pointerId);
    bars[axis].classList.add("drag");
    document.documentElement.classList.add("xsb-drag");
  };
}
function dragMove(ev: PointerEvent) {
  if (!drag || !el) return;
  const d = ((drag.axis === "y" ? ev.clientY : ev.clientX) - drag.from) * drag.k;
  const s = isRoot(el) ? root() : el;
  if (drag.axis === "y") s.scrollTop = drag.start + d; else s.scrollLeft = drag.start + d;
  schedule();
}
function up(ev: PointerEvent) {
  if (!drag) return;
  bars[drag.axis].releasePointerCapture?.(ev.pointerId);
  bars[drag.axis].classList.remove("drag");
  document.documentElement.classList.remove("xsb-drag");
  drag = null;
  hover = !!(ev.target as Element | null)?.closest?.(".xsb");
  idle();
}

let started = false;
/** 只初始化一次；返回卸载函数 */
export function initScrollbars() {
  if (started || typeof window === "undefined") return () => {};
  started = true;
  document.documentElement.classList.add("xsb-on");
  (["y", "x"] as Axis[]).forEach((axis) => {
    const b = document.createElement("div");
    b.className = `xsb xsb-${axis}`;
    b.setAttribute("aria-hidden", "true");
    b.appendChild(document.createElement("i"));
    b.addEventListener("pointerdown", down(axis));
    b.addEventListener("pointermove", dragMove);
    b.addEventListener("pointerup", up);
    b.addEventListener("pointercancel", up);
    b.addEventListener("pointerleave", () => { if (!drag) { hover = false; idle(500); } });
    document.body.appendChild(b);
    bars[axis] = b;
  });
  const leave = () => { if (!drag) { hover = false; idle(300); } };
  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.documentElement.addEventListener("pointerleave", leave);
  window.addEventListener("resize", schedule);
  window.addEventListener("hashchange", onHash);
  const mut = new MutationObserver(onMutate);
  mut.observe(document.body, { childList: true, subtree: true });
  return () => {
    mut.disconnect();
    window.removeEventListener("hashchange", onHash);
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("scroll", onScroll, { capture: true });
    document.documentElement.removeEventListener("pointerleave", leave);
    window.removeEventListener("resize", schedule);
    bars.y?.remove(); bars.x?.remove();
    document.documentElement.classList.remove("xsb-on");
    started = false;
  };
}
