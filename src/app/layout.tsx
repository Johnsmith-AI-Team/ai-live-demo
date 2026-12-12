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

export const metadata: Metadata = { title: "Xiaoxiao Studio · v1.5" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><link rel="icon" type="image/svg+xml" href="assets/logo.svg" /></head>
      <body>{children}</body>
    </html>
  );
}
