# 前端布局优化：左侧图标栏常驻 + 视觉统一

## Context

用户反馈：点击左侧 56px 图标栏的 Import / Settings 后整个视图"跳掉"——因为 `LeftRail` 只在 `pages/Home.tsx` 内渲染，而 `/import`、`/settings/*` 是独立路由页面（自渲染顶栏，无 rail），离开 Home 后 rail 消失，只能靠各页的 "Back to home" 返回。目标：**rail 与品牌角标常驻所有页面**，同时顺手修复几处视觉不一致（暗色模式硬编码色、内联 hover hack、404 页灰底），全程不影响现有功能。

## 现状要点（已核实）

- `App.tsx`：`/` = Home（嵌套 index 与 `/agent`），`/import`、`/settings/*` 6 子页、`*` NotFound，全部 lazy + 外层 Suspense
- `Home.tsx` 自渲染三块 fixed 元素：Brand cell（web 56×44 / native 124×44，traffic lights 保留区）、TopBar（内含 Header）、LeftRail 容器；主内容靠 margin 偏移（fixed shell 不占文档流）
- `LeftRail` 靠 props 接收面板开合与 toggle 回调（Home 本地状态）；`useSidebarStore` 已有 `request(panel, open)` → `pending` 机制，Home 挂载时会消费 pending（注释明确支持跨页请求）
- e2e 依赖的选择器（必须保持不变）：`nav.ls-workspace-rail`、rail 内 8 个按钮 aria-label、`.ls-app-header`、`aside.ls-agent-dock`、`input[aria-label="Search logs"]`、brand cell 的 `data-native-drag`
- 现存小 bug：coloring 按钮 active 判断漏了 isHome 门控（开着 coloring 去 Import 页 rail 仍高亮）

## 方案（A1：Brand cell + rail 上移到持久 Shell，各页顶栏自理）

不迁移 TopBar/Header、不迁移 Home 本地状态——最小改动达成"rail 常驻"。

### Step 1 新建共享布局常量 `src/lib/layout-constants.ts`

导出 `RAIL_W=56`、`TOPBAR_H=44`、`TRAFFIC_LIGHT_ZONE_W=78`（连同 Home.tsx:36-48 注释一起搬）、`NATIVE_BRAND_CELL_W=124`、`BRAND_ICON_W=26`、`brandCellWidth()`（native 124 / web 56）。Home.tsx 本地同名常量删除改 import。

### Step 2 LeftRail 改 store 驱动（原子改 LeftRail.tsx + Home.tsx）

- LeftRail 删除全部 props，订阅 `useSidebarStore` 的 `current` 与 `request`
- 面板按钮（filter/fields/sources/coloring，注意 coloring 的 store id 是 `styling`）：
  - `active = isHome && current.panel === id && current.open`
  - 点击：非 Home → `request(panel, true)` + `navigate('/')`（跳回 Home 且面板打开，与 Agent 按钮现有语义一致）；Home → `request(panel, !open)` toggle
- Logs 按钮：非 Home → `navigate('/')`；Home 且面板开 → `request(current.panel, false)`；`active = isHome && !current.open`
- Agent / Import / Settings 三按钮原样保留
- Home.tsx 删除 `toggleFilter/toggleFields/toggleSources/toggleColoring` 四个 useCallback 与 LeftRail 的 8 个 props（TopBar 的 Header props 不动）

### Step 3 新建 AppShell + layout route（核心步骤）

- 新建 `src/components/Shell/AppShell.tsx`（eager）：从 Home **原样搬移** BrandMark 组件、brand cell div（`data-native-drag`、zIndex 70、native 对齐计算原样）、rail 容器 div（fixed top:44 left:0 bottom:0 w:56 z:60），内部渲染无 props 的 `<LeftRail />`；主体 `<Suspense fallback={<PageFallback/>}><Outlet/></Suspense>`（PageFallback 加 `paddingLeft: brandCellWidth` 防 spinner 被 rail 遮挡）
- `App.tsx`：`<Route element={<AppShell />}>` 包住所有页面路由（layout route 模式）；外层 Suspense 移除（LoadingScreen 移入 AppShell）→ 切页/冷加载时 rail 不闪
- `Home.tsx`：删除 brand cell、rail 两块 JSX 与 `BrandMark`、`LeftRail` import；TopBar/Header/侧面板/主内容/Agent dock/StatusBar 全部不动
- NotFound 自动被 shell 包住

### Step 4 Import / Settings 页面避让常驻 rail

- `ImportLayout.tsx`：topbar 行加 `marginLeft: brandCellWidth`（padding 统一 `'0 14px'`，删除 `NATIVE_LEFT_INSET` hack）；`ls-imp-body` 与 footbar 加 `marginLeft: RAIL_W`（否则 Import 按钮被 rail 压住）
- `SettingsLayout.tsx`：topbar 行加 `marginLeft: brandCellWidth` + 补 `ls-native-chrome` class；body 的 `maxWidth:1100` 居中容器**外包一层** `paddingLeft: RAIL_W` 的 div（不能直接改 marginLeft，会破坏 mx-auto 居中）

### Step 5 NotFound 主题化

`bg-gray-100` → `var(--ls-bg-1)` + `paddingLeft: var(--ls-rail-w)`；`text-gray-600` → `var(--ls-text-2)`；链接 → `var(--ls-accent)`

### Step 6 顺手美化（与主链路解耦）

- `LogViewerTableStyles.css`：三处硬编码 `#f1f5f9`（行 hover 等）→ `var(--ls-bg-2)`，修复暗色模式刺眼白块
- `SettingsLayout.tsx` Back 按钮的内联 `onMouseEnter/Leave` JS hover hack → 一条 `.ls-set-back:hover` CSS 规则

## 关键文件

- `frontend/src/App.tsx`
- `frontend/src/components/Shell/AppShell.tsx`（新建）
- `frontend/src/components/Shell/LeftRail.tsx`
- `frontend/src/lib/layout-constants.ts`（新建）
- `frontend/src/pages/Home.tsx`
- `frontend/src/components/Import/ImportLayout.tsx`
- `frontend/src/pages/settings/SettingsLayout.tsx`
- `frontend/src/pages/NotFound.tsx`
- `frontend/src/components/Home/LogViewer/LogViewerTableStyles.css`

## 验证

1. `npm run lint` + `npx tsc --noEmit` + `npm run test`（重点 LeftRail.agent.test.tsx、Home.agent-mode.test.tsx）
2. `npm run dev` 手动冒烟：Home → rail 点 Import（rail 保留、页面避让）→ Settings → Logs；Filters/Fields/Sources/Coloring 开合与高亮；Import 页点 Filters 应跳回 Home 且面板打开；Ctrl+J agent dock；暗色模式目检
3. e2e（设 `E2E_BASE_URL=http://localhost:8081` 指向 dev 前端）：必跑 `node e2e-agentic-ui.mjs`（覆盖 brand/rail 几何断言、rail 8 按钮、Import/Settings 导航全流程）+ `node e2e-test.mjs` + `node e2e-facets.mjs` + `node e2e-sources.mjs`
4. native（macOS）无法本地验证：靠"三块 fixed 元素逐字节搬移 + 常量共享"静态保证

## 明确不做

- 不迁移 TopBar/Header 进 AppShell、不迁移 Home 本地 sidebar 状态、不改 AgentBridge/agent dock/StatusBar
- 不新增依赖、不动后端
