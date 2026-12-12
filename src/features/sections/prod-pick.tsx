"use client";

/* 本场商品选择：一场可能挂很多商品，不再平铺成标签——按钮里只显示已选摘要，点开是可搜索的列表。
   multi = 多选（适用商品，不选表示全部商品）；否则单选（弹出购物袋，可选「不弹出」） */
import { useState } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { prodOf } from "../../lib/model";
import { closeMenu, openMenu } from "../../lib/overlay";
import { repaint } from "../../lib/store";
import { PImg } from "./ui";

type P = { ids: string[]; value: string[]; multi?: boolean; empty: string; onChange: (v: string[]) => void };

function Panel({ ids, value, multi, empty, onChange }: P) {
  const { t } = useTx();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>(value);
  const k = q.trim().toLowerCase();
  const list = ids.filter((id) => { const p = prodOf(id); return !k || !!p && (p.name.toLowerCase().includes(k) || (p.sku || "").toLowerCase().includes(k)); });
  const set = (v: string[]) => { setSel(v); onChange(v); repaint(); };
  const pick = (id: string) => {
    if (!multi) { set(id ? [id] : []); closeMenu(true); return; }
    set(!id ? [] : sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  };
  const mark = (on: boolean) => multi ? <span className={`s5-cb ${on ? "on" : ""}`}><Icon n="check" /></span> : <span className="pp-ck">{on ? <Icon n="check" /> : null}</span>;
  return (
    <div className="pp" onClick={(e) => e.stopPropagation()}>
      <div className="search pp-s"><Icon n="search" /><input className="input" autoFocus placeholder={t("scripts.pk.searchSku")} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="pp-l">
        {!k ? <button type="button" className={`pp-r all ${sel.length ? "" : "on"}`} onClick={() => pick("")}>{mark(!sel.length)}<span className="grow"><b>{empty}</b></span></button> : null}
        {list.map((id) => { const p = prodOf(id), on = sel.includes(id); return (
          <button type="button" key={id} className={`pp-r ${on ? "on" : ""}`} onClick={() => pick(id)}>{mark(on)}<PImg p={p} cls="pp-i" />
            <span className="grow" data-no-i18n="1"><b>{p?.name}</b><i className="num">{p?.sku}</i></span></button>
        ); })}
        {!list.length ? <p className="pp-e small muted">{t("scripts.pp.none")}</p> : null}
      </div>
      {multi ? <div className="pp-f"><span className="small muted">{sel.length ? t("scripts.pp.nSel", { n: sel.length }) : empty}</span>{sel.length ? <button type="button" className="btn xs ghost" onClick={() => pick("")}>{t("labels.clear")}</button> : null}</div> : null}
    </div>
  );
}

export function ProdPick(p: P) {
  const { t } = useTx();
  const v = p.value.filter((id) => p.ids.includes(id));
  const first = v.length ? prodOf(v[0]!) : undefined;
  return (
    <button type="button" className="select csel pp-t" aria-haspopup="listbox"
      onClick={(e) => openMenu(e.currentTarget, [], { start: true, cls: "pp-menu", body: () => <Panel {...p} value={v} /> })}>
      <span className="csel-v pp-v">
        {first ? <><PImg p={first} cls="pp-i sm" /><span className="pp-n" data-no-i18n="1">{first.name}</span>{v.length > 1 ? <em className="pp-more num">{t("scripts.pp.more", { n: v.length - 1 })}</em> : null}</> : p.empty}
      </span>
      <Icon n="chevd" cls="csel-c" />
    </button>
  );
}
