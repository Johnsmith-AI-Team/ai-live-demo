// 迁移工具：把搬来的样式里的十六进制颜色、rgba() 换成等价的 rgb(r g b / a)（项目规则 color-no-hex）。
// 只改声明值（花括号里的部分），不碰选择器（#app、#overlay 等）。
import fs from "node:fs";
const files = process.argv.slice(2);
const pct = (a) => { const v = Math.round(parseFloat(a) * 1000) / 10; return (Number.isInteger(v) ? v : v) + "%"; };
const hex = (h) => {
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
  const n = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (h.length === 8) { const a = parseInt(h.slice(6, 8), 16) / 255; return `rgb(${n.join(" ")} / ${pct(a.toFixed(3))})`; }
  return `rgb(${n.join(" ")})`;
};
const fixValue = (v) => v
  .replace(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g, (_, h) => hex(h))
  .replace(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+%?)\s*)?\)/g, (_, r, g, b, a) =>
    a == null ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${a.endsWith("%") ? a : pct(a)})`)
  .replace(/rgba\(/g, "rgb(");
for (const f of files) {
  const s = fs.readFileSync(f, "utf8");
  let out = "", depth = 0, i = 0;
  // 逐字符走：在 { } 里面、且不在注释 / 字符串里的文字，按「冒号后的值」处理
  while (i < s.length) {
    if (s.startsWith("/*", i)) { const e = s.indexOf("*/", i) + 2; out += s.slice(i, e); i = e; continue; }
    const c = s[i];
    if (c === "{") { depth++; out += c; i++; continue; }
    if (c === "}") { depth--; out += c; i++; continue; }
    if (depth > 0) {
      // 取到下一个 ; { } 为止的一段，如果是声明（含冒号）就只改冒号后面
      let j = i; let q = null;
      while (j < s.length) { const ch = s[j]; if (q) { if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; else if (ch === ";" || ch === "{" || ch === "}") break; j++; }
      if (j === i) { out += s[i]; i++; continue; }   // 分号
      const seg = s.slice(i, j);
      if (s[j] === "{") { out += seg; i = j; continue; }   // 嵌套块的选择器（@media 里的规则）
      const k = seg.indexOf(":");
      out += k < 0 ? seg : seg.slice(0, k + 1) + fixValue(seg.slice(k + 1));
      i = j; continue;
    }
    out += c; i++;
  }
  fs.writeFileSync(f, out);
}
