// 迁移工具：从 r2 原型抽出「英文界面原文 → 中文」对照，供 gen-zh 生成中文语言包
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const SRC = path.resolve(process.argv[2] || "../xiaoxiao-prototype-v15-r2/js");
const dict = {};
const ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(SRC, "v15-i18n-zh.js"), "utf8") + ";this.Z=ZH15", ctx);
Object.assign(dict, ctx.Z);
const pair = /^\s*'((?:[^'\\]|\\.)*)':\s*'((?:[^'\\]|\\.)*)',?\s*(?:\/\/.*)?$/;
for (const f of fs.readdirSync(SRC).filter((x) => /^v15-(s\d|tidy|polish)\.js$/.test(x))) {
  for (const line of fs.readFileSync(path.join(SRC, f), "utf8").split("\n")) {
    const m = pair.exec(line);
    if (m && !/^[a-z]+\.[a-zA-Z.]+$/.test(m[1])) dict[m[1].replace(/\\'/g, "'")] = m[2].replace(/\\'/g, "'");
  }
}
fs.writeFileSync(path.resolve("scripts/zh-dict.json"), JSON.stringify(dict, null, 1));
console.log("entries", Object.keys(dict).length);
