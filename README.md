# 销销 1.5 交互原型 · Next.js 版

`tools/xiaoxiao-prototype-v15-r2`（静态 HTML / CSS / JS）的同功能重构，技术栈与仓库一致：Next.js 16 + React 19 + TypeScript + Tailwind 4 + next-intl（经 `@ai-live/i18n/react`）。目标是样式与交互与 r2 完全一致，路由地址也一致（`#/home`、`#/builder/<id>/<节>` …）。只用于评审，全部为模拟数据。

## 运行

```bash
pnpm install
pnpm dev          # http://127.0.0.1:3410
pnpm build        # 静态导出到 out/，任意静态服务器可打开（不支持直接双击 file://）
pnpm typecheck && pnpm lint
```

默认英文，`?lang=zh` 或左下角 / 演示面板切换中文；商家数据（直播名、商品、话术）保持英文。

## 结构

| 路径 | 内容 |
|---|---|
| `src/lib/store.ts` | 全局状态 S（localStorage）、种子数据（老客 / 自助新客 / 后台开户新客）、`render()` 刷新 |
| `src/lib/model.ts` | 直播内容判定：各节状态、配置进度、就绪、主按钮（r2 各层改写叠完后的最终口径） |
| `src/lib/i18n.tsx` | 语言切换、`useTx()`（`t` / `tx` / `label`）、跨模块文案 `Msg` |
| `src/lib/overlay.tsx` | 模态框、抽屉、浮动菜单、轻提示 |
| `src/lib/router.ts` / `actions.ts` / `slots.tsx` | 哈希路由、跨模块动作、演示面板与全局浮层挂载点 |
| `src/features/*` | 各页面与弹层，按功能分目录 |
| `src/styles/*.css` | 从 r2 原样搬来的样式，文件名前缀保持原加载顺序 |
| `src/messages/{en,zh}/*.json` | 语言包，一个命名空间一个文件 |

## 迁移工具（scripts/）

- `gen-zh.mjs`：由英文语言包生成中文，查 r2 的中英对照（`zh-dict.json`，由 `build-zh-dict.mjs` 抽取）。已有中文不覆盖，查不到的标 `TODO:`。可只处理指定命名空间：`node scripts/gen-zh.mjs home labels`。
- `gen-labels.mjs`：数据标签（场景名、语气、状态等）语言包。
- `gen-icons.mjs`：r2 全部图标转 JSX。
- `compare.mjs`：与 r2 逐页对照。两边同角色同路由，DOM 归一化后做 diff，并各截一张图：

```bash
node scripts/compare.mjs "#/builder/{draft:Tech week}/avatar" --lang zh
```

  加 `--deep` 再比逐元素计算样式、位置尺寸、伪元素、正在跑的动画、文本节点数和焦点，并做像素比对（差异图 `.px.png`）；`deep-explain.mjs <名称>` 列出具体哪个元素哪条属性不同。
- `crawl.mjs`：交互爬虫。在 r2 上找出页面里每个能点、能改的控件，两边各开一个全新环境做同一个操作，再比 DOM、样式、像素；打开了弹层或菜单的再往里点一层。两边固定同一时刻、同一随机种子。`triage.mjs` 把结果按差异原因归类。

```bash
node scripts/crawl.mjs "#/builder/{draft:Glow week}/interact" --depth 2
node scripts/triage.mjs cr_builder
```

- `flows.mjs` + `flows.json`：爬虫覆盖不到的操作（快捷键、回车提交、画室方向键 / 复制 / 撤销 / 删除、拖拽、悬停），按脚本逐步对照。
- `merge-text-nodes.mjs`：把 JSX 里相邻的文字和字符串表达式合成一个文本节点（r2 一段文字是一个节点，拆开后字形有亚像素差）。

## 刷新方式：模拟 r2 的整块重建

r2 每次 `render()` 都用 innerHTML 重建整个页面，并原地重画弹层内容；弹层里的操作多数只重画弹层，少数操作直接改 DOM。React 复用节点，表现会在几处不同，这里按 r2 的结果模拟：

| 刷新 | 用在 | 效果 |
|---|---|---|
| `render()`（store.ts） | r2 调 `render()` 的地方 | 跑重绘前钩子（关菜单、停试听、摘掉临时动画类）；按钮类控件丢焦点；提交后把页面和弹层内容里挂着的入场动画重播一遍，这次提交里关掉 CSS 过渡 |
| `redrawOverlay()`（overlay.tsx） | r2 只调 `openModal` / `xxDraw` 的地方 | 同上，但只作用于弹层内容，页面不动 |
| `repaint()`（store.ts） | r2 直接改 DOM、不重绘的地方 | 只刷新界面，焦点、动画、过渡都不动 |

正在输入文字时（焦点在文本框里）不做动画重播和关过渡，对应 r2 打字时不重绘。实现见 `store.ts` 的 `runRedrawFx` 和 `globals.css` 末尾。

## 产品化精修（1.5 评审版，相对 r2 有意改动）

评审版不再追求和 r2 逐像素一致，在 r2 样式之上加了一层精修，集中在 `src/styles/28-product-polish.css`：

- 演示控件默认收起：右下角演示面板、侧栏运行环境切换、「二期」「本轮不做」标签只在演示模式出现。按 **Shift+D** 或网址带 `?demo` 呼出，状态记在本机（`features/shell/demo.tsx`）。
- 状态有语义色：就绪 / 完成 / 已连接 = 绿，待修 = 琥珀，直播中 = 红点，已排期 / 待确认 = 蓝灰；黑色只留给主按钮和当前选中。去掉线框稿式的虚线徽标。
- 中控「系统在做什么」改成客户能懂的「主播运行状态」，去掉工程用语。
- 复刻主播换成逆光人像占位（`public/assets/host-clone.svg`），直播间场景加了光影层（`features/create/room.tsx`），知识库占位页改成「即将上线」空状态。
- 零碎：头像卡「公开」角标原来白底白字、编辑页左栏吸顶位置差 16px、中控按钮溢出卡片、只有一页时的分页、复数文案。
- 第二轮：异常状态（中断、需要处理）也改成点 + 文字；占位、新建类卡片去掉虚线框（上传拖放区、安全区、「计划中」这类有含义的虚线保留）；首页模板卡对齐；编辑页内容短时底栏下的灰条；复盘页「未回答的问题」区块内边距；侧栏二级菜单加引导线；头像库和声音页标题区高度统一，切换不再跳。
- 分段切换和标签页的选中块 / 下划线会从旧位置滑到新位置（`src/lib/glide.ts`，点击时记旧位置，提交后插一块临时滑块，结束就撤掉，不改各组件）。
- 第三轮（弹层与文案）：侧栏搜索和 ⌘K 接上快速搜索（`features/shell/search.tsx`，搜直播、商品、主播和页面，上下键选、回车打开）；通知抽屉去掉类型黑标签和工程用语，「模拟推送」只在演示模式出现；店铺授权、桌面端接力的说明改成商家能懂的话（技术徽标只在演示模式出现）；「改为立即开播」确认框重排版，时间改用和页面一致的时区；更多菜单里「删除」去掉按钮框；添加商品弹窗左侧来源选中改浅底；中控暂停主播时手机画面压暗并标出「主播已暂停」；提示里的「（演示）」「会在这里打开」改成正式说法。
- Step 7 走查（开播、中控、复盘）：按验收路径把 Shopee 开播（第 4 步失败后单步重试）、TikTok 切桌面端 4 步、中控、直播中锁定、关播失败、复盘和补答各走一遍。讲解顺序当前一行改成「讲解中」状态，弹出购物袋改成带文字的按钮（原来只有一个像垃圾桶的图标）；开播失败时顶栏也显示状态；关播和取消开播确认框重排；开播以后左栏不再出现「待检查」，已锁定的节底栏不再给「确认无误」；直播中开播设置页去掉重复的锁定说明；切桌面端弹窗按钮不再挤出弹窗；复盘的场次 ID / 直播间号和中控一致（TikTok 写作直播间号），平台数据拉回来前后「未回答问题」位置不变，没有平台数据时商品表表头照常显示；有必须处理项时检查弹窗按钮不再写「仍然开播」；预置失败原因和问答去掉对不上的说法（TikTok「定时开始」、美国店铺回答「马来西亚」），中文下失败原因也翻译。

`scripts/shots.mjs` 给主要页面截全分辨率图，精修时逐页看：

```bash
node scripts/shots.mjs --lang zh
node scripts/shots.mjs 'm_create=#/live@@__runAct("create")'
```

## 交付包

```bash
bash scripts/package.sh   # → dist/xiaoxiao-1.5-prototype.zip
```

静态导出，素材和 `/_next` 都是相对路径，解压后双击 `index.html` 就能打开（和 r2 交付包一样）。包里的说明是 `delivery/README.md`。

## 与 r2 的已知差异（精修之前的逐像素还原阶段）

- 复刻主播头像：r2 内联 data URI，这里用 `public/assets/host-clone.svg`，画面相同。
- TikTok 草稿未开播时的「定时和开播设置」：r2 里多插了一个闭合标签，底栏被挤出主区域横跨全宽；这里保持底栏在主区域内，不照搬这个问题。
- 时间相关的显示（开播时长、当前时间）两边截取时刻不同会有分钟 / 秒级差异。
- 个别文字原地改内容时（如演示条切运行环境），浏览器抗锯齿与 r2 新建节点略有不同，差几十个像素，DOM 与样式一致，肉眼不可见。

## 调试入口

对照脚本会用到几个挂在 `window` 上的入口：`__setPersona`（切角色）、`__s7Begin`（直接开播）、`__runAct`、`__e2` 等，只用于演示与对照。`window.__traceRender = true` 后每次整页重绘会打印调用栈，用来查多余的重绘。
