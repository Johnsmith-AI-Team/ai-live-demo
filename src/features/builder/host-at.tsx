/* 主播在画面里的位置和大小：整场一份，存在 vis.host。
   台面线是锚点，放大缩小时人一直坐在台面后面，不会悬空，也不会整个人挪到画面外。
   数值通过 --hx / --hy / --hs 传给画面（Room 里的 .room-host、片段里的商品和镜头都读它），拖动时直接改变量，不重绘 */
import type { CSSProperties } from "react";
import { Icon } from "../../components/icon";
import { hostBg, hostOf } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { type BD, bgLocked, type HostAt } from "./data";

export const HOST_ID = "host";
export const HOST_S = { min: 60, max: 160 };
/** 竖屏画布 900×1600：主播图 580 宽、从 410 开始，台面从 1250 开始，头顶在图里大约 3.3% 的位置 */
const W = 900, H = 1600, CY = 1250, HW = 580, HH = (HW * 900) / 512, TOP = 410, K = (CY - TOP) / HH, HEAD = 30 / 900;
const DEF: HostAt = { x: 50, y: 0, s: 100 };
const r1 = (v: number) => Math.round(v * 10) / 10;
const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const hostAt = (d: Draft): HostAt => (d as BD).vis?.host || DEF;
/** 画面里有没有主播可以挪：没选主播、还在训练时没有；实景拍摄的人和背景是同一段视频，单独挪不了 */
export const hostShown = (d: Draft) => !!(hostOf(d.host) as { img?: string | null } | undefined)?.img;
export const hostFree = (d: Draft) => hostShown(d) && !bgLocked(d);
export const hostMoved = (d: Draft) => { const a = hostAt(d); return a.x !== 50 || a.y !== 0 || a.s !== 100; };

/** 头顶不出画面，身体下沿不高过台面，至少留出上半身 */
export function clampHost(a: HostAt): HostAt {
  const s = lim(Math.round(a.s), HOST_S.min, HOST_S.max), h = (HH * s) / 100;
  const up = Math.max(-((1 - K) * h - 4), 48 - CY + (K - HEAD) * h), down = (K - HEAD - 0.52) * h;
  return { ...a, s, x: r1(lim(a.x, 12, 88)), y: r1(lim(a.y, (up / H) * 100, (Math.max(up, down) / H) * 100)) };
}
type Vars = CSSProperties & Record<"--hx" | "--hy" | "--hs", number>;
const vars = (a: HostAt) => ({ "--hx": r1(((a.x - 50) / 100) * W), "--hy": r1((a.y / 100) * H), "--hs": a.s / 100 }) as Vars;
/** 画这场直播的地方都带上它；没挪过的不写 */
export const hostVars = (d: Draft | null | undefined): CSSProperties | undefined => (d && hostFree(d) && hostMoved(d) ? vars(hostAt(d)) : undefined);

/** 复盘：用开播时冻结下来的那一份 */
export const atVars = (snap: { host: string | null; hostAt?: HostAt }): CSSProperties | undefined => (snap.hostAt && hostBg(snap.host) !== "real" ? vars(snap.hostAt) : undefined);

/** 选中框（画布百分比）：头顶到台面；人比画面宽时收在画面里，四个角始终点得到 */
export function hostBox(a: HostAt) {
  const w = (HW * a.s) / W, h = (HH * a.s) / 100, top = CY - (K - HEAD) * h + (a.y / 100) * H;
  const l = Math.max(2.5, a.x - w / 2), r = Math.min(97.5, a.x + w / 2), t = Math.max(1.6, (top / H) * 100);
  return { left: `${l}%`, top: `${t}%`, width: `${r - l}%`, height: `${(CY / H) * 100 - t}%` };
}

/** 画布上的主播：下面一层接住点击和悬停，选中后在最上面画框和四个角（贴片盖住主播时也点得到） */
export function HostBox({ d, sel, pop }: { d: Draft; sel: boolean; pop?: boolean }) {
  const a = hostFree(d) ? hostAt(d) : DEF, box = hostBox(a), lk = !!a.lk || !hostFree(d);
  return (
    <>
      <div className={`s4-l k-hosth${lk ? " lk" : ""}`} data-l={HOST_ID} style={{ ...box, zIndex: 1 }} />
      {sel ? (
        <div className={`s4-l k-hostf sel${pop ? " pop" : ""}${lk ? " lk" : ""}`} data-l={HOST_ID} style={{ ...box, zIndex: 80 }}>
          {lk ? <span className="s4-lkb"><Icon n="lock" /></span> : <>{(["nw", "ne", "sw", "se"] as const).map((k) => <span key={k} className={`s4-h ${k}`} data-h={k} />)}<em className="s4-hp num" data-hostpct="">{`${a.s}%`}</em></>}
        </div>
      ) : null}
    </>
  );
}

/** 把位置直接画到画布上（拖动、方向键时用，不走重绘） */
export function paintHost(st: HTMLElement, a: HostAt) {
  Object.entries(vars(a)).forEach(([k, v]) => st.style.setProperty(k, String(v)));
  const b = hostBox(a);
  st.querySelectorAll<HTMLElement>(`[data-l="${HOST_ID}"]`).forEach((el) => Object.assign(el.style, b));
  document.querySelectorAll("[data-hostpct],[data-s4v='hs']").forEach((el) => { el.textContent = `${a.s}%`; });
  const rg = document.querySelector<HTMLInputElement>('[data-s4r="hs"]');
  if (rg) { rg.value = String(a.s); rg.style.setProperty("--p", `${((a.s - HOST_S.min) / (HOST_S.max - HOST_S.min)) * 100}%`); }
}

/** 拖人挪位置，拖角放大缩小；靠近中线、原来的高度、100% 时吸住，按住 Alt 不吸 */
export function dragHost(e: PointerEvent, st: HTMLElement, a0: HostAt, corner: boolean, on: { move: (a: HostAt) => void; done: (moved: boolean) => void }) {
  e.preventDefault();
  const R = st.getBoundingClientRect(), gv = st.querySelector<HTMLElement>(".s4-gv"), ax = R.left + (a0.x / 100) * R.width, ay = R.top + (CY / H) * R.height;
  // 缩放按「指针到台面上那个点的距离」算，四个角手感一样
  const far = (x: number, y: number) => Math.hypot(x - ax, Math.min(0, y - ay)), d0 = Math.max(R.width * 0.12, far(e.clientX, e.clientY));
  let moved = false, raf = 0, last: PointerEvent | null = null;
  const apply = () => {
    raf = 0; const ev = last; if (!ev) return;
    const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    if (!moved) st.classList.add("dragging", "hdrag", corner ? "hsize" : "hmove");
    moved = true;
    let n: HostAt, mid = false;
    if (corner) {
      let s = a0.s * (Math.max(R.width * 0.05, far(ev.clientX, ev.clientY)) / d0);
      if (!ev.altKey && Math.abs(s - 100) < 2.5) s = 100;
      n = clampHost({ ...a0, s });
    } else {
      let x = a0.x + (dx / R.width) * 100, y = a0.y + (dy / R.height) * 100;
      if (!ev.altKey) { if (Math.abs(x - 50) < 1.8) { x = 50; mid = true; } if (Math.abs(y) < 0.9) y = 0; }
      n = clampHost({ ...a0, x, y });
    }
    if (gv) { gv.style.left = mid ? "50%" : ""; gv.classList.toggle("on", mid); }
    on.move(n); paintHost(st, n);
  };
  const move = (ev: PointerEvent) => { last = ev; if (!raf) raf = requestAnimationFrame(apply); };
  const up = () => {
    window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
    if (raf) { cancelAnimationFrame(raf); apply(); }
    st.classList.remove("dragging", "hdrag", "hsize", "hmove");
    if (gv) { gv.style.left = ""; gv.classList.remove("on"); }
    on.done(moved);
  };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
}
