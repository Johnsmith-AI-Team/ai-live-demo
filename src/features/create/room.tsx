/* 直播间场景插画（原型 scenes.js 的 room()）：竖屏 900×1600 / 横屏 1600×900，可叠主播图。
   编辑页画面、复盘页也用同一份，可以直接从这里 import { Room, HOSTIMG, SCENES2 }。 */
import { type CSSProperties, type ReactNode, type SVGProps, useId } from "react";
import { HOSTS } from "../../lib/data";
import { hostOf } from "../../lib/store";

type A = SVGProps<SVGRectElement> & SVGProps<SVGCircleElement>;
const alexImg = () => (HOSTS as Array<{ id: string; img: string | null }>).find((h) => h.id === "alex")?.img ?? undefined;
/** 主播立绘，复刻主播用占位图（竖版 512×900，和公共主播一样铺满，不会像一张贴在墙上的照片） */
const CLONE_P = "assets/host-clone-p.svg";
export const HOSTIMG: Record<string, string | undefined> = {
  mia: "assets/h0.png", jordan: "assets/h1.png", sofia: "assets/h2.png",
  get alex() { return alexImg() ? CLONE_P : undefined; },
  get you() { return alexImg() ? CLONE_P : undefined; },
};
/** 其余主播（多主播演示、复刻出来的几位）按头像找同一张立绘，场景里也能站上人 */
const CUT: Record<string, string> = { "assets/host-0.jpg": "assets/h0.png", "assets/host-1.jpg": "assets/h1.png", "assets/host-2.jpg": "assets/h2.png", "assets/host-clone.svg": CLONE_P };
HOSTS.forEach((h) => { if ("cut" in h && h.cut) { HOSTIMG[h.id] = h.cut; CUT[h.img] = h.cut; } });
const cutOf = (id: string) => (id in HOSTIMG ? HOSTIMG[id] : CUT[(hostOf(id) as { img?: string | null } | undefined)?.img || ""]);

/** 上身的轮廓（512×900 的立绘坐标）：肩膀往外放，到手肘最宽，再收到桌面 */
const ARMS = "M0 0 L0 250 L62 320 C44 372 26 430 15 500 C6 560 3 610 5 650 C7 692 20 722 46 748 L46 900 L466 900 L466 748 C492 722 505 692 507 650 C509 610 506 560 497 500 C486 430 468 372 450 320 L512 250 L512 0 Z";
const R = (x: number, y: number, w: number, h: number, f: string, a: A = {}) => <rect x={x} y={y} width={w} height={h} fill={f} {...(a as SVGProps<SVGRectElement>)} />;
const C = (x: number, y: number, r: number, f: string, a: A = {}) => <circle cx={x} cy={y} r={r} fill={f} {...(a as SVGProps<SVGCircleElement>)} />;
const F = (...kids: ReactNode[]) => <>{kids.map((k, i) => <g key={i}>{k}</g>)}</>;
const L = (kids: ReactNode[]) => <>{kids.map((k, i) => <g key={i}>{k}</g>)}</>;

const P = {
  mug: (x: number, y: number, c = "#f4efe6") => F(R(x, y - 46, 40, 46, c, { rx: 6 }), <path d={`M${x + 40} ${y - 36} q18 0 18 14 q0 14 -18 14`} fill="none" stroke={c} strokeWidth={6} />),
  jar: (x: number, y: number, c = "#e8dcc8", l = "#8a6a48") => F(R(x, y - 70, 46, 70, c, { rx: 8 }), R(x - 2, y - 80, 50, 14, l, { rx: 4 })),
  bottle: (x: number, y: number, c = "#fff", h = 90) => F(R(x, y - h, 30, h, c, { rx: 8 }), R(x + 8, y - h - 18, 14, 20, c, { rx: 3, opacity: 0.9 })),
  plant: (x: number, y: number, pot = "#d9cbb5", leaf = "#5d7a4a", s = 1) => (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      {R(-34, -70, 68, 70, pot, { rx: 8 })}
      {[[-60, -200, -20], [0, -240, 0], [55, -190, 25], [-35, -150, -35], [40, -140, 35]].map(([dx, dy, r], i) => <ellipse key={i} cx={dx} cy={dy} rx={26} ry={70} fill={leaf} transform={`rotate(${r} ${dx} ${dy})`} />)}
    </g>
  ),
  shelf: (x: number, y: number, w: number, c: string) => R(x, y, w, 12, c, { rx: 2 }),
  box: (x: number, y: number, w: number, h: number, c: string, rib?: string) => F(R(x, y - h, w, h, c, { rx: 4 }), rib ? F(R(x + w / 2 - 6, y - h, 12, h, rib), R(x, y - h + h / 2 - 6, w, 12, rib)) : null),
};

type Back = { L: () => ReactNode; R: () => ReactNode; FL: () => ReactNode; FR: () => ReactNode; tile?: string };
type Scene2 = { name: string; wall: [string, string]; counter: string; edge: string; mood: string; dark?: boolean; mirror?: boolean; blank?: boolean; soft?: boolean; back: Back };
const ring = (n: number, f: (i: number) => ReactNode) => L([...Array(n)].map((_, i) => f(i)));

export const SCENES2: Record<string, Scene2> = {
  kitchen: { name: "Morning kitchen", wall: ["#f3e7d4", "#e9d8bf"], counter: "#c99c6c", edge: "#a77b4f", mood: "Warm wood · Window light", back: {
    L: () => F(P.shelf(-120, -760, 300, "#a77b4f"), P.mug(-100, -760), P.mug(-40, -760, "#d8c3a5"), P.jar(30, -760), P.jar(90, -760, "#efe6d8"), P.shelf(-120, -520, 300, "#a77b4f"), P.jar(-110, -520, "#dfcfb6"), P.plant(80, -520, "#efe6d8", "#6c8a55", 0.7)),
    R: () => F(R(-80, -1000, 300, 420, "#fffaf0", { rx: 10 }), R(-70, -990, 280, 400, "#dbe9f2"), R(65, -990, 10, 400, "#fffaf0"), R(-70, -800, 280, 10, "#fffaf0"), R(-110, -560, 360, 22, "#efe2cd")),
    FL: () => P.plant(0, 0, "#d9cbb5", "#5d7a4a", 1.2),
    FR: () => F(P.shelf(-100, -640, 220, "#a77b4f"), P.mug(-80, -640), P.mug(-20, -640), P.mug(40, -640, "#cfb48f")),
    tile: "#e4d3b8" } },
  slate: { name: "Slate studio", wall: ["#2c3648", "#1b2130"], counter: "#161b25", edge: "#4d7cff", mood: "Dark tech · Blue light", dark: true, back: {
    L: () => F(R(-40, -1100, 8, 1100, "#4d7cff", { opacity: 0.8 }), R(-10, -1100, 4, 1100, "#4d7cff", { opacity: 0.4 }), P.shelf(20, -620, 200, "#3a4558"), R(40, -700, 70, 80, "#0e1219", { rx: 10 }), C(75, -660, 22, "#2a3344"), R(130, -690, 60, 70, "#0e1219", { rx: 8 })),
    R: () => F(C(60, -760, 150, "none", { stroke: "#7aa0ff", strokeWidth: 14, opacity: 0.9 }), C(60, -760, 170, "none", { stroke: "#4d7cff", strokeWidth: 30, opacity: 0.15 }), R(55, -610, 10, 610, "#3a4558")),
    FL: () => F(R(-40, -480, 180, 300, "#0e1219", { rx: 10 }), R(-30, -470, 160, 250, "#24304a"), R(10, -430, 80, 8, "#4d7cff")),
    FR: () => F(R(-60, -1100, 6, 1100, "#4d7cff", { opacity: 0.7 }), P.shelf(-80, -560, 200, "#3a4558"), R(-60, -640, 60, 80, "#0e1219", { rx: 8 }), R(20, -620, 70, 60, "#0e1219", { rx: 8 })) } },
  rose: { name: "Rose counter", wall: ["#f6dcd8", "#ecc7c2"], counter: "#fbf6f3", edge: "#e2d2cc", mood: "Soft pink · Marble", back: {
    L: () => F(<path d="M-90 -380 v-420 a140 140 0 0 1 280 0 v420z" fill="#fff4ee" stroke="#d9b58f" strokeWidth={10} />, <path d="M-72 -390 v-410 a122 122 0 0 1 244 0 v410z" fill="#e7eef2" />),
    R: () => F(P.shelf(-60, -820, 280, "#fff"), P.bottle(-40, -820), P.bottle(0, -820, "#f9e4e0", 70), P.bottle(40, -820), P.jar(90, -820, "#fff", "#d9b58f"), P.shelf(-60, -580, 280, "#fff"),
      <g transform="translate(60,-580)">{R(-30, -90, 60, 90, "#fff", { rx: 20 })}{L([[-40, -150], [0, -175], [40, -150], [-20, -120], [25, -125]].map(([x, y]) => C(x!, y!, 30, "#f3b8c4")))}</g>),
    FL: () => P.plant(0, 0, "#fff", "#8aa37c", 1),
    FR: () => F(P.shelf(-100, -700, 220, "#fff"), P.bottle(-80, -700), P.bottle(-40, -700, "#f9e4e0"), P.bottle(0, -700), P.bottle(40, -700, "#f9e4e0")) } },
  holiday: { name: "Holiday red", wall: ["#b8403a", "#8c2622"], counter: "#f6f1ea", edge: "#d9c9b5", mood: "Festive · Tree and lights", dark: true, back: {
    L: () => (
      <g transform="translate(40,0)">
        <polygon points="0,-1000 -170,-560 170,-560" fill="#2f6b45" /><polygon points="0,-800 -200,-330 200,-330" fill="#2a603e" /><polygon points="0,-560 -230,-80 230,-80" fill="#245536" />
        {R(-25, -80, 50, 80, "#6b4630")}
        {L([[-60, -700], [50, -640], [-90, -460], [80, -420], [-30, -300], [120, -200], [-140, -180], [30, -160]].map(([x, y], i) => C(x!, y!, 13, i % 2 ? "#ffd15c" : "#fff0b3")))}
        {C(0, -1000, 22, "#ffd15c")}
      </g>
    ),
    R: () => F(<path d="M-160 -1080 q160 90 380 0" fill="none" stroke="#2f6b45" strokeWidth={26} />, L([-130, -60, 10, 80, 150].map((x, i) => C(x, -1040 + Math.abs(x - 10) * -0.12, 11, i % 2 ? "#ffd15c" : "#fff"))), C(60, -740, 110, "none", { stroke: "#2f6b45", strokeWidth: 40 }), C(60, -640, 18, "#d73a33")),
    FL: () => F(P.box(-60, 0, 120, 110, "#2f6b45", "#ffd15c"), P.box(40, 0, 90, 80, "#fff", "#d73a33")),
    FR: () => F(<path d="M-200 -980 q200 90 400 0" fill="none" stroke="#2f6b45" strokeWidth={24} />, L([-150, -50, 50, 150].map((x) => C(x, -950, 11, "#ffd15c")))) } },
  mono: { name: "Clean white", wall: ["#f4f4f2", "#e9e9e6"], counter: "#dedede", edge: "#c9c9c6", mood: "Minimal · Studio light", back: {
    L: () => F(R(-70, -1000, 200, 260, "#fff", { rx: 10, stroke: "#d8d8d4", strokeWidth: 6 }), R(25, -740, 8, 740, "#bdbdb8")),
    R: () => F(R(-30, -460, 200, 460, "#ecece9", { stroke: "#d8d8d4", strokeWidth: 4 }), C(70, -520, 58, "#d9d9d5")),
    FL: () => F(R(-80, -1000, 180, 240, "#fff", { rx: 10, stroke: "#d8d8d4", strokeWidth: 6 }), R(5, -760, 8, 760, "#bdbdb8")),
    FR: () => R(-60, -360, 160, 360, "#ecece9", { stroke: "#d8d8d4", strokeWidth: 4 }) } },
  sage: { name: "Sage spa", wall: ["#dbe5d4", "#c9d6c1"], counter: "#ece3d4", edge: "#d3c6b0", mood: "Calm green · Stone", back: {
    L: () => P.plant(40, 0, "#ece3d4", "#6f8f62", 1.6),
    R: () => F(<path d="M-90 -260 v-520 a150 150 0 0 1 300 0 v520z" fill="#c2d0b9" />, P.shelf(-90, -520, 300, "#ece3d4"), P.bottle(-50, -520, "#fff"), P.bottle(-10, -520, "#e6efe0", 70), <ellipse cx="110" cy="-535" rx="50" ry="18" fill="#9aa094" />, <ellipse cx="110" cy="-560" rx="36" ry="14" fill="#b4b8ac" />),
    FL: () => <path d="M-90 -300 v-460 a150 150 0 0 1 300 0 v460z" fill="#c2d0b9" />,
    FR: () => P.plant(0, 0, "#ece3d4", "#6f8f62", 1.3) } },
  sale: { name: "Mega sale stage", wall: ["#ffd84a", "#ffad1f"], counter: "#141413", edge: "#ffd84a", mood: "Bold sale · Countdown", back: {
    L: () => F(<text x="-90" y="-760" fontSize="150" fontWeight="800" fill="#141413" fontFamily="Inter,Arial">12</text>, <text x="-90" y="-610" fontSize="150" fontWeight="800" fill="#141413" fontFamily="Inter,Arial" opacity=".9">.12</text>),
    R: () => L(([[0, -900, "#ff5a3c"], [90, -820, "#fff"], [30, -700, "#141413"]] as const).map(([x, y, c]) => F(<ellipse cx={x} cy={y} rx="52" ry="62" fill={c} />, <path d={`M${x} ${y + 62} q-10 120 10 240`} stroke="#141413" strokeWidth="3" fill="none" />))),
    FL: () => null,
    FR: () => <text x="-140" y="-560" fontSize="96" fontWeight="800" fill="#fff" fontFamily="Inter,Arial">-50%</text> } },
  cozy: { name: "Cozy evening", wall: ["#4a3428", "#2e211a"], counter: "#6b4a33", edge: "#8a6243", mood: "Warm lamp · Evening", dark: true, back: {
    L: () => F(<polygon points="-60,-820 120,-820 80,-700 -20,-700" fill="#f6c86b" />, C(30, -700, 180, "#f6c86b", { opacity: 0.14 }), R(25, -700, 10, 700, "#1e1611")),
    R: () => L([0, 1, 2].map((i) => F(P.shelf(-80, -900 + i * 190, 300, "#2a1d15"), L([0, 1, 2, 3, 4].map((j) => R(-70 + j * 34, -900 + i * 190 - (90 + (j % 3) * 14), 26, 90 + (j % 3) * 14, ["#a0563b", "#d8b26a", "#5d6f5a", "#e8dcc8", "#7a4a68"][(i + j) % 5]!)))))),
    FL: () => F(<path d="M-200 -1000 q200 120 420 0" fill="none" stroke="#1e1611" strokeWidth="3" />, L([-150, -80, 0, 80, 160].map((x) => C(x, -960 + Math.abs(x) * -0.25, 10, "#ffd88a")))),
    FR: () => P.plant(0, 0, "#8a6243", "#5f7a4e", 1.2) } },
  vanity: { name: "Vanity mirror", wall: ["#efe2ee", "#e2d0e2"], counter: "#ffffff", edge: "#e3d6e3", mood: "Glam · Bulb mirror", mirror: true, back: {
    L: () => F(ring(6, (i) => C(60, -1060 + i * 110, 20, "#fff7d6", { stroke: "#e5d3a0", strokeWidth: 4 })), R(90, -1100, 6, 700, "#e3d6e3")),
    R: () => F(ring(6, (i) => C(0, -1060 + i * 110, 20, "#fff7d6", { stroke: "#e5d3a0", strokeWidth: 4 })), P.shelf(60, -500, 200, "#fff"), P.bottle(80, -500, "#f2c6d6"), P.bottle(120, -500, "#fff"), P.jar(160, -500, "#fff", "#c9a0c9")),
    FL: () => F(P.shelf(-100, -640, 240, "#fff"), P.bottle(-80, -640, "#f2c6d6"), P.bottle(-40, -640), P.bottle(0, -640, "#e9d2f0"), P.jar(50, -640, "#fff", "#c9a0c9")),
    FR: () => P.plant(0, 0, "#fff", "#8aa37c", 1.1) } },
  /* 复刻模式：用训练视频里的背景。原型里没有真视频，画一个虚化的家里角落表示「就是你拍视频的地方」 */
  own: { name: "Your video's background", wall: ["#ece4d8", "#dccfbd"], counter: "#cbb79c", edge: "#b39c7e", mood: "From your own video", soft: true, back: {
    L: () => F(R(-120, -1160, 260, 820, "#f7f1e6", { rx: 12 }), R(-104, -1144, 228, 788, "#e8eef0"), R(2, -1144, 10, 788, "#f7f1e6"), P.plant(-30, -340, "#d9cbb5", "#7d9468", 0.9)),
    R: () => F(P.shelf(-80, -860, 300, "#a98a64"), P.jar(-60, -860, "#efe6d8"), P.bottle(0, -860, "#f4efe6", 80), P.mug(60, -860, "#d8c3a5"), P.shelf(-80, -620, 300, "#a98a64"), P.box(-60, -620, 90, 70, "#d9c3a1"), P.jar(60, -620, "#e8dcc8"), R(150, -1000, 6, 1000, "#8c7458"), <polygon key="lamp" points="110,-1060 210,-1060 190,-980 130,-980" fill="#f6dca0" />),
    FL: () => F(R(-80, -1000, 220, 600, "#f7f1e6", { rx: 12 }), R(-64, -984, 188, 568, "#e8eef0"), P.plant(30, 0, "#d9cbb5", "#7d9468", 1.1)),
    FR: () => F(P.shelf(-100, -700, 240, "#a98a64"), P.jar(-80, -700, "#efe6d8"), P.mug(-20, -700, "#d8c3a5"), P.bottle(40, -700, "#f4efe6", 70)) } },
  blank: { name: "Empty room", wall: ["#ececea", "#e4e4e1"], counter: "#dcdcd8", edge: "#cfcfca", mood: "Start from nothing", blank: true, back: { L: () => null, R: () => null, FL: () => null, FR: () => null } },
};

/** 画一个场景：fmt 'p' 竖屏 | 'l' 横屏；host 为主播 id（有立绘才画） */
/** hold：主播手里拿的商品（画在身体和手指之间，商品才像是拿在手里的），坐标都是这张画布上的 */
/** img / fg 不给：整张图已经是穿在身上的样子 */
export type Hold = { base: string; fg?: string; img?: string; x: number; y: number; w: number; h: number; flip?: boolean; rot: number };
/** at：主播挪过位置、调过大小时带上（hostVars(d)）；画布 Stage 里的不用传，跟着画布走 */
export function Room({ id, fmt = "p", host = null, hold, at }: { id: string; fmt?: "p" | "l"; host?: string | null; hold?: Hold | null; at?: CSSProperties }) {
  const uid = "g" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const s = SCENES2[id] || SCENES2.blank!;
  const P_ = fmt === "p";
  const W = P_ ? 900 : 1600, H = P_ ? 1600 : 900, cy = P_ ? 1250 : 700, sc = P_ ? 1 : 0.78;
  const g = (fn: (() => ReactNode) | undefined, x: number) => (fn ? <g transform={`translate(${x},${cy}) scale(${sc})`}>{fn()}</g> : null);
  const grid: ReactNode[] = [];
  if (s.blank) { for (let x = 0; x < W; x += 60) grid.push(R(x, 0, 1.5, H, "#d6d6d2")); for (let y = 0; y < H; y += 60) grid.push(R(0, y, W, 1.5, "#d6d6d2")); }
  const tiles: ReactNode[] = [];
  if (s.back.tile) for (let y = cy - 260; y < cy; y += 40) tiles.push(R(0, y, W, 2, s.back.tile));
  let mirror: ReactNode = null;
  if (s.mirror) {
    const mw = P_ ? 560 : 520, mh = P_ ? 760 : 560, mx = W / 2 - mw / 2, my = P_ ? 140 : 40;
    mirror = F(R(mx, my, mw, mh, "#f8f3f8", { rx: 24, stroke: "#e5d3a0", strokeWidth: 10 }), ring(5, (i) => C(mx + (mw * (i + 0.5)) / 5, my, 18, "#fff7d6", { stroke: "#e5d3a0", strokeWidth: 4 })));
  }
  const himg = host ? cutOf(host) : undefined;
  let hostSvg: ReactNode = null;
  if (host && himg) {
    const hw = P_ ? 580 : 430, hh = (hw * 900) / 512, hx = W / 2 - hw / 2, hy = P_ ? 410 : 60;
    const body = <image href={himg} x={hx} y={hy} width={hw} height={hh} preserveAspectRatio="xMidYMin meet" />;
    // 公共主播的图裁到了手臂，直接放会有两条直边：按肩膀到手肘的弧线收一下
    hostSvg = himg.includes("/pub-") ? (
      <>
        <defs><mask id={`${uid}m`} maskUnits="userSpaceOnUse" x={hx} y={hy} width={hw} height={hh}><path d={ARMS} fill="#fff" transform={`translate(${hx} ${hy}) scale(${hw / 512})`} filter={`url(#${uid}e)`} /></mask><filter id={`${uid}e`}><feGaussianBlur stdDeviation="2" /></filter></defs>
        <g mask={`url(#${uid}m)`}>{body}</g>
      </>
    ) : body;
    if (hold) {
      const box = { x: hx, y: hy, width: hw, height: hh, preserveAspectRatio: "xMidYMin meet" };
      hostSvg = (
        <g className="hd-body">
          <image href={hold.base} {...box} />
          {hold.img ? <g className="hd-item" key={hold.img}><g transform={`rotate(${hold.rot} ${hold.x + hold.w / 2} ${hold.y + hold.h})`}>
            <image className="hd-img" href={hold.img} x={hold.x} y={hold.y} width={hold.w} height={hold.h} preserveAspectRatio="none" transform={hold.flip ? `translate(${2 * hold.x + hold.w} 0) scale(-1 1)` : undefined} />
          </g></g> : null}
          {hold.fg ? <image href={hold.fg} {...box} /> : null}
        </g>
      );
    }
  } else if (s.blank) {
    const hw = P_ ? 420 : 300, hx = W / 2 - hw / 2, hy = P_ ? 420 : 140;
    hostSvg = (
      <g opacity=".9">
        <circle cx={W / 2} cy={hy + hw * 0.32} r={hw * 0.22} fill="none" stroke="#a9a9a4" strokeWidth="5" strokeDasharray="14 12" />
        <path d={`M${hx} ${cy} v-${hw * 0.25} a${hw / 2} ${hw * 0.45} 0 0 1 ${hw} 0 v${hw * 0.25}`} fill="none" stroke="#a9a9a4" strokeWidth="5" strokeDasharray="14 12" />
      </g>
    );
  }
  return (
    <svg className="room" style={at} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.wall[0]} /><stop offset="1" stopColor={s.wall[1]} /></linearGradient>
        {/* 光影：背景层柔一点、台面有近暗远亮的过渡、左上主光、四角压暗 —— 让扁平插画更像实拍的直播间 */}
        <linearGradient id={`${uid}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgb(255 255 255)" stopOpacity=".10" /><stop offset=".85" stopColor="rgb(0 0 0)" stopOpacity="0" /><stop offset="1" stopColor="rgb(0 0 0)" stopOpacity=".10" /></linearGradient>
        <linearGradient id={`${uid}f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgb(255 255 255)" stopOpacity=".16" /><stop offset=".25" stopColor="rgb(0 0 0)" stopOpacity="0" /><stop offset="1" stopColor="rgb(0 0 0)" stopOpacity=".22" /></linearGradient>
        <radialGradient id={`${uid}k`} cx=".22" cy=".14" r=".9"><stop offset="0" stopColor="rgb(255 248 235)" stopOpacity=".38" /><stop offset=".55" stopColor="rgb(255 248 235)" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${uid}v`} cx=".5" cy=".45" r=".78"><stop offset=".62" stopColor="rgb(0 0 0)" stopOpacity="0" /><stop offset="1" stopColor="rgb(0 0 0)" stopOpacity=".24" /></radialGradient>
        {s.soft ? <filter id={`${uid}s`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="9" /></filter> : null}
      </defs>
      <rect width={W} height={H} fill={`url(#${uid})`} />
      {L(grid)}{L(tiles)}{mirror}
      <g filter={s.soft ? `url(#${uid}s)` : undefined}>{P_ ? <>{g(s.back.L, 130)}{g(s.back.R, 700)}</> : <>{g(s.back.FL, 120)}{g(s.back.L, 360)}{g(s.back.R, 1180)}{g(s.back.FR, 1460)}</>}</g>
      {!s.blank && <rect width={W} height={cy} fill={`url(#${uid}b)`} />}
      {P_ ? <g className="room-host">{hostSvg}</g> : hostSvg}
      {R(0, cy, W, H - cy, s.counter)}{R(0, cy, W, P_ ? 14 : 10, s.edge)}
      {!s.blank && <>
        <rect y={cy} width={W} height={H - cy} fill={`url(#${uid}f)`} />
        <rect width={W} height={H} fill={`url(#${uid}k)`} />
        <rect width={W} height={H} fill={`url(#${uid}v)`} />
      </>}
    </svg>
  );
}
