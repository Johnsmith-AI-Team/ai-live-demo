"use client";

import dynamic from "next/dynamic";

// 原型状态全在浏览器（localStorage），不做服务端渲染
const App = dynamic(() => import("../components/app").then((m) => m.App), { ssr: false });

export function ClientApp() {
  return <App />;
}
