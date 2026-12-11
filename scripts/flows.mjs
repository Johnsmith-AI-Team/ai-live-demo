// 按脚本执行的交互对照（键盘、拖拽、悬停等爬虫覆盖不到的操作）：node scripts/flows.mjs --flows scripts/flows.json [--only id1,id2] [--lang zh]
// 操作后比较 DOM、计算样式和像素。打开了弹窗/菜单的，再往里点一层（--depth 2）。
// 用法：node scripts/crawl.mjs <路由> [--lang zh] [--persona new_self] [--depth 2] [--conc 4] [--name x] [--only 3,7]
// 两边固定同一时刻、同一随机数种子，时间和随机内容不会造成差异。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";

const require = createRequire(path.resolve("../../tests/e2e/package.json"));
const { chromium } = require("@playwright/test");

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
let routeArg = "#/home";
const lang = opt("lang", "en"); let persona = "returning";
const maxDepth = 0, conc = 1;
const name = opt("name", "flows") + (lang === "zh" ? ".zh" : "");
const only = opt("only") ? opt("only").split(",") : null;
const pre = opt("pre") ? JSON.parse(opt("pre")) : []; // 进入路由后先执行的操作（选择器列表）
const OUT = path.resolve("scripts/.compare/crawl", name);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const norm = fs.readFileSync(path.resolve("scripts/dom-normalize.js"), "utf8");
const deepJs = fs.readFileSync(path.resolve("scripts/deep-collect.js"), "utf8");

const SITES = {
  r2: { url: "http://127.0.0.1:8767/", key: "xiaoxiao-v15r2-v1" },
  next: { url: "http://127.0.0.1:3410/", key: "xiaoxiao-v15next-v1" },
};
const FIXED = new Date("2026-12-11T03:02:00Z");
const SEED = `(() => { let a = 20261211; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

// 在页面里找可操作元素，返回可直接用的 nth-child 选择器
const FIND = (scopeSels) => {
  const CLICK = "[data-act],[data-go],[data-stage],[data-lid],button,a[href],input,select,textarea,label,[role=button],[role=tab],[role=switch],[role=menuitem],[tabindex]:not([tabindex='-1']),.s4-h,.s4-l,.s5-cb,.s5-tbb,.s6-qr,summary";
  const selOf = (el) => {
    const parts = [];
    while (el && el.parentElement && el !== document.body) {
      if (el.id === "app" || el.id === "overlay") { parts.unshift("#" + el.id); return parts.join(">"); }
      const i = [...el.parentElement.children].indexOf(el) + 1;
      parts.unshift(`${el.tagName.toLowerCase()}:nth-child(${i})`);
      el = el.parentElement;
    }
    parts.unshift("body");
    return parts.join(">");
  };
  // 用户真能点到的才算：可见、不透明、没被 overflow 容器裁掉
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0) || el.disabled || el.closest("[inert]")) return false;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
        const q = p.getBoundingClientRect();
        if (Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) <= 1 || Math.min(r.right, q.right) - Math.max(r.left, q.left) <= 1) return false;
      }
    }
    return true;
  };
  const out = [];
  const seen = new Set();
  for (const s of scopeSels) for (const root of document.querySelectorAll(s)) for (const el of root.querySelectorAll(CLICK)) {
    if (!vis(el)) continue;
    // label 包着 input 时只点 input；按钮里的元素只点按钮
    if (el.tagName === "LABEL" && el.querySelector("input,select,textarea,button")) continue;
    if (el.parentElement && el.parentElement.closest("button,[data-act]") && el.tagName !== "INPUT" && el.tagName !== "SELECT") continue;
    const sel = selOf(el);
    if (seen.has(sel)) continue;
    seen.add(sel);
    const t = el.tagName.toLowerCase();
    const kind = t === "select" ? "select" : t === "textarea" || (t === "input" && /^(text|search|email|number|url|tel|password|)$/.test(el.type)) ? "fill" : t === "input" && el.type === "range" ? "range" : "click";
    out.push({ sel, kind, desc: `${t}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""} "${(el.textContent || el.value || el.getAttribute("aria-label") || el.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 40)}"${el.dataset.act ? " act=" + el.dataset.act : ""}` });
  }
  return out;
};

const browser = await chromium.launch();

// 页面刚加载或换页时 evaluate 可能撞上上下文销毁，重试几次
const ev = async (page, fn, arg) => { for (let i = 0; ; i++) { try { return await page.evaluate(fn, arg); } catch (e) { if (i > 4) throw e; await page.waitForTimeout(300); } } };
async function open(site) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript(SEED);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(FIXED);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  await page.goto(site.url + "?lang=" + lang + "#/home");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
  if (persona !== "returning") {
    await ev(page, `typeof ACTIONS !== "undefined" ? ACTIONS.v15Persona(${JSON.stringify(persona)}) : window.__setPersona(${JSON.stringify(persona)})`);
    await page.waitForTimeout(400);
  }
  const drafts = await ev(page, (key) => (JSON.parse(localStorage.getItem(key) || "{}").drafts || []).map((d) => d.id), site.key);
  const nameIds = await ev(page, (key) => (JSON.parse(localStorage.getItem(key) || "{}").drafts || []).map((d) => ({ id: d.id, name: d.name })), site.key);
  const route = routeArg.replace(/\{draft:([^}]+)\}/g, (_, n) => (nameIds.find((d) => d.name.startsWith(n)) || { id: "missing" }).id);
  await page.evaluate((h) => { location.hash = h; }, route);
  await page.waitForTimeout(600);
  for (const s of pre) { await page.click(s, { timeout: 2000 }).catch((e) => errors.push("pre " + s + ": " + e.message.split("\n")[0])); await page.waitForTimeout(450); }
  return { ctx, page, errors, drafts };
}

async function act(page, a, errors) {
  try {
    if (a.kind === "key") { if (a.sel) await page.focus(a.sel); await page.keyboard.press(a.key); await page.waitForTimeout(a.wait ?? 450); return; }
    if (a.kind === "type") { if (a.sel) await page.click(a.sel, { timeout: 2000 }); await page.keyboard.type(a.text, { delay: 5 }); await page.waitForTimeout(a.wait ?? 300); return; }
    if (a.kind === "eval") { await page.evaluate(a.js); await page.waitForTimeout(a.wait ?? 450); return; }
    if (a.kind === "drag") { const b = await page.locator(a.sel).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(b.x + b.width / 2 + a.dx * i / 8, b.y + b.height / 2 + a.dy * i / 8); await page.mouse.up(); await page.waitForTimeout(a.wait ?? 450); return; }
    if (a.kind === "hover") { await page.hover(a.sel); await page.waitForTimeout(a.wait ?? 400); return; }
    if (a.kind === "select") {
      await page.evaluate((s) => { const el = document.querySelector(s); el.selectedIndex = (el.selectedIndex + 1) % el.options.length; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, a.sel);
    } else if (a.kind === "fill") {
      await page.click(a.sel, { timeout: 2000 });
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(a.sel.includes("number") ? "7" : "Abc 12", { delay: 5 });
    } else if (a.kind === "range") {
      await page.evaluate((s) => { const el = document.querySelector(s); el.value = String((+el.min + +el.max) / 2 + 1); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, a.sel);
    } else {
      await page.click(a.sel, { timeout: 2000 });
    }
  } catch (e) { errors.push("act " + a.sel + ": " + e.message.split("\n")[0]); }
  await page.waitForTimeout(a.wait ?? 500);
}

async function snap(page, drafts, key, tag) {
  let txt = "HASH " + (await page.evaluate(() => location.hash)) + "\n";
  for (const one of ["#app", "#overlay", "body > .menu", "body > .toast"]) {
    if (!(await page.$(one))) continue;
    txt += `=== ${one}\n` + (await page.evaluate(`window.__NSEL=${JSON.stringify(one)};` + norm)) + "\n";
  }
  // 新建草稿等随机 id：按出现顺序编号
  const all = await page.evaluate((k) => (JSON.parse(localStorage.getItem(k) || "{}").drafts || []).map((d) => d.id), key);
  [...drafts, ...all.filter((x) => !drafts.includes(x))].forEach((id, i) => { txt = txt.split(id).join(`<D${i}>`); });
  const deep = await page.evaluate(`window.__DSEL="#app, #overlay, body > .menu, body > .toast";` + deepJs).catch((e) => "ERR " + e.message);
  await page.screenshot({ path: path.join(OUT, `${tag}.png`) });
  return { txt: txt.replace(/\n\s*\n/g, "\n"), deep };
}

async function trial(chain, id) {
  const res = {};
  await Promise.all(Object.entries(SITES).map(async ([k, site]) => {
    const o = await open(site);
    for (const a of chain) await act(o.page, a, o.errors);
    const s = await snap(o.page, o.drafts, site.key, `${id}.${k}`);
    let sub = [];
    if (k === "r2" && chain.length < maxDepth) {
      // 打开了弹层/菜单才往下钻
      const hasLayer = await o.page.evaluate(() => !!(document.querySelector("#overlay > *") || document.querySelector("body > .menu")));
      if (hasLayer) sub = await o.page.evaluate(FIND, ["#overlay", "body > .menu"]);
    }
    res[k] = { ...s, errors: o.errors, sub };
    await o.ctx.close();
  }));
  const write = (f, t) => fs.writeFileSync(path.join(OUT, f), t);
  write(`${id}.r2.txt`, res.r2.txt); write(`${id}.next.txt`, res.next.txt);
  write(`${id}.r2.deep.txt`, res.r2.deep); write(`${id}.next.deep.txt`, res.next.deep);
  let d = "";
  try { d = execSync(`diff -u "${OUT}/${id}.r2.txt" "${OUT}/${id}.next.txt"`, { encoding: "utf8" }); } catch (e) { d = e.stdout; }
  write(`${id}.diff`, d);
  const dom = d.split("\n").filter((l) => /^[+-][^+-]/.test(l)).length;
  let px = "";
  try { px = execSync(`python3 -I scripts/pixel-diff.py "${OUT}/${id}.r2.png" "${OUT}/${id}.next.png" "${OUT}/${id}.px.png"`, { encoding: "utf8" }).trim(); } catch (e) { px = "px err"; }
  const pxn = +(px.match(/pixels: (\d+)/) || [0, -1])[1];
  let st = "";
  try { st = execSync(`node scripts/deep-explain.mjs "crawl/${name}/${id}" 0`, { encoding: "utf8" }).trim().split("\n").pop(); } catch (e) { st = "deep err"; }
  const stn = +(st.match(/— (\d+)/) || [0, -1])[1];
  return { id, chain: chain.map((a) => a.desc).join("  ▸  "), dom, pxn, px, stn, errs: res.next.errors.filter((e) => !res.r2.errors.includes(e)), r2errs: res.r2.errors, sub: res.r2.sub };
}

const FL = JSON.parse(fs.readFileSync(opt("flows"), "utf8"));
let todo = FL.map((f) => ({ ...f, chain: f.chain.map((a) => ({ kind: "click", ...a, desc: a.desc || `${a.kind || "click"} ${a.sel || ""} ${a.key || a.text || ""}` })) }));
if (only) todo = todo.filter((t) => only.includes(t.id));

const results = [];
let next = 0;
async function worker() {
  while (next < todo.length) {
    const t = todo[next++];
    routeArg = t.route; persona = t.persona || "returning";
    const r = await trial(t.chain, t.id);
    results.push(r);
    const bad = r.dom || r.pxn > 0 || r.stn || r.errs.length;
    if (bad) console.log(`  ✗ ${r.id}  dom=${r.dom} px=${r.pxn} style=${r.stn}${r.errs.length ? " errs=" + r.errs.slice(0, 2).join(" | ") : ""}  ${r.chain}`);

  }
}
await Promise.all(Array.from({ length: conc }, worker));
await browser.close();
results.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
fs.writeFileSync(path.join(OUT, "report.tsv"), results.map((r) => [r.id, r.dom, r.pxn, r.stn, r.errs.join(" | "), r.chain].join("\t")).join("\n"));
const bad = results.filter((r) => r.dom || r.pxn > 0 || r.stn || r.errs.length);
console.log(`${name}: ${results.length} trials, ${bad.length} with differences → scripts/.compare/crawl/${name}/report.tsv`);
