"use client";

/* ④ 互动与问答（原型 v15-s6 第 1–2 节，tidy 把回复方式说明换成了短句）
   回复方式、主动引导、本场问答（搜索 / 新建 / 按商品生成 / 导入，行内展开编辑）、回答规范 */
import { useEffect } from "react";
import { Icon } from "../../components/icon";
import { INTERACTION_MODES, qaSeed, samplesOf, SCRIPTS } from "../../lib/data";
import { m, useTx } from "../../lib/i18n";
import { cloneOn, prodOf, qaPick } from "../../lib/model";
import { runAct } from "../../lib/actions";
import { closeOverlay, openMenu, openModal, redrawOverlay, toast } from "../../lib/overlay";
import { go } from "../../lib/router";
import { render, repaint, save, useApp, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { cur, reduceM } from "./core";
import { CloseX, Head, PImg, Sw } from "./ui";
import { ClipCell } from "../builder/art";
import { ProdPick } from "./prod-pick";
import { fillKnow } from "./basis";
import { downloadCsv, kb, kFull } from "../library/kb-data";

/* ---------- 本场问答数据（与中控台的自动回复共用 d.qa / d.rules） ---------- */
/** a = 回复（主播在直播里说的话）；pub = 公屏回复（评论区里的文字，选填） */
export type Qa = { id: string; q: string; sim: string[]; a: string; pub?: string; prods: string[]; bag: string; src?: string; clip?: string };
type Rules = { repeat: boolean; name: boolean; fallback: string; cut: "pause" | "now" };
const LIB = [
  { q: "What is your return policy?", a: "You can return unused items within 14 days. Just message us in the shop chat." },
  { q: "Which payment methods can I use?", a: "Every payment method in the app works, including cash on delivery where available." },
  { q: "Do you offer gift wrapping?", a: "Yes. Add a note at checkout and we’ll wrap it for free." },
  { q: "Is there a warranty?", a: "Every item has a 12-month warranty against defects." },
  { q: "Do you ship internationally?", a: "We ship within the region for now. More countries are coming soon." },
  { q: "How do I track my order?", a: "You’ll get a tracking link in the app as soon as it ships." },
  { q: "Is shipping free?", a: "Shipping is free on orders over $40." },
];
const XLQ = [{ q: "Is the glaze food safe?", sim: "Safe for food?", a: "Yes, all our glazes are lead-free and food safe." }, { q: "Can I order in bulk?", sim: "", a: "Yes. Message us for orders of 10 or more." }, { q: "Do you have a store in Singapore?", sim: "Physical shop?", a: "We’re online only for now, which keeps prices low." }, { q: "Is the towel pre-washed?", sim: "", a: "", err: 1 }];
const qid = () => "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
/** 示例：运费那条问答带一句公屏回复，演示「口播 + 评论区文字」两种回复（中控的示例弹幕里有人问运费） */
const PUB0 = "Delivery takes 3–5 working days 🚚";
export function qaOf(d: Draft): Qa[] {
  const x = d as Draft & { qa?: Qa[] };
  if (!x.qa) { const sd = qaSeed(d.products), on = (i: number) => !!sd.qp[i] && d.products.includes(sd.qp[i]!); x.qa = d.products.length ? sd.c.map((c, i) => ({ id: "q" + i, q: c.q, sim: (sd.sim[i] || []).slice(), a: c.a, pub: /shipping/i.test(c.q) ? PUB0 : undefined, prods: on(i) ? [sd.qp[i]!] : [], bag: on(i) && i === 0 ? sd.qp[i]! : "", src: "lib" })) : []; }
  return x.qa;
}
const RULES0: Rules = { repeat: true, name: true, fallback: "Good question! Let me check and come back to you.", cut: "pause" };
/** 始终返回同一个对象（只补缺省值），否则渲染中途再调一次会换掉对象，点开关改到的是旧的那份 */
export const rulesOf = (d: Draft): Rules => { const x = d as Draft & { rules?: Rules }; x.rules = Object.assign(x.rules || ({} as Rules), { ...RULES0, ...x.rules }); return x.rules; };
export const compose = (d: Draft, u: string, q: string, a: string) => { const r = rulesOf(d); return `${r.name ? "@" + u + ", " : ""}${r.repeat ? `you asked “${q}”${/[?!.]$/.test(q.trim()) ? "" : "."} ` : ""}${a}`; };
const pname = (pid: string) => prodOf(pid)?.name || "";

const S6 = { did: null as string | null, fold: { qa: true, rules: false } as Record<string, boolean>, q: "", ed: null as string | null };
export const s6 = S6;
/* 主动互动：与旧版「主动引导」一致——观众有这些动作时主播自动回应（平台能力开放，Shopee 暂不支持进场问候） */
export const GUIDES = [
  { k: "welcome", ev: 1 },
  { k: "follow" },
  { k: "like" },
  { k: "cart" },
  { k: "detail" },
];
/** 开着的主动互动，用「 · 」连起来（检查页、复盘用） */
export const promptsText = (d: Draft, t: (k: string) => string) => {
  if (d.guidesOn === false) return t("launch.rv.promptsOff");
  const on = GUIDES.filter((g) => !(g.ev && d.platform === "Shopee") && d.guides[g.k]).map((g) => t(`scripts.ia.g_${g.k}`));
  return on.length ? on.join(" · ") : t("launch.rv.promptsOff");
};
const MODE_DESC: Record<string, string> = { off: "descOff", qa: "descQa", qa_ai: "descQaAi", ai: "descAi" };

/** 本场问答没匹配上时，AI 回答会用到的知识（知识库四页），点了去对应页面补 */
function KnowStrip({ d }: { d: Draft }) {
  const { t } = useTx();
  const K = kb(), pk = d.products.filter((p) => !d.sample && kFull(p)).length, brand = !!(K.brand.story || K.brand.line);
  // 会议议题 2.3：商品资料只在太少时提醒（提醒色），够了就是一个普通的依据
  const thin = d.sample ? 0 : d.products.length - pk;
  const items: Array<[string, string, string, boolean, boolean?]> = [
    ["chat", "#/kb/faq", t("scripts.ia.kFaq", { n: K.faq.filter((f) => f.auto && f.a.trim()).length }), K.faq.some((f) => f.auto && f.a.trim())],
    ["box", "#/kb/pk", thin ? t("scripts.ia.kPkThin", { n: thin }) : t("scripts.ia.kPk", { n: pk, total: d.products.length }), pk > 0, thin > 0],
    ["book", "#/kb/gk", t("scripts.ia.kGk", { n: K.docs.filter((x) => x.on).length }), K.docs.some((x) => x.on)],
    ["store", "#/kb/brand", t(brand ? "scripts.ia.kBrand" : "scripts.ia.kBrandNo"), brand],
  ];
  return (
    <div className="s6-know">
      <span className="small muted">{t("scripts.ia.kUses")}</span>
      {items.map(([ic, href, l, ok, warn]) => (warn
        ? <button key={href} className="s6-kc thin" onClick={(e) => openMenu(e.currentTarget, [
          { label: <span className="s5-mi"><Icon n="sparkle" /><span>{t("scripts.ia.kFillN", { n: thin })}</span></span>, on: () => { fillKnow(d.products.filter((p) => !kFull(p))); } },
          { label: <span className="s5-mi"><Icon n="external" /><span>{t("scripts.ia.kOpenPk")}</span></span>, on: () => go(href) },
        ])}><Icon n="alert" /><span>{l}</span><Icon n="chevd" /></button>
        : <a key={href} className={`s6-kc ${ok ? "" : "none"}`} href={href}><Icon n={ic} /><span>{l}</span></a>))}
    </div>
  );
}

function Fold({ k, ic, title, sub, cls, children }: { k: string; ic: string; title: React.ReactNode; sub: React.ReactNode; cls?: string; children: React.ReactNode }) {
  const on = !!S6.fold[k];
  return (
    <div className={`card s6-fold ${on ? "open" : ""} ${cls || ""}`}>
      <button className="s6-fh" aria-expanded={on} onClick={() => { S6.fold[k] = !S6.fold[k]; repaint(); }}><span className="s6-fi"><Icon n={ic} /></span><span className="grow"><b>{title}</b><span className="small muted">{sub}</span></span><span className="s6-fc"><Icon n="chevd" /></span></button>
      <div className="s6-fb"><div className="s6-fbi">{children}</div></div>
    </div>
  );
}

export function InteractSection({ d }: { d: Draft; view?: string }) {
  useApp();
  const { t, label } = useTx();
  if (S6.did !== d.id) { S6.did = d.id; S6.ed = null; S6.q = ""; }
  const md = d.interaction, qa = qaOf(d), r = rulesOf(d), pf = d.platform;
  const gOn = d.guidesOn !== false;
  const gl = GUIDES.filter((g) => !(g.ev && pf === "Shopee"));
  const sub = md === "off" ? t("scripts.ia.subOff") : !qa.length ? t(md === "qa" ? "scripts.ia.subEmptyQa" : "scripts.ia.subEmpty") : md === "ai" ? t("scripts.ia.subAi") : t("scripts.ia.subN", { n: qa.length, k: qa.filter((e) => e.prods.length).length });
  const ql = qa.filter((e) => !S6.q || [e.q, e.a, ...e.sim].join(" ").toLowerCase().includes(S6.q.toLowerCase()));
  const sample = samplesOf(d.products)[0]!;
  const off = md === "off";
  const setMode = (id: string) => { d.interaction = id; save(d); render(); };
  const rule = (k: "repeat" | "name") => { r[k] = !r[k]; save(d); render(); };
  const rulesSub = [r.repeat && t("scripts.ia.repeat"), r.name && t("scripts.ia.sayName"), t(r.cut === "now" ? "scripts.ia.cutNow" : "scripts.ia.cutPause")].filter(Boolean).join(" · ");
  const newQa = () => { const e: Qa = { id: qid(), q: "", sim: [], a: "", prods: [], bag: "", src: "own" }; qaOf(d).unshift(e); save(d); S6.q = ""; S6.fold.qa = true; edit(e.id); };
  return (
    <>
      <Head title={label("Interactions & Q&A")} desc={t("scripts.ia.desc")} />
      <div className="s6-ia">
        <div className="s6-modes">
          {INTERACTION_MODES.map((x) => (
            <button key={x.id} className="option s6-mo" role="radio" aria-checked={md === x.id} onClick={() => setMode(x.id)}><span className="radio" />
              <div className="grow"><div className="row"><b>{label(x.name)}</b>{(x as { rec?: boolean }).rec ? <span className="tag">{t("scripts.ia.recommended")}</span> : null}</div><div className="small muted" style={{ marginTop: 2 }}>{t("scripts.ia." + MODE_DESC[x.id])}</div></div></button>
          ))}
        </div>
        {md === "qa_ai" || md === "ai" ? <KnowStrip d={d} /> : null}
        <div className="card pad s6-gd">
          <div className="between"><div><b className="h-card">{t("scripts.ia.prompts")}</b><div className="small muted">{t("scripts.ia.promptsSub")}</div></div><Sw on={gOn} label={t("scripts.ia.prompts")} onClick={() => { d.guidesOn = d.guidesOn === false; save(d); render(); }} /></div>
          <div className={`s6-gl ${gOn ? "" : "off"}`} style={{ ["--n" as string]: gl.length }}>
            {gl.map((g) => (
              <div key={g.k} className="s6-gr"><div><b>{t(`scripts.ia.g_${g.k}`)}</b></div>
                <Sw on={!!d.guides[g.k]} label={t(`scripts.ia.g_${g.k}`)} disabled={!gOn} onClick={() => { d.guides[g.k] = !d.guides[g.k]; save(d); render(); }} /></div>
            ))}
          </div>
        </div>
        <Fold k="qa" ic="chat" title={<>{`${t("scripts.ia.qaTitle")} `}<i className="num s6-n">{qa.length}</i></>} sub={sub} cls={off ? "dim" : ""}>
          <div className="s6-qt">
            <div className="search s6-qs"><Icon n="search" /><input className="input" placeholder={t("scripts.ia.searchQ")} value={S6.q} onChange={(e) => { S6.q = e.target.value; render(); }} /></div><span className="grow" />
            <button className="btn sm" onClick={() => openGen()}><Icon n="sparkle" />{t("scripts.ia.gen")}</button>
            <button className="btn sm" onClick={() => openImp()}><Icon n="upload" />{t("scripts.ia.import")}</button>
            <button className="btn sm primary" onClick={newQa}><Icon n="plus" />{t("scripts.ia.new")}</button>
          </div>
          <div className="s6-ql">{ql.length ? ql.map((e) => <QaRow key={e.id} d={d} e={e} />) : <p className="small muted s6-empty">{qa.length ? t("scripts.ia.noMatch") : sub}</p>}</div>
        </Fold>
        <Fold k="rules" ic="shield" title={t("scripts.ia.rules")} sub={rulesSub} cls={off ? "dim" : ""}>
          <div className="s6-rl">
            <div className="s6-gr"><b>{t("scripts.ia.repeat")}</b><Sw on={r.repeat} onClick={() => rule("repeat")} /></div>
            <div className="s6-gr"><b>{t("scripts.ia.sayName")}</b><Sw on={r.name} onClick={() => rule("name")} /></div>
            <div className="s6-gr"><div><b>{t("scripts.ia.cut")}</b><div className="small muted">{t(r.cut === "now" ? "scripts.ia.cutNowSub" : "scripts.ia.cutPauseSub")}</div></div>
              <span className="seg sm">{(["pause", "now"] as const).map((k) => <button key={k} aria-pressed={r.cut === k} onClick={() => { r.cut = k; save(d); render(); }}>{t(k === "now" ? "scripts.ia.cutNow" : "scripts.ia.cutPause")}</button>)}</span></div>
            <div className="s6-say"><span className="s6-sl"><Icon n="chat" />{t("scripts.ia.soundsLike")}</span><p data-no-i18n="1">{compose(d, sample.u, sample.q, sample.a)}</p></div>
            <div className="field"><label>{t("scripts.ia.fallback")}</label><input className="input" value={r.fallback} data-no-i18n="1" maxLength={140} onChange={(e) => { r.fallback = e.target.value; save(d); repaint(); }} /><span className="s6-hint">{t("scripts.ia.fallbackHint")}</span></div>
            <div className="s6-gr s6-p2"><div><b>{t("scripts.ia.freq")}</b><div className="small muted">{t("scripts.ia.freqSub")}</div></div><em className="s5-p2">{t("scripts.phase2")}</em></div>
            <div><button className="btn sm ghost" onClick={() => { (d as Draft & { rules?: Rules }).rules = { ...RULES0 }; save(d); render(); toast(m("scripts.ia.restored")); }}><Icon n="refresh" />{t("scripts.ia.restore")}</button></div>
          </div>
        </Fold>
      </div>
    </>
  );
}
export function edit(id: string | null) {
  S6.ed = id || null; render();
  if (id) setTimeout(() => {
    const r = document.querySelector(`[data-qid="${id}"]`);
    if (r) { r.scrollIntoView({ block: "nearest", behavior: reduceM() ? "auto" : "smooth" }); const i = r.querySelector<HTMLInputElement>("[data-s6f=q]"); if (i && !i.value) i.focus(); }
  }, 30);
}

function QaRow({ d, e }: { d: Draft; e: Qa }) {
  const { t } = useTx();
  const vis = (d.vis as { qa?: Record<string, unknown> } | undefined)?.qa?.[e.id];
  const open = S6.ed === e.id;
  return (
    <div className={`s6-qr ${open ? "ed" : ""}`} data-qid={e.id}>
      <button className="s6-qh" onClick={() => edit(open ? null : e.id)}>
        <span className="s6-qq"><b data-no-i18n="1">{e.q || <i className="muted">{t("scripts.ia.newQ")}</i>}</b><span className="s6-qa"><Icon n="mic" /><span data-no-i18n="1">{e.a || "—"}</span></span></span>
        <span className="s6-qm">
          {e.sim.length ? <span className="s6-ch">{t("scripts.ia.ways", { n: e.sim.length })}</span> : null}
          {e.pub ? <span className="s6-ch" title={e.pub}><Icon n="chat" />{t("scripts.ia.pubChip")}</span> : null}
          <span className="s6-ch"><Icon n="box" /><span data-no-i18n={e.prods.length ? "1" : undefined}>{e.prods.length ? (e.prods.length > 1 ? t("scripts.pp.nSel", { n: e.prods.length }) : pname(e.prods[0]!)) : t("scripts.chipAll")}</span></span>
          {e.bag ? <span className="s6-ch b"><Icon n="bag" />{t("scripts.ia.showsBag")}</span> : null}
          {vis ? <span className="s6-ch v"><Icon n="layers" />{t("scripts.chipVisuals")}</span> : null}
        </span>
        <span className="s6-qc2"><Icon n="chevd" /></span>
      </button>
      {open ? <QaEd d={d} e={e} /> : null}
    </div>
  );
}
function QaEd({ d, e }: { d: Draft; e: Qa }) {
  const { t } = useTx();
  const vis = (d.vis as { qa?: Record<string, unknown> } | undefined)?.qa?.[e.id];
  // 被问到时播哪段：按问题自动挑（或手动指定过的），挑不到接着播当前画面
  const pk = cloneOn(d) ? qaPick(d, e.id) : null, qc = pk ? (pk.c ? [pk.c] : []) : null;
  const sv = () => save(d);
  return (
    <div className="s6-qe">
      <div className="s6-qe-m">
        <div className="field"><label>{t("scripts.ia.question")}</label><input className="input" value={e.q} data-s6f="q" data-no-i18n="1" maxLength={120} onChange={(x) => { e.q = x.target.value; sv(); repaint(); }} /></div>
        <div className="field"><label>{t("scripts.ia.otherWays")}</label>
          <div className="s6-sims">{e.sim.map((s, i) => <span key={i} className="s6-sim" data-no-i18n="1">{s}<button aria-label={t("scripts.remove")} onClick={() => { e.sim.splice(i, 1); sv(); render(); }}><Icon n="close" /></button></span>)}
            <input className="s6-simi" placeholder={t("scripts.ia.simPh")} data-s6sim="1" data-no-i18n="1" onKeyDown={(x) => {
              if (x.key !== "Enter") return; x.preventDefault(); const v = x.currentTarget.value.trim();
              if (v && !e.sim.includes(v)) { e.sim.push(v); x.currentTarget.value = ""; sv(); render(); setTimeout(() => document.querySelector<HTMLInputElement>("[data-s6sim]")?.focus(), 0); }
            }} /></div></div>
        <div className="field"><label>{t("scripts.ia.reply")}<span className="s6-lt"><Icon n="mic" />{t("scripts.ia.replyTag")}</span></label><textarea className="input" rows={3} data-s6f="a" data-no-i18n="1" maxLength={300} placeholder={t("scripts.ia.replyPh")} value={e.a} onChange={(x) => { e.a = x.target.value; sv(); repaint(); }} /></div>
        <div className="field"><label>{t("scripts.ia.publicReply")}<span className="s6-lt"><Icon n="chat" />{t("scripts.ia.publicTag")}</span></label><textarea className="input" rows={2} data-no-i18n="1" maxLength={150} placeholder={t("scripts.ia.publicPh")} value={e.pub || ""} onChange={(x) => { e.pub = x.target.value; sv(); repaint(); }} /><span className="s6-hint"><Icon n="info" />{t("scripts.ia.publicHint")}</span></div>
      </div>
      <div className="s6-qe-s">
        <div className="s6-g2">
          <div className="field"><label>{t("scripts.ia.appliesTo")}</label>
            <ProdPick multi ids={d.products} value={e.prods} empty={t("scripts.chipAll")} onChange={(v) => { e.prods = v; sv(); }} /></div>
          <div className="field"><label>{t("scripts.ia.showBag")}</label>
            <ProdPick ids={d.products} value={e.bag ? [e.bag] : []} empty={t("scripts.ia.noBag")} onChange={(v) => { e.bag = v[0] || ""; sv(); }} />
            {qc ? <div className="field"><label>{t("scripts.colClip")}</label><ClipCell d={d} cs={qc} cls="s6-ck" none={t("scripts.ia.keepsCurrent")} meta={pk?.how === "ask" ? t("scripts.ia.clipMine") : t("scripts.ia.clipAuto")} on={() => runAct("clipBind:q:" + e.id)} /></div> : null}
          </div>
        </div>
        <div className="s6-qv"><span className="s6-qvi"><Icon n="layers" /></span><span className="grow"><b>{t("scripts.ia.qaVisuals")}</b><span className="small muted">{vis ? t("scripts.chipVisuals") : t("scripts.ia.defaultLook")}</span></span><button className="btn sm ghost" onClick={() => runAct("s4Open:qa:" + e.id)}><Icon n="wand" />{t("scripts.ia.editStudio")}</button></div>
      </div>
      <div className="s6-qf"><button className="btn sm ghost danger" onClick={() => { d.qa = qaOf(d).filter((x) => x.id !== e.id); if (S6.ed === e.id) S6.ed = null; sv(); render(); toast(m("scripts.ia.deleted")); }}><Icon n="trash" />{t("scripts.ia.delete")}</button><span className="grow" /><button className="btn sm primary" onClick={() => edit(null)}>{t("scripts.ba.doneBtn")}</button></div>
    </div>
  );
}

/* ---------- 按商品生成 / 导入 ---------- */
type GenRow = { pid: string; q: string; a: string; on: boolean };
let GEN: { st: number; rows: GenRow[]; first: boolean; draw?: number } = { st: 0, rows: [], first: true, draw: 0 };
function addQa(list: Array<{ q: string; a: string; sim?: string | string[]; pid?: string }>, src: string) {
  const d = cur()!, qa = qaOf(d);
  list.forEach((r) => qa.push({ id: qid(), q: r.q, sim: r.sim ? (Array.isArray(r.sim) ? r.sim : [r.sim]) : [], a: r.a, prods: r.pid ? [r.pid] : [], bag: "", src }));
  save(d); closeOverlay(); S6.fold.qa = true; render(); toast(m("scripts.ia.addedN", { n: list.length }));
}
export function openGen() {
  const d = cur()!, have = qaOf(d).map((e) => e.q.toLowerCase());
  GEN = { st: 1, rows: [], first: true }; openModal(() => <Gen />, "s6-genm");
  setTimeout(() => {
    d.products.slice(0, 6).forEach((pid) => {
      const p = prodOf(pid)!, b = SCRIPTS[pid as keyof typeof SCRIPTS], n = p.name.toLowerCase();
      [{ q: `What is the ${n} made of?`, a: b ? b.points : p.points || `${p.variant || "Quality materials"}, made to last.` }, { q: `How do I care for the ${n}?`, a: b && b.use ? b.use : "Wipe it clean with a soft cloth." }]
        .forEach((x) => { if (!have.includes(x.q.toLowerCase()) && GEN.rows.length < 8) GEN.rows.push({ pid, on: true, ...x }); });
    });
    GEN.st = 2; redrawOverlay();
  }, reduceM() ? 30 : 1000);
}
function Gen() {
  useVersion();
  const { t } = useTx();
  const n = GEN.st === 2 ? GEN.rows.filter((r) => r.on).length : 0;
  return (
    <>
      <div className="modal-h"><div><h2 style={{ fontSize: 18 }}>{t("scripts.ia.gen")}</h2><p className="small muted" style={{ marginTop: 4 }}>{t("scripts.ia.genSub")}</p></div><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b">{GEN.st === 1 ? <><div className="s6-gen"><span className="s5-spin" />{t("scripts.ia.genRun")}</div>{[0, 1, 2, 3].map((i) => <i key={i} className="s6-sk" />)}</> : (
        <div key={GEN.draw} className="s6-gl2 stag">{GEN.rows.map((r, i) => <div key={i} className={`s6-gi pick ${r.on ? "on" : ""}`} style={{ ["--k" as string]: i }} {...rowPick(r.on, () => { r.on = !r.on; GEN.draw = (GEN.draw || 0) + 1; redrawOverlay(); })}><span className={`s5-cb ${r.on ? "on" : ""}`}><Icon n="check" /></span><PImg p={prodOf(r.pid)} cls="s5-pi sm" /><div className="grow"><b data-no-i18n="1">{r.q}</b><span data-no-i18n="1">{r.a}</span></div></div>)}</div>
      )}</div>
      <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" disabled={!(GEN.st === 2 && n)} onClick={() => addQa(GEN.rows.filter((r) => r.on), "ai")}>{t("scripts.ia.addQ", { n })}</button></div>
    </>
  );
}
const IMP = { src: "lib", sel: [] as number[], xl: 0, anim: false, n: 0 };
/** 整行都能点：鼠标点、空格和回车都切换勾选 */
const rowPick = (on: boolean, flip: () => void) => ({ role: "checkbox", "aria-checked": on, tabIndex: 0, onClick: flip, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } } });
/** 问答导入模板：问题、相似问法（多个用 | 分开）、回复 */
const qaTemplate = () => downloadCsv("qa-import-template.csv", [["question", "other_ways", "reply"], ["Is the glaze food safe?", "Safe for food? | Is it lead-free?", "Yes, all our glazes are lead-free and food safe."]]);
export function openImp() { Object.assign(IMP, { src: "lib", sel: [], xl: 0, anim: false }); openModal(() => <Imp />, "s6-impm"); }
function Imp() {
  useVersion();
  const { t } = useTx();
  const d = cur(); const anim = IMP.anim;
  useEffect(() => { IMP.anim = false; });
  if (!d) return null;
  const have = qaOf(d).map((e) => e.q);
  const n = IMP.src === "lib" ? IMP.sel.length : IMP.xl === 2 ? XLQ.filter((r) => !r.err).length : 0;
  const can = LIB.map((r, i) => (have.includes(r.q) ? -1 : i)).filter((i) => i >= 0), all = can.length > 0 && can.every((i) => IMP.sel.includes(i));
  const lib = <div className="s6-gl2">
    {can.length ? <div className={`s6-all ${all ? "on" : ""}`} {...rowPick(all, () => { IMP.sel = all ? [] : can.slice(); redrawOverlay(); })}><span className={`s5-cb ${all ? "on" : IMP.sel.length ? "some" : ""}`}><Icon n="check" /></span><b>{t("scripts.ia.allN", { n: can.length })}</b>{IMP.sel.length ? <span className="small muted">{t("scripts.ia.selN", { n: IMP.sel.length })}</span> : null}</div> : null}
    {LIB.map((r, i) => { const had = have.includes(r.q), on = IMP.sel.includes(i); return (
    <div key={i} className={`s6-gi ${had ? "had" : "pick"} ${on ? "on" : ""}`} {...(had ? {} : rowPick(on, () => { IMP.sel = on ? IMP.sel.filter((x) => x !== i) : [...IMP.sel, i]; redrawOverlay(); }))}><span className={`s5-cb ${had || on ? "on" : ""} ${had ? "dis" : ""}`}><Icon n="check" /></span>
      <div className="grow"><b data-no-i18n="1">{r.q}</b><span data-no-i18n="1">{r.a}</span></div>{had ? <span className="small muted">{t("scripts.ia.added")}</span> : null}</div>
  ); })}</div>;
  const xl = IMP.xl === 0 ? <><button className="s5-drop s6-drop" onClick={() => { IMP.xl = 1; redrawOverlay(); setTimeout(() => { IMP.xl = 2; redrawOverlay(); }, reduceM() ? 30 : 900); }}><Icon n="upload" /><b>{t("scripts.ia.dropXl")}</b><span className="small muted">{t("scripts.ia.cols")}</span></button><p className="small muted s6-tpl">{t("scripts.ia.tplHint")}<button className="link small" onClick={() => { qaTemplate(); toast(m("library.imp.tplToast")); }}><Icon n="download" />{t("library.imp.tpl")}</button></p></>
    : IMP.xl === 1 ? <div className="s5-parse"><span className="s5-spin" />{t("scripts.ia.readingFile")}</div>
    : <div className="s6-xt"><div className="s6-xh"><span>{t("scripts.ia.question")}</span><span>{t("scripts.ia.otherWays")}</span><span>{t("scripts.ia.reply")}</span><span /></div>
      {XLQ.map((r, i) => <div key={i} className={`s6-xr ${r.err ? "err" : ""}`} data-no-i18n="1"><span>{r.q}</span><span>{r.sim || "—"}</span><span>{r.a || "—"}</span><span>{r.err ? <i className="s6-xe"><Icon n="alert" />{t("scripts.ia.missingReply")}</i> : <Icon n="check" />}</span></div>)}</div>;
  return (
    <>
      <div className="modal-h"><h2 style={{ fontSize: 18 }}>{t("scripts.ia.import")}</h2><CloseX onClick={() => closeOverlay()} label={t("common.close")} /></div>
      <div className="modal-b"><div className="seg sm" style={{ marginBottom: 14 }}><button aria-pressed={IMP.src === "lib"} onClick={() => { IMP.src = "lib"; IMP.anim = true; IMP.n++; redrawOverlay(); }}><Icon n="book" />{t("scripts.ia.lib")}</button><button aria-pressed={IMP.src === "xl"} onClick={() => { IMP.src = "xl"; IMP.anim = true; IMP.n++; redrawOverlay(); }}><Icon n="upload" />{t("scripts.ia.fromXl")}</button></div>
        {/* 原型每次切来源都重建这块，动画每次都播：用 key 换新节点 */}
        <div key={IMP.n} className={`s6-impb ${anim ? "anim" : ""}`}>{IMP.src === "lib" ? lib : xl}</div></div>
      <div className="modal-f"><button className="btn" onClick={() => closeOverlay()}>{t("common.cancel")}</button><button className="btn primary" disabled={!n} onClick={() => addQa(IMP.src === "lib" ? IMP.sel.map((i) => LIB[i]!) : XLQ.filter((r) => !r.err), IMP.src === "lib" ? "lib" : "excel")}>{t("scripts.ia.addQ", { n })}</button></div>
    </>
  );
}
