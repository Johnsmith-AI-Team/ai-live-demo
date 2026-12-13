"use client";

/* 通知抽屉（原型 Step 0 Overlay C；Step 1 让通知直接跳到对应的直播内容，Step 7 开播结果也写进来） */
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { m, uiLocale, useLang, useTx } from "../../lib/i18n";
import { closeOverlay, openDrawer, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { draftOf, isGone, now, onTrainDone, render, S, save, useApp } from "../../lib/store";
import type { Notification } from "../../lib/types";
// 公共弹层随外壳一起加载，connect、s7HoGo 等动作在任何页面都可用
import "./overlays";
// TikTok 计划时间到点提醒（会议议题 4）
import "../lists/plan";

const ICON_META: Record<string, { cls: string; ico: string }> = {
  launch_ok: { cls: "ok", ico: "check" },
  launch_err: { cls: "danger", ico: "alert" },
  avatar_ready: { cls: "info", ico: "sparkle" },
  live_ended: { cls: "ok", ico: "check" },
  plan_soon: { cls: "info", ico: "bell" },
  plan_due: { cls: "info", ico: "bell" },
  plan_miss: { cls: "danger", ico: "clock" },
};

function Notifications() {
  const st = useApp();
  const lang = useLang();
  const { t, label } = useTx();
  const list = st.notifications || [];
  // 中文界面：标题里夹的英文片段（场景名等）按数据标签翻译，与原型的分段翻译一致
  // 系统用语（如 Your avatar）翻成中文；直播名是商家数据，保持英文
  const names = S.drafts.map((d) => d.name).join(" | ");
  const zh = (s: string) => s.split(" · ").map((x) => (/^[A-Za-z ]+$/.test(x) && !names.includes(x) ? label(x) : x)).join(" · ");
  const ago = (at: number) => { const mn = Math.floor((now() - at) / 60e3); return mn < 1 ? "Just now" : mn < 60 ? `${mn}m ago` : mn < 48 * 60 ? `${Math.floor(mn / 60)}h ago` : new Date(at).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" }); };
  const when = (s: string) => { const mm = /^(\d+)([mh]) ago$/.exec(s); return mm ? t(mm[2] === "m" ? "overlays.time.min" : "overlays.time.hr", { n: mm[1]! }) : s === "Just now" ? t("overlays.time.now") : s; };
  const unread = list.filter((n) => !n.read).length;
  return (
    <>
      <div className="drawer-h between">
        <h2 style={{ fontSize: 18 }}>{t("demo.v15.notif_title")}</h2>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("overlays.close")}><Icon n="close" /></button>
      </div>
      <div className="drawer-b stack" style={{ gap: 10 }}>
        {!list.length ? <p className="small muted">{t("demo.v15.notif_empty")}</p> : list.map((n) => {
          const mm = ICON_META[n.type] || ICON_META.avatar_ready!;
          return (
            <div key={n.id} className={`v15-notif-item ${n.read ? "" : "unread"} ${deadOf(n) ? "dead" : ""}`} onClick={() => notifGo(n.id)}>
              <div className={`v15-notif-ico ${mm.cls}`}><Icon n={mm.ico} /></div>
              <div className="grow v15-notif-tx">
                <div className="v15-notif-t"><b>{lang === "zh" ? zh(n.titleZh) : n.titleEn}</b><span>{when(n.at ? ago(n.at) : n.time)}</span></div>
                <p className="small muted">{deadOf(n) ? t("overlays.ntGone") : lang === "zh" ? zh(n.descZh) : n.descEn}</p>
              </div>
              <Icon n="chev" />
            </div>
          );
        })}
      </div>
      <div className="drawer-f" style={{ justifyContent: "space-between" }}>
        <button className="btn sm v15-demo-only" onClick={pushNotif}><Icon n="bell" />{` ${t("demo.v15.notif_simPush")}`}</button>
        <button className="btn sm ghost" disabled={!unread} onClick={readAll}>{t("demo.v15.notif_markAll")}</button>
      </div>
    </>
  );
}

/** 通知指向的直播内容已经删了（或不存在了）：变灰，点进去去直播记录 */
const targetId = (n: Notification) => /^#\/(?:builder|control|result)\/([^/]+)/.exec(n.target || "")?.[1];
const deadOf = (n: Notification) => { const id = targetId(n); return !!id && !draftOf(id); };
onTrainDone(() => toast(m("overlays.trainDone")));

export function openNotifications() {
  openDrawer(() => <Notifications />);
}
function readAll() {
  (S.notifications || []).forEach((n) => { n.read = true; });
  save(); render(); openNotifications();
}
function pushNotif() {
  S.notifications.unshift({
    id: "n_" + Math.random().toString(36).slice(2, 7), type: "avatar_ready", read: false, time: "Just now",
    titleEn: "Custom avatar ready · Your avatar", titleZh: "复刻主播训练完成 · Your avatar",
    descEn: "Approved and ready to use in your next live.", descZh: "审核已通过，下一场直播就能用。",
    target: "#/avatars",
  });
  save(); render(); openNotifications();
  toast(m("demo.v15.notif_pushedToast"));
}
/** 点通知：标已读并跳到对应页面 */
export function notifGo(id: string) {
  const n = (S.notifications || []).find((x) => x.id === id);
  if (!n) return;
  n.read = true; save();
  closeOverlay();
  if (deadOf(n)) { const id = targetId(n)!; if (isGone(id) && /^#\/result\//.test(n.target!)) go(n.target!); else { go("#/history"); toast(m("overlays.ntGone")); } return; }
  if (n.target) go(n.target); else render();
}
registerAction("v15Notif", () => openNotifications());
registerAction("v15NotifGo", (id) => notifGo(id));
registerAction("v15NotifReadAll", () => readAll());
registerAction("v15NotifPush", () => pushNotif());
