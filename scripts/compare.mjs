// 迁移对照：同一路由、同一角色下，比较 r2 原型（:8767）和新项目（:3410）的页面结构，并各截一张图
// 用法：node scripts/compare.mjs <路由> [--lang zh] [--persona returning|new_self|new_admin] [--steps steps.json] [--name out] [--sel "#app"]
//   路由里可以用 {draft:名称前缀} 代替随机的草稿 id，例如 "#/builder/{draft:Tech week}/avatar"
//   steps.json：打开页面后依次执行的操作 [{"click": "CSS 选择器"}, {"fill": ["选择器", "文字"]}, {"wait": 300}, {"eval": "js 表达式"}]
// 输出：scripts/.compare/<name>.{r2,next}.txt / .png 和 .diff，终端打印差异行数
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";

const require = createRequire(path.resolve("../../tests/e2e/package.json"));
const { chromium } = require("@playwright/test");

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const routeArg = args.find((a) => a.startsWith("#")) || "#/home";
const lang = opt("lang", "en"), persona = opt("persona", "returning");
const steps = opt("steps") ? JSON.parse(fs.readFileSync(opt("steps"), "utf8")) : [];
const name = opt("name", routeArg.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home") + (lang === "zh" ? ".zh" : "");
const sel = opt("sel", "#app, #overlay, body > .menu, body > .toast");
const OUT = path.resolve("scripts/.compare");
fs.mkdirSync(OUT, { recursive: true });
const norm = fs.readFileSync(path.resolve("scripts/dom-normalize.js"), "utf8");
const deep = args.includes("--deep");
const deepJs = fs.readFileSync(path.resolve("scripts/deep-collect.js"), "utf8");

const SITES = {
  r2: { url: "http://127.0.0.1:8767/", key: "xiaoxiao-v15r2-v1", langKey: "xiaoxiao-v15r2-lang" },
  next: { url: "http://127.0.0.1:3410/", key: "xiaoxiao-v15next-v1", langKey: "xiaoxiao-v15next-lang" },
};

const browser = await chromium.launch();
const res = {};
for (const [k, site] of Object.entries(SITES)) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  await page.goto(site.url + "?lang=" + lang + "#/home");
  await page.waitForTimeout(800);
  // 切到指定角色（两边都走演示面板的同一个动作）
  if (persona !== "returning") {
    await page.evaluate(`typeof ACTIONS !== "undefined" ? ACTIONS.v15Persona(${JSON.stringify(persona)}) : window.__setPersona(${JSON.stringify(persona)})`);
    await page.waitForTimeout(500);
  }
  const drafts = await page.evaluate((key) => (JSON.parse(localStorage.getItem(key) || "{}").drafts || []).map((d) => ({ id: d.id, name: d.name })), site.key);
  const route = routeArg.replace(/\{draft:([^}]+)\}/g, (_, n) => (drafts.find((d) => d.name.startsWith(n)) || { id: "missing" }).id);
  await page.evaluate((h) => { location.hash = h; }, route);
  await page.waitForTimeout(700);
  for (const s of steps) {
    if (s.click) await page.click(s.click, { timeout: 3000 }).catch((e) => errors.push("step click " + s.click + ": " + e.message.split("\n")[0]));
    if (s.fill) await page.fill(s.fill[0], s.fill[1]).catch((e) => errors.push("step fill: " + e.message.split("\n")[0]));
    if (s.hover) await page.hover(s.hover).catch(() => {});
    if (s.eval) await page.evaluate(s.eval).catch((e) => errors.push("step eval: " + e.message));
    await page.waitForTimeout(s.wait ?? 350);
  }
  let txt = "";
  for (const one of sel.split(",").map((x) => x.trim())) {
    const has = await page.$(one);
    if (!has) continue;
    txt += `=== ${one}\n` + (await page.evaluate(`window.__NSEL=${JSON.stringify(one)};` + norm)) + "\n";
  }
  if (deep) {
    // 深度模式：逐元素计算样式 + 位置尺寸 + 伪元素 + 动画，存成 .deep.txt
    let dtxt = await page.evaluate(`window.__DSEL=${JSON.stringify(sel.replace(/,?\s*body > \.(menu|toast)/g, ""))};` + deepJs).catch((e) => "ERR " + e.message);
    const extra = await page.evaluate(`[...document.querySelectorAll("body > .menu, body > .toast")].length`);
    if (extra) dtxt += "\n" + (await page.evaluate(`window.__DSEL="body > .menu, body > .toast";` + deepJs).catch(() => ""));
    fs.writeFileSync(path.join(OUT, `${name}.${k}.deep.txt`), dtxt);
  }
  // 随机草稿 id 换成序号，两边才能对上
  drafts.forEach((d, i) => { txt = txt.split(d.id).join(`<D${i}>`); });
  fs.writeFileSync(path.join(OUT, `${name}.${k}.txt`), txt);
  await page.screenshot({ path: path.join(OUT, `${name}.${k}.png`) });
  res[k] = { errors };
  await ctx.close();
}
await browser.close();
if (deep) {
  // 像素对比 + 样式差异汇总
  try { console.log("  " + execSync(`python3 -I scripts/pixel-diff.py "${OUT}/${name}.r2.png" "${OUT}/${name}.next.png" "${OUT}/${name}.px.png"`, { encoding: "utf8" }).trim()); } catch (e) { console.log("  pixel diff failed", e.message); }
  let dd = "";
  try { dd = execSync(`diff "${OUT}/${name}.r2.deep.txt" "${OUT}/${name}.next.deep.txt"`, { encoding: "utf8" }); } catch (e) { dd = e.stdout; }
  fs.writeFileSync(path.join(OUT, `${name}.deep.diff`), dd);
  console.log(`  deep: ${dd.split("\n").filter((l) => /^[<>]/.test(l)).length} differing element lines → scripts/.compare/${name}.deep.diff`);
}
let diff = "";
try { diff = execSync(`diff -u "${OUT}/${name}.r2.txt" "${OUT}/${name}.next.txt"`, { encoding: "utf8" }); } catch (e) { diff = e.stdout; }
fs.writeFileSync(path.join(OUT, `${name}.diff`), diff);
const n = diff.split("\n").filter((l) => /^[+-][^+-]/.test(l)).length;
console.log(`${name}: ${n} differing lines → scripts/.compare/${name}.diff`);
for (const [k, r] of Object.entries(res)) if (r.errors.length) console.log(`  ${k} errors:`, r.errors.slice(0, 5).join(" | "));
