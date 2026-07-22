# Client Configuration

Manual MCP configuration for every supported client. In most cases you do not need this page — the installer writes these files for you:

```bash
npx yuque-mcp install --token=YOUR_TOKEN --client=<client>
```

Every stdio MCP client uses the same server entry; only the config file location and top-level key differ:

```json
{
  "command": "npx",
  "args": ["-y", "yuque-mcp"],
  "env": { "YUQUE_TOKEN": "YOUR_TOKEN" }
}
```

For team tokens or private deployments, add `"YUQUE_HOST": "https://your-space.yuque.com"` to `env`.

## 本地多 Token stdio

多 Token stdio 使用当前项目的构建产物。先运行 `npm run build`，再将客户端命令指向 `dist/cli.js`。`YUQUE_KB_CONFIG` 和命令参数必须使用绝对路径：

```json
{
  "command": "node",
  "args": ["/绝对路径/yuque-mcp/dist/cli.js"],
  "env": {
    "YUQUE_KB_CONFIG": "/绝对路径/yuque-mcp/config/knowledge-bases.json",
    "YUQUE_TOKEN_51H5_ISV": "YOUR_51H5_ISV_TOKEN",
    "YUQUE_TOKEN_KUFG3P": "YOUR_KUFG3P_TOKEN",
    "YUQUE_TOKEN_ASGOO6": "YOUR_ASGOO6_TOKEN"
  }
}
```

本地 stdio 不需要 `MCP_API_KEYS`、HTTP 地址或 Docker。未设置 `YUQUE_KB_CONFIG` 时仍使用单 Token 模式。

## Claude Code

```bash
claude mcp add yuque -- npx -y yuque-mcp --token=YOUR_TOKEN
```

Or with environment variables:

```bash
export YUQUE_TOKEN=YOUR_TOKEN
claude mcp add yuque -- npx -y yuque-mcp
```

## Claude Desktop

Config file (`mcpServers` key):

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "yuque": {
      "command": "npx",
      "args": ["-y", "yuque-mcp"],
      "env": { "YUQUE_TOKEN": "YOUR_TOKEN" }
    }
  }
}
```

## VS Code (GitHub Copilot)

`.vscode/mcp.json` in your workspace — note the top-level key is `servers`, not `mcpServers`:

```json
{
  "servers": {
    "yuque": {
      "command": "npx",
      "args": ["-y", "yuque-mcp"],
      "env": { "YUQUE_TOKEN": "YOUR_TOKEN" }
    }
  }
}
```

Then enable Agent mode in GitHub Copilot Chat.

## Cursor

`~/.cursor/mcp.json` (`mcpServers` key), same entry as Claude Desktop.

## Windsurf

`~/.windsurf/mcp.json` (`mcpServers` key), same entry as Claude Desktop.

## Cline (VS Code extension)

Config file (`mcpServers` key), same entry as Claude Desktop:

- macOS: `~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json`
- Windows: `%APPDATA%\Code\User\globalStorage\saoudrizwan.claude-dev\settings\cline_mcp_settings.json`
- Linux: `~/.config/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json`

## Trae

In Trae, open **Settings → MCP** and add a stdio server with command `npx`, args `-y yuque-mcp`, env `YUQUE_TOKEN=YOUR_TOKEN`. See the [Trae MCP documentation](https://docs.trae.ai/ide/model-context-protocol) for details.

The installer writes to (`mcpServers` key):

- macOS: `~/Library/Application Support/Trae/User/globalStorage/trae-ai.trae-core/settings/cline_mcp_settings.json`
- Windows: `%APPDATA%\Trae\User\globalStorage\trae-ai.trae-core\settings\cline_mcp_settings.json`
- Linux: `~/.config/Trae/User/globalStorage/trae-ai.trae-core/settings/cline_mcp_settings.json`

## Qoder

`~/.qoder/mcp.json` (`mcpServers` key), same entry as Claude Desktop.

## OpenCode

`opencode.json` in your project root — OpenCode uses its own schema:

```json
{
  "mcp": {
    "yuque": {
      "type": "local",
      "command": ["npx", "-y", "yuque-mcp"],
      "environment": { "YUQUE_TOKEN": "YOUR_TOKEN" },
      "enabled": true
    }
  }
}
```

## Other clients

Any MCP client that supports stdio transport works: command `npx`, args `["-y", "yuque-mcp"]`, env `YUQUE_TOKEN` (plus `YUQUE_HOST` if needed).
