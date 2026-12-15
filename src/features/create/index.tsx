"use client";

/* 创建直播内容弹窗（原型 create.js → builder3 → builder7 → v15-s2 → v15-s8 叠完后的最终版本）：
   左边平台 / 店铺 / 直播语言 + 两个货架（从往期开始、模板），右边预览、信息、带入项和主按钮。
   复刻模式（用复刻主播建，训练中也行）：模板不再推荐主播，画面里换成你的复刻主播，第一张是「保留视频里的背景」。 */
import { useLayoutEffect, useRef } from "react";
import { Icon } from "../../components/icon";
import { PlatMark } from "../../components/plat";
import { registerAction } from "../../lib/actions";
import { PAIR, PRESETS, samplesOf, SCENES, SCRIPTS } from "../../lib/data";
import { isZh, lb, m, type Msg, uiLocale, useTx } from "../../lib/i18n";
import { isClone, openSt, plain, prodOf, secState, SECS, shopsOf as linkedShops, voiceOf } from "../../lib/model";
import { morph } from "../../lib/morph";
import { closeOverlay, currentOverlay, dismissOverlay, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { applyPreset, blankDraft, hostOf, now, render, S, save, sceneOf, useApp } from "../../lib/store";
import type { Draft, Platform, Script, Session, ShopOption } from "../../lib/types";
import { playVoice, usePlaying } from "../library/audio";
import { openConnect } from "../shell/overlays";
import { HOSTIMG, Room, SCENES2 } from "./room";
import { Select } from "../../components/select";
import { setTips } from "../builder/tips";
import { clipProds } from "../builder/data";
import { FKC, fkcReset, fkcSel, FkBody, FkSide, KindBar, KindStep } from "../fk/create";
import { setFk } from "../../lib/model";

export { HOSTIMG, Room, SCENES2 } from "./room";

/* ---------- 1.0 create.js 追加的场景和模板（只加一次） ---------- */
type Preset = (typeof PRESETS)[number] & { trend?: { signal: string; stat: string } };
type Scene = (typeof SCENES)[number];
if (!(SCENES as readonly Scene[]).some((s) => s.id === "sale")) {
  (SCENES as unknown as Scene[]).push(
    { id: "sale", name: "Mega sale stage", tint: "#ffd84a", banner: "12.12 · Up to 50% off" },
    { id: "cozy", name: "Cozy evening", tint: "#4a3428", banner: "Evening picks · Free gift wrap" },
    { id: "vanity", name: "Vanity mirror", tint: "#efe2ee", banner: "Routine week · Bundle and save" },
    { id: "own", name: "Your video's background", tint: "#e6dccd", banner: "New picks · Ask me anything" },
  );
}
if (!(PRESETS as readonly Preset[]).some((p) => p.id === "t-sale")) {
  (PRESETS as unknown as Preset[]).push(
    { id: "t-sale", name: "12.12 mega sale", theme: "Electronics", host: "jordan", voice: "daniel", scene: "sale", products: ["p6", "p7"], interaction: "qa_ai", layout: "Countdown + price drop", note: "A bold stage with a countdown and price-drop cards.", trend: { signal: "Top on Shopee this week", stat: "+41% orders" } },
    { id: "t-grwm", name: "Get ready with me", theme: "Beauty", host: "sofia", voice: "karen", scene: "vanity", products: ["p9", "p8"], interaction: "qa_ai", layout: "Routine steps", note: "A step-by-step routine in front of a bulb mirror.", trend: { signal: "Trending on TikTok beauty", stat: "+28% watch time" } },
    { id: "t-cozy", name: "Cozy evening unboxing", theme: "Home & living", host: "mia", voice: "samantha", scene: "cozy", products: ["p2", "p1"], interaction: "qa_ai", layout: "Product card · Bottom", note: "Warm lamp light and slow unboxing for evening shoppers.", trend: { signal: "Rising in Home & living", stat: "+33% watch time" } },
  );
}

/** 复刻模式的第一张：直接用训练视频里的背景（不在普通模板里出现） */
const OWN: Preset = { id: "t-own", name: "Keep your own background", theme: "All", host: "you", voice: "samantha", scene: "own", products: ["p1", "p2"], interaction: "qa_ai", layout: "Product card · Bottom", note: "Your clone in the room from your own video." } as unknown as Preset;
/** 复刻主播默认配的声音：复刻好的声音优先 */
const cloneVoice = (id: string) => ((S.myVoice as { done?: boolean } | undefined)?.done ? "myvoice" : PAIR[id] || (hostOf(id)?.gender === "M" ? "daniel" : "samantha"));

const CR_PLATS = [
  { k: "Shopee" as Platform, n: "Shopee", c: "rgb(238, 77, 45)", m: "S" },
  { k: "TikTok" as Platform, n: "TikTok Shop", c: "rgb(20, 20, 19)", m: "T" },
];
const LANGS = ["English", "Bahasa Melayu", "Bahasa Indonesia", "ไทย", "Tiếng Việt", "Filipino", "繁體中文", "日本語", "Português", "Español"];
const CATS = ["All", "Beauty", "Home & living", "Electronics"];
const PLAT_NAME = (p: string) => (p === "TikTok" ? "TikTok Shop" : p);

/* ---------- 状态 ---------- */
type CRState = { plat: Platform; fmt: "p"; cat: string; sel: string | null; pastAll: boolean; pf: string; range: number; shop: string; lang: string; clone: string | null };
let CR: CRState | null = null;
let s2Date: string | null = null, fromDay = false;   // 从日历点空白日期新建时带过来的日期
const W: { host: string | null; prods: string[] | null } = { host: null, prods: null };   // 从形象 / 商品页带进来的
let resetScroll = false;
let playKey: string | null = null;

type Onboard = { platforms?: string[]; liveLang?: string };
const onboard = () => (S as unknown as { onboard?: Onboard }).onboard;
const defaultLang = () => onboard()?.liveLang || "English";
const shopsOf = (p: Platform) => linkedShops(p);

function s2Reset() {
  const want = onboard()?.platforms || [];
  const plat: Platform = S.conn.Shopee ? "Shopee" : S.conn.TikTok ? "TikTok" : want.includes("TikTok") && !want.includes("Shopee") ? "TikTok" : "Shopee";
  const c = S.conn[plat];
  fkcReset();
  CR = { plat, fmt: "p", cat: "All", sel: null, pastAll: false, pf: "all", range: 0, clone: null,
    shop: c ? c.shop : "later",
    lang: c ? shopsOf(plat).find((o) => o.shop === c.shop)?.lang || defaultLang() : defaultLang() };
}

/* ---------- 候选项 ---------- */
type Past = { kind: "past"; id: string; d: Draft; s: Session; best: number; bestTag?: boolean };
type Pre = { kind: "preset"; id: string; p: Preset };
type Item = { kind: "blank"; id: "blank" } | Past | Pre;
function crPast(): Past[] {
  return S.drafts.filter((d) => (d.sessions || []).length)
    .map((d) => ({ kind: "past" as const, id: "d:" + d.id, d, s: d.sessions[0]!, best: Math.max(...d.sessions.map((x) => x.sales)) }))
    .sort((a, b) => b.s.start - a.s.start);
}
function crPresets(): Pre[] {
  const l = (PRESETS as readonly Preset[]).filter((p) => CR!.cat === "All" || p.theme === CR!.cat).map((p) => ({ kind: "preset" as const, id: "p:" + p.id, p }));
  const own = CR!.clone ? [{ kind: "preset" as const, id: "p:" + OWN.id, p: OWN }] : [];
  return [...own, ...l.filter((x) => x.p.trend), ...l.filter((x) => !x.p.trend)];
}
function crItems(): Item[] {
  const past = crPast();
  if (past.length) past.slice(0, 4).reduce((a, b) => (b.best > a.best ? b : a)).bestTag = true;
  return [{ kind: "blank", id: "blank" }, ...past, ...crPresets()];
}
const isOld = () => crPast().length > 0;
function ensureSel(items: Item[]) {
  if (items.find((i) => i.id === CR!.sel)) return;
  const firstPast = items.find((i) => i.kind === "past"), firstTpl = items.find((i) => i.kind === "preset");
  CR!.sel = (isOld() && !CR!.clone ? firstPast || firstTpl : firstTpl || items[0])!.id;
}
function crDraftOf(it: Item | undefined): Draft | null {
  if (!it || it.kind === "blank") return null;
  const c = CR?.clone;
  // 复刻模式：画面、信息里的主播都换成复刻主播（往期的原稿不能改，拷一份）
  if (it.kind === "past") return c ? Object.assign({}, it.d, { host: c, voice: cloneVoice(c) }) : it.d;
  const d = applyPreset(blankDraft({ name: it.p.name }), it.p);
  if (c) { d.host = c; d.voice = cloneVoice(c); }
  return d;
}
const crPlat = () => CR_PLATS.find((p) => p.k === CR!.plat)!;
const kfmt = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1).replace(".0", "") + "k" : String(n));
const crMoney = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const crSig = (sig: string) => sig.replace("Shopee", CR ? crPlat().n.replace(" Shop", "") : "Shopee");
const mdShort = (t: number) => new Date(t).toLocaleDateString(uiLocale(), { month: "short", day: "numeric" });

/* ---------- 画面 ---------- */
const CRI: Record<string, React.ReactNode> = {
  trend: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  hist: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>,
};
const Cri = ({ n }: { n: string }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{CRI[n]}</svg>;
function CrMark({ p, s = 18 }: { p: (typeof CR_PLATS)[number]; s?: number }) {
  return <span className="cm-pm2" style={{ background: p.c, width: s, height: s, fontSize: Math.round(s * 0.5) }}><PlatMark name={p.k} size={s} /></span>;
}

function PlayBtn({ k, vid, cls, aria }: { k: string; vid: string; cls: string; aria: string }) {
  const playing = usePlaying();
  const on = playing === vid && playKey === k;
  const click = (e: React.SyntheticEvent) => { e.stopPropagation(); playKey = k; playVoice(vid); };
  const ic = <Icon n={on ? "pause" : "play"} />;
  return cls === "b7-play"
    ? <span className={`b7-play ${on ? "on" : ""}`} role="button" tabIndex={0} aria-label={aria} onClick={click} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") click(e); }}>{ic}</span>
    : <button className={`cm-play ${on ? "on" : ""}`} aria-label={aria} onClick={click}>{ic}</button>;
}

function Card({ it, sel }: { it: Item; sel: boolean }) {
  const { t, tx, label } = useTx();
  const pick = () => crSel(it.id);
  const tick = sel ? <span className="cm-tick"><Icon n="check" /></span> : null;
  if (it.kind === "blank") {
    return (
      <button className={`cm-card is-blank ${sel ? "sel" : ""}`} onClick={pick} aria-pressed={sel}>
        <div className="cm-thumb p"><Room id="blank" fmt="p" /><span className="cm-plus"><Icon n="plus" /></span></div>
        <div className="cm-cardt"><b>{t("create.blankRoom")}</b><span>{t("create.blankSub")}</span></div>{tick}
      </button>
    );
  }
  const d = crDraftOf(it)!, h = hostOf(d.host), v = voiceOf(d.voice);
  let name: string, meta: string;
  if (it.kind === "past") {
    name = d.name;
    meta = t("create.pastMeta", { plat: d.platform === "TikTok" ? "TikTok" : d.platform || "—", date: mdShort(it.s.start), views: kfmt(it.s.viewers), sales: crMoney(it.s.sales) });
  } else {
    name = label(it.p.name);
    // 卡片上的一行说明：原型按整句翻译，个别措辞和单独显示时不同
    const sig = it.p.trend && it.p.trend.signal === "Rising in Home & living" ? t("create.sigRising") : it.p.trend ? label(crSig(it.p.trend.signal)) : "";
    meta = it.p.id === OWN.id ? t("create.ownMeta") : it.p.trend ? `${sig} · ${label(it.p.trend.stat)}` : `${label(it.p.theme)} · ${it.p.layout === "Product card · Bottom" ? t("create.layoutBottom") : label(it.p.layout).replace(" · ", " ")}`;
  }
  const tag = it.kind === "past"
    ? it.bestTag ? <span className="cm-badge dark"><Cri n="hist" />{t("create.bestResult")}</span> : <span className="cm-badge"><Cri n="hist" />{t("create.recent")}</span>
    : it.p.id === OWN.id ? <span className="cm-badge dark"><Icon n="video" />{t("create.ownTag")}</span>
    : it.p.trend ? <span className="cm-badge dark"><Cri n="trend" />{t("create.trending")}</span> : <span className="cm-badge light">{t("create.preset")}</span>;
  const chip = h && h.id !== "you" && !CR?.clone
    ? <span className="cm-chip"><img src={h.img!} alt="" />{v ? <span className="b7-n"><b>{h.name}</b><em>{label(v.name)}</em></span> : h.name}</span>
    : null;
  return (
    <button className={`cm-card b7 ${sel ? "sel" : ""}`} onClick={pick} aria-pressed={sel}>
      <div className="cm-thumb p">
        <Room id={d.scene} fmt="p" host={HOSTIMG[d.host || ""] ? d.host : null} />
        {v && !CR?.clone ? <PlayBtn k={"card:" + it.id} vid={v.id} cls="b7-play" aria={t("create.quickPreview", { host: h ? h.name : "", voice: label(v.name) })} /> : null}
        {tag}{chip}
      </div>
      <div className="cm-cardt"><b>{name}</b><span>{tx(meta)}</span></div>{tick}
    </button>
  );
}

function Preview({ it }: { it: Item | undefined }) {
  const { t, label } = useTx();
  if (!it || it.kind === "blank") {
    return <div className="cm-prev p" data-room="hero"><Room id="blank" fmt="p" /><div className="cr-blank-msg"><b>{t("create.blankRoom")}</b><span>{t("create.blankPrev")}</span></div></div>;
  }
  const d = crDraftOf(it)!, pid = d.products[0], pr = pid ? prodOf(pid) : undefined, h = hostOf(d.host);
  const c0 = samplesOf(d.products)[0]!;
  return (
    <div className="cm-prev p" data-room="hero">
      <Room id={d.scene} fmt="p" host={HOSTIMG[d.host || ""] ? d.host : null} />
      <div className="cm-top"><span className="cm-live">{t("create.live")}</span><span className="cm-view"><Icon n="eye" />1.2k</span></div>
      <div className="cm-ban">{label(d.banner || sceneOf(d.scene)?.banner || "")}</div>
      <div className="cm-cmts"><p><b>{c0.u}</b>{` ${c0.q}`}</p><p><b>{h ? label(h.name) : "Host"}</b>{` ${(c0.a.match(/^[^.!?,]+[.!?]?/)?.[0] || c0.a).trim()}`}</p></div>
      {pr ? <div className="cm-pcard"><span className="ic ph">{pr.img ? <img className="pimg" src={pr.img} alt="" /> : <Icon n={pr.icon} />}</span><span><b>{pr.name}</b><i>{`$${pr.price}`}</i></span><span className="buy">{t("create.buy")}</span></div> : null}
    </div>
  );
}

function Info({ it }: { it: Item | undefined }) {
  const { t, label } = useTx();
  if (!it || it.kind === "blank") {
    return <><span className="cm-lab">{t("create.startFresh")}</span><h3>{t("create.blankRoom")}</h3><p className="small muted" style={{ marginTop: 4 }}>{t("create.blankInfo", { platform: crPlat().n })}</p></>;
  }
  const d = crDraftOf(it)!, h = hostOf(d.host), v = voiceOf(d.voice);
  const name = it.kind === "past" ? d.name : label(it.p.name);
  const stats = it.kind === "past"
    ? <div className="b7-stats"><div><b>{kfmt(it.s.viewers)}</b><span>{t("create.viewers")}</span></div><div><b>{crMoney(it.s.sales)}</b><span>{t("create.sales")}</span></div><div><b>{mdShort(it.s.start)}</b><span>{d.platform === "TikTok" ? "TikTok" : d.platform}</span></div></div>
    : it.p.trend ? <div className="b7-stats"><div><b>{label(it.p.trend.stat)}</b><span>{label(crSig(it.p.trend.signal))}</span></div></div> : null;
  const lab = it.kind === "past" ? t("create.labPast") : it.p.id === OWN.id ? t("create.labOwn") : it.p.trend ? t("create.labTrend") : t("create.labTpl", { theme: label(it.p.theme) });
  const pg = h && h.status !== "Ready" ? (h as { progress?: number }).progress ?? 0 : null;
  return (
    <>
      <span className="cm-lab">{lab}</span><h3>{name}</h3>{stats}
      <div className="cm-rows">
        <div><span>{t("create.avatar")}</span><b>{h && (h.img || HOSTIMG[h.id]) ? <img src={(h.img || HOSTIMG[h.id])!} alt="" /> : null}{h ? label(h.name) : "—"}{pg !== null ? <em className="cr-tr" data-train="">{t("create.trainingN", { n: pg })}</em> : null}</b></div>
        <div><span>{t("create.voice")}</span><b>{`${v ? label(v.name) : "—"} `}{v ? <PlayBtn k="info" vid={v.id} cls="cm-play" aria={t("create.playVoice", { name: label(v.name) })} /> : null}</b></div>
        <div><span>{t("create.room")}</span><b>{label((SCENES2[d.scene] || sceneOf(d.scene))?.name || "")}</b></div>
      </div>
    </>
  );
}

function Picker() {
  const { t } = useTx();
  const cr = CR!;
  const conn = S.conn[cr.plat];
  const hint = t(conn && cr.shop !== "later" ? "create.langHintShop" : "create.langHintPick");
  return (
    <div className="s2-pick">
      <div className="s2-pick-r">
        <div className="b7-chips">
          {CR_PLATS.map((p) => (
            <button key={p.k} className={`cmk-chip ${p.k === cr.plat ? "on" : ""}`} onClick={() => crPlatSet(p.k)} aria-pressed={p.k === cr.plat}>
              <CrMark p={p} />{p.n}{S.conn[p.k] ? null : <span className="s2-nc">{t("create.notConnected")}</span>}
            </button>
          ))}
        </div>
        <div className="s2-fs">
          <div className="s2-f">
            <label className="s2-lab">{t("create.shop")}</label>
            <div className="s2-cell">
              {conn ? (
                <Select value={cr.shop} onChange={(v) => { cr.shop = v; const o = shopsOf(cr.plat).find((x) => x.shop === cr.shop); if (o) cr.lang = o.lang; redrawOverlay(); }} options={[...shopsOf(cr.plat).map((o) => ({ v: o.shop, l: o.shop })), { v: "later", l: t("create.chooseLater") }]} />
              ) : (
                <button className="s2-noshop" onClick={s2Connect}><Icon n="link" /><span>{t("create.connectShop")}</span></button>
              )}
            </div>
          </div>
          <div className="s2-f lang">
            <label className="s2-lab" title={hint}>{t("create.liveLang")}</label>
            <div className="s2-cell s2-lang">
              <Select noI18n title={hint} value={cr.lang} onChange={(v) => { cr.lang = v; redrawOverlay(); }} options={LANGS.map((l) => ({ v: l, l }))} />
            </div>
          </div>
          {cr.plat === "TikTok" ? <span className="s2-tag"><Icon n="video" />{t("create.desktopToLive")}</span> : null}
        </div>
      </div>
    </div>
  );
}

function Carry() {
  const { t, label } = useTx();
  if (!W.host && !(W.prods && W.prods.length)) return null;
  const hh = W.host ? hostOf(W.host) : null;
  return (
    <div className="s8-carry">
      <span className="small muted">{t("create.carriedIn")}</span>
      {hh ? <span className="s8-cc">{hh.img ? <img src={hh.img} alt="" /> : <Icon n="user" />}<b>{t("create.avatar")}</b><span>{label(hh.name)}</span></span> : null}
      {W.prods && W.prods.length ? (
        <span className="s8-cc">
          <span className="s8-cp">{W.prods.slice(0, 3).map((id) => { const p = prodOf(id)!; return <span key={id} className={`prod-img ${p.img ? "ph" : ""}`} style={{ background: PROD_BG_RGB[p.theme] || "rgb(240, 240, 237)" }}>{p.img ? <img className="pimg" src={p.img} alt="" /> : <Icon n={p.icon} />}</span>; })}</span>
          <b>{t("create.nProducts", { n: W.prods.length })}</b>
        </span>
      ) : null}
    </div>
  );
}
const PROD_BG_RGB: Record<string, string> = { "Home & living": "rgb(243, 235, 224)", Electronics: "rgb(230, 233, 239)", Beauty: "rgb(244, 230, 230)" };

/** 复刻模式标题旁：用的是哪个复刻主播、练到多少了 */
function ClonePill({ id }: { id: string }) {
  const { t, label } = useTx();
  const h = hostOf(id); if (!h) return null;
  const pg = h.status !== "Ready" ? (h as { progress?: number }).progress ?? 0 : null;
  return (
    <span className={`cr-clone ${pg !== null ? "tr" : ""}`} data-train="" title={pg !== null ? t("create.cloneHint") : undefined}>
      <span className="cr-ci">{HOSTIMG[id] ? <img src={HOSTIMG[id]} alt="" /> : <Icon n="user" />}</span>
      <b>{label(h.name)}</b>
      {pg !== null ? <><i className="cr-cb"><i style={{ width: `${pg}%` }} /></i><em className="num">{t("create.trainingN", { n: pg })}</em></> : <em>{t("create.cloneReady")}</em>}
    </span>
  );
}

function CreateModal() {
  useApp();
  const { t, label } = useTx();
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const g = grid.current; if (!resetScroll || !g) return;
    resetScroll = false; g.scrollTop = 0;
    // 已经选好的那张要整张看得见（首页点了某个模板进来）
    const c = g.querySelector(".cm-card.sel"), over = c ? c.getBoundingClientRect().bottom - g.getBoundingClientRect().bottom + 20 : 0;
    if (over > 0) g.scrollTop = over;
  });
  if (!CR) return null;
  const cr = CR;
  const fk = !cr.clone && FKC.kind === "fk";
  const items = crItems();
  ensureSel(items);
  const sel = items.find((i) => i.id === cr.sel);
  const past = items.filter((i): i is Past => i.kind === "past"), pres = items.filter((i) => i.kind === "preset");
  const cta = !sel || sel.kind === "blank" ? t("create.ctaBlank") : sel.kind === "past" ? t("create.ctaPast") : t("create.ctaTpl");
  let mid;
  if (cr.pastAll) {
    const tn = now(), win = cr.range ? cr.range * 86400e3 : 0;
    const list = past.filter((i) => cr.pf === "all" || i.d.platform === cr.pf).filter((i) => !win || i.s.start >= tn - win);
    mid = (
      <>
        <div className="b7-sh">
          <div className="row"><button className="btn xs ghost" onClick={() => pastAll(false)}><Icon n="back" />{t("create.back")}</button><b className="h-card">{t("create.allPast")}</b></div>
          <div className="row s2-filt">
            <Select value={cr.pf} onChange={(v) => { cr.pf = v; resetScroll = true; redrawOverlay(); }} options={[{ v: "all", l: t("create.allPlatforms") }, ...["Shopee", "TikTok"].map((p) => ({ v: p, l: PLAT_NAME(p) }))]} />
            <Select value={cr.range} onChange={(v) => { cr.range = Number(v); resetScroll = true; redrawOverlay(); }} options={([[30, "d30"], [90, "d90"], [0, "all"]] as const).map(([v, l]) => ({ v: String(v), l: t("create.range." + l) }))} />
          </div>
        </div>
        <div className="b7-grid p">{list.length ? list.map((it) => <Card key={it.id} it={it} sel={it.id === cr.sel} />) : <p className="small muted" style={{ gridColumn: "1/-1", padding: "20px 0" }}>{t("create.noPastMatch")}</p>}</div>
      </>
    );
  } else {
    const nPast = past.length;
    const shelfPast = (
      <>
        <div className="b7-sh"><b className="h-card">{t("create.fromLives")}</b><div className="row"><span className="small muted">{nPast ? t(nPast > 1 ? "create.nPastN" : "create.nPast1", { n: nPast }) : t("create.livesShowUp")}</span>{nPast > 4 ? <button className="link small" onClick={() => pastAll(true)}>{t("create.viewAll")}</button> : null}</div></div>
        <div className="b7-grid p">{[items[0]!, ...past.slice(0, 4)].map((it) => <Card key={it.id} it={it} sel={it.id === cr.sel} />)}</div>
      </>
    );
    const shelfTpl = (
      <>
        <div className="b7-sh"><b className="h-card">{t(cr.clone ? "create.cloneTpls" : "create.templates")}</b><div className="cr-cats">{CATS.map((c) => <button key={c} className={c === cr.cat ? "on" : ""} onClick={() => { cr.cat = c; resetScroll = true; redrawOverlay(); }}>{c === "All" ? t("create.catAll") : label(c)}</button>)}</div></div>
        <div className="b7-grid p">{pres.map((it) => <Card key={it.id} it={it} sel={it.id === cr.sel} />)}</div>
      </>
    );
    mid = isOld() && !cr.clone ? <>{shelfPast}{shelfTpl}</> : <>{shelfTpl}{shelfPast}</>;
  }
  // 复刻 D2：先单独一步选哪种直播（两张大卡 + 示意图），下一步才是模板 / 主播和商品
  if (!cr.clone && FKC.step === 1) return (
    <>
      <div className="cm-h"><div className="row cr-hd"><h2>{t("create.title")}</h2></div><button className="btn sm icon ghost" onClick={() => closeOverlay()} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="cms-body fkc-s1w"><KindStep onNext={() => { FKC.step = 2; resetScroll = true; redrawOverlay(); }} /></div>
    </>
  );
  return (
    <>
      <div className="cm-h"><div className="row cr-hd"><h2>{t(cr.clone ? "create.cloneTitle" : "create.title")}</h2>{cr.clone ? <ClonePill id={cr.clone} /> : null}</div><button className="btn sm icon ghost" onClick={dismissOverlay} aria-label={t("common.close")}><Icon n="close" /></button></div>
      <div className="cms-body p">
        {/* 复刻 D2：先选哪种直播；复刻分支换成「主播 → 这位主播的商品视频」 */}
        <div className="cms-mid b7-mid">{!cr.clone ? <KindBar /> : null}<Picker /><div className="cr-grid b7-scroll" ref={grid}>{fk ? <FkBody /> : mid}</div></div>
        <div className="cma-right">
          {fk ? <FkSide cta={crCreateFk} /> : (
            <>
              <Preview it={sel} />
              <div className="cma-info"><Info it={sel} /></div>
              <Carry />
              <div className="cma-cta"><button className="btn primary lg" onClick={() => morph(crCreate)}>{cta}<Icon n="chev" /></button></div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ---------- 动作 ---------- */
const MODAL_CLS = "cm-modal cm-a cm-k cr-modal";
const isOpen = () => { const o = currentOverlay(); return !!o && o.type === "modal" && o.cls === MODAL_CLS; };
function crDraw(top = false) {
  if (top) resetScroll = true;
  // r2 crDraw：弹窗已开就原地换内容，不整页重绘
  if (isOpen()) redrawOverlay(); else openModal(() => <CreateModal />, MODAL_CLS);
}
function crSel(id: string) {
  const cr = CR!;
  cr.sel = id;
  const it = crItems().find((i) => i.id === id);
  if (it && it.kind === "past" && it.d.platform) {   // 选往期：平台、店铺、语言跟着上一场走
    const d = it.d, c = S.conn[d.platform!]; cr.plat = d.platform!;
    cr.shop = d.shop && c ? d.shop : c ? c.shop : "later";
    cr.lang = d.liveLang || shopsOf(d.platform!).find((o) => o.shop === cr.shop)?.lang || cr.lang;
  }
  crDraw();
}
function crPlatSet(k: Platform) {
  const cr = CR!, c = S.conn[k];
  cr.plat = k;
  cr.shop = c ? c.shop : "later";
  cr.lang = c ? shopsOf(k).find((o) => o.shop === c.shop)?.lang || cr.lang : cr.lang;
  crDraw();
}
function s2Connect() {
  const keep = CR!;
  openConnect(keep.plat, (p: Platform, o: ShopOption) => { CR = keep; keep.plat = p; keep.shop = o.shop; keep.lang = o.lang || keep.lang; crDraw(true); });
}
function pastAll(v: boolean) { CR!.pastAll = v; crDraw(true); }

function openFresh() {
  if (!fromDay) s2Date = null;
  fromDay = false;
  W.host = null; W.prods = null;
  s2Reset();
  const items = crItems(); ensureSel(items);
  if (CR!.sel && CR!.sel.startsWith("d:")) crSel(CR!.sel); else crDraw(true);
}
/** 从形象 / 商品页带入主播或商品新建：默认空白房间，免得模板或往期把带进来的盖掉 */
export type CreateOpts = { host?: string; products?: string[] };
export function openCreate(opts: CreateOpts = {}) {
  const host = opts.host ?? null, prods = opts.products ?? null;
  if (!host && !prods) { openFresh(); return; }
  if (host && !prods && isClone(hostOf(host))) {
    // 复刻模式：默认选「保留视频里的背景」
    openFresh(); CR!.clone = host; CR!.sel = "p:" + OWN.id; CR!.cat = "All"; crDraw(true); return;
  }
  openFresh();
  W.host = host; W.prods = prods; CR!.sel = "blank";
  const src: Platform | null = prods ? (S.conn.Shopee ? "Shopee" : S.conn.TikTok ? "TikTok" : null) : null;
  if (src) { const c = S.conn[src]!; CR!.plat = src; CR!.shop = c.shop; CR!.lang = shopsOf(src).find((o) => o.shop === c.shop)?.lang || CR!.lang; }
  crDraw(true);
}
/** 首页新手引导点某个模板：直接打开新建并选中它 */
export function openCreateTpl(id: string) { openFresh(); CR!.sel = "p:" + id; crDraw(true); }
registerAction("tpl", (id) => openCreateTpl(id));
/** 日历点空白日期 → 新建：Shopee 带上预约时间，TikTok 记计划时间 */
export function createFromDay(date: string) { s2Date = date; fromDay = true; openFresh(); }

/* 1.5 商品脚本草稿（v15-s5 draftScript）：带入的商品先起一版 */
const CHANGED: Record<string, string> = { p2: "Price on the shop changed · $58 → $52", p9: "Product page updated · new size 50 ml" };
function setText(s: Script, txt: string) {
  (s as Script & { text?: string }).text = txt;
  const ss = (plain(txt).match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter(Boolean);
  s.open = ss[0] || ""; s.use = ss.length > 2 ? ss[ss.length - 1]! : ""; s.points = ss.slice(1, ss.length > 2 ? -1 : undefined).join(" ");
}
function draftScript(d: Draft, pid: string) {
  const prevAll = d.prevScripts as Record<string, Script> | undefined, prev = prevAll?.[pid];
  if (prev) { d.scripts[pid] = Object.assign({}, prev, { ready: false, carried: true }); if (CHANGED[pid]) d.scripts[pid]!.changed = CHANGED[pid]; delete prevAll![pid]; return; }
  const p = prodOf(pid) as (ReturnType<typeof prodOf> & { local?: boolean; points?: string }) | undefined, base = (SCRIPTS as Record<string, Script>)[pid];
  d.scripts[pid] = base ? Object.assign({ enabled: true, weight: 60, loops: 2, ready: false }, base) : ({ enabled: true, weight: 60, loops: 2, ready: false } as Script);
  if (!base && p) setText(d.scripts[pid]!, p.local && !p.points ? "" : `Let me show you the ${p.name.toLowerCase()}. ${p.points || ""}`.trim());
}
const firstStep = (d: Draft) => { const order = ["avatar", "products", "scripts", "visuals", "interact", "platform"]; const s = order.find((id) => SECS.some((x) => x.id === id) && openSt(secState(d, id).st)); return s || "review"; };

function crCreate() {
  const cr = CR!;
  const it = crItems().find((i) => i.id === cr.sel);
  const { plat, shop, lang, clone } = cr;
  const date = s2Date; s2Date = null;
  const host = W.host, prods = W.prods; W.host = null; W.prods = null;
  // 1.0：建草稿
  let d: Draft;
  if (!it || it.kind === "blank") d = blankDraft({ name: "Untitled live" });
  else if (it.kind === "preset") d = applyPreset(blankDraft({ name: it.p.id === OWN.id ? "Untitled live" : it.p.name }), it.p);
  else {
    const src = it.d, tn = now();
    d = JSON.parse(JSON.stringify(src)) as Draft;
    Object.assign(d, { id: "d" + Math.random().toString(36).slice(2, 8), name: src.name + " (copy)", sessions: [], live: "none", timing: "now", time: "", reviewed: false, created: tn, updated: tn });
    delete d.error; delete d.liveStart;
  }
  d.format = "p";
  if (it && it.kind !== "blank") {
    d.confirmed = {}; if (it.kind === "past") d.copied = true;
    Object.values(d.scripts || {}).forEach((s) => { s.ready = false; });
    // builder3：往期的商品和脚本先存起来，商品清空重选
    if (it.kind === "past") { d.prevFrom = it.d.name; d.prevProducts = [...d.products]; d.prevScripts = JSON.parse(JSON.stringify(d.scripts || {})); setTips(d, it.d.id, Math.max(0, it.d.sessions.indexOf(it.s))); }
    d.products = []; d.scripts = {}; d.sample = false;
  }
  // 1.5：平台、店铺、直播语言按弹窗里选的
  d.platform = plat;
  const o = shop && shop !== "later" && S.conn[plat] ? shopsOf(plat).find((x) => x.shop === shop) : null;
  d.shop = o ? o.shop : null; d.region = o ? o.region : null;
  d.liveLang = lang;
  delete d.planTime;
  let msg: Msg;
  if (it && it.kind === "past") {
    // 从往期新建默认整场带入
    d.products = [...((d.prevProducts as string[]) || [])];
    d.scripts = JSON.parse(JSON.stringify(d.prevScripts || {}));
    Object.values(d.scripts).forEach((s) => { s.carried = true; });
    d.copied = true;
    msg = m("create.toastCarried", { name: it.d.name });
  } else msg = m(!it || it.kind === "blank" ? "create.toastBlank" : "create.toastTpl");
  if (date && plat === "Shopee") { d.timing = "schedule"; d.time = date + "T20:00"; }
  if (date && plat === "TikTok") d.planTime = date + "T20:00";
  if (clone) {
    // 复刻模式：主播就是复刻主播（训练中也先用上，开播要等它练好）
    d.host = clone; d.voice = cloneVoice(clone); d.voiceManual = false;
    d.confirmed = Object.assign({}, d.confirmed, { avatar: true });
    if (it && it.kind !== "past") msg = m("create.toastClone");
    // 会议 6.10：同一套配置，只是默认值不同——有片段的商品先选上（从往期带入、指定了商品的不动）
    const own = [...clipProds(clone)].filter((id) => prodOf(id));
    if (own.length && (!d.products.length || d.sample) && !(prods && prods.length) && (!it || it.kind !== "past")) {
      d.products = []; d.sample = false; d.scripts = {};
      own.slice(0, 8).forEach((id) => { d.products.push(id); draftScript(d, id); });
      msg = m("create.toastCloneN", { n: Math.min(8, own.length) });
    }
  }
  S.drafts.unshift(d);
  save(d);
  closeOverlay(); CR = null;
  go(`#/builder/${d.id}/${firstStep(d)}`);
  // 1.5 第 8 步：带入的主播 / 商品
  if (host || (prods && prods.length)) {
    const bits: Msg[] = [];
    if (host) { d.host = host; d.voice = PAIR[host] || d.voice; bits.push(lb(hostOf(host)!.name)); }
    if (prods && prods.length) {
      d.products = []; d.sample = false; d.scripts = {};
      prods.forEach((id) => { d.products.push(id); if (!d.scripts[id]) draftScript(d, id); });
      bits.push(m("create.nProducts", { n: prods.length }));
    }
    save(d); render();
    msg = m("create.toastWith", { bits: bits.flatMap((b, i) => (i ? [" · ", b] : [b])) });
  }
  toast(msg);
}

/* 复刻 D2：复刻分支建草稿——主播锁定，商品就是挑中的那些视频 */
function crCreateFk() {
  const cr = CR!, hid = FKC.hid, sel = fkcSel(); if (!hid || !sel.length) return;
  const h = hostOf(hid)!;
  const d = blankDraft({ name: `${h.name} · ${isZh() ? "真人讲解直播" : "Host footage live"}` });
  d.format = "p"; d.mode = "fk";
  d.platform = cr.plat;
  const o = cr.shop && cr.shop !== "later" && S.conn[cr.plat] ? shopsOf(cr.plat).find((x) => x.shop === cr.shop) : null;
  d.shop = o ? o.shop : null; d.region = o ? o.region : null; d.liveLang = cr.lang;
  d.host = hid; d.voice = cloneVoice(hid); d.voiceManual = false;
  d.confirmed = { avatar: true };
  d.products = []; d.scripts = {}; d.sample = false;
  sel.forEach(({ pid, vid }) => { d.products.push(pid); draftScript(d, pid); setFk(d, pid, vid); });
  if (s2Date && cr.plat === "Shopee") { d.timing = "schedule"; d.time = s2Date + "T20:00"; }
  s2Date = null;
  S.drafts.unshift(d);
  save(d);
  closeOverlay(); CR = null; fkcReset();
  go(`#/builder/${d.id}/products`);
  toast(m("fkc.toast", { n: sel.length, name: h.name }));
}

registerAction("create", () => openCreate());
registerAction("s2Reuse", (id) => { s2Date = null; s2Reset(); ensureSel(crItems()); crSel("d:" + id); });
registerAction("crCreate", () => { if (CR) morph(crCreate); });
