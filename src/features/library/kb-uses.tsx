"use client";

/* 资料「用在哪」：知识库四页标题下面一行小字，点开是主播真的会说的话，用的就是这页刚填的内容。
   自己填的部分亮着，系统补的开头压暗；没填就给没填时的样子，不另外写说明 */
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { prodOf } from "../../lib/model";
import { openMenu } from "../../lib/overlay";
import { useVersion } from "../../lib/store";
import { FALLBACK, first2, fromProduct } from "../control/reply";
import { BRAND_LEAD, BRAND_LINE, brandText, kb, kFull, kParts } from "./kb-data";

type Pg = "brand" | "pk" | "faq" | "gk";
type Use = "reply" | "script" | "brk";
const USES: Record<Pg, Use[]> = { brand: ["reply", "brk"], pk: ["script", "reply"], faq: ["reply"], gk: ["reply"] };
const IC: Record<Use, string> = { reply: "chat", script: "text", brk: "radio" };
const VIEWER = "mia_home";

/** q：观众问的；pre：系统补的开头；a：资料里的原话；ok：这页有没有内容可用 */
type Say = { q?: string; pre?: string; a: string; ok: boolean };
const DOC_Q: Array<[RegExp, string]> = [[/ship/i, "How long does shipping take?"], [/return/i, "Can I return it?"], [/pay/i, "How can I pay?"], [/warrant|after/i, "What if it arrives broken?"]];
const back = (q: string, a?: string | null): Say => (a ? { q, pre: `@${VIEWER}, `, a, ok: true } : { q, a: FALLBACK, ok: false });

function sayOf(pg: Pg, u: Use, pid?: string): Say {
  const K = kb();
  if (pg === "brand") {
    const s = brandText();
    return u === "brk" ? (s ? { pre: BRAND_LEAD, a: s, ok: true } : { a: BRAND_LINE, ok: false }) : back("What’s the story behind your brand?", s);
  }
  if (pg === "faq") { const f = K.faq.find((x) => x.auto && x.a.trim()); return back(f?.q || "How long does shipping take?", f?.a); }
  if (pg === "gk") {
    const d = K.docs.find((x) => x.on && x.body.trim());
    return back(d ? DOC_Q.find(([r]) => r.test(d.t))?.[1] || `Can you tell me about ${d.t.toLowerCase()}?` : "Can I return it?", d && first2(d.body));
  }
  const p = pid ? prodOf(pid) : undefined;
  if (!p) return back("Why should I get this one?");
  if (u === "reply") { const r = back("Why should I get this one?", fromProduct(p.id, "Why should I get this one?")); return { ...r, ok: r.ok && kFull(p.id) }; }
  const pts = kParts(p.id).points.slice(0, 2).join(" ");
  return { pre: `Meet the ${p.name.toLowerCase()}. `, a: pts || `${p.variant || "A simple everyday piece"}, made to last.`, ok: !!pts && kFull(p.id) };
}

function UsePop({ pg, u, pid }: { pg: Pg; u: Use; pid?: string }) {
  useVersion();
  const { t } = useTx();
  const s = sayOf(pg, u, pid), p = pid ? prodOf(pid) : undefined;
  return (
    <div className="kn-up">
      <div className="kn-up-h"><b>{t("kb.u." + u)}</b>{p ? <span className="ellipsis" data-no-i18n="1">{p.name}</span> : null}</div>
      {s.q ? <div className="kn-up-q" data-no-i18n="1"><i aria-hidden="true">M</i><span>{s.q}</span></div> : null}
      <div className={`kn-up-a ${s.q ? "" : "solo"} ${s.ok ? "" : "no"}`} data-no-i18n="1">{s.pre ? <em>{s.pre}</em> : null}{s.a}</div>
      <div className={`kn-up-f ${s.ok ? "" : "no"}`}>{t(s.ok ? "kb.u.when." + u : `kb.u.none.${pg === "pk" ? "thin" : u}`)}</div>
    </div>
  );
}

export function Uses({ pg, pid }: { pg: Pg; pid?: string }) {
  const { t } = useTx();
  return (
    <span className="kn-uses">
      <span>{t("kb.u.t")}</span>
      {/* 一个开着时点另一个，直接切过去（不让外面的点击把新开的也关掉） */}
      {USES[pg].map((u) => (
        <button key={u} className="kn-use" aria-haspopup="dialog" onClick={(e) => { e.nativeEvent.stopImmediatePropagation(); openMenu(e.currentTarget, [], { start: true, cls: "kn-um", body: () => <UsePop pg={pg} u={u} pid={pid} /> }); }}>
          <Icon n={IC[u]} />{t("kb.u." + u)}
        </button>
      ))}
    </span>
  );
}
