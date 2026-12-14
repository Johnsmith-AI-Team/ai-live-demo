"use client";

/* 这场怎么说话：称呼观众 + 语气。它只在写话术时起作用，所以放在「话术」这一步，不放品牌资料。
   每场单独存（d.talk）；没设过就沿用上一次的（记在 kb().brand 里，老数据也接得上）。AI 帮写、批量帮写都按它写开场和收尾 */
import { Icon } from "../../components/icon";
import { useTx } from "../../lib/i18n";
import { closeMenu, openMenu } from "../../lib/overlay";
import { repaint, save, useVersion } from "../../lib/store";
import type { Draft } from "../../lib/types";
import { Opts } from "../library/kb-brand";
import { CALLS, CUSTOM, kb, TONES } from "../library/kb-data";
import { cur } from "./core";

export type Talk = { call: string; tone: string; callX?: string; toneX?: string };
export function talkOf(d: Draft): Talk {
  const x = (d as { talk?: Talk }).talk;
  if (x) return x;
  const b = kb().brand;
  return { call: b.call, tone: b.tone, callX: b.callX, toneX: b.toneX };
}
export const callWord = (k: Talk) => (k.call === CUSTOM ? (k.callX || "").trim() || "everyone" : k.call);
function setTalk(d: Draft, fn: (k: Talk) => void) {
  const k = { ...talkOf(d) };
  fn(k);
  (d as { talk?: Talk }).talk = k;
  Object.assign(kb().brand, k);
  save(d); repaint();
}

/** 开场一句 + 收尾一句；自己写的语气先按温暖的来 */
const LINES: Record<string, [string, string]> = {
  warm: ["Hi {c}, ", " You’ll love having it around."],
  lively: ["Okay {c}, look at this! ", " Grab it while the deal is on!"],
  calm: ["Take a breath with me, {c}. ", " A quiet little upgrade for every day."],
  expert: ["Let’s look at the details, {c}. ", " That’s why it holds up so well."],
};
export function talkLine(k: Talk, tone = k.tone): [string, string] {
  const [a, z] = LINES[tone] || LINES.warm!;
  return [a.replace("{c}", callWord(k)), z];
}

export function TalkBtn({ d, onRedo }: { d: Draft; onRedo: () => void }) {
  const { t } = useTx();
  const k = talkOf(d);
  const tl = k.tone === CUSTOM ? (k.toneX || "").trim() : t("kb.tone." + k.tone);
  return (
    <button className="btn s5-talk" onClick={(e) => openMenu(e.currentTarget, [], { cls: "s5-talkm", body: () => <TalkPop onRedo={onRedo} /> })}>
      <Icon n="chat" /><span>{t("scripts.talk.title")}</span><i data-no-i18n="1">{`${callWord(k)} · ${tl}`}</i>
    </button>
  );
}

function TalkPop({ onRedo }: { onRedo: () => void }) {
  useVersion();
  const { t } = useTx();
  const d = cur(); if (!d) return null;
  const k = talkOf(d), [a, z] = talkLine(k);
  return (
    // 点里面不关：「自定义」会就地换成输入框，原来的按钮被换掉后菜单会以为点在了外面
    <div className="s5-tp" onClick={(e) => e.nativeEvent.stopPropagation()}>
      <div className="s5-tp-r"><label>{t("kb.b.call")}</label>
        <Opts list={CALLS} value={k.call} raw text={(c) => c} cus={k.callX || ""} ph={t("kb.b.callPh")} max={24} on={(c, s) => setTalk(d, (x) => { x.call = c; if (s !== undefined) x.callX = s; })} />
      </div>
      <div className="s5-tp-r"><label>{t("kb.b.tone")}</label>
        <Opts list={TONES} value={k.tone} text={(x) => t("kb.tone." + x)} cus={k.toneX || ""} ph={t("kb.b.tonePh")} max={40} on={(v, s) => setTalk(d, (y) => { y.tone = v; if (s !== undefined) y.toneX = s; })} />
      </div>
      <div className="s5-tp-say">
        <span className="s5-tp-q" key={a + z} data-no-i18n="1"><b>{a.trim()}</b>{" … "}{z.trim()}</span>
      </div>
      <div className="s5-tp-f"><button className="btn sm" onClick={() => { closeMenu(); onRedo(); }}><Icon n="sparkle" />{t("scripts.talk.redo")}</button></div>
    </div>
  );
}
