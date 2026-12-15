// 分段切换、标签页：点了之后，选中块 / 下划线从旧位置滑到新位置。
// 不改各组件：点击时记下旧选中项的位置，React 提交后（下一帧绘制前）在容器里放一块
// 临时的滑块，从旧位置过渡到新位置，结束后撤掉，新选中项恢复自己的样式。
import { mount } from "./mount";

const BOX = ".seg, .tabs, .tabs4, .s8-tabs, .goal-tabs";
const ON = ':scope > [aria-pressed="true"], :scope > [aria-selected="true"], :scope > .on';
const MS = 300;

const activeIn = (c: Element | null) => (c ? (c.querySelector(ON) as HTMLElement | null) : null);

function glide(c: HTMLElement, from: DOMRect, to: HTMLElement) {
  const cs = getComputedStyle(to);
  const bg = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none";
  const line = !bg && parseFloat(cs.borderBottomWidth) > 0 && cs.borderBottomColor !== "rgba(0, 0, 0, 0)";
  if (!bg && !line) return;
  const cr = c.getBoundingClientRect(), tr = to.getBoundingClientRect();
  const ox = cr.left + c.clientLeft, oy = cr.top + c.clientTop;
  const bar = document.createElement("span");
  bar.className = "gl-bar";
  bar.setAttribute("aria-hidden", "true");
  const st = bar.style;
  if (line) {
    const h = parseFloat(cs.borderBottomWidth);
    st.background = cs.borderBottomColor;
    st.top = tr.bottom - oy - h + "px";
    st.height = h + "px";
  } else {
    st.background = cs.background;
    st.borderRadius = cs.borderRadius;
    st.boxShadow = cs.boxShadow;
    st.top = tr.top - oy + "px";
    st.height = tr.height + "px";
  }
  st.left = from.left - ox + "px";
  st.width = from.width + "px";
  c.classList.add("gl-run");
  to.classList.add("gl-to");
  c.appendChild(bar);
  void bar.offsetWidth;
  st.transition = `left ${MS}ms cubic-bezier(.3,.8,.25,1), width ${MS}ms cubic-bezier(.3,.8,.25,1)`;
  st.left = tr.left - ox + "px";
  st.width = tr.width + "px";
  setTimeout(() => {
    bar.remove();
    to.classList.remove("gl-to");
    if (!c.querySelector(".gl-bar")) c.classList.remove("gl-run");
  }, MS + 20);
}

export function initGlide() {
  if (typeof document === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  mount("glide", (signal) => document.addEventListener("click", (e) => {
    const btn = (e.target as Element | null)?.closest?.("button");
    const box = btn?.parentElement;
    if (!btn || !box || !box.matches(BOX)) return;
    const old = activeIn(box);
    if (!old || old === btn) return;
    const from = old.getBoundingClientRect();
    const cr = box.getBoundingClientRect();
    const probe = { x: cr.left + 4, y: cr.top + cr.height / 2 };
    let tries = 0;
    const tick = () => {
      // 换页的标签（复盘页、头像/声音）整块会重建：按原位置找回新的容器
      const c = (box.isConnected ? box : document.elementFromPoint(probe.x, probe.y)?.closest(BOX)) as HTMLElement | null;
      const now = activeIn(c);
      if (c && now && !(now === old && box.isConnected)) {
        const r = now.getBoundingClientRect();
        if (Math.abs(r.left - from.left) > 1 || Math.abs(r.width - from.width) > 1) glide(c, from, now);
        return;
      }
      if (++tries < 8) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, { capture: true, signal }));
}
