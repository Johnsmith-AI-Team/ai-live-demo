"use client";

/* 选品弹窗里「自己建」的两种方式：
   快速创建 = 一行一个，只有名称也行；手动创建 = 一件一次填全（图、名称、商品 ID、价格、规格、商品知识）。
   写的先都放在 PN 里，右侧「已选」跟着变；点「添加」才建到商品库，取消弹窗什么都不留。
   规则按直播创建文档：手动创建要名称和商品 ID，快速创建先只填名称、开播前补齐。库存不再显示，这里也不填 */
import { useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import type { Product } from "../../lib/model";
import { redrawOverlay, toast } from "../../lib/overlay";
import { typeOut } from "../library/kb-ui";
import { newLocal, reduceM, removedProds, st } from "./core";

export type NewProd = { name: string; sku: string; price: string; variant: string; points: string; img: string; noId?: boolean; ai?: string };
const blank = (): NewProd => ({ name: "", sku: "", price: "", variant: "", points: "", img: "" });
/** text：快速创建那一栏的原文；f：手动表单正在填的；made：「再建一个」之前填好的 */
export const PN = { text: "", f: blank(), made: [] as NewProd[], need: "" as "" | "name" | "sku", busy: false };
export const resetNew = () => { Object.assign(PN, { text: "", f: blank(), made: [], need: "", busy: false }); };

/* ---------- 快速创建：一行一个 ---------- */
/** 价格要用逗号、制表符或货币符号隔开才认，「iPhone 15」「Mug 350」末尾的数字还是名称 */
const LINE = /^(.+?)\s*(?:[,，\t|]\s*(?:[A-Z]{0,3}[$¥￥€£]|RM|USD|SGD)?|\s(?:[A-Z]{0,3}[$¥￥€£]|RM|USD|SGD))\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)$/;
type Line = { at: number; name: string; price: string };
export function quickLines(text: string): Line[] {
  const seen = new Set<string>(), out: Line[] = [];
  text.split("\n").forEach((raw, at) => {
    const s = raw.trim(), x = s.match(LINE), name = (x ? x[1]! : s).replace(/[,，\s]+$/, "");
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    out.push({ at, name, price: x ? x[2]!.replace(/,/g, "") : "" });
  });
  return out;
}
const dropLine = (at: number) => { PN.text = PN.text.split("\n").filter((_, i) => i !== at).join("\n"); };
export const myOwn = () => ((st().myProds || []) as Product[]).filter((p) => !removedProds().includes(p.id));
/** 名称一样、价格不冲突的本地商品直接用，商品库里不会越建越多 */
const sameOwn = (l: Line) => myOwn().find((p) => p.name.toLowerCase() === l.name.toLowerCase() && (!l.price || Number(l.price) === p.price));

/* ---------- 右侧「已选」里还没建的 ---------- */
const dirty = (f: NewProd) => !!(f.name.trim() || f.sku.trim() || f.price || f.variant.trim() || f.points.trim() || f.img);
const missOf = (f: NewProd): "" | "name" | "sku" => (!f.name.trim() ? "name" : !f.sku.trim() && !f.noId ? "sku" : "");
/** 把一件放回手动表单接着填；表单里正填着的先收进「填好的」 */
function load(f: NewProd) {
  PN.made = PN.made.filter((x) => x !== f);
  if (PN.f !== f && dirty(PN.f)) PN.made.push(PN.f);
  PN.f = f;
}
export type Pend = { k: string; src: "quick" | "manual"; name: string; price: number; img: string; edit: () => void; rm: () => void };
/** skip：这场里已经有的，不再算一遍 */
export function pending(skip: string[]): Pend[] {
  const man = (f: NewProd, k: string, rm: () => void): Pend => ({ k, src: f.noId && !f.sku.trim() ? "quick" : "manual", name: f.name.trim(), price: Number(f.price) || 0, img: f.img, edit: () => { load(f); PN.need = ""; }, rm });
  return [
    ...quickLines(PN.text).filter((l) => { const p = sameOwn(l); return !p || !skip.includes(p.id); }).map((l, i): Pend => ({
      k: "q" + i, src: "quick", name: l.name, price: Number(l.price) || 0, img: sameOwn(l)?.img || "",
      // 快速创建来的，补资料时商品 ID 也不强制
      edit: () => { dropLine(l.at); load({ ...blank(), name: l.name, price: l.price, noId: true }); PN.need = ""; }, rm: () => dropLine(l.at),
    })),
    ...PN.made.map((f, i) => man(f, "m" + i, () => { PN.made = PN.made.filter((x) => x !== f); })),
    ...(dirty(PN.f) ? [man(PN.f, "mf", () => { PN.f = blank(); PN.need = ""; })] : []),
  ];
}
/** 缺名称或商品 ID 的那件放回表单、光标落在缺的那一格；都齐了返回 true */
export function checkNew(): boolean {
  const bad = [...PN.made, ...(dirty(PN.f) ? [PN.f] : [])].find(missOf);
  if (!bad) return true;
  load(bad); PN.need = missOf(bad) as "name" | "sku";
  return false;
}
/** 真正建到商品库，返回商品 id */
export function commitNew(): string[] {
  const ids = quickLines(PN.text).map((l) => (sameOwn(l) || newLocal({ name: l.name, price: Number(l.price) || 0, local: "quick" })).id);
  [...PN.made, ...(dirty(PN.f) ? [PN.f] : [])].forEach((f) => ids.push(newLocal({
    name: f.name.trim(), sku: f.sku.trim(), price: Number(f.price) || 0, variant: f.variant.trim(), points: f.points.trim(), img: f.img, local: f.sku.trim() ? "manual" : "quick",
  }).id));
  resetNew();
  return ids;
}
const focusOn = (k: string) => setTimeout(() => {
  const n = document.querySelector<HTMLInputElement>(`[data-s5f="${k}"]`); if (!n) return;
  n.focus(); n.classList.add("s5-shake"); setTimeout(() => n.classList.remove("s5-shake"), 400);
}, 40);
export const focusNeed = () => { if (PN.need) focusOn(PN.need); };

/* ================= 快速创建 ================= */
export function QuickPane({ children }: { children?: React.ReactNode }) {
  const { t } = useTx();
  return (
    <div className="s5-qk">
      <textarea className="input s5-qk-t" data-no-i18n="1" data-s5f="qn" aria-label={t("scripts.pk.src_quick")} spellCheck={false} autoFocus placeholder={t("scripts.pk.qPh")} value={PN.text} onChange={(e) => { PN.text = e.target.value; redrawOverlay(); }} />
      <p className="small muted s5-qk-h">{t("scripts.pk.qHint")}</p>
      {children}
    </div>
  );
}

/* ================= 手动创建 ================= */
/** 缩到 480 以内再存，原图太大放不进本地数据 */
function shrink(f: File, done: (src: string) => void) {
  const u = URL.createObjectURL(f), im = new Image();
  im.onload = () => {
    const k = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement("canvas"), x = c.getContext("2d")!;
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    x.fillStyle = "rgb(255 255 255)"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u); done(c.toDataURL("image/jpeg", 0.84));
  };
  im.onerror = () => { URL.revokeObjectURL(u); toast(m("scripts.pk.imgBad")); };
  im.src = u;
}
function ImgPick() {
  const { t } = useTx();
  const inp = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const f = PN.f;
  const take = (x?: File | null) => { if (x) shrink(x, (src) => { f.img = src; redrawOverlay(); }); };
  return (
    <div className={`s5-im ${f.img ? "has" : ""} ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
      <button type="button" className="s5-im-b" onClick={() => inp.current?.click()}>
        {f.img ? <><img key={f.img.length} src={f.img} alt="" /><span className="s5-im-c">{t("scripts.pk.imgChange")}</span></> : <><Icon n="image" /><b>{t("scripts.pk.imgAdd")}</b></>}
      </button>
      {f.img ? <button type="button" className="s5-im-x" aria-label={t("scripts.remove")} onClick={() => { f.img = ""; redrawOverlay(); }}><Icon n="close" /></button> : null}
      <input ref={inp} type="file" accept="image/*" hidden data-s5f="img" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
/** AI 帮写：只用商家填了的名称和规格，不替商家编材质、参数 */
function aiKnow() {
  const f = PN.f;
  if (!f.name.trim()) { PN.need = "name"; redrawOverlay(); focusNeed(); return; }
  const v = f.variant.trim();
  const txt = `Made for everyday use.${v ? ` Comes in ${v}.` : ""} Simple to use, easy to look after, and a nice one to gift.`;
  // 商家自己写的留着，AI 写的接在后面；再点一次只换掉上次 AI 写的那段
  const own = (f.ai ? f.points.replace(f.ai, "") : f.points).trim(), head = own ? own + "\n" : "";
  PN.busy = true; f.points = head; redrawOverlay();
  const end = () => { f.ai = txt; f.points = head + txt; PN.busy = false; redrawOverlay(); };
  if (reduceM()) end(); else setTimeout(() => typeOut(txt, (s) => { f.points = head + s; redrawOverlay(); }, end), 320);
}
export function ManualPane() {
  const { t } = useTx();
  const f = PN.f;
  const put = (k: "name" | "sku" | "price" | "variant" | "points", v: string) => { f[k] = v; if (PN.need === k && v.trim()) PN.need = ""; redrawOverlay(); };
  const fld = (k: "name" | "sku" | "price" | "variant", l: string, ph = "", must = false) => (
    <div className={`field ${k === "price" ? "kn-cur" : ""} ${PN.need === k ? "need" : ""}`}><label>{t("scripts.pk." + l)}{must ? <em className="s5-must" aria-hidden="true">*</em> : null}</label>
      <input className={`input ${k === "price" || k === "sku" ? "num" : ""}`} data-s5f={k} data-no-i18n="1" aria-required={must} aria-invalid={PN.need === k} inputMode={k === "price" ? "decimal" : undefined} placeholder={ph} value={f[k]} onChange={(e) => put(k, k === "price" ? e.target.value.replace(/[^\d.]/g, "") : e.target.value)} />
    </div>
  );
  const again = () => {
    const miss = missOf(f);
    if (miss) { PN.need = miss; redrawOverlay(); focusNeed(); return; }
    PN.made.push(f); PN.f = blank(); PN.need = ""; redrawOverlay(); setTimeout(() => document.querySelector<HTMLInputElement>('[data-s5f="name"]')?.focus(), 40);
  };
  return (
    <div className="s5-mn">
      <div className="s5-mn-t">
        <ImgPick />
        <div className="s5-mn-g">
          {fld("name", "fName", "", true)}
          <div>
            {fld("sku", "fId", t("scripts.pk.fIdPh"), !f.noId)}
            {PN.need === "sku" ? <p className="s5-idn"><span>{t("scripts.pk.idNeed")}</span><button type="button" className="link small" onClick={() => { f.noId = true; PN.need = ""; redrawOverlay(); }}>{t("scripts.pk.idSkip")}</button></p> : null}
          </div>
          <div className="s5-mn-2">{fld("price", "fPrice", "0.00")}{fld("variant", "fVariant", "350 ml · Oat")}</div>
        </div>
      </div>
      <div className="field s5-mn-k">
        <label>{t("scripts.pk.fKnow")}<button type="button" className="kn-ai" disabled={PN.busy} onClick={aiKnow}><Icon n="sparkle" />{t("scripts.writeAi")}</button></label>
        <textarea className="input" data-s5f="points" data-no-i18n="1" readOnly={PN.busy} placeholder={t("scripts.pk.fKnowPh")} value={f.points} onChange={(e) => put("points", e.target.value)} />
      </div>
      <div className="s5-mfa"><button className="btn" disabled={!dirty(f) || PN.busy} onClick={again}><Icon n="plus" />{t("scripts.pk.again")}</button></div>
    </div>
  );
}
