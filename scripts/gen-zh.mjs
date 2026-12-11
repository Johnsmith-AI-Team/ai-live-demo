// 由英文语言包生成中文语言包：src/messages/en/*.json → src/messages/zh/*.json
// 查词典（scripts/zh-dict.json，原型的中英对照），匹配规则沿用原型 i18n 引擎：整句 → 带占位符的句式 → 按「 · 」分段。
// zh 里已有的值优先保留（手工改过的不会被覆盖）；查不到的列出来，手工补到 zh 文件。
import fs from "node:fs";
import path from "node:path";

const dict = JSON.parse(fs.readFileSync("scripts/zh-dict.json", "utf8"));
const exact = new Map(), tpls = [];
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const [en, zh] of Object.entries(dict)) {
  if (!/\{#?\d+\}/.test(en)) { exact.set(en, zh); continue; }
  const parts = en.split(/\{#?\d+\}/), num = [...en.matchAll(/\{(#?)\d+\}/g)].map((m) => !!m[1]);
  let src = "";
  parts.forEach((lit, i) => {
    if (i === 0) return;
    const g = num[i - 1] ? "(\\d[\\d.,]*[kKmM]?|⟦\\d+⟧)" : "(.*?)";
    if (i === 1) src += escRe(parts[0]);
    src += g + escRe(lit);
  });
  tpls.push({ re: new RegExp("^" + src + "$", "s"), zh, len: parts.join("").length });
}
tpls.sort((a, b) => b.len - a.len);
const left = (z) => (z.replace(/⟦\d+⟧/g, "").match(/[A-Za-z]/g) || []).length;
function tr(s, depth = 0) {
  const k = s.replace(/\s+/g, " ").trim();
  if (!k || !/[A-Za-z]/.test(k.replace(/⟦\d+⟧/g, ""))) return null;
  if (exact.has(k)) return exact.get(k);
  if (depth > 3) return null;
  let best = null;
  for (const t of tpls) {
    const m = t.re.exec(k); if (!m) continue;
    const z = t.zh.replace(/\{#?(\d+)\}/g, (_, i) => { const g = (m[+i] ?? "").trim(); return tr(g, depth + 1) ?? g; });
    if (!best || left(z) < best.n) best = { z, n: left(z) };
    if (best.n === 0) break;
  }
  if (!best || best.n > 0) {
    for (const [sep, all] of [[" · ", false], [", ", true]]) {
      if (!k.includes(sep)) continue;
      const ps = k.split(sep), zs = ps.map((x) => tr(x, depth + 1) ?? (/[A-Za-z]/.test(x.replace(/⟦\d+⟧/g, "")) ? null : x));
      if (all ? zs.every((z) => z != null) : zs.some((z) => z != null)) { const z = ps.map((x, i) => zs[i] ?? x).join(sep === ", " ? "、" : sep); if (!best || left(z) < best.n) best = { z, n: left(z) }; }
    }
  }
  return best && best.n === 0 ? best.z : null;
}
function trICU(en) {
  const names = [];
  const s = en.replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return `⟦${names.length - 1}⟧`; });
  const z = tr(s);
  return z == null ? null : z.replace(/⟦(\d+)⟧/g, (_, i) => `{${names[+i]}}`);
}
const EN = "src/messages/en", ZH = "src/messages/zh";
fs.mkdirSync(ZH, { recursive: true });
let miss = 0;
// 只处理指定命名空间：node scripts/gen-zh.mjs lists create labels（不带参数则全部）
const only = process.argv.slice(2);
for (const f of fs.readdirSync(EN).filter((x) => x.endsWith(".json") && (!only.length || only.includes(x.replace(/\.json$/, ""))))) {
  const en = JSON.parse(fs.readFileSync(path.join(EN, f), "utf8"));
  const zp = path.join(ZH, f);
  const old = fs.existsSync(zp) ? JSON.parse(fs.readFileSync(zp, "utf8")) : {};
  const walk = (e, o, p) => {
    const out = {};
    for (const [k, v] of Object.entries(e)) {
      if (typeof v === "object") { out[k] = walk(v, (o && o[k]) || {}, p + k + "."); continue; }
      if (o && typeof o[k] === "string" && !o[k].startsWith("TODO:")) { out[k] = o[k]; continue; }
      const z = /[A-Za-z]/.test(v.replace(/\{\w+\}/g, "")) ? trICU(v) : v;
      if (z == null) { miss++; console.log(`MISS ${f} ${p}${k}: ${v}`); out[k] = "TODO:" + v; } else out[k] = z;
    }
    return out;
  };
  fs.writeFileSync(zp, JSON.stringify(walk(en, old, ""), null, 2) + "\n");
}
console.log(miss ? `${miss} missing` : "all translated");
