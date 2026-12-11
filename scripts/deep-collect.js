// 深度对照采集：逐元素记录位置尺寸 + 计算样式（含 ::before/::after）+ 正在跑的动画
(() => {
  const P = ["display","position","box-sizing","margin","padding","border-top","border-right","border-bottom","border-left","border-radius",
    "background-color","background-image","background-size","background-position","color","font-family","font-size","font-weight","font-style","line-height",
    "letter-spacing","text-align","text-transform","text-decoration-line","text-overflow","white-space","word-break","opacity","transform","transform-origin",
    "box-shadow","z-index","overflow-x","overflow-y","cursor","visibility","gap","row-gap","column-gap","flex-direction","flex-wrap","flex-grow","flex-shrink",
    "flex-basis","align-items","align-self","justify-content","grid-template-columns","grid-template-rows","filter","backdrop-filter","outline-style","outline-width",
    "outline-color","outline-offset","transition-property","transition-duration","transition-timing-function","transition-delay","animation-name","animation-duration",
    "animation-timing-function","animation-delay","animation-iteration-count","pointer-events","object-fit","object-position","clip-path","mix-blend-mode",
    "inset","min-width","max-width","min-height","max-height","vertical-align","list-style-type","stroke","stroke-width","fill","user-select","scroll-behavior","caret-color","accent-color","resize","appearance","font-variant-numeric","-webkit-line-clamp"];
  const PS = ["content","display","position","inset","width","height","background-color","background-image","border-top","border-radius","transform","opacity","color","box-shadow","animation-name"];
  const r = (n) => Math.round(n * 2) / 2;
  const out = [];
  const label = (el) => el.tagName.toLowerCase() + ((el.getAttribute("class") || "").trim() ? "." + el.getAttribute("class").trim().split(/\s+/).sort().join(".") : "");
  const roots = (window.__DSEL || "#app").split(",").map((s) => document.querySelector(s.trim())).filter(Boolean);
  const walk = (el, path) => {
    const cs = getComputedStyle(el), b = el.getBoundingClientRect();
    const st = P.map((p) => p + ":" + cs.getPropertyValue(p)).join("; ");
    // 直接文本节点个数：r2 用 innerHTML 一段文字一个节点，React 可能拆成多个，拆开会有亚像素差
    const tn = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim() !== "").length;
    out.push(`${path} ${label(el)} @${r(b.x)},${r(b.y)} ${r(b.width)}x${r(b.height)} sc=${el.scrollTop},${el.scrollLeft} | tn:${tn}; ${st}`);
    for (const pe of ["::before", "::after"]) {
      const c = getComputedStyle(el, pe);
      if (c.content && c.content !== "none" && c.content !== "normal") out.push(`${path}${pe} | ` + PS.map((p) => p + ":" + c.getPropertyValue(p)).join("; "));
    }
    if (el.tagName === "svg") return;
    [...el.children].forEach((c, i) => walk(c, path + "/" + i));
  };
  roots.forEach((el, i) => walk(el, "R" + i));
  const anim = document.getAnimations().map((a) => {
    const t = a.effect && a.effect.target; const k = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
    return `ANIM ${a.constructor.name} ${a.animationName || a.transitionProperty || ""} on ${t ? label(t) : "?"} dur=${k.duration} delay=${k.delay} ease=${k.easing} state=${a.playState}`;
  }).sort();
  const act = document.activeElement;
  return out.concat(anim, ["FOCUS " + (act ? label(act) : "none"), "SCROLL " + scrollX + "," + scrollY]).join("\n");
})()
