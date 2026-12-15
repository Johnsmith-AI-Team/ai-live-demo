"use client";

/* 「拿在手里」的画面：直播间 + 主播身体 + 商品 + 手指，四层叠出来；镜头按动作推近、拉开 */
import type { CSSProperties } from "react";
import type { HoldAct } from "../../lib/model";
import { Room } from "../create/room";
import { artOf, holdOf, palmPct, wornOf } from "./core";

type P = {
  scene?: string | null; hid?: string | null; pid?: string | null; act?: HoldAct; size?: number; pose?: number;
  /** 真人视频的示意画面：指定用哪位的手 */
  art?: number; cls?: string;
};
export function HoldFrame({ scene, hid, pid, act = "wide", size, pose, art, cls = "" }: P) {
  const a = art ?? artOf(hid), worn = art != null ? wornOf(art, pid, act) : null, o = worn ? worn.at : a == null ? { x: 50, y: 58 } : palmPct(a);
  const host = art != null ? ["priya", "marcus", "jamie"][art]! : hid;
  return (
    <span className={`hf a-${act} ${worn ? "worn" : ""} ${cls}`} style={{ "--ox": `${o.x}%`, "--oy": `${o.y}%` } as CSSProperties}>
      <span className="hf-cam"><Room id={scene || "kitchen"} fmt="p" host={host} hold={worn ? worn.hold : holdOf(a, pid, size, pose)} /></span>
    </span>
  );
}
