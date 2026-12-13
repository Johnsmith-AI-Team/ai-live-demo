"use client";

/* 会议议题 2：商品知识是话术和直播回答的依据。
   话术编辑器顶上一行「依据 商品知识 · N 条」，点开只读浮层（卖点、规格、问答）；改要去商品库，改了所有直播都用新的。
   只在资料太少时变成提醒色，给「AI 补全资料」。 */
import { Icon } from "../../components/icon";
import { m, useTx } from "../../lib/i18n";
import { closeMenu, openMenu, toast } from "../../lib/overlay";
import { render, save, useVersion } from "../../lib/store";
import { kCount, kFill, kFull, kParts } from "../library/kb-data";
import { openProd } from "../library/prod-drawer";

/** 资料补全（浮层、AI 帮写弹窗、开播前检查共用） */
export function fillKnow(pids: string[]) {
  const n = pids.filter((p) => kFill(p)).length;
  if (n) { save(); render(); toast(m("scripts.kb.filled", { n })); }
  return n;
}

function BasisPop({ pid }: { pid: string }) {
  useVersion();
  const { t } = useTx();
  const k = kParts(pid), thin = !kFull(pid);
  let i = 0;
  const li = (x: string, key: string) => <li key={key} style={{ ["--i" as string]: i++ }} data-no-i18n="1">{x}</li>;
  const grp = (title: string, body: React.ReactNode) => <div className="kb-pg"><span className="kb-pk">{title}</span>{body}</div>;
  return (
    <div className="kb-pop">
      <div className="kb-ph"><Icon n="book" /><b className="grow">{t("scripts.kb.title")}</b><span className="small muted">{t("scripts.kb.shared")}</span></div>
      {thin ? <div className="kb-thin"><Icon n="alert" /><span>{t("scripts.kb.thinD")}</span></div> : null}
      <div className="kb-pb">
        {k.points.length ? grp(t("scripts.kb.points"), <ul className="kb-ul">{k.points.slice(0, 5).map((x, j) => li(x, "p" + j))}</ul>) : null}
        {k.specs.length ? grp(t("scripts.kb.specs"), <ul className="kb-ul sp">{k.specs.map((x, j) => li(x, "s" + j))}</ul>) : null}
        {k.qa.length ? grp(t("scripts.kb.qa"), <ul className="kb-ul qa">{k.qa.slice(0, 3).map((x, j) => <li key={"q" + j} style={{ ["--i" as string]: i++ }} data-no-i18n="1"><b>{x.q}</b><span>{x.a}</span></li>)}</ul>) : null}
      </div>
      <div className="kb-pf">
        <button className="btn sm ghost" onClick={() => { closeMenu(); openProd(pid, "know"); }}>{t("scripts.kb.edit")}<Icon n="chev" /></button>
        <span className="grow" />
        {thin ? <button className="btn sm primary" onClick={() => fillKnow([pid])}><Icon n="sparkle" />{t("scripts.kb.fill")}</button> : null}
      </div>
    </div>
  );
}

/** 编辑器顶上那一行里的「依据」 */
export function Basis({ pid }: { pid: string }) {
  const { t } = useTx();
  const thin = !kFull(pid);
  return (
    <button className={`kb-chip ${thin ? "thin" : ""}`} onClick={(e) => openMenu(e.currentTarget, [], { cls: "kb-menu", body: () => <BasisPop pid={pid} /> })}>
      <Icon n="book" />{thin ? t("scripts.kb.thin") : t("scripts.kb.chip", { n: kCount(pid) })}<Icon n="chevd" />
    </button>
  );
}
