"use client";

/* 复刻创建流程方向 2（Jason 2026-12-15）：点「创建」先选哪种直播，两条分支。
   - AI 主播直播：和今天一样（步骤顺序同方向 1，方便对比）。
   - 复刻我的直播：先选主播（只有已有「可以使用」商品视频的才能选），再从这位主播的商品视频里挑商品，不能跨主播。
     一件商品有几段视频时默认最新的，能换。建好后主播锁定，之后加的商品没有视频，用这位主播当 AI 主播讲。
   改自概念 A（入口分叉，卡片写清能改 / 不能改）和概念 D（复刻直播配置页：主播锁定，商品就是视频）。 */
import { type ReactNode } from "react";
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { fkProdIds, fkVids, hasFk, isClone, prodOf } from "../../lib/model";
import { openMenu, redrawOverlay } from "../../lib/overlay";
import { hostBg, hostOf, ownHosts, trainPct } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { ClipThumb } from "../builder/art";
import { HOSTIMG, Room } from "../create/room";
import { greenOf } from "../library/videos";
import { ProdImg } from "../library/common";
import { FootThumbs, footSplit, LockTag } from "./index";

type Host = { id: string; name: string; img: string | null; kind?: string; status?: string; progress?: number };

/** 弹窗里这条分支的状态 */
export const FKC = { step: 1 as 1 | 2, kind: "ai" as "ai" | "fk", hid: null as string | null, pick: {} as Record<string, string>, off: [] as string[] };
export function fkcReset() { FKC.step = 1; FKC.kind = "ai"; FKC.hid = null; FKC.pick = {}; FKC.off = []; }
const own = () => (ownHosts() as unknown as Host[]).filter((h) => isClone(h));
const ok = () => own().filter((h) => hasFk(h.id));
function pickHost(id: string) { FKC.hid = id; FKC.pick = {}; FKC.off = []; redrawOverlay(); }
/** 挑中的商品和每件用的那段视频 */
export function fkcSel(): { pid: string; vid: string }[] {
  if (!FKC.hid) return [];
  return fkProdIds(FKC.hid).filter((p) => !FKC.off.includes(p)).map((p) => ({ pid: p, vid: FKC.pick[p] || fkVids(FKC.hid, p)[0]!.id }));
}
const bare = (n: string) => n.replace(/\.(mp4|mov)$/i, "");
const fake = (hid: string) => ({ id: "_fkc", host: hid, scene: hostBg(hid) === "real" ? "own" : "kitchen", products: [], scripts: {} }) as unknown as Draft;

/* ---------- 第 1 步：选哪种直播（两张大卡，上面一张单色示意图） ---------- */
/** AI 主播直播示意：竖屏里一位 AI 主播，左边几张可换的场景，右边可换的贴片 */
function IllAi() {
  return (
    <svg className="fkc-ill" viewBox="0 0 280 150" aria-hidden="true">
      <g className="opt">
        <rect x="22" y="30" width="46" height="28" rx="6" className="f2" />
        <rect x="22" y="64" width="46" height="28" rx="6" className="f3" />
        <rect x="22" y="98" width="46" height="28" rx="6" className="f2" />
        <path d="M74 78h14" className="ln" />
      </g>
      <rect x="96" y="10" width="88" height="132" rx="12" className="f1" />
      <rect x="102" y="16" width="76" height="120" rx="8" className="f0" />
      <circle cx="140" cy="60" r="13" className="f4" />
      <path d="M114 112c2-20 12-30 26-30s24 10 26 30z" className="f4" />
      <rect x="108" y="112" width="64" height="18" rx="5" className="f0" />
      <rect x="112" y="116" width="10" height="10" rx="2" className="f3" />
      <rect x="126" y="117" width="28" height="3" rx="1.5" className="f4" />
      <rect x="126" y="123" width="18" height="3" rx="1.5" className="f3" />
      <g className="spk">
        <path d="M168 28l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" />
        <path d="M117 26l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" />
      </g>
      <g className="opt">
        <path d="M192 78h14" className="ln" />
        <rect x="212" y="42" width="46" height="18" rx="9" className="f2" />
        <rect x="212" y="66" width="46" height="18" rx="9" className="f3" />
        <rect x="212" y="90" width="46" height="18" rx="9" className="f2" />
      </g>
    </svg>
  );
}
/** 真人讲解示意：一条胶片，每格是主播拿着一件商品；下面时间条，多出来的一段 AI 补足 */
function IllFk() {
  const frame = (x: number, hi: boolean) => (
    <g key={x} transform={`translate(${x} 24)`}>
      <rect width="56" height="70" rx="6" className={hi ? "f4" : "f2"} />
      <circle cx="28" cy="25" r="8" className={hi ? "f0" : "f4"} />
      <path d="M13 60c1-12 7-18 15-18s14 6 15 18z" className={hi ? "f0" : "f4"} />
      <rect x="31" y="43" width="11" height="12" rx="2.5" className={hi ? "f3" : "f0"} />
    </g>
  );
  const holes = (y: number) => Array.from({ length: 14 }).map((_, i) => <rect key={`${y}-${i}`} x={26 + i * 17} y={y} width="8" height="4" rx="1" className="f0" />);
  return (
    <svg className="fkc-ill" viewBox="0 0 280 150" aria-hidden="true">
      <rect x="18" y="12" width="244" height="92" rx="8" className="f1" />
      {holes(15)}
      {holes(97)}
      {frame(44, false)}
      {frame(112, true)}
      {frame(180, false)}
      <rect x="18" y="118" width="244" height="6" rx="3" className="f2" />
      <rect x="18" y="118" width="160" height="6" rx="3" className="f4" />
      <rect x="178" y="118" width="44" height="6" rx="3" className="gen" />
      <g className="spk"><path d="M230 112l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" /></g>
    </svg>
  );
}
export function KindStep({ onNext }: { onNext: () => void }) {
  const { t } = useTx();
  const n = ok().length;
  const set = (k: "ai" | "fk") => { FKC.kind = k; if (k === "fk" && !FKC.hid) FKC.hid = ok()[0]?.id || null; redrawOverlay(); };
  const card = (k: "ai" | "fk", ill: ReactNode, pros: string[], con: string) => {
    const off = k === "fk" && !n;
    return (
      <button className={`fkc-k2 ${FKC.kind === k ? "on" : ""}`} aria-pressed={FKC.kind === k} disabled={off} onClick={() => set(k)}>
        <span className="fkc-k2i">{ill}</span>
        <span className="fkc-k2b">
          <span className="fkc-kt"><b>{t(`fkc.kind.${k}.t`)}</b><span>{t(`fkc.kind.${k}.d`)}</span></span>
          <span className="fkc-kl">{pros.map((x) => <span key={x}><Icon n="check" />{t(x)}</span>)}<span className="con"><Icon n="info" />{t(con)}</span></span>
          <span className="fkc-best"><b>{t("fkc.bestT")}</b>{t(`fkc.kind.${k}.best`)}</span>
          {off ? <em className="fkc-kn">{t("fkc.kind.fk.none")}</em> : null}
        </span>
        <span className={`fkc-rad ${FKC.kind === k ? "on" : ""}`}>{FKC.kind === k ? <Icon n="check" /> : null}</span>
      </button>
    );
  };
  return (
    <div className="fkc-s1">
      <div className="fkc-s1h"><span className="fkc-stp">{t("fkc.step", { n: 1 })}</span><h3>{t("fkc.s1T")}</h3><p>{t("fkc.s1D")}</p></div>
      <div className="fkc-k2s">
        {card("ai", <IllAi />, ["fkc.kind.ai.p1", "fkc.kind.ai.p2"], "fkc.kind.ai.c")}
        {card("fk", <IllFk />, ["fkc.kind.fk.p1", "fkc.kind.fk.p2"], "fkc.kind.fk.c")}
      </div>
      <div className="fkc-s1f"><button className="btn primary lg" onClick={onNext}>{t("fkc.next")}<Icon n="chev" /></button></div>
    </div>
  );
}
/** 第 2 步顶上：这场是哪种直播，能退回第 1 步改 */
export function KindBar() {
  const { t } = useTx();
  return (
    <div className="fkc-kb">
      <button className="btn xs ghost" onClick={() => { FKC.step = 1; redrawOverlay(); }}><Icon n="back" />{t("fkc.back")}</button>
      <span className="fkc-stp">{t("fkc.step", { n: 2 })}</span>
      <span className="fkc-kbn"><Icon n={FKC.kind === "fk" ? "film" : "user"} />{t(`fkc.kind.${FKC.kind}.t`)}</span>
    </div>
  );
}

/* ---------- 复刻分支：① 主播 ② 这位主播的商品视频 ---------- */
export function FkBody() {
  const { t, label } = useTx();
  const all = own();
  if (FKC.hid && !hasFk(FKC.hid)) FKC.hid = null;
  const hid = FKC.hid;
  const pids = hid ? fkProdIds(hid) : [];
  const nOn = pids.filter((p) => !FKC.off.includes(p)).length;
  const toggleAll = () => { FKC.off = nOn === pids.length ? [...pids] : []; redrawOverlay(); };
  const vMenu = (el: Element, pid: string) => {
    const l = fkVids(hid, pid), cur = FKC.pick[pid] || l[0]!.id;
    openMenu(el, l.map((c, i) => ({ on2: c.id === cur, on: () => { FKC.pick = { ...FKC.pick, [pid]: c.id }; redrawOverlay(); },
      label: <span className="fk-vm"><ClipThumb d={fake(hid!)} c={c} pid={pid} /><span className="grow"><b data-no-i18n="1">{bare(c.name)}</b><i className="num">{`${c.dur}${i === 0 ? " · " + t("fk.prod.newest") : ""}`}</i></span>{c.id === cur ? <Icon n="check" /> : null}</span> })), { start: true, cls: "fk-vmenu" });
  };
  return (
    <div className="fkc-body">
      <div className="b7-sh"><b className="h-card"><span className="fkc-n">1</span>{t("fkc.avT")}</b><span className="small muted">{t("fkc.avSub")}</span></div>
      <div className="fkc-avs">
        {all.map((h) => {
          const n = fkProdIds(h.id).length, tr = h.status !== "Ready", can = !tr && n > 0;
          return (
            <button key={h.id} className={`fkc-av ${hid === h.id ? "on" : ""}`} disabled={!can} onClick={() => pickHost(h.id)} aria-pressed={hid === h.id}>
              <span className="fkc-avi">{HOSTIMG[h.id] || h.img ? <Room id={hostBg(h.id) === "real" ? "own" : "kitchen"} fmt="p" host={h.id} /> : <Icon n="user" />}</span>
              <span className="fkc-avt"><b>{label(h.name)}</b>
                <i>{tr ? t("fkc.avTraining", { n: h.id === "you" ? trainPct() : h.progress ?? 0 }) : n ? t("fkc.avN", { n }) : t("fkc.avNone")}</i>
                {can ? (() => { const sp = footSplit(h.id); return <span className="fkc-avf"><FootThumbs ids={fkProdIds(h.id)} max={3} noMore />{sp.partial ? <span className="fk-lk partial"><Icon n="layers" />{sp.partial}</span> : null}{sp.locked ? <span className="fk-lk locked"><Icon n="lock" />{sp.locked}</span> : null}</span>; })() : null}</span>
              {hid === h.id ? <span className="cm-tick"><Icon n="check" /></span> : null}
            </button>
          );
        })}
      </div>
      {hid ? (
        <>
          <div className="b7-sh"><b className="h-card"><span className="fkc-n">2</span>{t("fkc.prT", { name: label(hostOf(hid)?.name || "") })}</b>
            <div className="row"><span className="small muted">{t("fkc.prSub")}</span><button className="link small" onClick={toggleAll}>{nOn === pids.length ? t("fkc.none") : t("fkc.all")}</button></div></div>
          <div className="s5-pl fkc-pl">
            {pids.map((pid) => {
              const p = prodOf(pid)!, l = fkVids(hid, pid), c = l.find((x) => x.id === FKC.pick[pid]) || l[0]!, on = !FKC.off.includes(pid);
              const tog = () => { FKC.off = on ? [...FKC.off, pid] : FKC.off.filter((x) => x !== pid); redrawOverlay(); };
              return (
                <div key={pid} className={`s5-pr ${on ? "on" : ""}`} onClick={tog}>
                  <span className={`s5-cb ${on ? "on" : ""}`}><Icon n="check" /></span><ProdImg p={p} cls="s5-pi" />
                  <span className="grow"><b data-no-i18n="1">{p.name}</b><span className="small muted" data-no-i18n="1">{`${p.variant || ""}${p.sku ? " · " + p.sku : ""}`}</span></span>
                  {l.length > 1
                    ? <button className="fk-pkt fkc-vs2" onClick={(e) => { e.stopPropagation(); vMenu(e.currentTarget, pid); }}><Icon n="film" /><span className="num">{c.dur}</span><span className="muted">{"· " + t("fk.prod.oneOf", { n: l.length })}</span><Icon n="chevd" /></button>
                    : <span className="fk-pkt"><Icon n="film" /><span className="num">{c.dur}</span></span>}
                  <LockTag k={greenOf(hid, c) ? "partial" : "locked"} short />
                  <span className="num s5-pp">{p.price ? `$${p.price}` : "—"}</span>
                </div>
              );
            })}
          </div>
          <p className="fkc-more"><Icon n="info" />{t("fkc.moreLater", { name: label(hostOf(hid)?.name || "") })}</p>
        </>
      ) : <div className="fkc-empty"><Icon n="film" /><b>{t("fkc.noneT")}</b><span>{t("fkc.noneD")}</span><a className="btn sm" href="#/avatars/videos">{t("fkc.toLib")}</a></div>}
    </div>
  );
}

/** 右侧：预览 + 摘要 */
export function FkSide({ cta }: { cta: () => void }) {
  const { t, label } = useTx();
  const hid = FKC.hid, sel = fkcSel();
  const h = hid ? hostOf(hid) : undefined;
  const p0 = sel[0] ? prodOf(sel[0].pid) : undefined;
  const lockN = hid ? sel.filter((x) => !greenOf(hid, fkVids(hid, x.pid).find((c) => c.id === x.vid)!)).length : 0;
  return (
    <>
      <div className="cm-prev p">
        <Room id={hid && hostBg(hid) === "real" ? "own" : "kitchen"} fmt="p" host={hid && HOSTIMG[hid] ? hid : null} />
        <div className="cm-top"><span className="cm-live">{t("create.live")}</span><span className="fkc-rep"><Icon n="film" />{t("fkc.tag")}</span></div>
        {p0 ? <div className="cm-pcard"><span className="ic ph">{p0.img ? <img className="pimg" src={p0.img} alt="" /> : <Icon n={p0.icon} />}</span><span><b>{p0.name}</b><i>{`$${p0.price}`}</i></span><span className="buy">{t("create.buy")}</span></div> : null}
      </div>
      <div className="cma-info">
        <span className="cm-lab">{t("fkc.kind.fk.t")}</span><h3>{h ? t("fkc.sumT", { name: label(h.name) }) : t("fkc.pickAv")}</h3>
        <div className="cm-rows">
          <div><span>{t("create.avatar")}</span><b>{h ? <><Icon n="lock" />{label(h.name)}</> : "—"}</b></div>
          <div><span>{t("fkc.prods")}</span><b>{t("fkc.prodN", { n: sel.length })}</b></div>
          <div><span>{t("create.voice")}</span><b>{h ? t("fk.sc.ownVoice", { name: label(h.name) }) : "—"}</b></div>
          <div><span>{t("create.room")}</span><b>{sel.length ? [lockN ? t("fk.room.nLocked", { n: lockN }) : "", sel.length - lockN ? t("fk.room.nPartial", { n: sel.length - lockN }) : ""].filter(Boolean).join(" · ") : "—"}</b></div>
        </div>
      </div>
      <div className="cma-cta"><button className="btn primary lg" disabled={!sel.length} onClick={cta}>{t("fkc.cta", { n: sel.length })}<Icon n="chev" /></button></div>
    </>
  );
}
