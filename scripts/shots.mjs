// 精修评审用：给一组页面截全分辨率图（只截新版）。
//   node scripts/shots.mjs [--lang zh] [--persona new_self] [--out dir] [--full] [--size 1280x800] [名称=路由 ...]
// 不给路由就截默认一组主要页面。路由里可以用 {draft:名称前缀}。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.resolve("../../tests/e2e/package.json"));
const { chromium } = require("@playwright/test");

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const lang = opt("lang", "en"), persona = opt("persona", "returning");
const OUT = path.resolve(opt("out", "scripts/.compare/shots"));
const full = args.includes("--full");
const [vw, vh] = opt("size", "1440x900").split("x").map(Number);
fs.mkdirSync(OUT, { recursive: true });

const DEFAULT = {
  home: "#/home", live: "#/live", calendar: "#/calendar", history: "#/history",
  looks: "#/avatars/looks", voices: "#/avatars/voices", products: "#/products", connections: "#/connections",
  kb: "#/kb/brand", settings: "#/settings",
  b_avatar: "#/builder/{draft:Glow week}/avatar", b_visuals: "#/builder/{draft:Glow week}/visuals",
  b_products: "#/builder/{draft:Glow week}/products", b_interact: "#/builder/{draft:Glow week}/interact",
  b_platform: "#/builder/{draft:Glow week}/platform", b_review: "#/builder/{draft:Glow week}/review",
  studio: "#/builder/{draft:Holiday}/visuals/studio", control: "#/control/{draft:Tech week}",
  result: "#/result/{draft:Spring skincare}/0",
};
const pairs = args.filter((a) => a.includes("=#"));
const routes = pairs.length ? Object.fromEntries(pairs.map((p) => p.split("="))) : DEFAULT;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://127.0.0.1:3410/?lang=" + lang + "#/home");
await page.waitForTimeout(900);
if (persona !== "returning") { await page.evaluate((p) => window.__setPersona(p), persona); await page.waitForTimeout(500); }
const drafts = await page.evaluate(() => (JSON.parse(localStorage.getItem("xiaoxiao-v15next-v1") || "{}").drafts || []).map((d) => ({ id: d.id, name: d.name })));
for (const [name, r0] of Object.entries(routes)) {
  // 「名称=#路由@@js」：到页后再执行一段脚本（打开弹窗等）
  const sub = (x) => x && x.replace(/\{draft:([^}]+)\}/g, (_, n) => (drafts.find((d) => d.name.startsWith(n)) || { id: "missing" }).id);
  const [r, js0] = r0.split("@@");
  const h = sub(r), js = sub(js0);
  await page.evaluate((x) => { location.hash = x; }, h);
  await page.waitForTimeout(1300);
  if (js) { await page.evaluate(js).catch((e) => errors.push(name + ": " + e.message)); await page.waitForTimeout(Number(opt("after", 1200))); }
  const f = path.join(OUT, name + (lang === "zh" ? ".zh" : "") + ".png");
  await page.screenshot({ path: f, fullPage: full });
  console.log(f);
}
if (errors.length) console.log("ERRORS:\n" + errors.join("\n"));
await browser.close();
