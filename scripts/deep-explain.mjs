// 把 .deep.txt 两边逐行对齐，只列出不同的属性：node scripts/deep-explain.mjs <name> [最多行数]
import fs from "node:fs";
const [name, max = 60] = process.argv.slice(2);
const rd = (k) => fs.readFileSync(`scripts/.compare/${name}.${k}.deep.txt`, "utf8").split("\n");
const A = rd("r2"), B = rd("next");
const key = (l) => l.split(" | ")[0].replace(/ @.*$/, "");
// 构建时 CSS 压缩会把 0% 写成 0px（位置类取值两者等价）
const props = (l) => Object.fromEntries((l.split(" | ")[1] || "").split("; ").map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1).replace(/(^|[\s(,])0%/g, "$10px")]; }));
const mapB = new Map(); B.forEach((l) => { if (!mapB.has(key(l))) mapB.set(key(l), l); });
let n = 0; const seen = new Set();
for (const a of A) {
  const k = key(a); seen.add(k);
  const b = mapB.get(k);
  if (!b) { if (n++ < max) console.log("ONLY r2:", a.slice(0, 160)); continue; }
  if (a === b) continue;
  const ga = a.split(" | ")[0], gb = b.split(" | ")[0];
  const pa = props(a), pb = props(b);
  // 数值相差不到 0.5px 的算同一个（文本节点拆分带来的亚像素差）
  const close = (x = "", y = "") => { const nx = x.match(/-?[\d.]+/g) || [], ny = y.match(/-?[\d.]+/g) || []; return x.replace(/-?[\d.]+/g, "#") === y.replace(/-?[\d.]+/g, "#") && nx.length === ny.length && nx.every((v, i) => Math.abs(v - ny[i]) < 0.5); };
  const d = Object.keys({ ...pa, ...pb }).filter((p) => pa[p] !== pb[p] && !close(pa[p], pb[p])).map((p) => `${p}: ${pa[p]} → ${pb[p]}`);
  if (ga !== gb && !close(ga.replace(/ sc=.*/, ""), gb.replace(/ sc=.*/, ""))) d.unshift(`box: ${ga.replace(/^.*? @/, "@")} → ${gb.replace(/^.*? @/, "@")}`);
  if (d.length && n++ < max) console.log(k, "\n   " + d.join("\n   "));
}
for (const b of B) if (!seen.has(key(b)) && n++ < max) console.log("ONLY next:", b.slice(0, 160));
console.log(`— ${n} differing lines`);
