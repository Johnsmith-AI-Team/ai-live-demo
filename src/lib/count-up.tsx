"use client";

/* 数字滚到位：第一次出现从 0 起，之后变了就从旧值滚到新值（比如换时间范围），一眼看出是涨是跌 */
import { useEffect, useRef, useState } from "react";

export function CountUp({ v, f, ms = 700 }: { v: number; f: (n: number) => string; ms?: number }) {
  const [n, setN] = useState(v);
  const cur = useRef<number | null>(null);
  useEffect(() => {
    const a = cur.current ?? v * 0.6, still = document.visibilityState !== "visible" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (a === v || still) { cur.current = v; setN(v); return; }
    let id = 0; const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms)), x = k === 1 ? v : a + (v - a) * (1 - Math.pow(1 - k, 4));
      cur.current = x; setN(x);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    // 切到后台时 rAF 会停：保底直接到位
    const end = setTimeout(() => { cancelAnimationFrame(id); cur.current = v; setN(v); }, ms + 400);
    return () => { cancelAnimationFrame(id); clearTimeout(end); };
  }, [v, ms]);
  return <>{f(n)}</>;
}
