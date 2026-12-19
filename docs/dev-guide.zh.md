# 开发上手指南（中文）

面向第一次接触本仓库的开发者：项目是干嘛的、代码怎么组织、日常开发用哪些命令、Agent 是怎么回事、有哪些容易踩的坑。贡献政策（PR 规范、离线承诺）见根目录 [CONTRIBUTING.md](../CONTRIBUTING.md)，运行与部署完整说明见 [Run.md](../Run.md)，英文开发文档见 [development.md](development.md)。

## 目录

1. [项目简介与架构](#项目简介与架构)
2. [Agent 是什么](#agent-是什么)
3. [环境搭建](#环境搭建)
4. [常用脚本速查](#常用脚本速查)
5. [日常开发流程](#日常开发流程)
6. [搜索语法速查](#搜索语法速查)
7. [常见坑](#常见坑)
8. [文档索引](#文档索引)

---

## 项目简介与架构

LogSonic 是一个**本地优先**的日志分析 + AI 调查工作台：拖入日志文件、监视文件夹或直播 stdin，本地索引（Bleve）毫秒级检索，并内置一个可调用工具、自主调查日志的 AI Agent。

```
┌─ frontend/  React 18 + TypeScript + Vite + Zustand + Radix UI + Tailwind
│    构建产物拷贝到 backend/pkg/static/dist，由 Go 二进制 //go:embed 内嵌
│
└─ backend/   Go
     ├─ pkg/server/           HTTP API + 中间件（Host 白名单、Agent 回环防护）
     │   └─ handlers/         具体路由实现（日志、导入、Agent、MCP …）
     ├─ pkg/storage/          Bleve 索引：按天分片，查询解析在此（search.go）
     ├─ pkg/agentmcp/         Agent 外接 MCP 服务器的管理
     ├─ pkg/mcp/              对外暴露的 MCP 服务器（63 个工具）
     └─ pkg/watch/            文件夹监视、持续摄取
```

要点：

- **单二进制发布**：前端构建后嵌入后端，`go build` 即得完整应用；开发时前后端分开跑（见下文）。
- **索引按天分片**：`pkg/storage` 里每天一个 Bleve 索引，查询并行打满所有命中分片。
- **无遥测、无强制云端**：CSP 强制隔离外联，CI 里有验证；这是项目的北极星，任何改动不得破坏。

## Agent 是什么

Agent 是内置的 **AI 日志调查助手**（`Cmd/Ctrl+J` 打开右侧 dock），不是聊天窗口：它按需调用有界工具（导入、直方图、稀有模式全扫描、分面、窗口对比、行查询等），LogSonic 执行工具并把结果回传给模型，循环直到给出结论，证据直接投影到日志表格。

- 模型侧支持两种 API 格式：Anthropic Messages（`/v1/messages`）与 OpenAI Chat Completions（`/chat/completions`），因此本地 Ollama / LM Studio 也能用（100% 离线）。
- 配置存 `<storage>/agent.json`（0600），页面在 **设置 → Agent**；环境变量优先于已存配置（页面上显示为锁定）。
- 安全边界：`/api/v1/agent/*` 默认只允许本机回环访问；Docker / 局域网访问需加 `-e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1`（见 [常见坑](#常见坑)）。外部 MCP 工具调用一律要操作者审批。

深入阅读：[agent-mode.md](agent-mode.md)（布局与交互）、[agent-security.md](agent-security.md)（审批门与防护）、[local-models.md](local-models.md)（本地模型接线）。

## 环境搭建

要求：Go ≥ 1.26.11、Node ≥ 20。

**首次必须先构建一次前端**，否则后端编译不过（`//go:embed all:dist` 在空目录上会报 `no matching files found`）：

```bash
cd frontend
npm ci
npm run build
npm run build:copy   # 拷贝到 backend/pkg/static/dist
```

之后日常开发直接双进程（嵌入副本只需存在，不需最新）：

```bash
# 方式一：根目录一条命令同时起前后端
npm run dev

# 方式二：分开跑
cd backend  && go run . -port 8080 -auto-port=false   # 后端 :8080
cd frontend && PORT=8081 npm run dev                   # 前端 :8081（热更新）
```

浏览器开 **http://localhost:8081**（前端通过 CORS 调 `http://localhost:8080`；可用 `VITE_API_BASE_URL` 覆盖）。

后端热重载（可选）：`go install github.com/air-verse/air@latest`，然后 `cd backend && ./scripts/dev.sh`。

## 常用脚本速查

根目录（`package.json`）：

| 命令 | 作用 |
|---|---|
| `npm run dev` / `dev:fe` / `dev:be` | 同时 / 只前端 / 只后端起开发进程 |
| `npm run dev:hot` / `dev:be:hot` | 带后端热重载（air） |
| `npm run build:embed` | 构建前端并拷入后端（发布/嵌入用） |
| `npm run docker:build` / `docker:run` | 构建镜像 / 起容器（run 已带 Agent 非本机开关） |

前端（`frontend/`）：

| 命令 | 作用 |
|---|---|
| `npm run dev` | Vite 开发服务器（`PORT=8081` 指定端口） |
| `npm run build` | 生产构建 |
| `npm run lint` / `lint:fix` | ESLint 检查 / 自动修 |
| `npm run format` / `format:check` | Prettier 格式化 / 校验 |
| `npm run test` / `test:watch` / `test:coverage` | Vitest 单测 |
| `npm run test:e2e` / `test:e2e:agentic` | Playwright E2E / Agent UI E2E |

后端（`backend/`）：

```bash
go test ./...                          # 全部测试
go test ./pkg/storage/ -v              # 指定包
go run . -port 8080 -auto-port=false   # 手动起服务
```

## 日常开发流程

1. **开分支**：从最新 `main` 切出功能分支，一个 PR 一个逻辑改动。
2. **改代码**：前端在 `frontend/src`，后端在 `backend/pkg`；行为改动要补/改测试。
3. **自查**：提交前跑 `npm run lint && npm run test`（前端）和 `go test ./...`（后端）。
4. **提交**：约定式前缀 + 中文描述，例如 `feat(docker): 更新 Docker 相关命令和配置`、`fix(storage): ...`。类型：`feat` / `fix` / `refactor` / `docs` / `test` / `chore`。
5. **文档与 i18n**：改了面向用户的行为（新语法、新设置、新工具）要同步更新 `README.md` / `docs/` 对应文件，且 `frontend/src/lib/i18n/locales/{zh,en}/` 两份语言必须成对改。
6. **离线红线**：不加遥测、不加非可选的网络调用；AI 功能必须 opt-in、自带 key 或本地模型。

## 搜索语法速查

搜索框用 Bleve 查询字符串语法（页面里点 "?" 看弹窗版完整说明）：

| 语法 | 示例 | 说明 |
|---|---|---|
| 自由文本 | `error` | 任意字段 |
| 精确短语 | `"connection timeout"` | 引号包裹 |
| 字段限定 | `level:error` | 任意列名都可用 |
| 排除 | `-network` 或 `NOT network` | |
| 必须 | `+level:ERROR +service:api` | AND |
| 或 | `service:api OR service:auth` | 词项之间默认就是 OR |
| 数值范围 | `latency:>100`、`status:>=400` | `>` `>=` `<` `<=` |
| 通配符 | `mess*`、`m*ge` | |
| 模糊匹配 | `errro~` | 容忍拼写误差 |
| 正则 | `/light (beer\|wine)/` | 正斜杠包裹 |
| 转义 | `status\:200` | 特殊字符前加 `\` |

**分词陷阱（最常见"搜不到"的原因）**：标点会并入词元。日志里的 `XOrm.Watch:` 是一个整体 token，直接搜 `XOrm` 是 **0 命中**，要写 `xorm*` 或 `"xorm.watch"`。

## 常见坑

| 现象 | 原因与解法 |
|---|---|
| `go build` 报 `pattern all:dist: no matching files found` | 首次克隆后没构建过前端，见 [环境搭建](#环境搭建) 的一次性构建 |
| 搜索结果为 0 但日志明明存在 | 多半是分词陷阱，用通配符或引号短语，见上文 |
| 设置 → Agent 页报 `Server returned 403.` 且输入框全灰 | Agent 接口默认仅限本机回环。开发页用 `localhost`（而非 `127.0.0.1`）访问即可；Docker / 局域网部署加 `-e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1`，见 [Run.md §5.4](../Run.md) |
| 前端调不到后端 | 确认后端在 `:8080`；前端开发页走 `http://localhost:8080`（`VITE_API_BASE_URL` 可覆盖） |
| 改了 i18n 只改了一半 | `zh` / `en` 两份 locale 的 key 必须成对出现 |

## 文档索引

| 文档 | 内容 |
|---|---|
| [../README.md](../README.md) | 项目全貌、Agent 工具表、模型接入 |
| [../Run.md](../Run.md) | 运行、Docker、局域网访问、Agent 403 详解 |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | 贡献政策与 PR 规范（英文） |
| [development.md](development.md) | 开发环境细节（英文） |
| [agent-mode.md](agent-mode.md) | Agentic 布局与 Agent 交互设计 |
| [agent-security.md](agent-security.md) | Agent 安全模型与审批门 |
| [local-models.md](local-models.md) | Ollama / LM Studio 本地模型配置 |
| [template-storage.md](template-storage.md) | 模板化存储设计 |
| [../demo/agent-eval/README.md](../demo/agent-eval/README.md) | Agent 场景评测基准 |
