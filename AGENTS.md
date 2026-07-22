# Repository Guidelines

## Project Structure & Module Organization

This Node.js/TypeScript MCP server exposes 19 Yuque tools. Runtime code lives in `src/`: domain handlers are in `src/tools/`, the API wrapper is `src/services/yuque-client.ts`, and transport entry points are `src/cli.ts` (stdio) and `src/index.ts` (HTTP). Keep team token routing in `src/multi-tenant/`; avoid changing official tool handlers. Tests mirror these areas under `tests/`. Architecture and contracts are documented in `docs/`.

When changing the public tool surface, update `docs/capability-scope.md` and `tests/mcp/tool-registry-contract.test.ts`. Transport, authentication, or configuration changes also require updates to `docs/technical-stack.md` and `docs/core-architecture.md`.

## Build, Test, and Development Commands

- `npm ci`: install the lockfile exactly; run first in a fresh clone.
- `npm run dev`: run the stdio entry with watch mode.
- `npm run dev:http`: run the multi-token HTTP entry with watch mode.
- `npm test`: run Vitest once; use `npx vitest run tests/multi-tenant` for focused work.
- `npm run check`: run ESLint, Prettier check, TypeScript, all tests, and the build. This is the definition of done.
- `npm run smoke:dist`: validate the built CLI package.

## Coding Style & Naming Conventions

Use strict TypeScript, ESM imports ending in `.js`, two-space indentation, and Prettier defaults. Use kebab-case filenames, camelCase variables/functions, and PascalCase exported types. Keep tool handlers thin and API details in services. Never log or commit tokens, Authorization headers, `.env`, or document bodies.

## Testing Guidelines

Vitest files use `*.test.ts`. Add focused behavior tests and preserve contract tests for all 19 tools. Multi-token changes must cover config validation, explicit/URL/namespace routing, conflicts, unknown knowledge bases, token redaction, Bearer authentication, and repeated cross-knowledge-base calls in one MCP server.

## Commit & Pull Request Guidelines

Follow Conventional Commits used upstream, for example `feat: add multi-token routing` or `test: cover bearer key rotation`. Keep upstream sync commits separate from team features. Pull requests need a concise summary, linked task, security/configuration notes, and exact verification results. Do not include real credentials or generated `dist/` files.
