import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// 静态导出：out/ 用任意静态服务打开即可，不依赖后端
const nextConfig: NextConfig = {
  output: "export",
  devIndicators: false,
  trailingSlash: true,
  images: { unoptimized: true },
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  transpilePackages: ["@ai-live/i18n", "@ai-live/ui"],
};

export default withNextIntl(nextConfig);
