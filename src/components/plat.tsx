import type { ReactNode } from "react";

/* 平台标识：产品里出现平台名的地方都用这一处（原型用的简化示意图标） */
const MARKS: Record<"Shopee" | "TikTok", ReactNode> = {
  Shopee: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="rgb(238 77 45)" />
      <path d="M6.2 9h11.6l-.9 9.2a1.6 1.6 0 0 1-1.6 1.4H8.7a1.6 1.6 0 0 1-1.6-1.4z" fill="rgb(255 255 255)" />
      <path d="M9.3 9V7.6a2.7 2.7 0 0 1 5.4 0V9" fill="none" stroke="rgb(255 255 255)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13.6 12.1c-.4-.5-1-.7-1.6-.7-.8 0-1.5.4-1.5 1.1 0 1.5 3.2 1 3.2 2.7 0 .8-.8 1.3-1.7 1.3-.7 0-1.3-.3-1.7-.8" fill="none" stroke="rgb(238 77 45)" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  ),
  TikTok: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="rgb(17 17 17)" />
      <g fill="none" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M13.4 5.6v8.9a2.6 2.6 0 1 1-2.6-2.6M13.4 5.6c.3 1.9 1.6 3.1 3.5 3.3" stroke="rgb(37 244 238)" transform="translate(-.7 -.6)" />
        <path d="M13.4 5.6v8.9a2.6 2.6 0 1 1-2.6-2.6M13.4 5.6c.3 1.9 1.6 3.1 3.5 3.3" stroke="rgb(254 44 85)" transform="translate(.7 .6)" />
        <path d="M13.4 5.6v8.9a2.6 2.6 0 1 1-2.6-2.6M13.4 5.6c.3 1.9 1.6 3.1 3.5 3.3" stroke="rgb(255 255 255)" />
      </g>
    </svg>
  ),
};
const keyOf = (name?: string | null) => (/tiktok/i.test(name || "") ? "TikTok" : /shopee/i.test(name || "") ? "Shopee" : null);

export function PlatMark({ name, size = 16 }: { name?: string | null; size?: number }) {
  const k = keyOf(name);
  return k ? <span className="plat-m" style={{ width: size, height: size }}>{MARKS[k]}</span> : null;
}
/** 平台名 + 标识；没有平台时显示占位 */
export function Plat({ name, label, size, empty = "—" }: { name?: string | null; label?: ReactNode; size?: number; empty?: ReactNode }) {
  if (!name) return <span className="muted">{empty}</span>;
  return <span className="plat"><PlatMark name={name} size={size} /><span>{label ?? name}</span></span>;
}
