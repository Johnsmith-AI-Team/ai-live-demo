import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "../styles/10-app.css";
import "../styles/11-builder2.css";
import "../styles/12-result.css";
import "../styles/13-builder3.css";
import "../styles/14-builder4.css";
import "../styles/15-builder6.css";
import "../styles/16-builder7.css";
import "../styles/17-v15-s0.css";
import "../styles/18-v15-s1.css";
import "../styles/19-v15-s2.css";
import "../styles/20-v15-s3.css";
import "../styles/21-v15-s4.css";
import "../styles/22-v15-s5.css";
import "../styles/23-v15-s6.css";
import "../styles/24-v15-s7.css";
import "../styles/25-v15-s8.css";
import "../styles/26-v15-tidy.css";
import "../styles/27-v15-polish.css";
import "../styles/28-product-polish.css";
import "../styles/29-onboard-home.css";
import "../styles/30-visuals-ed.css";
import "../styles/31-kb.css";
import "../styles/32-host-caps.css";
import "../styles/33-break-ins.css";
import "../styles/34-plan-time.css";
import "../styles/35-split-scripts.css";
import "../styles/36-knowledge-basis.css";
import "../styles/37-studio-entry.css";
import "../styles/38-own-host.css";
import "../styles/39-flow-polish.css";
import "../styles/40-host-step.css";
import "../styles/41-talk-brand.css";
import "../styles/42-login.css";
import "../styles/43-home.css";
import "../styles/45-clips.css";
import "../styles/46-control.css";
import "../styles/47-kb-tidy.css";
import "../styles/48-hosts-lib.css";
import "../styles/49-shots.css";
import "../styles/50-live-room.css";
import "../styles/51-canvas-host.css";
import "../styles/49-fuke-videos.css";
import "../styles/50-fk-create.css";
import "../styles/51-fkc-create.css";

export const metadata: Metadata = { title: "Johnsmith.ai · v1.5" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      {/* 有些浏览器扩展会往 body 上加样式，不当成渲染不一致 */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
