# Multi-token HTTP Deployment

The HTTP entry selects a Yuque token on every `tools/call`; it never binds a selected token to the process, MCP server, or session. Stdio remains single-token compatible.

## Configure Routes

Copy `config/knowledge-bases.example.json` to `config/knowledge-bases.json`. The file maps public knowledge-base identifiers to environment-variable names and must never contain token values.

Set every referenced token, the exact Yuque site root, and one or more MCP API keys:

```bash
export YUQUE_HOST=https://your-space.yuque.com
export YUQUE_TOKEN_TEAM_A=secret-a
export YUQUE_TOKEN_TEAM_B=secret-b
export YUQUE_TOKEN_TEAM_C=secret-c
export MCP_API_KEYS=current-client-key,next-client-key
export HOST=0.0.0.0 PORT=3000
```

`YUQUE_KB_CONFIG` may point to another config path. HTTPS is mandatory. For local tests only, HTTP can be enabled with `YUQUE_ALLOW_INSECURE_HOST=true` while `NODE_ENV` is not `production`.

## Run

```bash
npm ci
npm run build
npm run start:http
```

For containers, build with `docker build -t yuque-mcp-multi-token .`, mount the routing file at `/app/config/knowledge-bases.json`, and inject secrets through the runtime environment. `GET /healthz` returns only status and knowledge-base count.

## Connect

Clients must support Streamable HTTP and custom headers:

```json
{
  "mcpServers": {
    "yuque-team": {
      "url": "https://mcp.example.com/yuque",
      "headers": {
        "Authorization": "Bearer ${YUQUE_MCP_API_KEY}"
      }
    }
  }
}
```

Every tool accepts optional `knowledge_base`. Calls with a namespace such as `team_a/product-docs` or a full configured-host Yuque URL are routed automatically. Context-free calls such as search, notes, and current-user lookup must provide `knowledge_base`. Conflicting or unknown routes are rejected.

Terminate TLS at an ingress or reverse proxy and enforce request-size, concurrency, rate, and access-log controls there. Never log Authorization, Yuque tokens, or document bodies.

## Sync Upstream

Keep `main` as a clean mirror of `upstream/main`. Merge upstream into the team feature branch without rewriting shared history:

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git switch codex/team-multi-token
git merge main
npm run check
```
