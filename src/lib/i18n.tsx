"use client";

/* 界面语言：默认英文，?lang=zh|en 优先，其次记住上次的选择（与原型一致）。
   界面文字全部走语言包（src/messages/{en,zh}），商家数据（直播名、商品、话术）保持英文。 */
import { NextIntlClientProvider, useTranslations } from "@ai-live/i18n/react";
import { type ReactNode, useSyncExternalStore } from "react";
import { MESSAGES } from "../messages";

export type Lang = "en" | "zh";
const LANG_KEY = "xiaoxiao-v15next-lang";

function initialLang(): Lang {
  if (typeof window === "undefined") return "en";
  const q = new URLSearchParams(location.search).get("lang");
  let l: Lang = "en";
  if (q === "zh" || q === "en") l = q;
  else { try { const s = localStorage.getItem(LANG_KEY); if (s === "zh" || s === "en") l = s; } catch { /* 无痕模式读不到 */ } }
  try { localStorage.setItem(LANG_KEY, l); } catch { /* 忽略 */ }
  return l;
}

let lang: Lang = initialLang();
const subs = new Set<() => void>();
export const getLang = () => lang;
export const isZh = () => lang === "zh";
/** 日期、数字跟着界面语言走 */
export const uiLocale = () => (lang === "zh" ? "zh-CN" : "en-US");
export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  try { localStorage.setItem(LANG_KEY, l); } catch { /* 忽略 */ }
  const u = new URL(location.href);
  if (u.searchParams.has("lang")) { u.searchParams.set("lang", l); history.replaceState(null, "", u); }
  document.documentElement.lang = l === "zh" ? "zh-CN" : "en";
  subs.forEach((f) => f());
}
export function useLang(): Lang {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang, () => "en");
}

const TZ = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

export function LocaleProvider({ children }: { children: ReactNode }) {
  const l = useLang();
  return (
    <NextIntlClientProvider
      locale={l === "zh" ? "zh-CN" : "en-US"}
      messages={MESSAGES[l]}
      timeZone={TZ}
      onError={(e: Error) => { if (process.env.NODE_ENV !== "production") console.warn(e.message); }}
      getMessageFallback={({ namespace, key }: { namespace?: string; key: string }) => `${namespace ? namespace + "." : ""}${key}`}
    >
      {children}
    </NextIntlClientProvider>
  );
}

/* ---------- 跨模块传递的文案 ----------
   判定逻辑（比如某一节的状态说明）不直接产出界面文字，而是给出 Msg，由组件翻译。
   字符串 = 原样显示（商家数据）；{k, v} = 语言包键 + 参数；{l} = 数据标签（场景名、语气等，在 labels 命名空间里按英文原文查）。 */
export type Msg = string | { k: string; v?: Record<string, string | number | Msg> } | { l: string } | Msg[];
export const m = (k: string, v?: Record<string, string | number | Msg>): Msg => ({ k, v });
export const lb = (l: string): Msg => ({ l });

/** 数据标签的键：英文原文去掉符号后转驼峰（"Matched Q&A + AI" → "matchedQAAi"） */
export const labelKey = (s: string) =>
  s.replace(/&/g, " ").replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("") || "_";

export function useTx() {
  const t = useTranslations();
  const tx = (msg: Msg | null | undefined): string => {
    if (msg == null) return "";
    if (typeof msg === "string") return msg;
    if (Array.isArray(msg)) return msg.map(tx).join("");
    if ("l" in msg) { const key = "labels." + labelKey(msg.l); return t.has(key) ? t(key) : msg.l; }
    const v: Record<string, string | number> = {};
    for (const [a, b] of Object.entries(msg.v || {})) v[a] = typeof b === "number" || typeof b === "string" ? b : tx(b);
    return t(msg.k, v);
  };
  /** 数据标签：英文原文 → 当前语言 */
  const label = (s: string | null | undefined) => (s ? tx({ l: s }) : "");
  return { t, tx, label };
}
