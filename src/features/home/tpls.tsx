"use client";

/* 模板卡：直播几乎都是竖屏，所以卡片就是 9:16 的直播间本身，选的是什么样，播出来就是什么样。
   总有一张是「正在播」的样子（直播角标、评论、商品卡），悬停到哪张哪张播；点开时画面飞进创建弹窗。 */
import { type CSSProperties, useState } from "react";
import { runAct } from "../../lib/actions";
import { PRESETS, samplesOf } from "../../lib/data";
import { useTx } from "../../lib/i18n";
import { money, prodOf } from "../../lib/model";
import { morphOpen } from "../../lib/morph";
import { S } from "../../lib/store";
import { Room } from "../create/room";

type P = (typeof PRESETS)[number] & { trend?: unknown };
const TOP = ["kitchen", "tech", "beauty", "t-cozy", "t-sale"];
/** 上次卖的类目和其它热门交替着排：第一张就是用得上的，又不会一排全是同一个人；新客按常用的排 */
function order(): P[] {
  const rank = (p: P) => { const i = TOP.indexOf(p.id); return i < 0 ? 99 : i; };
  const l = [...(PRESETS as readonly P[])].sort((a, b) => rank(a) - rank(b));
  const last = S.drafts.filter((d) => d.sessions?.length).sort((a, b) => b.sessions[0]!.start - a.sessions[0]!.start)[0];
  const th = last ? prodOf(last.products[0] || "")?.theme : undefined;
  const mine = l.filter((p) => p.theme === th), other = l.filter((p) => p.theme !== th), out: P[] = [];
  while (mine.length || other.length) { if (mine.length) out.push(mine.shift()!); if (other.length) out.push(other.shift()!); }
  return out;
}

/** 直播间里正在发生的：一条评论、一张商品卡、几颗心 */
function LiveBits({ p }: { p: P }) {
  const { t } = useTx();
  const pr = prodOf(p.products[0]!), c = samplesOf(p.products)[0];
  return (
    <span className="tp-lv" aria-hidden="true" data-no-i18n="1">
      <i className="tp-on">{t("create.live")}</i>
      <span className="tp-h"><i /><i /><i /></span>
      {c ? <span className="tp-c"><b>{c.u}</b>{c.q}</span> : null}
      {pr ? <span className="tp-p">{pr.img ? <img src={pr.img} alt="" /> : null}<span><b>{pr.name}</b><em>{money(pr.price)}</em></span></span> : null}
    </span>
  );
}

/** n：放几张；more：最后加一格「更多模板」 */
export function Tpls({ n = 5, more = true }: { n?: number; more?: boolean }) {
  const { t, label } = useTx();
  const [on, setOn] = useState(0);
  const all = order(), l = all.slice(0, n), rest = all.slice(n);
  const open = (act: string) => (e: React.MouseEvent<HTMLElement>) => morphOpen(e.currentTarget.querySelector('[data-room="card"]'), () => runAct(act));
  return (
    <div className="tp-w">
      <div className={`tp-g${more ? "" : " n3"}`}>
        {l.map((p, i) => (
          <button key={p.id} className={`tp${i === on ? " on" : ""}`} style={{ "--k": i } as CSSProperties} onPointerEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={open(`tpl:${p.id}`)}>
            <span className="tp-i" data-room="card"><Room id={p.scene} fmt="p" host={p.host} /><LiveBits p={p} /></span>
            <span className="tp-t"><b>{label(p.name)}</b><span><i>{label(p.theme)}</i>{p.trend ? <em>{t("create.trending")}</em> : null}</span></span>
          </button>
        ))}
        {more ? (
          <button className="tp more" style={{ "--k": l.length } as CSSProperties} onClick={() => runAct("create")}>
            <span className="tp-i"><span className="tp-fan" aria-hidden="true">{rest.slice(0, 3).map((p, i) => <span key={p.id} style={{ "--i": i - 1 } as CSSProperties}><Room id={p.scene} fmt="p" host={p.host} /></span>)}</span></span>
            <span className="tp-t"><b>{t("home.g.moreTpl")}</b><span>{t("home.g.moreN", { n: all.length })}</span></span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
