"use client";

/* 登录页背景：黑白点阵。鼠标到哪亮到哪，隔几秒从卡片往外荡一圈（样式在 42-login.css）。 */
import { useEffect, useRef } from "react";

/** 鼠标位置（带缓动）：写到点阵上的 --lgx / --lgy（-1..1，按整页算），
    再把它落在卡片上的位置写到卡片的 --rx / --ry（像素），卡片描边跟着走 */
export function usePointer() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const hot = el.querySelector<HTMLElement>(".lg-grid.hot"), card = el.querySelector<HTMLElement>(".s1-form");
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const loop = () => {
      x += (tx - x) * 0.09; y += (ty - y) * 0.09;
      hot?.style.setProperty("--lgx", x.toFixed(4)); hot?.style.setProperty("--lgy", y.toFixed(4));
      if (card) {
        const r = el.getBoundingClientRect(), c = card.getBoundingClientRect();
        card.style.setProperty("--rx", `${(r.left + ((x + 1) / 2) * r.width - c.left).toFixed(1)}px`);
        card.style.setProperty("--ry", `${(r.top + ((y + 1) / 2) * r.height - c.top).toFixed(1)}px`);
      }
      raf = Math.abs(tx - x) > 0.002 || Math.abs(ty - y) > 0.002 ? requestAnimationFrame(loop) : 0;
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1; ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); };
  }, []);
  return ref;
}

export function LoginBg() {
  return (
    <div className="lg-bg" aria-hidden="true">
      <i className="lg-grid" /><i className="lg-grid hot" /><i className="lg-grid wave" />
    </div>
  );
}
