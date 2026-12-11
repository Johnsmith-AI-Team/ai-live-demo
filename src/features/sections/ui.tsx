"use client";

/* 各节共用的小部件：节标题（builder2 b2head，builder6 去掉了眉标）、节内页签、状态胶囊、商品图、开关 */
import type { ReactNode } from "react";
import { Icon } from "../../components/icon";
import { PROD_BG, type Product } from "../../lib/model";

export function Head({ title, desc, children }: { title: ReactNode; desc?: ReactNode; children?: ReactNode }) {
  return (
    <div className="h4">
      <div><h1>{title}</h1><p>{desc}</p></div>
      <div className="row">{children}</div>
    </div>
  );
}

export function Tabs4({ tabs, on, onPick }: { tabs: Array<[string, ReactNode, ReactNode?]>; on: string; onPick: (k: string) => void }) {
  return (
    <div className="tabs4">
      {tabs.map(([k, n, m]) => (
        <button key={k} className={k === on ? "on" : ""} onClick={() => onPick(k)}>{n}{m !== undefined && m !== "" ? <i>{m}</i> : null}</button>
      ))}
    </div>
  );
}

export const Chip = ({ k = "", children }: { k?: string; children: ReactNode }) => <span className={`pchip ${k}`}>{children}</span>;

/** 原型 core pIco：有图用图，没图用商品图标 */
export const PIco = ({ p }: { p: Product | undefined }) => (p && p.img ? <img className="pimg" src={p.img} alt="" /> : <Icon n={p?.icon || "box"} />);
/** 原型 core prodImg */
export function PImg({ p, cls = "prod-img" }: { p: Product | undefined; cls?: string }) {
  if (!p) return null;
  return <span className={`${cls} ${p.img ? "ph" : ""}`} style={{ background: PROD_BG[p.theme] || "rgb(240 240 237)" }}><PIco p={p} /></span>;
}
/** 原型 builder2 b2thumb */
export const Thumb = ({ p }: { p: Product | undefined }) => <span className={`pthumb ${p && p.img ? "ph" : ""}`}><PIco p={p} /></span>;

export function Sw({ on, onClick, label, disabled }: { on: boolean; onClick: () => void; label?: string; disabled?: boolean }) {
  return <button className="switch" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} onClick={onClick} />;
}

/** 弹层右上角关闭 */
export const CloseX = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button className="btn sm icon ghost" onClick={onClick} aria-label={label}><Icon n="close" /></button>
);
