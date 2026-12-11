// 爬虫结果归类：把所有不一致的操作按「差异签名」分组（同一原因只看一次）
// node scripts/triage.mjs [目录名前缀]
import fs from "node:fs";
import { execSync } from "node:child_process";
const base = "scripts/.compare/crawl";
const pre = process.argv[2] || "";
const groups = new Map();
for (const dir of fs.readdirSync(base).filter((d) => d.startsWith(pre))) {
  const rep = `${base}/${dir}/report.tsv`;
  if (!fs.existsSync(rep)) { console.log("NO REPORT", dir); continue; }
  for (const line of fs.readFileSync(rep, "utf8").split("\n").filter(Boolean)) {
    const [id, dom, px, st, errs, chain] = line.split("\t");
    if (dom === "0" && px === "0" && st === "0" && !errs) continue;
    const sig = [];
    if (+dom) {
      const d = fs.readFileSync(`${base}/${dir}/${id}.diff`, "utf8").split("\n").filter((l) => /^[+-][^+-]/.test(l)).slice(0, 4).map((l) => l.replace(/\s+/g, " ").slice(0, 90));
      sig.push("DOM " + d.join(" / "));
    }
    if (+st) {
      let e = ""; try { e = execSync(`node scripts/deep-explain.mjs "crawl/${dir}/${id}" 3`, { encoding: "utf8" }); } catch {}
      sig.push("CSS " + e.split("\n").filter((l) => l.startsWith("   ") || l.startsWith("ONLY")).slice(0, 3).map((l) => l.trim().replace(/@[\d.,]+ /g, "").slice(0, 90)).join(" / "));
    }
    if (!+dom && !+st && +px) sig.push("PX only");
    if (errs) sig.push("ERR " + errs.slice(0, 120));
    const k = sig.join(" || ");
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(`${dir}#${id} px=${px}  ${chain.slice(0, 110)}`);
  }
}
[...groups.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([k, v]) => {
  console.log(`\n[${v.length}] ${k}`);
  v.slice(0, 3).forEach((x) => console.log("     " + x));
});
