# Technical Stack

本文描述 `yuque-mcp` 当前使用的技术栈和工程工具链。项目本质是一个 Node.js CLI package，同时也是一个 MCP server。

## Runtime and Language

- Runtime: Node.js `>=18.0.0`。
- Language: TypeScript，`strict` 模式，编译目标为 `ES2022`。
- Module system: ESM（`package.json` 中 `type: "module"`）。
- Package entry: `dist/cli.js`，命令名为 `yuque-mcp`。

## Core Dependencies

- `@modelcontextprotocol/sdk`: MCP SDK，用来创建 server、注册 `tools/list` 和 `tools/call` handler，并提供 stdio / streamable HTTP transport（传输层）。
- `axios`: 语雀 HTTP API client。
- `zod`: tool 入参 validation（参数校验）。
- `zod-to-json-schema`: 将 Zod schema 转成 MCP client 可理解的 JSON Schema。

## Configuration and Authentication

stdio 支持两种配置模式：

- 显式设置 `YUQUE_KB_CONFIG`：加载指定的多知识库路由。
- 未设置配置路径但存在显式 `YUQUE_TOKEN`：由 `src/config.ts` 使用下面的兼容规则创建固定 `YuqueClient`。
- 两者都未设置：自动查找项目根目录的 `config/knowledge-bases.json`，找到后启用多 Token。

- Token 读取优先级：`YUQUE_TOKEN` -> `YUQUE_PERSONAL_TOKEN` -> `--token`。
- Host / Base URL 读取优先级：`YUQUE_HOST` -> `--host` -> `YUQUE_BASE_URL` -> `--base-url`。
- `YUQUE_HOST` / `--host` 传站点或空间地址（如 `https://your-space.yuque.com`），会自动补全 `/api/v2`；`YUQUE_BASE_URL` / `--base-url` 传完整 API base URL。
- 默认语雀 API base URL 由 `YuqueClient` 提供：`https://www.yuque.com/api/v2`。
- 请求认证 header 为 `X-Auth-Token`。
- 所有环境变量直接从进程环境读取，项目不加载 `.env` 文件。

HTTP 入口（`src/index.ts`）使用同一套多 Token 配置，并增加网络服务配置：

- `YUQUE_KB_CONFIG`: 无密钥知识库路由 JSON，默认 `config/knowledge-bases.json`。
- `YUQUE_HOST`: 受信任的 HTTPS 语雀站点根地址，必须与路由文件中的 `host` 完全一致。
- 路由文件的每个 `tokenEnv` 指向一个非空环境变量；Token 不写入 JSON。
- `MCP_API_KEYS`: 逗号分隔的 Bearer API Key，支持同时配置 current/next key 轮换。
- `PORT`: 监听端口，默认 `3000`。
- `HOST`: 绑定地址，默认 `127.0.0.1`（回环）。默认开启 DNS rebinding 防护（校验 Host header）；显式设置为非回环地址时防护关闭，网络暴露需自行加认证层。
- `YUQUE_ALLOW_INSECURE_HOST=true`: 仅在非 production 的本地测试环境允许 HTTP 语雀 Host。

初始化和携带 `Mcp-Session-Id` 的后续请求都必须通过 Bearer 认证。API Key 使用常量时间摘要比较；工具错误和请求日志会脱敏配置 Token、API Key、`Authorization` 和 `X-Auth-Token`。`GET /healthz` 无需认证，只返回 `status` 和 `knowledgeBaseCount`。

## Development Tooling

- `tsx`: 本地开发运行 TypeScript 入口；`npm run dev` watch stdio，`npm run dev:http` watch 多 Token HTTP 服务。
- `typescript`: `npm run build` 负责编译到 `dist/`，并给 `dist/cli.js` 加执行权限。
- `vitest`: 单元测试、contract tests 和 real API smoke tests。`npm test` 单次运行全量测试，`npm run test:watch` 进入 watch 模式。
- `@vitest/coverage-v8`: 测试覆盖率。
- `eslint`: TypeScript lint。
- `prettier`: 代码格式化。
- `conventional-changelog-cli`: 生成 changelog。
- `scripts/new-tool.js`: `npm run new:tool -- <domain> <yuque_tool_name>` 生成新 tool 骨架和步骤清单。

## Test Layers

- Tool tests: 覆盖各 domain tool handler 的行为。
- Service tests: 覆盖 `YuqueClient` API wrapper。
- MCP contract tests: 固定 MCP tool surface、JSON Schema 和 OpenAPI 映射。
- Real API smoke tests: 通过环境变量显式开启（见下节），用真实语雀 API 验证读路径和可选写回读回路径。

## Test Environment Variables

Real API smoke tests（`tests/real-api/smoke.test.ts`）默认跳过，通过以下环境变量显式开启：

- `YUQUE_REAL_API=1`: 开启 real API smoke tests，未设置时整个 describe 跳过。
- `YUQUE_PERSONAL_TOKEN` 或 `YUQUE_MCP_TEST_TOKEN`: 真实 API 认证 token，必须提供其一（前者优先）。
- `YUQUE_BASE_URL`: 可选，指向私有部署实例的完整 API base URL。
- `YUQUE_REAL_REPO_ID`: 可选，指定被测知识库；未设置时自动发现当前用户的第一个知识库。
- `YUQUE_REAL_WRITE=1` 且 `YUQUE_REAL_WRITE_NOTE_ID=<note id>`: 可选，开启写路径测试；会更新指定小记并在测试结束时恢复原内容，请使用专门的 scratch 小记。

示例：

```bash
YUQUE_REAL_API=1 YUQUE_PERSONAL_TOKEN=<token> npx vitest run tests/real-api/smoke.test.ts
```

另外，packed install smoke（`npm run smoke:pack-install`）可用 `YUQUE_MCP_SMOKE_NPM_CACHE` 覆盖 npm cache 路径，CI workflow 已设置该变量。

## Continuous Integration

- 主 CI（`.github/workflows/ci.yml`）在 Node.js 18/20/22/24 矩阵上运行 `npm run check`（lint、format:check、typecheck、test、build，与本地质量门同一条命令）和两个 dist smoke tests，另有独立 job 收集测试覆盖率。
- Real API smoke（`.github/workflows/real-api-smoke.yml`）只跑读路径，使用 repo secret `YUQUE_MCP_TEST_TOKEN`（专用测试账号）和可选 repo variable `YUQUE_REAL_REPO_ID`。触发方式：手动 workflow_dispatch、每周定时、或给 PR 打 `real-api` label（label 权限即授权门槛）。写路径测试永不在 CI 开启。

## Release Shape

项目通过 npm package 发布，`package.json` 的 `files` 只包含 `dist`、README、LICENSE 和 CHANGELOG。`prepublishOnly` 会先执行 `npm run build`。
