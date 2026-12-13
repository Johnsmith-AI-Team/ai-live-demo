"use client";

/* 时间往前走：打开原型时和之后每半分钟检查一次，把「过了时间却还停在原状态」的直播推进到该有的状态。
   - 定时开播（Shopee）到点：配置完整就按时开播；没完成就记为开播失败，原因写清楚
   - 直播中到了自动关播时间：结束，生成复盘，发通知
   TikTok 只能手动开播，计划时间到了不自动处理 */
import { defEnd, endAtOf, liveIdOf, readiness } from "../../lib/model";
import { chargeMins, mkSession, now, render, S, save } from "../../lib/store";
import type { Draft, Notification } from "../../lib/types";

export const SETUP_LATE = "Setup wasn’t finished at the start time";
export const endMins = (d: Draft): number | null => {
  const e = (d.autoEnd as string) || defEnd();
  if (/^\d+$/.test(e)) return Number(e);
  const at = endAtOf(e);
  if (at !== null) { const from = d.liveStart || (d.timing === "schedule" && d.time ? new Date(d.time).getTime() : now()); return Math.max(1, Math.round((at - from) / 60e3)); }
  if (e === "all3") return Math.max(45, d.products.length * 15);
  return null;
};
let fresh: Notification[] = [];
function note(n: Omit<Notification, "id" | "read" | "time">) {
  fresh.push({ id: "n_" + Math.random().toString(36).slice(2, 7), read: false, time: "Just now", ...n });
}
export function advance(): boolean {
  if (!S || !S.drafts) return false;
  const t = now();
  let changed = false;
  fresh = [];
  S.drafts.forEach((d) => {
    if (d.live === "scheduled" && d.platform !== "TikTok" && d.time) {
      const at = new Date(d.time).getTime();
      if (!isNaN(at) && at <= t) {
        changed = true;
        const pf = d.platform || "Shopee";
        if (!d.platform || !S.conn[d.platform] || !readiness(d).ready) {
          d.live = "error"; d.error = SETUP_LATE; d.errAt = at;
          note({ type: "launch_err", at, target: `#/builder/${d.id}/review`, titleEn: `${d.name} didn’t start`, titleZh: `${d.name} 没开起来`, descEn: SETUP_LATE + ".", descZh: "到开播时间配置还没完成。" });
        } else {
          d.live = "live"; d.liveStart = at;
          note({ type: "launch_ok", at, target: `#/control/${d.id}`, titleEn: `Started on time on ${pf} · ${d.name}`, titleZh: `已按时在 ${pf} 开播 · ${d.name}`, descEn: "Open live control to watch comments and switch products.", descZh: "打开中控看评论、切商品。" });
        }
      }
    }
    if (d.live === "live" && d.liveStart) {
      const mins = endMins(d);
      const end = mins == null ? 0 : d.liveStart + mins * 60e3;
      if (mins != null && end <= t) {
        changed = true;
        let h = 7; for (const c of d.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        const s = mkSession(d, d.liveStart, mins, 900 + (h % 1400), 0.27, "Completed");
        s.fresh = end; s.exact = { a: d.liveStart, b: end }; s.sid = liveIdOf(d);
        d.sessions = [s, ...(d.sessions || [])];
        chargeMins(mins);
        d.live = "ended"; d.prep = undefined;
        note({ type: "live_ended", at: end, target: `#/result/${d.id}/0`, titleEn: `Live ended · ${d.name}`, titleZh: `直播已结束 · ${d.name}`, descEn: `Ended automatically after ${mins} min. The recap is ready.`, descZh: `按设置播满 ${mins} 分钟自动关播，复盘已经生成。` });
      }
    }
  });
  if (fresh.length) S.notifications = [...fresh.sort((a, b) => (b.at || 0) - (a.at || 0)), ...(S.notifications || [])];
  return changed;
}
let timer: ReturnType<typeof setInterval> | undefined;
export function startClock() {
  if (timer) return;
  if (advance()) save();
  timer = setInterval(() => { if (advance()) { save(); render(); } }, 30e3);
}
