export type Persona = "new_self" | "new_admin" | "returning";
export type Runtime = "web" | "electron";
export type Platform = "Shopee" | "TikTok";
export type LiveState = "none" | "scheduled" | "live" | "ended" | "error" | "preparing";

export interface ProductProduct {
  id: string;
  img: string;
  name: string;
  variant: string;
  price: number;
  stock: number;
  icon: string;
  theme: string;
  sku: string;
}

export interface Script {
  open: string;
  points: string;
  use: string;
  enabled?: boolean;
  weight?: number;
  loops?: number;
  ready?: boolean;
  carried?: boolean;
  changed?: unknown;
}

export interface SessionProduct {
  pid: string;
  clicks: number;
  orders: number;
  sales: number;
}

export interface Session {
  start: number;
  mins: number;
  dur: string;
  viewers: number;
  avg: number;
  comments: number;
  answered: number;
  clicks: number;
  orders: number;
  sales: number;
  conv: number;
  end: string;
  products: SessionProduct[];
  curve: number[];
  host: string | null;
  voice: string | null;
  platform: Platform | null;
  shop: string | null;
  [extra: string]: unknown;
}

export interface Prep {
  i: number;
  n: number;
  fail: unknown;
  tried: Record<string, boolean>;
  t0: number;
  at: number[];
  sid: string;
  room: string;
}

export interface Draft {
  id: string;
  name: string;
  platform: Platform | null;
  shop: string | null;
  region: string | null;
  lang: string;
  liveLang?: string;
  preset: string | null;
  host: string | null;
  voice: string | null;
  scene: string;
  /** 换成实景主播时背景锁成视频原背景，原来选的场景记在这里，换回能换背景的主播时恢复 */
  sceneWas?: string;
  layout: string;
  banner: string;
  products: string[];
  sample: boolean;
  scripts: Record<string, Script>;
  interaction: string | null;
  guides: Record<string, boolean>;
  reviewed: boolean;
  timing: "now" | "schedule";
  timingSet?: boolean;
  time: string;
  planTime?: string;
  live: LiveState;
  liveStart?: number;
  error?: string;
  prep?: Prep;
  created: number;
  updated: number;
  /** 开播失败的时间（没有准备流程记录时用） */
  errAt?: number;
  sessions: Session[];
  [extra: string]: unknown;
}

export interface ShopOption {
  shop: string;
  region: string;
  lang: string;
}

export interface Notification {
  id: string;
  type: "launch_ok" | "launch_err" | "avatar_ready" | "live_ended" | "plan_soon" | "plan_due" | "plan_miss";
  read: boolean;
  time: string;
  /** 真实发生时间（时间推进产生的通知用这个算「几分钟前」） */
  at?: number;
  titleEn: string;
  titleZh: string;
  descEn: string;
  descZh: string;
  target: string;
}

export interface AppState {
  v: number;
  kind: "new" | "returning";
  persona: Persona;
  runtime: Runtime;
  conn: Record<Platform, ShopOption | null>;
  /** 后来新关联的店铺 */
  extraShops?: Partial<Record<Platform, ShopOption[]>>;
  drafts: Draft[];
  dismissedGuide: boolean;
  /** 退出登录后为 true：任何页面都先回到登录页，重新登录回首页，数据不清 */
  signedOut?: boolean;
  goal: string;
  assetsTab: string;
  listTab: string;
  listLayout: string;
  firstLive: boolean;
  navCollapsed?: boolean;
  quotaMins: number;
  quotaTotal: number;
  officialAnalytics: boolean;
  notifications: Notification[];
  brandName?: string;
  allow?: string[];
  s7fail?: boolean;
  s8tour?: number;
  /** 老用户的 Shopee 授权快过期：在平台连接页刷新后不再提醒 */
  shopeeRefreshed?: boolean;
  favVoices?: string[];
  /** 演示：主播很多（公共主播和复刻都多出一批，看列表在大量数据下的样子） */
  manyHosts?: boolean;
  /** 新用户上传过视频开始训练自己的形象 */
  trainStarted?: boolean;
  /** 复刻主播训练：从 t0 时刻的 p0% 开始按时间往前走 */
  train?: { t0: number; p0: number };
  trainDone?: boolean;
  /** 主播视频的背景：上传时自动识别，用户改过的记在这里（green 绿幕可换场景 / real 实景沿用视频背景） */
  hostBg?: Record<string, "green" | "real">;
  /** 训练时自动识别的背景 */
  hostDet?: Record<string, "green" | "real">;
  /** 删除的直播内容：场次和复盘留在这里，直播记录和复盘页还能看 */
  gone?: Draft[];
  /** 老用户的 TikTok 登录过期（Flash sale 那场开播失败的原因），重新登录后为 true */
  ttRelogged?: boolean;
  /** 直播中超出可用时长的分钟数，下次充值时补扣 */
  overMins?: number;
  /** 充值过（试用客户充值后套餐名改成按时长购买） */
  paid?: boolean;
  [extra: string]: unknown;
}
