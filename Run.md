# LogSonic 运行/调试脚本速查

> 适用目录：仓库根目录 `c:\Users\zoceanfly\work\static\oceanfly\proj\logsonic`（Windows / PowerShell 5）
> 约定：开发时前后端分进程跑（后端 8080，前端 8081）；嵌入式单二进制仅用于发布。

## 1. 根目录脚本（推荐入口，`package.json`）

根目录 `package.json` 通过 `scripts/dev-all.mjs` 统一编排，**零第三方依赖**。

| 命令 | 作用 |
|---|---|
| `npm run dev` | 同时启动前端 + 后端（开发模式） |
| `npm run dev:fe` | 仅启动前端（Vite HMR） |
| `npm run dev:be` | 仅启动后端（`go run`） |
| `npm run dev:hot` | 同时启动前端 + 后端，且后端热更新 |
| `npm run dev:be:hot` | 仅启动后端，热更新 |
| `npm run build:embed` | 构建前端并复制产物到后端 embed 目录（`frontend build` + `copy:dist`） |
| `npm run copy:dist` | 仅复制 `frontend/dist` -> `backend/pkg/static/dist`（跨平台） |
| `npm run docker:build` / `docker:run` / `docker:stop` / `docker:logs` | Docker 镜像构建与容器管理（详见第 5 节） |

### 1.1 端口与环境变量（`dev-all.mjs`）

- `BACKEND_PORT`：后端端口，默认 `8080`
- `FRONTEND_PORT`：前端端口，默认 `8081`
- 前端以 `--strictPort` 启动（端口被占用会直接报错，不会偷偷漂移）。
- 后端默认：`go run . -port <BACKEND_PORT> -auto-port=false`（工作目录 `backend/`）。

PowerShell 示例：
```powershell
$env:BACKEND_PORT=18080; $env:FRONTEND_PORT=18081; npm run dev
```

### 1.2 后端热更新机制（`--hot` / `dev:hot` / `dev:be:hot`）

`scripts/dev-all.mjs` 的策略：
1. 优先使用 `air`（先找 PATH，再找 `%GOPATH%\bin\air.exe` / `%USERPROFILE%\go\bin\air.exe`）；
2. 找不到 `air` 时，使用内置 watcher：监听 `backend/` 下 `.go/.mod/.sum` 变更（400ms debounce），自动 `go build -o backend/tmp/main-dev.exe .` 后重启。
3. Windows 下通过 `taskkill /PID <pid> /T /F` 清理进程树；Ctrl+C 会停止全部子进程。

安装 air（可选，装了会优先用）：
```powershell
go install github.com/air-verse/air@latest
```

### 1.3 `copy-dist.mjs`（`npm run copy:dist`）

- 源：`frontend/dist`
- 目标：`backend/pkg/static/dist`（供 Go `//go:embed all:dist` 使用）
- 前置：必须已有 `frontend/dist/index.html`（先执行前端构建）。
- 行为：清空目标目录后复制（跨平台 Node fs 实现）。

## 2. 前端脚本（`frontend/package.json`）

在 `frontend/` 目录执行（或用 `npm run <script> --prefix frontend`）。

| 命令 | 作用 |
|---|---|
| `npm run dev` | Vite 开发服务器（默认端口取 `PORT`，否则 8080；见 `vite.config.ts`） |
| `npm run dev:8081` | Vite 开发服务器，固定 `8081` + `--strictPort`（推荐本地调试） |
| `npm run build` | 生产构建（输出 `frontend/dist`） |
| `npm run build:dev` | development 模式构建 |
| `npm run build:copy` | `cp -rf dist/ ../backend/pkg/static/dist/`（**bash/cp 命令，Windows PowerShell 不适用**，Windows 请用根目录 `npm run copy:dist`） |
| `npm run analyze` | 构建并输出 bundle 分析（`ANALYZE=true`） |
| `npm run analyze:imports` | 运行 `scripts/analyze-imports.js` |
| `npm run fix:imports` | 检查/预览 import 修复（不落盘） |
| `npm run fix:imports:apply` | 应用 import 修复 |
| `npm run lint` | ESLint 检查 |
| `npm run lint:fix` | ESLint 自动修复 |
| `npm run format` | Prettier 写入格式化 |
| `npm run format:check` | Prettier 格式检查 |
| `npm run preview` | 预览构建产物 |
| `npm run test` | Vitest 单测（一次性） |
| `npm run test:watch` | Vitest watch |
| `npm run test:coverage` | Vitest 覆盖率 |
| `npm run test:e2e` | Playwright E2E：`e2e-test.mjs`（默认 `E2E_BASE_URL=http://127.0.0.1:8080`） |
| `npm run test:e2e:full` | Playwright E2E：`e2e-comprehensive.mjs` |
| `npm run test:e2e:agentic` | Playwright E2E：`e2e-agentic-ui.mjs` |

E2E 说明：
- e2e 脚本**不会自动启动服务**；需先启动可访问的 LogSonic（嵌入式二进制或前后端分离服务）。
- 常用环境变量：`E2E_BASE_URL`、`E2E_API_URL`、`E2E_SCREENSHOT_DIR`。

## 3. 后端脚本（`backend/`）

### 3.1 直接运行（开发）

在 `backend/` 目录：
```powershell
go run . -port 8080 -auto-port=false
```
常用参数（见 `backend/main.go`）：`-host`、`-port`、`-auto-port`、`-storage`（也可用环境变量 `STORAGE_PATH`）。

> 注意：`backend/pkg/static/dist` 必须存在（`//go:embed all:dist`）。仓库已放置占位 `index.html`；正式嵌入构建请用根目录 `npm run build:embed`。

### 3.2 `backend/scripts/dev.sh`（bash，热重载）

- 作用：用 `air` 启动后端热重载（默认 `HOST=localhost`、`PORT=8080`）。
- 依赖：bash + `air`（`$HOME/go/bin/air` 或 PATH）。
- 用法（Git Bash/WSL/macOS/Linux）：
  ```bash
  cd backend
  ./scripts/dev.sh
  PORT=8081 ./scripts/dev.sh
  ```
- Windows 原生 PowerShell 不直接运行 `.sh`；Windows 下建议用根目录 `npm run dev:be:hot` 或 VSCode 调试配置。

### 3.3 `backend/.air.toml`

- air 配置：监听 `*.go/tpl/tmpl/html`，排除 `tmp/vendor/.git/docs/assets`。
- 构建：`go build -o ./tmp/main .`，启动 `./tmp/main`。

### 3.4 其他后端脚本（发布/平台/测试，主要面向 macOS/CI）

| 脚本 | 作用 |
|---|---|
| `backend/scripts/app-macos.sh` | 构建 macOS `.app` 包（可选签名/公证） |
| `backend/scripts/dev-macos-app.sh` | macOS app 开发构建/运行辅助 |
| `backend/scripts/sign-macos.sh` | macOS 签名 |
| `backend/scripts/signing-identity.sh` | 解析签名身份 |
| `backend/scripts/release.sh` | 发布流程脚本 |
| `backend/scripts/publish-cask.sh` | 发布 Homebrew cask |
| `backend/scripts/test-macos-app.sh` | macOS app 测试 |
| `backend/scripts/test_api.sh` | 后端 API 冒烟测试（bash + curl） |

（以上脚本多为 bash/macOS 环境；Windows 本地调试优先使用第 1/2/3.1 节。）

## 4. VSCode 调试/任务（`.vscode/`）

### 4.1 调试配置（`launch.json`）

需要 VSCode Go 扩展（`golang.go`，见 `.vscode/extensions.json`）。

| 配置名 | 作用 |
|---|---|
| `API: debug backend (breakpoints, 8080)` | 用 delve 启动 `backend` 并调试，可打断点（`-port 8080 -auto-port=false`） |
| `API: attach to running backend` | attach 到本机已运行的 Go 后端进程 |

### 4.2 任务（`tasks.json`）

| 任务 | 作用 |
|---|---|
| `web: vite dev (8081, HMR)` | 在 `frontend/` 启动 `npm run dev`（`PORT=8081`） |
| `api: hot reload (air, 8080)` | 在 `backend/` 执行 `air -c .air.toml`（需已安装 air） |

## 5. Docker（`Dockerfile` + npm 脚本）

### 5.1 根目录脚本（`package.json`）

| 命令 | 作用 |
|---|---|
| `npm run docker:build` | 构建镜像 `logsonic:latest`（多阶段：前端 Vite 构建 → 后端 embed 构建 → alpine 运行层） |
| `npm run docker:run` | 启动容器 `logsonic`：`-p 8080:8080`，数据卷 `logsonic-data:/data` |
| `npm run docker:stop` | 停止并删除容器 `logsonic` |
| `npm run docker:logs` | 跟随查看容器日志 |

PowerShell 示例：
```powershell
npm run docker:build
npm run docker:run
# 浏览器访问 http://localhost:8080
npm run docker:logs
npm run docker:stop
```

### 5.2 镜像说明（`Dockerfile`）

- **三阶段构建**：`node:22-alpine`（前端 `npm ci && npm run build`）→ `golang:1.26.11-alpine`（`go mod download` 缓存依赖 + `CGO_ENABLED=0` 静态编译，前端产物复制到 `pkg/static/dist` 一起 embed）→ `alpine:3.22` 运行层（仅 `ca-certificates`、`tzdata` 和二进制）。
- **非 root 运行**：容器内以 `logsonic` 用户运行，`/data` 目录已预置并赋权。
- **默认环境变量**：`HOST=0.0.0.0`、`PORT=8080`、`STORAGE_PATH=/data`、`LOGSONIC_AUTO_PORT=0`（容器内端口必须确定，禁用自动换端口兜底）。
- **持久化**：`VOLUME /data`；`docker:run` 使用命名卷 `logsonic-data`，删除容器后数据保留。
- **健康检查**：`HEALTHCHECK` 每 30s 请求 `/api/v1/info`（启动期 10s 内不计失败）。
- **构建上下文**：由 `.dockerignore` 控制，只保留 `backend/`、`frontend/` 源码；`.git`、`node_modules`、样例日志等不会进入构建上下文。
- **Host 头校验**：`HOST=0.0.0.0` 属非 loopback 绑定，默认不启用 Host 白名单校验；如需加固可传 `-e LOGSONIC_ALLOWED_HOSTS=your.host:8080`。

### 5.3 常用变体

```powershell
# 自定义端口映射（宿主机 18080 -> 容器 8080）
docker run -d --name logsonic -p 18080:8080 -v logsonic-data:/data logsonic:latest

# 挂载宿主机目录代替命名卷
docker run -d --name logsonic -p 8080:8080 -v C:/logsonic-data:/data logsonic:latest

# 自定义镜像 tag
docker build -t logsonic:0.0.1 .
```

## 6. 推荐调试组合（Windows）

- **分开调试（最稳）**：终端 A `npm run dev:be`（或 `dev:be:hot`） + 终端 B `npm run dev:fe`；浏览器开 `http://localhost:8081`（前端通过 `VITE_API_BASE_URL`/默认指向 `http://localhost:8080` 的 API）。
- **统一启动**：`npm run dev`（或 `npm run dev:hot`）。
- **Go 断点调试**：VSCode 运行 `API: debug backend (breakpoints, 8080)`；前端单独 `npm run dev:fe`（或运行任务 `web: vite dev (8081, HMR)`）。
- **嵌入式发布验证**：`npm run build:embed` 后在 `backend/` 执行 `go build -o ../logsonic.exe .`（或 `go run .`）并访问 `http://localhost:8080`。
- **容器验证**：`npm run docker:build && npm run docker:run`，浏览器访问 `http://localhost:8080`（注意先停掉占用 8080 的本地服务）。

## 7. 常见问题

- **`8080` 被占用**：停止占用进程，或改 `BACKEND_PORT`/`-port`；前端端口同理用 `FRONTEND_PORT`。
- **`failed to initialize storage ... lock storage`**：同一存储目录被另一个 LogSonic 实例占用；为新实例设置独立 `STORAGE_PATH`（例如临时目录）。
- **后端编译报 `pattern all:dist: no matching files found`**：缺少 `backend/pkg/static/dist`；执行 `npm run copy:dist`（需先有前端 dist）或确认占位文件存在。
- **`frontend/package.json` 的 `build:copy` 在 PowerShell 失败**：该脚本使用 `cp -rf`（bash）；Windows 请用根目录 `npm run copy:dist`。
- **E2E 报浏览器缺失**：执行 `npx playwright install chromium`（在 `frontend/`）。
- **`docker:run` 报端口占用**：本地已有服务占用 8080（比如 `npm run dev`）；先停掉，或按 5.3 改用 `-p 18080:8080` 映射到其他宿主机端口。
- **`docker:run` 报容器名冲突**：旧容器还在（含退出状态），先执行 `npm run docker:stop` 再重新 run。
- **Docker 构建慢/上下文巨大**：确认 `.dockerignore` 存在；新增无需入镜像的大目录（如数据集、截图）时同步补进 `.dockerignore`。
