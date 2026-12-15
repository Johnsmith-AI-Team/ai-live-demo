import type { ReactNode } from "react";
import { ICONS } from "./icons.generated";

/** 原型之外新加的图标（同样的 24 网格、描边风格） */
const EXTRA: Record<string, ReactNode> = {
  cart: <><path d="M2.5 4h2.3l2.4 11.2h10.6L20 7.5H5.6" /><circle cx="8.6" cy="19.4" r="1.2" /><circle cx="16.6" cy="19.4" r="1.2" /></>,
  keyboard: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>,
  redo: <><path d="m15 14 5-5-5-5" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></>,
  scissors: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" /></>,
  zoomIn: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M11 8v6M8 11h6" /></>,
  zoomOut: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M8 11h6" /></>,
  alignL: <><path d="M4 3v18" /><rect x="8" y="6" width="12" height="4" rx="1" /><rect x="8" y="14" width="7" height="4" rx="1" /></>,
  alignC: <><path d="M12 3v18" /><rect x="5" y="6" width="14" height="4" rx="1" /><rect x="8" y="14" width="8" height="4" rx="1" /></>,
  alignR: <><path d="M20 3v18" /><rect x="4" y="6" width="12" height="4" rx="1" /><rect x="9" y="14" width="7" height="4" rx="1" /></>,
  alignT: <><path d="M3 4h18" /><rect x="6" y="8" width="4" height="12" rx="1" /><rect x="14" y="8" width="4" height="7" rx="1" /></>,
  alignM: <><path d="M3 12h18" /><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="8" width="4" height="8" rx="1" /></>,
  alignB: <><path d="M3 20h18" /><rect x="6" y="4" width="4" height="12" rx="1" /><rect x="14" y="9" width="4" height="7" rx="1" /></>,
};

/** 线性图标，路径与原型 ICONS 完全一致 */
export function Icon({ n, cls = "" }: { n: string; cls?: string }) {
  return (
    <svg className={`ico ${cls}`} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[n] ?? EXTRA[n] ?? null}
    </svg>
  );
}
