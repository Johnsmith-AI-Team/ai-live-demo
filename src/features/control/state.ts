/* 中控台的模块级状态（原型 control.js 的 ctrlIdx / ctrlPaused 与 v15-s7.js 的 CT、END、S7） */
import { onReset } from "../../lib/store";
import type { Answer } from "./reply";

/** kind：human 人工回复，say 临时口播（sys 行，不对应评论） */
export type FeedItem = { k: number; u: string; q: string; st: "ok" | "wait"; kind?: Answer["kind"] | "human" | "say"; src?: Answer["src"]; a?: string; pub?: string; clip?: string; cw?: string; why?: string; fresh?: boolean; sys?: boolean; said?: boolean };
/** 讲解进度、暂停、刚开播的入场动画；from：开播完成那一刻开播页上手机的位置，中控的手机从这里滑过去 */
export const CTL: { idx: number; paused: boolean; enter: boolean; round: number; from: { x: number; y: number; w: number; h: number } | null } = { idx: 1, paused: false, enter: false, round: 1, from: null };
/** 弹幕流与平台数据：did 记录当前是哪一场，换场次时重新铺 3 条 */
/** to：正在人工回复的那条评论 */
export const CT: { did: string | null; feed: FeedItem[]; k: number; pop: { pid: string; at: number } | null; v: number; likes: number; t: number; to: number | null } = { did: null, feed: [], k: 0, pop: null, v: 1248, likes: 3410, t: 0, to: null };
/** 关播：进行中、Fails once 时是否已失败过一次 */
export const END = { busy: false, tried: false };

// 换角色时清弹幕流
onReset(() => { CT.did = null; CT.feed = []; CT.pop = null; CT.to = null; END.busy = false; END.tried = false; });
