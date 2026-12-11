// 数据标签语言包：从演示数据里收集界面上会翻译的字段（场景名、语气、状态……），生成 src/messages/en/labels.json
// 键 = 英文原文转驼峰（与 lib/i18n.tsx 的 labelKey 一致）；值 = 界面显示的英文（经过 1.5 整体复查精简过的用短句）
import fs from "node:fs";
const ts = fs.readFileSync("src/lib/data.ts", "utf8").replace(/export const/g, "const");
const data = new Function(ts + "; return {HOSTS, CUSTOM_HOST, VOICES, SCENES, PRODUCTS, PRESETS, INTERACTION_MODES, STEPS};")();
const COPY = {
  "The host presents products and does not reply to comments.": "Presents only, no replies",
  "Replies only when a comment matches a question you have prepared.": "Replies to prepared questions only",
  "Uses your prepared answers first, then AI answers from your product knowledge.": "Prepared answers first, then AI",
  "AI answers every relevant comment from your product knowledge.": "AI replies to every relevant comment",
};
// 额外标签：scripts/labels-extra.json 以及各模块自己的 scripts/labels-extra.<模块>.json
const extra = fs.readdirSync("scripts").filter((f) => /^labels-extra(\.[\w-]+)?\.json$/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync("scripts/" + f, "utf8")));
const vals = new Set(extra);
const add = (...xs) => xs.forEach((x) => x && vals.add(x));
[...data.HOSTS, data.CUSTOM_HOST].forEach((h) => add(h.style, h.fit, h.kind, h.status));
data.VOICES.forEach((v) => add(v.name, v.accent, v.tone));
data.SCENES.forEach((s) => add(s.name));
data.PRODUCTS.forEach((p) => add(p.theme));
data.PRESETS.forEach((p) => add(p.theme, p.layout));
data.INTERACTION_MODES.forEach((i) => add(i.name, i.desc));
data.STEPS.forEach((s) => add(s.name, s.short));
const key = (s) => s.replace(/&/g, " ").replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("") || "_";
const out = {};
for (const v of [...vals].sort()) { const k = key(v); if (out[k] && out[k] !== (COPY[v] || v)) console.warn("key clash", k, v); out[k] = COPY[v] || v; }
fs.writeFileSync("src/messages/en/labels.json", JSON.stringify(out, null, 2) + "\n");
console.log(Object.keys(out).length, "labels");
