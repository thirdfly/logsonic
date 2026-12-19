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
| `npm run docker:build` / `docker:run` / `docker:run:strict` / `docker:stop` / `docker:logs` | Docker 镜像构建与容器管理（详见第 5 节） |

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
| `npm run docker:run` | 启动容器 `logsonic`：`-p 8080:8080`，数据卷 `logsonic-data:/data`，并开启 Agent 非本机访问（见 5.4） |
| `npm run docker:run:strict` | 同上，但**不开启** Agent 非本机访问（Agent 设置页在容器内会返回 403） |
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

> 容器内跑的日志目录在卷 `logsonic-data` 里；要导入宿主机上的日志文件，用 `-v` 把宿主机目录挂进容器，再在导入页填容器内路径（例如 `-v C:/logs:/logs`，导入页写 `/logs/app.log`）。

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
docker run -d --name logsonic -p 18080:8080 -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 -v logsonic-data:/data logsonic:latest

# 挂载宿主机目录代替命名卷
docker run -d --name logsonic -p 8080:8080 -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 -v C:/logsonic-data:/data logsonic:latest

# 自定义镜像 tag
docker build -t logsonic:0.0.1 .
```

> 只要 Agent 页面需要能编辑（Docker / 局域网访问），就带上 `-e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1`。

### 5.4 Agent 页面在容器里报 403（不可编辑）的原因与解法

`/api/v1/agent/*` 默认只允许**本机回环**访问（Agent 工具能读本地文件路径、用 AWS profile，所以默认收紧）。容器内 `HOST=0.0.0.0` 且端口映射后，后端看到的对端地址是 Docker 网关（如 `172.17.0.1`），**不是 `127.0.0.1`**，因此：

- 设置 → Agent 页显示 `Server returned 403.`
- 端点、模型、API Key 三个输入框全部 `disabled`（因为配置加载失败，`settings` 始终为 `null`）

解法是显式开启非本机访问（默认关闭，不影响裸机/直跑的安全行为）：

```powershell
docker run -d --name logsonic -p 8080:8080 -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 -v logsonic-data:/data logsonic:latest
```

或用环境变量/命令行参数在裸机运行：
```powershell
$env:LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1; npm run dev:be
# 或
cd backend; go run . -agent-allow-non-loopback
```

开启后**仍然保留**两道防护：跨站请求（`Sec-Fetch-Site: cross-site`）和异源 Origin 都会被拒绝，只允许同源页面调用。安全边界从"本机"变成"能访问这个页面的同源请求"——所以**只在可信网络中开启**（本机、家庭/公司内网），不要直接暴露到公网。注意：开关打开后 DNS rebinding 这一层保护会变弱（攻击者域名解析到内网 IP 后，其页面与请求同源），这也是不建议暴露公网的原因。

相关实现：[agent_security.go](backend/pkg/server/agent_security.go) 的 `agentGuard(allowNonLoopback)`（`-agent-allow-non-loopback` / `LOGSONIC_AGENT_ALLOW_NON_LOOPBACK`）。

### 5.5 拉取 CI 构建好的镜像（ghcr.io）

`.github/workflows/docker.yml` 在 push 到 `main` 或打 `v*` tag 时自动构建并推送多架构镜像（amd64 + arm64）到 GitHub Container Registry，使用内置 `GITHUB_TOKEN`，**无需配置任何 secret**：

| 事件 | 产出 tag |
|---|---|
| push `main` | `ghcr.io/<owner>/logsonic:edge`、`sha-<短哈希>` |
| push tag `v1.2.3` | `1.2.3`、`1.2`、`latest` |
| PR | 只构建不推送（验证 Dockerfile 可构建） |

```powershell
docker pull ghcr.io/<owner>/logsonic:latest
docker run -d --name logsonic -p 8080:8080 -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 -v logsonic-data:/data ghcr.io/<owner>/logsonic:latest
```

以实际 CI 产物为例（`thirdfly` 仓库、commit `13c722d` 构建的 `sha-` tag）。本机试用：

```powershell
docker run -d --name logsonic -p 8080:8080 -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 -v logsonic-data:/data ghcr.io/thirdfly/logsonic:sha-13c722d
```

> 拉取 ghcr 报 `unauthorized` 有两种解法：① 把包改为 public（见本节末尾，零配置）；② `docker login ghcr.io`（用户名填 GitHub 账号，密码用勾选了 `read:packages` 的 PAT）。CI 也会在配置了 `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` 两个 repository secret 后把镜像**同步推送到 Docker Hub**（`<dockerhub用户名>/logsonic`，默认公开，tag 与 ghcr 相同），作为免登录的镜像源。

服务器常驻部署（自定义端口 `9005`、宿主机目录持久化、开机/崩溃自动重启）：

```bash
mkdir -p /root/devops/logsonic/logsonic-data && chown 100:101 /root/devops/logsonic/logsonic-data

docker run -d --name logsonic --restart unless-stopped -p 9005:8080 \
  -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 \
  -v /root/devops/logsonic/logsonic-data:/data \
  ghcr.io/thirdfly/logsonic:sha-13c722d
```

参数说明：

| 参数 | 作用 |
|---|---|
| `-d --name logsonic` | 后台运行并命名，便于 `docker logs -f logsonic` / `docker stop logsonic` |
| `--restart unless-stopped` | 容器异常退出或宿主机重启后自动拉起；仅手动 `docker stop` 不重启。与 `always` 的区别：守护进程重启后 `always` 连手动停止过的容器也会拉起 |
| `-p 9005:8080` | 宿主机端口 → 容器端口（容器内固定 `EXPOSE 8080`）；换宿主机端口改左半边，如 `-p 18080:8080` |
| `-e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1` | Docker 端口映射后对端是网关 IP 而非 `127.0.0.1`，不加则 设置→Agent 页报 403、输入框全灰（见 5.4） |
| `-v <宿主机目录>:/data` | 持久化存储（索引、`agent.json`、`mcp.json`）；不挂卷则删容器即丢数据。挂宿主机目录时先 `chown 100:101` 该目录——镜像内以非 root 用户运行，权限不对会写 `/data` 失败（兜底 `chmod 777`） |

只用日志检索、不需要 Agent 时可省略环境变量（更严格的安全边界）。容器内要访问宿主机上的本地模型（Ollama 等），地址用 `http://host.docker.internal:11434/...`，例如：

```powershell
docker run -d --name logsonic -p 8080:8080 -e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1 -v logsonic-data:/data `
  -e LOGSONIC_AGENT_PROXY_URL=http://host.docker.internal:11434/v1/messages -e LOGSONIC_AGENT_MODEL=qwen3-coder `
  ghcr.io/thirdfly/logsonic:sha-13c722d
```

> 镜像默认是**私有**的（首次发布后）；如需匿名拉取，到仓库 Packages → 该包 → Package settings → Change visibility 改为 public。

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
- **设置 → Agent 页报 `Server returned 403.` 且输入框全灰**：Agent 接口默认仅限本机回环；Docker 或局域网访问需加 `-e LOGSONIC_AGENT_ALLOW_NON_LOOPBACK=1`（或 `-agent-allow-non-loopback`）。详见 5.4。
- **ghcr.io 拉取报 `denied`/`unauthorized`**：包默认私有；非 fork 仓库可到 Packages 设置改为 public，或先 `docker login ghcr.io`（密码用勾选 `read:packages` 的 PAT）。**注意：fork 仓库的包不允许改可见性（GitHub 安全限制），只能登录拉取、或用下面的 Docker Hub 镜像**。也可在仓库配置 `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` secret，CI 会同步推送 Docker Hub 公开镜像，改从 `<dockerhub用户名>/logsonic` 拉取。
- **Docker 工作流未触发**：`docker.yml` 只在 push 到 `main`、打 `v*` tag、PR 到 `main` 时运行；其他分支需手动 `workflow_dispatch`。
