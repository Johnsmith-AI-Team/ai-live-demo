// 迁移工具：把 r2 原型里所有图标（ICONS 及各层补充）转成 JSX，生成 src/components/icons.generated.tsx
import fs from "node:fs";
import path from "node:path";
const SRC = path.resolve(process.argv[2] || "../xiaoxiao-prototype-v15-r2/js");
const order = ["core.js", "builder6.js", "nav.js", ...fs.readdirSync(SRC).filter((f) => /^v15-/.test(f)).sort()];
const icons = {};
const okTag = /^(<(path|circle|rect|line|polyline|polygon|ellipse|g|\/g)\b[^>]*>)+$/;
for (const f of order) {
  if (!fs.existsSync(path.join(SRC, f))) continue;
  const s = fs.readFileSync(path.join(SRC, f), "utf8");
  for (const m of s.matchAll(/(?:ICONS\.(\w+)\s*=\s*|^\s*(\w+)\s*:\s*)'(<[^']+)'/gm)) {
    const name = m[1] || m[2], svg = m[3];
    if (okTag.test(svg.replace(/\s+/g, " ").replace(/> </g, "><"))) icons[name] = svg;
  }
}
const camel = (a) => a.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const jsx = (svg) => svg.replace(/<(\w+)([^>]*?)(\/?)>/g, (_, tag, attrs, self) => `<${tag}${attrs.replace(/([a-z-]+)=/g, (__, n) => " " + camel(n).trim() + "=").replace(/\s+/g, " ")}${self ? " /" : ""}>`);
const lines = Object.entries(icons).map(([k, v]) => `  ${JSON.stringify(k)}: <>${jsx(v)}</>,`);
fs.writeFileSync("src/components/icons.generated.tsx", `// 由 scripts/gen-icons.mjs 从 r2 原型生成，勿手改\nimport type { ReactNode } from "react";\n\nexport const ICONS: Record<string, ReactNode> = {\n${lines.join("\n")}\n};\n`);
console.log(Object.keys(icons).length, "icons");
