# 多 Token HTTP 部署

HTTP 服务在每次 `tools/call` 时选择对应的语雀 Token，不会把某次调用选出的 Token 绑定到进程、MCP Server 或 Session。stdio 模式继续兼容单 Token 用法。

## 配置知识库路由

将 `config/knowledge-bases.example.json` 复制为 `config/knowledge-bases.json`。该文件只保存公开的知识库标识和环境变量名称，禁止写入真实 Token。

配置所有知识库 Token、语雀站点根地址和一个或多个 MCP 访问密钥：

```bash
export YUQUE_HOST=https://your-space.yuque.com
export YUQUE_TOKEN_TEAM_A=YOUR_TEAM_A_TOKEN
export YUQUE_TOKEN_TEAM_B=YOUR_TEAM_B_TOKEN
export YUQUE_TOKEN_TEAM_C=YOUR_TEAM_C_TOKEN
export MCP_API_KEYS=YOUR_CURRENT_KEY,YOUR_NEXT_KEY
export HOST=0.0.0.0
export PORT=3000
```

可通过 `YUQUE_KB_CONFIG` 指定其他路由文件路径。语雀 Host 必须使用 HTTPS；仅在非生产本地测试中，可以同时设置 `YUQUE_ALLOW_INSECURE_HOST=true` 使用 HTTP。

## 启动服务

```bash
npm ci
npm run build
npm run start:http
```

使用容器时，执行 `docker build -t yuque-mcp-multi-token .` 构建镜像，将路由文件挂载到 `/app/config/knowledge-bases.json`，并通过容器环境变量或 Secret 注入密钥。`GET /healthz` 只返回服务状态和知识库数量。

## 客户端接入

客户端必须支持 Streamable HTTP 和自定义 Header：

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

所有工具都支持可选的 `knowledge_base` 参数。使用 `team_a/product-docs` 形式的 namespace，或配置 Host 下的完整语雀 URL 时，服务可以自动推导知识库。搜索、小记、当前用户等无法推导目标的工具必须显式传入 `knowledge_base`；未知知识库和参数冲突会被拒绝。

生产环境必须在 Ingress、Nginx 或 API Gateway 层终止 TLS，并限制请求体大小、并发和访问频率。日志中禁止记录 Authorization Header、语雀 Token 和文档正文。

## 同步官方上游

保持 `main` 为 `upstream/main` 的干净镜像。将官方更新合并到团队功能分支，不要改写共享分支历史：

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git switch codex/team-multi-token
git merge main
npm run check
```
