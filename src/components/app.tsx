"use client";

import { flushSync } from "react-dom";
import { useEffect, useReducer, useRef } from "react";
import { BuilderPage } from "../features/builder";
import { ControlPage } from "../features/control";
import "../features/create";
import { HomePage } from "../features/home";
import { ConnectionsPage, KbPage, LooksPage, ProductsPage, SettingsPage, VideosPage, VoicesPage } from "../features/library";
import { CalendarPage, HistoryPage, LivePage } from "../features/lists";
import { SignupPage, WelcomePage } from "../features/onboard";
import { ResultPage } from "../features/result";
import "../features/tours";
import { startClock } from "../features/shell/clock";
import { DemoBar } from "../features/shell/demo";
import { LocaleProvider } from "../lib/i18n";
import { closeMenu, closeOverlay, currentOverlay, dismissOverlay, MenuRoot, OverlayRoot, RedrawFx, ToastRoot } from "../lib/overlay";
import { UndoBar } from "../features/library/kb-ui";
import { setRouteRenderer, useRoute } from "../lib/router";
import { initGlide } from "../lib/glide";
import { initMorph } from "../lib/morph";
import { rootSlots } from "../lib/slots";
import { load, onBeforeRender, render, useApp } from "../lib/store";
import { initScrollbars } from "../lib/scrollbars";

let booted = false;
function boot() {
  if (booted) return;
  booted = true;
  load();
  startClock();
  onBeforeRender(closeMenu);
  // r2 每次 render 都重建 .main，换页时加的 nv-enter 在下一次刷新就没了
  onBeforeRender(() => document.querySelector(".shell .main")?.classList.remove("nv-enter"));
  setRouteRenderer(render);
  render();
  initGlide();
  initMorph();
}

function Page() {
  const S = useApp();
  const [a, b, c, d] = useRoute();
  // 自助注册新客还没走完进场：首页跳到当前进场步骤（原型 Step 1）
  const onboarding = S.persona === "new_self" && (S.onboard as { stage: string })?.stage !== "done";
  const out = !!S.signedOut;
  useEffect(() => {
    if (out) { if (a !== "signup") location.hash = "#/signup"; return; }
    if ((a === "home" || !a) && onboarding) location.hash = "#/" + (S.onboard as { stage: string }).stage;
  }, [a, out, onboarding, S.onboard]);
  // 退出登录后：打开任何地址都只显示登录页
  if (a === "signup" || out) return <SignupPage />;
  if (a === "welcome") return <WelcomePage />;
  if ((a === "home" || !a) && onboarding) return null;
  if (a === "builder") return <BuilderPage id={b!} sec={c || "platform"} view={d} />;
  if (a === "control") return <ControlPage id={b!} />;
  if (a === "live") return <LivePage />;
  if (a === "avatars") return b === "voices" ? <VoicesPage /> : b === "videos" ? <VideosPage tab={c} /> : <LooksPage />;
  if (a === "calendar" || a === "schedule") return <CalendarPage />;
  if (a === "history") return <HistoryPage />;
  if (a === "result") return <ResultPage id={b!} n={c} extra={d} />;
  if (a === "connections") return <ConnectionsPage />;
  if (a === "products") return <ProductsPage />;
  if (a === "kb") return <KbPage sub={b} />;
  if (a === "settings") return <SettingsPage />;
  return <HomePage />;
}

// 模块加载时（只在浏览器里）初始化，不在渲染过程中触发刷新
boot();

export function App() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const first = useRef(true);
  useEffect(() => {
    // 换页：关弹层、回到顶部、页面淡入（与原型 hashchange 一致）
    const onHash = () => {
      if (currentOverlay()) closeOverlay(true);
      // 原型 render 是同步的，紧接着给新页面的 .main 加 nv-enter；这里也要先把新页面提交出来
      flushSync(render);
      window.scrollTo(0, 0);
      const m = document.querySelector(".shell .main");
      if (m) {
        // 和原型一样一直挂到下一次整页重绘（onBeforeRender 里摘掉）
        m.classList.remove("nv-enter"); void (m as HTMLElement).offsetWidth; m.classList.add("nv-enter");
      }
      bump();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector("body > .menu")) closeMenu();
      else if (currentOverlay()) dismissOverlay();
    };
    window.addEventListener("hashchange", onHash);
    document.addEventListener("keydown", onKey);
    const offSb = initScrollbars();
    first.current = false;
    return () => { window.removeEventListener("hashchange", onHash); document.removeEventListener("keydown", onKey); offSb(); };
  }, []);
  return (
    <LocaleProvider>
      <RedrawFx />
      <div id="app">
        <Page />
        <DemoBar />
      </div>
      <OverlayRoot />
      <MenuRoot />
      <ToastRoot />
      <UndoBar />
      {rootSlots().map(({ C }, i) => <C key={i} />)}
    </LocaleProvider>
  );
}
