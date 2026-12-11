import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([".next/**", "out/**", "next-env.d.ts", "coverage/**", "scripts/.compare/**"]),
  {
    // 本项目是评审用的交互原型，为了与 r2 静态原型的交互逐像素一致，沿用了它的状态模型：
    // 一份可变的全局状态 S，事件里直接改，再调 render() 统一刷新（见 src/lib/store.ts）。
    // 这种写法与 React Compiler 的以下规则冲突，仅在本项目关闭；正式应用（apps/）不适用。
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/refs": "off",
      "react-hooks/globals": "off",
      "react-hooks/purity": "off",
      // 图片尺寸、裁切与原型一致，不走 next/image
      "@next/next/no-img-element": "off",
    },
  },
]);
