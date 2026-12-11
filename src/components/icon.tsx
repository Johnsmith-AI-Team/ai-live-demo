import { ICONS } from "./icons.generated";

/** 线性图标，路径与原型 ICONS 完全一致 */
export function Icon({ n, cls = "" }: { n: string; cls?: string }) {
  return (
    <svg className={`ico ${cls}`} viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[n] ?? null}
    </svg>
  );
}
