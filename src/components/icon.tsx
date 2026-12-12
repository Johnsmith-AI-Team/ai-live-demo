import type { ReactNode } from "react";
import { ICONS } from "./icons.generated";

/** 原型之外新加的图标（同样的 24 网格、描边风格） */
const EXTRA: Record<string, ReactNode> = {
  keyboard: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>,
  redo: <><path d="m15 14 5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></>,
  scissors: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" /></>,
  zoomIn: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M11 8v6M8 11h6" /></>,
  zoomOut: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M8 11h6" /></>,
};

/** 线性图标，路径与原型 ICONS 完全一致 */
export function Icon({ n, cls = "" }: { n: string; cls?: string }) {
  return (
    <svg className={`ico ${cls}`} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[n] ?? EXTRA[n] ?? null}
    </svg>
  );
}
