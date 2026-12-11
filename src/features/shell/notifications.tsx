"use client";

/* 通知抽屉（原型 Step 0 Overlay C；Step 1 让通知直接跳到对应的直播内容，Step 7 开播结果也写进来） */
import { Icon } from "../../components/icon";
import { registerAction } from "../../lib/actions";
import { m, useLang, useTx } from "../../lib/i18n";
import { closeOverlay, openDrawer, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, S, save, useApp } from "../../lib/store";
// 公共弹层随外壳一起加载，connect、s7HoGo 等动作在任何页面都可用
import "./overlays";

const ICON_META: Record<string, { cls: string; ico: string }> = {
  launch_ok: { cls: "ok", ico: "check" },
  launch_err: { cls: "danger", ico: "alert" },
  avatar_ready: { cls: "info", ico: "sparkle" },
};

function Notifications() {
  const st = useApp();
  const lang = useLang();
  const { t, label } = useTx();
  const list = st.notifications || [];
  // 中文界面：标题里夹的英文片段（场景名等）按数据标签翻译，与原型的分段翻译一致
  const zh = (s: string) => s.split(" · ").map((x) => (/^[A-Za-z ]+$/.test(x) ? label(x) : x)).join(" · ");
  const when = (s: string) => { const mm = /^(\d+)([mh]) ago$/.exec(s); return mm ? t(mm[2] === "m" ? "overlays.time.min" : "overlays.time.hr", { n: mm[1]! }) : s === "Just now" ? t("overlays.time.now") : s; };
  const unread = list.filter((n) => !n.read).length;
  return (
    <>
      <div className="drawer-h between">
        <div>
          <h2 style={{ fontSize: 18 }}>{t("demo.v15.notif_title")}</h2>
          <p className="small muted" style={{ marginTop: 2 }}>{t("demo.v15.notif_sub")}</p>
        </div>
        <button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("overlays.close")}><Icon n="close" /></button>
      </div>
      <div className="drawer-b stack" style={{ gap: 10 }}>
        {!list.length ? <p className="small muted">{t("demo.v15.notif_empty")}</p> : list.map((n) => {
          const mm = ICON_META[n.type] || ICON_META.avatar_ready!;
          return (
            <div key={n.id} className={`v15-notif-item ${n.read ? "" : "unread"}`} onClick={() => notifGo(n.id)}>
              <div className={`v15-notif-ico ${mm.cls}`}><Icon n={mm.ico} /></div>
              <div className="grow" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div className="between">
                  <span className="pill" style={{ height: 20, fontSize: 11 }}>{t("demo.v15.notif_type_" + n.type)}</span>
                  <span className="small muted" style={{ fontSize: 11 }}>{when(n.time)}</span>
                </div>
                <b style={{ fontSize: "13.5px" }}>{lang === "zh" ? zh(n.titleZh) : n.titleEn}</b>
                <p className="small muted">{lang === "zh" ? zh(n.descZh) : n.descEn}</p>
                <span className="small link" style={{ alignSelf: "flex-start" }}>{t("demo.v15.notif_jump")}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="drawer-f" style={{ justifyContent: "space-between" }}>
        <button className="btn sm" onClick={pushNotif}><Icon n="bell" />{` ${t("demo.v15.notif_simPush")}`}</button>
        <button className="btn sm ghost" disabled={!unread} onClick={readAll}>{t("demo.v15.notif_markAll")}</button>
      </div>
    </>
  );
}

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
    titleEn: "Custom avatar training complete · Your avatar", titleZh: "复刻主播训练已完成 · Your avatar",
    descEn: "Approved and ready for your upcoming live. Click to jump straight in.", descZh: "审核已通过，点击直达数字人形象页查看并使用。",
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
  if (n.target) go(n.target); else render();
}
registerAction("v15Notif", () => openNotifications());
registerAction("v15NotifGo", (id) => notifGo(id));
registerAction("v15NotifReadAll", () => readAll());
registerAction("v15NotifPush", () => pushNotif());
