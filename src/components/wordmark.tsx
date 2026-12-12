/** Johnsmith.ai 字标：按品牌图用几何图形重绘的 SVG（黑字 + 灰色圆点），高度由 CSS 控制 */
export function Wordmark({ cls = "" }: { cls?: string }) {
  return (
    <svg className={`wordmark ${cls}`} viewBox="205 384 1590 186" fill="none" role="img" aria-label="Johnsmith.ai">
      <g stroke="currentColor" strokeWidth="48">
        <path d="M308.5 395V505A36 36 0 0 1 272.5 541H246" />
        <circle cx="422.5" cy="497.5" r="44.5" strokeWidth="36" />
        <path d="M529 395V565M529 496.5A43.5 43.5 0 0 1 616 496.5V565" />
        <path d="M682 430V565M682 496.5A42 42 0 0 1 766 496.5V565" />
        <path d="M912.2 461.9A43 23.75 0 1 0 875 497.5A43 23.75 0 1 1 837.8 533.1" strokeWidth="40" />
        <path d="M984 430V565M984 496.5A41 41 0 0 1 1066 496.5V565M1066 496.5A40 40 0 0 1 1146 496.5V565" />
        <path d="M1222 444V565" />
        <path d="M1292 395V512A29 29 0 0 0 1321 541H1340" />
        <path d="M1386 395V565M1386 496.5A41 41 0 0 1 1468 496.5V565" />
        <circle cx="1650.5" cy="497.5" r="49.5" strokeWidth="36" />
        <path d="M1698 430V565" />
        <path d="M1762 444V565" />
      </g>
      <g fill="currentColor">
        <circle cx="238" cy="537" r="28" />
        <rect x="1292" y="430" width="48" height="40" />
        <circle cx="1222" cy="409" r="23" />
        <circle cx="1762" cy="409" r="23" />
      </g>
      <circle cx="1537" cy="541" r="24" fill="rgb(179 179 179)" />
    </svg>
  );
}
