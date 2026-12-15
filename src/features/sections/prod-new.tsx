"use client";

/* 选品弹窗里「自己建」的两种方式：
   快速创建 = 一张清单，一行一个，只有名称也行；手动创建 = 一张商品卡，一件一次填全（图、名称、商品 ID、价格、规格、商品知识）。
   写的先都放在 PN 里，右侧「已选」跟着变；点「添加」才建到商品库，取消弹窗什么都不留。
   规则按直播创建文档：手动创建要名称和商品 ID，快速创建先只填名称、开播前补齐。库存不再显示，这里也不填 */
import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import type { Product } from "../../lib/model";
import { toast } from "../../lib/overlay";
import { repaint } from "../../lib/store";
import { typeOut } from "../library/kb-ui";
import { newLocal, reduceM, removedProds, st } from "./core";

export type NewProd = { name: string; sku: string; price: string; variant: string; points: string; img: string; noId?: boolean; ai?: string };
type Row = { id: number; name: string; price: string; img: string; out?: boolean };
const blank = (): NewProd => ({ name: "", sku: "", price: "", variant: "", points: "", img: "" });
let seq = 0;
const row = (o: Partial<Row> = {}): Row => ({ id: ++seq, name: "", price: "", img: "", ...o });
/** rows：快速创建的清单；f：手动创建正在填的；made：「再建一个」之前填好的；need：还缺的那一格 */
export const PN = { rows: [] as Row[], f: blank(), made: [] as NewProd[], need: "", busy: false };
/** 清单至少露出 5 行，最后一行总是空的，随时能接着写 */
const MIN = 5;
const empty = (r: Row) => !r.name.trim() && !r.price && !r.img;
function pad() { while (PN.rows.length < MIN || !empty(PN.rows[PN.rows.length - 1]!)) PN.rows.push(row()); }
pad();
export const resetNew = () => { Object.assign(PN, { rows: [], f: blank(), made: [], need: "", busy: false }); pad(); };

/* ---------- 粘贴一整段、或者把价格跟在名称后面 ---------- */
/** 价格要用逗号或货币符号隔开才认，「iPhone 15」「Mug 350」末尾的数字还是名称 */
const LINE = /^(.+?)\s*(?:[,，|]\s*(?:[A-Z]{0,3}[$¥￥€£]|RM|USD|SGD)?|\s(?:[A-Z]{0,3}[$¥￥€£]|RM|USD|SGD))\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)$/;
const CELL = /^(?:[A-Z]{0,3}[$¥￥€£]|RM|USD|SGD)?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)$/;
export function parseLine(raw: string): { name: string; price: string } {
  // 从表格粘来的：第一格是名称，最后一个像价格的格是价格
  const cells = raw.split("\t").map((x) => x.trim()).filter(Boolean);
  if (cells.length > 1) return { name: cells[0]!, price: (cells.slice(1).reverse().map((c) => c.match(CELL)).find(Boolean)?.[1] || "").replace(/,/g, "") };
  const s = raw.trim(), x = s.match(LINE);
  return { name: (x ? x[1]! : s).replace(/[,，\s]+$/, ""), price: x ? x[2]!.replace(/,/g, "") : "" };
}
export const myOwn = () => ((st().myProds || []) as Product[]).filter((p) => !removedProds().includes(p.id));
/** 名称一样、价格不冲突的本地商品直接用，商品库里不会越建越多；这次另外传了图的算新的 */
const sameOwn = (r: Row) => (r.img ? undefined : myOwn().find((p) => p.name.toLowerCase() === r.name.trim().toLowerCase() && (!r.price || Number(r.price) === p.price)));
/** 写了东西的行；名称和价格都一样的只算一件 */
const filled = () => {
  const seen = new Set<string>();
  return PN.rows.filter((r) => { if (r.out || empty(r)) return false; const k = `${r.name.trim().toLowerCase()}|${r.price}`; if (r.name.trim() && seen.has(k)) return false; seen.add(k); return true; });
};
const rmRow = (r: Row) => { PN.rows = PN.rows.filter((x) => x !== r); pad(); };
/** 先收起来再拿掉 */
function dropRow(r: Row) { if (reduceM()) { rmRow(r); return; } r.out = true; setTimeout(() => { rmRow(r); repaint(); }, 220); }

/* ---------- 右侧「已选」里还没建的 ---------- */
const dirty = (f: NewProd) => !!(f.name.trim() || f.sku.trim() || f.price || f.variant.trim() || f.points.trim() || f.img);
const missOf = (f: NewProd): "" | "name" | "sku" => (!f.name.trim() ? "name" : !f.sku.trim() && !f.noId ? "sku" : "");
/** 把一件放回手动表单接着填；表单里正填着的先收进「填好的」 */
function load(f: NewProd) {
  PN.made = PN.made.filter((x) => x !== f);
  if (PN.f !== f && dirty(PN.f)) PN.made.push(PN.f);
  PN.f = f; PN.need = "";
}
/** 快速创建的一行转到手动表单补资料：商品 ID 也不强制 */
const rowToForm = (r: Row) => { rmRow(r); load({ ...blank(), name: r.name.trim(), price: r.price, img: r.img, noId: true }); };
export type Pend = { k: string; src: "quick" | "manual"; name: string; price: number; img: string; cur?: boolean; edit: () => void; rm: () => void };
/** skip：这场里已经有的，不再算一遍 */
export function pending(skip: string[]): Pend[] {
  const man = (f: NewProd, k: string, rm: () => void): Pend => ({ k, src: f.noId && !f.sku.trim() ? "quick" : "manual", name: f.name.trim(), price: Number(f.price) || 0, img: f.img, cur: f === PN.f, edit: () => load(f), rm });
  return [
    ...filled().filter((r) => { const p = sameOwn(r); return !p || !skip.includes(p.id); }).map((r): Pend => ({
      k: "q" + r.id, src: "quick", name: r.name.trim(), price: Number(r.price) || 0, img: r.img || sameOwn(r)?.img || "", edit: () => rowToForm(r), rm: () => dropRow(r),
    })),
    ...PN.made.map((f, i) => man(f, "m" + i, () => { PN.made = PN.made.filter((x) => x !== f); })),
    ...(dirty(PN.f) ? [man(PN.f, "mf", () => { PN.f = blank(); PN.need = ""; })] : []),
  ];
}
/** 还缺名称或商品 ID 的：返回该去哪个页签补，光标会落在缺的那一格；都齐了返回空 */
export function checkNew(): "" | "quick" | "manual" {
  const r = filled().find((x) => !x.name.trim());
  if (r) { PN.need = "r" + r.id; return "quick"; }
  const bad = [...PN.made, ...(dirty(PN.f) ? [PN.f] : [])].find(missOf);
  if (!bad) return "";
  load(bad); PN.need = missOf(bad);
  return "manual";
}
/** 真正建到商品库，返回商品 id */
export function commitNew(): string[] {
  const ids = filled().map((r) => (sameOwn(r) || newLocal({ name: r.name.trim(), price: Number(r.price) || 0, img: r.img, local: "quick" })).id);
  [...PN.made, ...(dirty(PN.f) ? [PN.f] : [])].forEach((f) => ids.push(newLocal({
    name: f.name.trim(), sku: f.sku.trim(), price: Number(f.price) || 0, variant: f.variant.trim(), points: f.points.trim(), img: f.img, local: f.sku.trim() ? "manual" : "quick",
  }).id));
  resetNew();
  return ids;
}
const inputOf = (k: string) => document.querySelector<HTMLInputElement>(`[data-s5f="${k}"]`);
const focusTo = (k: string) => setTimeout(() => inputOf(k)?.focus(), 30);
export const focusNeed = () => { if (PN.need) setTimeout(() => {
  const n = inputOf(PN.need); if (!n) return;
  n.focus(); n.classList.add("s5-shake"); setTimeout(() => n.classList.remove("s5-shake"), 400);
}, 40); };
const priceOnly = (v: string) => v.replace(/[^\d.]/g, "");

/* ---------- 商品图 ---------- */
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
/** big：手动创建的大图；不带就是清单里每行的小图。点选或拖进来都行 */
function ImgPick({ img, set, big = false }: { img: string; set: (src: string) => void; big?: boolean }) {
  const { t } = useTx();
  const inp = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (x?: File | null) => { if (x) shrink(x, (src) => { set(src); repaint(); }); };
  const lab = t(img ? "scripts.pk.imgChange" : "scripts.pk.imgAdd");
  return (
    <div className={`pn-im ${big ? "big" : ""} ${img ? "has" : ""} ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
      <button type="button" className="pn-im-b" aria-label={lab} title={big ? undefined : lab} tabIndex={big ? undefined : -1} onClick={() => inp.current?.click()}>
        {img ? <img key={img.length} src={img} alt="" /> : <span className="pn-im-i"><Icon n="image" /></span>}
        {big ? <span className="pn-im-t">{lab}</span> : null}
      </button>
      {big && img ? <button type="button" className="pn-im-x" aria-label={t("scripts.remove")} onClick={() => { set(""); repaint(); }}><Icon n="close" /></button> : null}
      <input ref={inp} type="file" accept="image/*" hidden data-s5f={big ? "img" : undefined} onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

/* ================= 快速创建 ================= */
/** toForm：这一行转到手动创建接着补 */
export function QuickPane({ toForm, children }: { toForm: () => void; children?: React.ReactNode }) {
  const { t } = useTx();
  const rows = PN.rows, first = rows.findIndex((r) => !r.out && empty(r));
  // 只在打开这个页签时把光标放到第一行空的；不能用 autoFocus，写满后新补的空行会把光标抢走
  useEffect(() => { const r = PN.rows.find(empty); if (r && !PN.need) inputOf("r" + r.id)?.focus(); }, []);
  const put = (r: Row, o: Partial<Row>) => { Object.assign(r, o); if (PN.need === "r" + r.id && r.name.trim()) PN.need = ""; pad(); repaint(); };
  // 习惯把价格跟在名称后面写的，离开这一格时拆开
  const split = (r: Row) => { if (r.price) return; const x = parseLine(r.name); if (x.price) put(r, x); };
  const step = (r: Row, d: number) => { const l = PN.rows.filter((x) => !x.out), to = l[l.indexOf(r) + d]; if (to) inputOf("r" + to.id)?.focus(); };
  const key = (r: Row) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); step(r, 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(r, -1); }
    else if (e.key === "Backspace" && empty(r) && PN.rows.indexOf(r) > 0) { e.preventDefault(); step(r, -1); if (r !== PN.rows[PN.rows.length - 1]) { dropRow(r); repaint(); } }
  };
  const paste = (r: Row) => (e: React.ClipboardEvent<HTMLInputElement>) => {
    const l = e.clipboardData.getData("text").split(/\r?\n/).filter((x) => x.trim());
    if (l.length < 2 && !l[0]?.includes("\t")) return;
    e.preventDefault();
    const add = l.map(parseLine).filter((x) => x.name), i = PN.rows.indexOf(r);
    if (empty(r) && add.length) Object.assign(r, add.shift());
    PN.rows = [...PN.rows.slice(0, i + 1), ...add.map((x) => row(x)), ...PN.rows.slice(i + 1).filter((x) => !empty(x))];
    pad(); repaint(); focusTo("r" + PN.rows.find(empty)!.id);
  };
  return (
    <div className="pn-qk">
      <div className="pn-card">
        {rows.map((r, i) => (
          <div key={r.id} className={`pn-q ${empty(r) ? "blank" : ""} ${r.out ? "out" : ""} ${PN.need === "r" + r.id ? "need" : ""}`} style={{ ["--f" as string]: empty(r) ? Math.max(0, i - first) : 0 }}>
            <div className="pn-q-c">
              <span className="pn-q-n num">{i + 1}</span>
              <ImgPick img={r.img} set={(src) => put(r, { img: src })} />
              <input className="pn-q-t" data-s5f={"r" + r.id} data-no-i18n="1" spellCheck={false} aria-label={t("scripts.pk.fName")} placeholder={t("scripts.pk.fName")} value={r.name} onChange={(e) => put(r, { name: e.target.value })} onBlur={() => split(r)} onKeyDown={key(r)} onPaste={paste(r)} />
              <span className="pn-q-a">{empty(r) ? null : <>
                <button type="button" aria-label={t("scripts.pk.more")} title={t("scripts.pk.more")} onClick={() => { rowToForm(r); toForm(); }}><Icon n="edit" /></button>
                <button type="button" aria-label={t("scripts.remove")} title={t("scripts.remove")} onClick={() => { dropRow(r); repaint(); }}><Icon n="close" /></button>
              </>}</span>
              <label className="pn-q-p num"><span>$</span><input data-no-i18n="1" inputMode="decimal" aria-label={t("scripts.pk.fPrice")} placeholder="0.00" value={r.price} onChange={(e) => put(r, { price: priceOnly(e.target.value) })} onKeyDown={key(r)} /></label>
            </div>
          </div>
        ))}
        <div className="pn-tip"><Icon n="copy" />{t("scripts.pk.qTip")}</div>
      </div>
      {children}
    </div>
  );
}

/* ================= 手动创建 ================= */
/** AI 帮写：只用商家填了的名称和规格，不替商家编材质、参数 */
function aiKnow() {
  const f = PN.f;
  if (!f.name.trim()) { PN.need = "name"; repaint(); focusNeed(); return; }
  const v = f.variant.trim();
  const txt = `Made for everyday use.${v ? ` Comes in ${v}.` : ""} Simple to use, easy to look after, and a nice one to gift.`;
  // 商家自己写的留着，AI 写的接在后面；再点一次只换掉上次 AI 写的那段
  const own = (f.ai ? f.points.replace(f.ai, "") : f.points).trim(), head = own ? own + "\n" : "";
  PN.busy = true; f.points = head; repaint();
  const end = () => { f.ai = txt; f.points = head + txt; PN.busy = false; repaint(); };
  if (reduceM()) end(); else setTimeout(() => typeOut(txt, (s) => { f.points = head + s; repaint(); }, end), 320);
}
/** 「再建一个」：跟在右侧「已选」里正在填的那件后面 */
export const canAgain = () => dirty(PN.f) && !PN.busy;
export function again() {
  const miss = missOf(PN.f);
  if (miss) { PN.need = miss; repaint(); focusNeed(); return; }
  PN.made.push(PN.f); PN.f = blank(); PN.need = ""; repaint(); focusTo("name");
}
export function ManualPane() {
  const { t } = useTx();
  const f = PN.f, idNeed = PN.need === "sku";
  const put = (k: "name" | "sku" | "price" | "variant" | "points", v: string) => { f[k] = v; if (PN.need === k && v.trim()) PN.need = ""; repaint(); };
  const inp = (k: "sku" | "price" | "variant", ph: string) => (
    <input className={k === "variant" ? "" : "num"} data-s5f={k} data-no-i18n="1" aria-required={k === "sku" && !f.noId} aria-invalid={PN.need === k} inputMode={k === "price" ? "decimal" : undefined} placeholder={ph} value={f[k]} onChange={(e) => put(k, k === "price" ? priceOnly(e.target.value) : e.target.value)} />
  );
  const star = <em className="pn-star" aria-hidden="true">*</em>;
  return (
    <div className="pn-card pn-m">
      <div className="pn-top">
        <ImgPick big img={f.img} set={(src) => { f.img = src; }} />
        <div className="pn-fs">
          <label className={`pn-name ${PN.need === "name" ? "need" : ""}`}>
            <input data-s5f="name" data-no-i18n="1" autoFocus spellCheck={false} aria-label={t("scripts.pk.fName")} aria-required aria-invalid={PN.need === "name"} value={f.name} onChange={(e) => put("name", e.target.value)} />
            {f.name ? null : <span className="pn-ph">{t("scripts.pk.fName")}{star}</span>}
          </label>
          <label className={`pn-r ${idNeed ? "need" : ""}`}><span>{t("scripts.pk.fId")}{f.noId ? null : star}</span>{inp("sku", t(idNeed ? "scripts.pk.idNeed" : f.noId ? "scripts.pk.idLater" : "scripts.pk.fIdPh"))}
            {idNeed ? <button type="button" className="pn-skip" onClick={(e) => { e.preventDefault(); f.noId = true; PN.need = ""; repaint(); }}>{t("scripts.pk.idSkip")}</button> : null}</label>
          <label className="pn-r"><span>{t("scripts.pk.fPrice")}</span><i className={`pn-cur num ${f.price ? "on" : ""}`}>$</i>{inp("price", "0.00")}</label>
          <label className="pn-r"><span>{t("scripts.pk.fVariant")}</span>{inp("variant", "350 ml · Oat")}</label>
        </div>
      </div>
      <div className={`pn-k ${PN.busy ? "busy" : ""}`}>
        <div className="pn-k-h"><label htmlFor="pn-points">{t("scripts.pk.fKnow")}</label><button type="button" className="kn-ai" disabled={PN.busy} onClick={aiKnow}><Icon n="sparkle" />{t("scripts.writeAi")}</button></div>
        <textarea id="pn-points" data-s5f="points" data-no-i18n="1" readOnly={PN.busy} placeholder={t("scripts.pk.fKnowPh")} value={f.points} onChange={(e) => put("points", e.target.value)} />
      </div>
    </div>
  );
}
