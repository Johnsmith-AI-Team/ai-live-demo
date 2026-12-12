import type { ReactNode } from "react";
import { ICONS } from "./icons.generated";

/** 原型之外新加的图标（同样的 24 网格、描边风格） */
const EXTRA: Record<string, ReactNode> = {
  keyboard: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>,
};

/** 线性图标，路径与原型 ICONS 完全一致 */
export function Icon({ n, cls = "" }: { n: string; cls?: string }) {
  return (
    <svg className={`ico ${cls}`} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[n] ?? EXTRA[n] ?? null}
    </svg>
  );
}
