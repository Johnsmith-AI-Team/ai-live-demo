import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// 静态导出：out/ 解压后双击 index.html 就能打开（和 r2 交付包一样不用起服务）。
// 页面内全用哈希路由、素材用相对路径；打包时把 /_next 也改成相对路径，开发时保持默认。
const base: NextConfig = {
  output: "export",
  devIndicators: false,
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  transpilePackages: ["@ai-live/i18n", "@ai-live/ui"],
};

const config = (phase: string): NextConfig =>
  withNextIntl({ ...base, assetPrefix: phase === PHASE_DEVELOPMENT_SERVER ? undefined : "." });

export default config;
