"use client";

import { Icon } from "../../components/icon";
import { PROD_BG, type Product } from "../../lib/model";

/** 商品图（原型 core.js prodImg） */
export function ProdImg({ p, cls = "prod-img" }: { p: Product; cls?: string }) {
  return (
    <span className={`${cls} ${p.img ? "ph" : ""}`} style={{ background: PROD_BG[p.theme] || "rgb(240 240 237)" }}>
      {p.img ? <img className="pimg" src={p.img} alt="" /> : <Icon n={p.icon} />}
    </span>
  );
}

/** 1.0 页面里被整体复查去掉的说明句：原型留一个空的 i.v15x，CSS 把整段藏掉 */
export const Removed = () => <i className="v15x" />;
