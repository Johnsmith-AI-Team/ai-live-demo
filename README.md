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

## 与 r2 的已知差异

- 复刻主播头像：r2 内联 data URI，这里用 `public/assets/host-clone.svg`，画面相同。
- TikTok 草稿未开播时的「定时和开播设置」：r2 里多插了一个闭合标签，底栏被挤出主区域横跨全宽；这里保持底栏在主区域内，不照搬这个问题。
- 时间相关的显示（开播时长、当前时间）两边截取时刻不同会有分钟 / 秒级差异。

## 调试入口

对照脚本会用到几个挂在 `window` 上的入口：`__setPersona`（切角色）、`__s7Begin`（直接开播）、`__runAct`、`__e2` 等，只用于演示与对照。
