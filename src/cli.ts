#!/usr/bin/env node
import { createRequire } from 'node:module';
import { handleCliSubcommands } from './cli-install.js';
import { MISSING_TOKEN_MESSAGE, resolveYuqueBaseURL, resolveYuqueToken } from './config.js';
import {
  loadMultiTenantConfig,
  MultiTenantYuqueClientResolver,
  redactError,
} from './multi-tenant/index.js';
import { runStdioServer, runStdioServerWithResolver } from './server.js';

function printTerminalGuide() {
  const require = createRequire(import.meta.url);
  const { version } = require('../package.json');
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║  🍃 Yuque MCP Server v${version.padEnd(39)}║
╚══════════════════════════════════════════════════════════════╝

  ⚠️  MCP Server 需要通过 MCP 客户端启动，不能直接在终端运行。

  🚀 快速安装到你的编辑器:

    npx yuque-mcp install --client=vscode --token=YOUR_TOKEN
    npx yuque-mcp install --client=cursor --token=YOUR_TOKEN

  🔧 交互式引导安装:

    npx yuque-mcp setup

  📖 支持的客户端: vscode, cursor, windsurf, claude-desktop, trae, cline, qoder, opencode

  🔗 更多信息: https://github.com/yuque/yuque-mcp-server
`);
}

async function runMultiTokenStdio(configPath: string) {
  let secrets: readonly string[] = [];
  try {
    const config = await loadMultiTenantConfig({ configPath });
    secrets = config.secrets;
    const knowledgeBases = [...config.credentials.keys()].sort();
    await runStdioServerWithResolver(new MultiTenantYuqueClientResolver(config), {
      knowledgeBases,
      errorRedactor: (error) => redactError(error, secrets),
    });
  } catch (error) {
    throw new Error(redactError(error, secrets));
  }
}

async function runConfiguredStdioServer() {
  const configPath = process.env.YUQUE_KB_CONFIG?.trim();
  if (configPath) {
    await runMultiTokenStdio(configPath);
    return;
  }

  const token = resolveYuqueToken();
  if (!token) throw new Error(MISSING_TOKEN_MESSAGE);
  await runStdioServer(token, resolveYuqueBaseURL());
}

if (!handleCliSubcommands(process.argv)) {
  const hasConfiguration = Boolean(process.env.YUQUE_KB_CONFIG?.trim() || resolveYuqueToken());
  if (!hasConfiguration) {
    console.error(MISSING_TOKEN_MESSAGE);
    process.exit(1);
  }

  if (process.stdin.isTTY) {
    printTerminalGuide();
    process.exit(0);
  }

  runConfiguredStdioServer().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}
