"use client";

/* 素材库弹窗（原型 v15-s4 第 6 部分）：分组增删改、多选移动删除、上传格式校验、同名覆盖 / 保留、选中后插入画布或替换 */
import { type CSSProperties, useEffect, useRef } from "react";
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { closeOverlay, currentOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { route } from "../../lib/router";
import { render, save, useVersion } from "../../lib/store";
import { ART, type Asset, assetOf, assets, clone, reduce, sticker, syncGeneral, Thumb, uid, vis } from "./art";
import { cur, type Layer } from "./data";
import { undoToast } from "../library/kb-ui";
import { ctx, mut, S4, selLayer } from "./visuals";
import { tlPlace } from "../sections/timeline";
import { Select } from "../../components/select";

type Mode = "add" | "replace" | "frame" | "bg" | "close" | "trans" | "browse";
const LIB = { g: "all", sel: [] as string[], mode: "browse" as Mode, q: "", edit: null as string | null, conflict: null as string | null, errs: [] as { name: string; why: string }[], up: [] as { name: string }[], stagN: 0 };
const MODES: Record<Mode, Asset["kind"][] | null> = { add: ["sticker", "video"], replace: null, frame: ["sticker"], bg: ["bg"], close: ["video"], trans: ["trans"], browse: null };
const WHY: Record<string, string> = { "MOV isn’t supported. Use MP4.": "studio.lib.whyMov", "Over 10 MB. Compress it and try again.": "studio.lib.whyBig" };
const isLib = () => (currentOverlay() as { cls?: string } | null)?.cls === "s4-libm";

function libKinds(): Asset["kind"][] | null {
  if (LIB.mode === "replace") { const d = cur(); const L = d && selLayer(d); return L && L.kind === "video" ? ["video"] : ["sticker"]; }
  return MODES[LIB.mode];
}

/** r2：只在打开 / 切分组后的第一次绘制带 stag，之后重画不再错位淡入 */
let stagSeen = -1;
function Lib() {
  useVersion();
  useEffect(() => { stagSeen = LIB.stagN; });
  const { t, label } = useTx();
  const A = assets(), kinds = libKinds();
  const pool = A.items.filter((it) => !kinds || kinds.includes(it.kind));
  const items = pool.filter((it) => (LIB.g === "all" || it.g === LIB.g) && (!LIB.q || it.name.toLowerCase().includes(LIB.q.toLowerCase())));
  const cnt = (g: string) => pool.filter((it) => g === "all" || it.g === g).length;
  const groups = [{ id: "all", name: "All assets" }, ...A.groups, ...(A.items.some((it) => !it.g) ? [{ id: "", name: "Ungrouped" }] : [])];
  const editRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (LIB.edit && editRef.current && document.activeElement !== editRef.current) { editRef.current.focus(); editRef.current.select(); } });
  const n = LIB.sel.length;
  const use = ({ add: "addCanvas", frame: "addImage", close: "addCanvas", trans: "addVideo", bg: "useBg", replace: "use" } as Record<string, string>)[LIB.mode];
  const gRow = (g: { id: string; name: string }) => LIB.edit === g.id ? (
    <div key={g.id} className="s4-g on"><input ref={editRef} className="input" defaultValue={label(g.name)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} onBlur={(e) => { const x = assets().groups.find((y) => y.id === g.id); if (x && e.target.value.trim()) x.name = e.target.value.trim(); LIB.edit = null; save(); redrawOverlay(); }} /></div>
  ) : (
    <div key={g.id} className={`s4-g ${LIB.g === g.id ? "on" : ""}`} onClick={() => { LIB.g = g.id; LIB.stagN++; redrawOverlay(); }}>
      <span className="s4-gi"><Icon n="folder" /></span><span className="grow ellipsis">{label(g.name)}</span><i className="num">{cnt(g.id)}</i>
      {g.id && g.id !== "all" ? (
        <>
          <button className="s4-ib" onClick={(e) => { e.stopPropagation(); LIB.edit = g.id; redrawOverlay(); }} aria-label={t("studio.lib.rename")} title={t("studio.lib.rename")}><Icon n="edit" /></button>
          <button className="s4-ib" onClick={(e) => { e.stopPropagation(); gDel(g.id); }} aria-label={t("studio.delete")} title={t("studio.delete")}><Icon n="trash" /></button>
        </>
      ) : null}
    </div>
  );
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 19 }}>{t("studio.assets")}</h2><button className="btn sm icon ghost" onClick={libClose} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="s4-lib">
        <nav className="s4-gl">{groups.map(gRow)}<button className="s4-g add" onClick={gNew}><Icon n="plus" /><span>{t("studio.lib.newGroup")}</span></button></nav>
        <section className="s4-lm">
          <div className="s4-lt">
            {n && LIB.mode === "browse" ? (
              <>
                <span className="s4-selc">{t("studio.lib.nSel", { n })}</span>
                <Select className="sm s4-mv" value="" placeholder={t("studio.lib.moveTo")} onChange={(v) => moveTo(v)} options={A.groups.map((g) => ({ v: g.id, l: label(g.name) }))} />
                <button className="btn sm ghost danger" onClick={libDel}><Icon n="trash" />{t("studio.delete")}</button>
                <button className="btn sm ghost" onClick={() => { LIB.sel = []; redrawOverlay(); }}>{t("studio.lib.clear")}</button>
              </>
            ) : (
              <div className="search s4-ls"><Icon n="search" /><input className="input" placeholder={t("studio.lib.search")} value={LIB.q} onChange={(e) => { LIB.q = e.target.value; redrawOverlay(); }} /></div>
            )}
            <span className="grow" />
            <button className="btn sm" onClick={upload}><Icon n="upload" />{t("studio.lib.upload")}</button>
          </div>
          {LIB.conflict && <div className="s4-msg warn"><Icon n="alert" /><span className="grow">{t("studio.lib.exists", { name: LIB.conflict })}</span><button className="btn xs" onClick={() => conf("keep")}>{t("studio.lib.keepBoth")}</button><button className="btn xs primary" onClick={() => conf("replace")}>{t("studio.replace")}</button></div>}
          {LIB.errs.map((e, i) => <div key={i} className="s4-msg err"><Icon n="alert" /><span className="grow"><b>{e.name}</b>{` · ${WHY[e.why] ? t(WHY[e.why]!) : e.why}`}</span><button className="s4-ib" onClick={() => { LIB.errs.splice(i, 1); redrawOverlay(); }} aria-label={t("studio.lib.dismiss")}><Icon n="close" /></button></div>)}
          <div key={LIB.stagN} className={`s4-ag ${LIB.stagN !== stagSeen && !reduce() ? "stag" : ""}`}>
            {LIB.up.map((u) => <div key={u.name} className="s4-at up"><div className="s4-th st"><i className="s4-upb" /></div><b className="ellipsis">{u.name}</b><i>{t("studio.lib.uploading")}</i></div>)}
            {items.map((it, k) => (
              <button key={it.id} className={`s4-at ${LIB.sel.includes(it.id) ? "on" : ""}`} onClick={() => pickItem(it.id)} style={{ "--k": k } as CSSProperties}>
                <Thumb it={it} /><span className="s4-ck"><Icon n="check" /></span><b className="ellipsis">{it.name}</b><i>{`${it.fmt} · ${it.size}`}</i>
              </button>
            ))}
            {!items.length && !LIB.up.length && <p className="small muted s4-none">{t("studio.lib.none")}</p>}
          </div>
        </section>
      </div>
      <div className="modal-f">
        {use ? <><button className="btn" onClick={libClose}>{t("common.cancel")}</button><button className="btn primary" onClick={libUse} disabled={!n}>{`${t("studio.lib." + use)}${n > 1 ? ` · ${n}` : ""}`}</button></> : <button className="btn primary" onClick={libClose}>{t("studio.done")}</button>}
      </div>
    </>
  );
}

export function openLib(mode: Mode) {
  Object.assign(LIB, { mode, sel: [], q: "", errs: [], conflict: null, edit: null, g: ({ bg: "bg", close: "close", trans: "trans" } as Record<string, string>)[mode] || "all" });
  LIB.stagN++;
  openModal(() => <Lib />, "s4-libm");
}
// 弹窗里的操作在 r2 都是 libDraw()（只重画弹窗）；只有 libUse 关窗后整页重绘
function libClose() { LIB.up = []; closeOverlay(); }
function pickItem(id: string) {
  const single = LIB.mode === "bg" || LIB.mode === "replace";
  LIB.sel = LIB.sel.includes(id) ? LIB.sel.filter((x) => x !== id) : single ? [id] : [...LIB.sel, id]; redrawOverlay();
}
function libDel() {
  const A = assets(), n = LIB.sel.length, before = A.items.slice();
  A.items = A.items.filter((it) => !LIB.sel.includes(it.id)); LIB.sel = []; save(); redrawOverlay();
  undoToast(m("studio.lib.nDeleted", { n }), () => { assets().items = before; save(); redrawOverlay(); });
}
function moveTo(g: string) { if (!g) return; const A = assets(), n = LIB.sel.length; A.items.forEach((it) => { if (LIB.sel.includes(it.id)) it.g = g; }); LIB.sel = []; save(); redrawOverlay(); toast(m("studio.lib.nMoved", { n })); }
function gNew() { const A = assets(), g = { id: "g" + Date.now().toString(36), name: "New group" }; A.groups.push(g); LIB.edit = g.id; LIB.g = g.id; save(); redrawOverlay(); }
function gDel(g: string) {
  const A = assets(), groups = A.groups.slice(), inG = A.items.filter((it) => it.g === g).map((it) => it.id);
  A.groups = A.groups.filter((x) => x.id !== g); A.items.forEach((it) => { if (it.g === g) it.g = ""; }); if (LIB.g === g) LIB.g = "all"; save(); redrawOverlay();
  undoToast(m("studio.lib.gDeleted"), () => { const B = assets(); B.groups = groups; B.items.forEach((it) => { if (inG.includes(it.id)) it.g = g; }); save(); redrawOverlay(); });
}
function upload() {
  const A = assets(), g = LIB.g !== "all" && LIB.g ? LIB.g : "stk";
  const files: { name: string; ok?: 1; dup?: 1; why?: string }[] = g === "close" || g === "trans"
    ? [{ name: "Mug_handle_close.mp4", ok: 1 }, { name: "Promo_loop.mov", why: "MOV isn’t supported. Use MP4." }]
    : [{ name: "Sparkle_frame.png", ok: 1 }, { name: "Banner_4k.png", why: "Over 10 MB. Compress it and try again." }, { name: "NEW_badge.png", dup: 1 }];
  LIB.errs = files.filter((f) => f.why).map((f) => ({ name: f.name, why: f.why! }));
  const okF = files.filter((f) => f.ok && !A.items.some((it) => it.name === f.name));
  const dupF = files.find((f) => f.dup && A.items.some((it) => it.name === f.name));
  LIB.up = okF.map((f) => ({ name: f.name })); LIB.conflict = null; redrawOverlay();
  setTimeout(() => {
    okF.forEach((f, i) => A.items.unshift(g === "close" || g === "trans"
      ? { id: "u" + Date.now() + i, kind: g === "trans" ? "trans" : "video", name: f.name, tint: "rgb(216 207 196)", dur: g === "trans" ? 3 : "0:05", g, fmt: "MP4", size: "2.6 MB" }
      : { id: "u" + Date.now() + i, kind: "sticker", art: "gift", name: f.name, g, fmt: "PNG", size: "64 KB" }));
    LIB.up = []; if (dupF) LIB.conflict = dupF.name; save();
    if (isLib()) redrawOverlay();
  }, reduce() ? 50 : 1300);
}
function conf(how: string) {
  const A = assets(), name = LIB.conflict; LIB.conflict = null;
  const old = A.items.find((it) => it.name === name);
  if (how === "keep" && old && name) A.items.unshift(Object.assign(clone(old), { id: "u" + Date.now(), name: name.replace(/(\.\w+)$/, " (2)$1") }));
  if (how === "replace" && old) old.size = "52 KB";
  save(); redrawOverlay();
}
const secsOf = (x: string | number | undefined) => { if (typeof x === "number") return x; const [mm, ss] = String(x || "0:05").split(":"); return Number(mm) * 60 + Number(ss) || 5; };
function libUse() {
  const d = cur(); if (!d) return;
  const picks = LIB.sel.map(assetOf).filter((x): x is Asset => !!x); if (!picks.length) return;
  const mode = LIB.mode; LIB.up = []; closeOverlay();
  if (mode === "bg") { d.scene = picks[0]!.scene!; save(d); return render(); }
  if (mode === "trans") { const T = vis(d).trans; picks.forEach((a) => { if (!T.items.find((x) => x.id === a.id)) T.items.push({ id: a.id, on: true }); }); save(d); return render(); }
  if (mode === "replace") {
    const L = selLayer(d); if (!L) return; mut(d); const a = picks[0]!;
    if (L.kind === "video") Object.assign(L, { tint: a.tint, dur: a.dur, name: a.name }); else { L.art = a.art; if (L.frames) L.frames[0] = a.art!; }
    save(d); return render();
  }
  if (mode === "frame") { const L = selLayer(d); if (!L || !L.frames) return; mut(d); picks.forEach((a) => { if (a.art) L.frames!.push(a.art); }); save(d); return render(); }
  // add / close：画室外（一层）也能加，加到通用图层
  const onStudio = route()[3] === "studio", c = onStudio ? ctx(d) : { layers: vis(d).general.layers, custom: true };
  if (!c.custom) return;
  mut(d);
  // 近景：默认撑满画面、盖在最前面；在商品画面里只占播放头开始的一小段
  const close = mode === "close";
  picks.forEach((a, i) => {
    const wide = ["pill", "ribbon", "count"].includes((ART[a.art || ""] || { sh: "" }).sh), sw = wide ? 46 : 24;
    const L: Layer = a.kind === "sticker" ? sticker(a.art!, a.name.replace(/\.\w+$/, "").replace(/_/g, " "), 50 - sw / 2 + i * 4, 40 + i * 4, sw)
      : close ? { id: uid(), kind: "video", name: a.name, tint: a.tint, dur: typeof a.dur === "number" ? "0:0" + a.dur : a.dur, loop: false, x: 20, y: 24, w: 60, fill: true }
      : { id: uid(), kind: "video", name: a.name, tint: a.tint, dur: typeof a.dur === "number" ? "0:0" + a.dur : a.dur, loop: false, x: 56 - i * 3, y: 34 + i * 3, w: 36 };
    c.layers.push(L); S4.sel = L.id;
    if (close && onStudio && S4.view === "product") tlPlace(d, L.id, secsOf(a.dur));
  });
  if (!onStudio) S4.tab = "overlays";
  syncGeneral(d); save(d); render();
}
