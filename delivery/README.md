# Xiaoxiao Studio · 1.5 prototype

[English](#english) · [中文](#中文)

---

## English

### Open it
- Unzip and double-click `index.html`. It opens in Chrome or Edge with no server and no sign-in. A desktop window 1280 px wide or more works best.
- The default language is English. To open in Chinese, add `?lang=zh` to the address, for example `index.html?lang=zh`. The EN / 中文 switch is in the left sidebar and in the demo panel.
- If your browser blocks local files, run this inside the folder and open http://127.0.0.1:8000 :

  ```
  python3 -m http.server 8000
  ```

### Demo panel (hidden by default)
The screens show what a customer sees, so the demo controls are hidden. Press **Shift + D** (or open `index.html?demo`) and a **Demo** button appears in the bottom-right corner; press Shift + D again to hide it. The demo controls also show the runtime switch in the sidebar and the "Phase 2" labels.

Click **Demo** to open the panel:
- **Review demo**: 4 one-click paths. Each one resets the data, switches the user type and opens the first page. A small card at the bottom right shows the steps and lights up the current one. Hover it to see all the steps, click a step to jump back, or click × to end the tour.
- **User persona**: new self-serve user, new account opened by an advisor, returning user.
- **Runtime environment**: web browser or the desktop app (TikTok can only go live from the desktop app).
- **Live quota**: enough, or 0 minutes (blocked at Go live).
- **Platform analytics API**: on or off. This changes what the review page shows.
- **Go-live demo**: goes smoothly, or fails once (Shopee fails at step 4; TikTok fails at the client sign-in; ending a live fails once).
- **Reset**: restores the data for the current user type.

Changes are saved in the browser. Reset or switch a path to start over.

### The 4 review paths
| # | Path | What to click |
|---|---|---|
| 1 | New user · first live | Sign up with a brand name → answer 2 questions → Home, start your first live → pick a template → Try with sample products → Preview → Go live or Schedule: the checks list what's left → Add live time |
| 2 | Returning · reuse & setup | Live → Create → start from a past live → Products & scripts (carried scripts to confirm) → Room & visuals (open the studio) → Interactions & Q&A (generate from products) → Preview from the top bar |
| 3 | Go live · Shopee & TikTok | Slow morning: Go live now, cancel the schedule → checks pass → 6 steps, step 4 fails → Retry this step → live. Then Flash sale (TikTok): Run checks and retry → Continue in the desktop app → stream setup → sign-in fails → Sign in again → live |
| 4 | Live control & review | Present now / pop in bag, watch where each reply comes from → open a section to see what's locked and what applies next round → End live (fails once) → Try again → review: base metrics first, then official data → answer a pinned question |

### Also in this round
- Avatars: **Use in a live** opens Create with that avatar already in.
- Products: tick products, then **Use in a new live** opens Create with the platform, shop and products already in.
- Settings: plan and usage with where each minute went, flagged words and allowed words, interface language.
- Knowledge base is not in this round. Its pages show a "coming soon" state that points to each live's Q&A.

Shop sign-in, product import, AI writing, payments and going live are all simulated. Product photos in `assets/` are AI-generated placeholders.

---

## 中文

### 打开方式
- 解压后双击 `index.html`，用 Chrome 或 Edge 直接打开，不用起服务、不用登录。建议电脑窗口宽度 1280 px 以上。
- 默认英文。想直接看中文，在地址后加 `?lang=zh`，例如 `index.html?lang=zh`。左侧栏和演示面板里也有 EN / 中文 切换。
- 如果浏览器不让打开本地文件，在文件夹里运行下面这行，再打开 http://127.0.0.1:8000 ：

  ```
  python3 -m http.server 8000
  ```

### 演示面板（默认收起）
界面按客户实际看到的样子展示，演示控件默认收起。按 **Shift + D**（或打开 `index.html?demo`），右下角会出现 **演示控制**（英文界面下叫 Demo）；再按一次收起。演示控件打开时，侧栏的运行环境切换和「二期」标签也会显示。

点 **演示控制** 打开面板：
- **评审演示**：4 个一键入口。点一下会重置数据、切到对应的用户类型并打开第一页。右下角会出现一张小卡片，列出这条路径的步骤并点亮当前一步。鼠标移上去能看全部步骤，点某一步可以回到那一步，点 × 结束演示。
- **用户角色态**：自助注册新客、后台开户新客、老客。
- **当前端侧环境**：Web 浏览器或 Electron 客户端（TikTok 只能在桌面客户端开播）。
- **额度**：有余额，或 0 分钟（开播时拦截）。
- **平台官方分析 API**：开或关，复盘页的展示会跟着变。
- **开播演示**：顺利，或失败一次（Shopee 在第 4 步失败；TikTok 在客户端登录失败；关播会失败一次）。
- **重置**：把当前用户类型的数据恢复成初始状态。

所有改动都存在浏览器里。想从头来，点重置或重新点一条演示路径即可。

### 4 条评审路径
| # | 路径 | 怎么点 |
|---|---|---|
| 1 | 新客首播 | 填品牌名注册 → 回答 2 个问题 → 首页开始第一场直播 → 选模板创建 → 用示例商品试试 → 预览 → 点开播或预约：检查列出还差什么 → 购买时长 |
| 2 | 老客复用和配置 | 直播 → 新建 → 从往期直播开始 → 商品和话术（带过来的话术逐条确认）→ 画面和贴片（打开画室）→ 互动和问答（按商品生成问答）→ 顶栏随时预览 |
| 3 | 双轨开播 | Slow morning：立即开播并取消原预约 → 检查通过 → 6 步进度，第 4 步失败 → 单步重试 → 开播。再看 Flash sale（TikTok）：重新检查并开播 → 切到桌面客户端 → 推流设置 → 登录失效 → 重新登录 → 开播 |
| 4 | 中控和复盘 | 马上讲 / 弹袋，看每条回复的来源 → 打开一节，看哪些锁定、哪些下一轮生效 → 关播（会失败一次）→ 再试一次 → 复盘：先看保底指标，再看官方数据 → 补答置顶的未回复问题 |

### 本轮其他改动
- 主播：**用于直播** 会打开新建弹窗，并带上这个主播。
- 商品：勾选商品后点 **用这些商品新建直播**，会打开新建弹窗，并带上平台、店铺和商品。
- 设置：套餐与用量（含每场用了多少分钟）、敏感词和白名单、界面语言。
- 知识库本轮不做，页面显示「即将上线」，并引导到每场直播的问答。

店铺授权、商品导入、AI 生成、付款和开播都是模拟的。`assets/` 里的商品图是 AI 生成的占位图。
