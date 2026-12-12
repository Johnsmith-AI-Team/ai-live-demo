"use client";

import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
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

/** 上传拖放区：原型里点一下就当选好了一个示例文件；选好后显示文件名和大小，可以移除 */
export function DropPick({ file, meta, icon, drop, fmt, onPick, onClear }: { file: string | null; meta: string; icon: string; drop: string; fmt: string; onPick: () => void; onClear: () => void }) {
  const { t } = useTx();
  if (file) return (
    <div className="up-file">
      <span className="up-ic"><Icon n={icon} /></span>
      <span className="grow"><b className="ellipsis">{file}</b><i>{meta}</i></span>
      <span className="up-ok"><Icon n="check" /></span>
      <button className="btn xs icon ghost" aria-label={t("library.up.remove")} onClick={onClear}><Icon n="close" /></button>
    </div>
  );
  return (
    <button type="button" className="stub up-drop" onClick={onPick}>
      <Icon n="upload" />
      <p style={{ marginTop: 8, color: "var(--fg)" }}><b>{drop}</b>{` ${t("library.train.browse")}`}</p>
      <p className="small">{fmt}</p>
    </button>
  );
}
