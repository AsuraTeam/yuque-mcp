# Repository Guidelines

## 项目结构与模块划分

本项目是 Node.js/TypeScript MCP Server，对外提供 19 个语雀工具。运行时代码位于 `src/`：领域工具在 `src/tools/`，语雀 API 封装在 `src/services/yuque-client.ts`，stdio 和 HTTP 入口分别为 `src/cli.ts`、`src/index.ts`。团队多 Token 路由集中在 `src/multi-tenant/`，不要修改官方工具实现。测试位于 `tests/`，架构与契约说明位于 `docs/`。

修改工具公开接口时，必须同步更新 `docs/capability-scope.md` 和 `tests/mcp/tool-registry-contract.test.ts`。修改传输层、认证或配置时，还要更新 `docs/technical-stack.md` 和 `docs/core-architecture.md`。

## 构建、测试与开发命令

- `npm ci`：严格按照 lockfile 安装依赖，新克隆后首先执行。
- `npm run dev`：以监听模式运行 stdio 入口。
- `npm run dev:http`：以监听模式运行多 Token HTTP 服务。
- `npm test`：单次运行全部 Vitest 测试；多租户功能可用 `npx vitest run tests/multi-tenant` 快速验证。
- `npm run check`：依次执行 ESLint、Prettier 检查、类型检查、全部测试和构建，是完成变更的必要条件。
- `npm run smoke:dist`：验证编译后的 CLI 包。

## 编码风格与命名约定

使用严格 TypeScript、以 `.js` 结尾的 ESM 导入、两空格缩进和 Prettier 默认格式。文件名使用 kebab-case，变量和函数使用 camelCase，导出类型使用 PascalCase。工具处理器保持精简，API 细节放在 service 层。禁止记录或提交 Token、Authorization Header、`.env` 和文档正文。

## 测试要求

Vitest 文件统一使用 `*.test.ts`。新增行为必须有聚焦测试，并保留 19 个工具的契约测试。多 Token 改动必须覆盖配置校验、显式参数/URL/namespace 路由、冲突、未知知识库、Token 脱敏、Bearer 认证，以及同一 MCP Server 连续跨知识库调用。

## 提交与合并请求

遵循上游 Conventional Commits，例如 `feat: add multi-token routing` 或 `test: cover bearer key rotation`。上游同步提交与团队功能提交分开。合并请求需要包含变更摘要、关联任务、安全与配置说明，以及完整测试结果。禁止提交真实凭证或生成的 `dist/` 文件。
