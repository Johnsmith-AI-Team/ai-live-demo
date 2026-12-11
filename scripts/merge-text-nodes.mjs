// 迁移工具：把 JSX 里相邻的「文字 + 字符串/数字表达式」合成一个模板字符串，让浏览器只生成一个文本节点。
// 原因：r2 用 innerHTML 写入，一段文字就是一个文本节点；React 会按 JSX 子节点拆成多个，
// 拆开后字形定位在边界处有亚像素差（实测 "Demo ▴" 宽 42.953 vs 42.9375），导致抗锯齿不一致。
// 只处理类型确定为 string / number 的表达式和单行、无实体的文字；其余不动。
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ts = require("typescript");

const cfg = ts.getParsedCommandLineOfConfigFile(path.resolve("tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
const program = ts.createProgram(cfg.fileNames, cfg.options);
const checker = program.getTypeChecker();
const only = process.argv.slice(2);
const isTextType = (t) => {
  if (t.isUnion()) return t.types.every(isTextType);
  return !!(t.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike));
};
// string | null | undefined：React 不输出空值，模板里补 ?? ""
const nullish = (t) => !!(t.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined));
const kindOf = (t) => {
  if (isTextType(t)) return "text";
  if (t.isUnion() && t.types.some((x) => !nullish(x)) && t.types.every((x) => nullish(x) || isTextType(x))) return "nullable";
  return null;
};
const esc = (s) => s.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
let total = 0;
for (const sf of program.getSourceFiles()) {
  const f = sf.fileName;
  if (!f.includes("/src/") || !f.endsWith(".tsx") || f.includes("node_modules")) continue;
  if (only.length && !only.some((o) => f.includes(o))) continue;
  const edits = [];
  const visit = (node) => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const kids = node.children;
      let run = [];
      const flush = () => {
        // 至少两个子节点、且至少一个是表达式才需要合并
        if (run.length >= 2 && run.some((k) => ts.isJsxExpression(k))) {
          let tpl = "";
          for (const k of run) tpl += ts.isJsxText(k) ? esc(k.text) : k.nullable ? "${(" + k.expression.getText(sf) + ') ?? ""}' : "${" + k.expression.getText(sf) + "}";
          edits.push({ s: ts.isJsxText(run[0]) ? run[0].pos : run[0].getStart(sf), e: run[run.length - 1].getEnd(), r: "{`" + tpl + "`}" });
        }
        run = [];
      };
      for (const k of kids) {
        if (ts.isJsxText(k)) {
          if (k.containsOnlyTriviaWhiteSpaces) { if (/\n/.test(k.text)) flush(); else if (run.length) run.push(k); continue; }
          if (/\n/.test(k.text) || /&/.test(k.text) || /[{}]/.test(k.text)) { flush(); continue; }
          run.push(k); continue;
        }
        const kd = ts.isJsxExpression(k) && k.expression && !k.dotDotDotToken ? kindOf(checker.getTypeAtLocation(k.expression)) : null;
        if (kd) { k.nullable = kd === "nullable"; run.push(k); continue; }
        flush();
      }
      flush();
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!edits.length) continue;
  let src = sf.getFullText();
  edits.sort((a, b) => b.s - a.s).forEach((x) => { src = src.slice(0, x.s) + x.r + src.slice(x.e); });
  fs.writeFileSync(f, src);
  total += edits.length;
  console.log(path.relative(process.cwd(), f), edits.length);
}
console.log("merged runs:", total);
