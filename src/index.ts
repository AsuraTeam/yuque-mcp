import { randomUUID } from 'node:crypto';
import {
  createServer as createNodeServer,
  type IncomingMessage,
  type Server as NodeHttpServer,
  type ServerResponse,
} from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { createServer as createMCPServer } from './server.js';
import {
  isBearerAuthorized,
  loadMultiTenantConfig,
  MultiTenantYuqueClientResolver,
  parseMcpApiKeys,
  redactError,
  type YuqueClientResolver,
} from './multi-tenant/index.js';

interface HttpHandlerOptions {
  clientResolver: YuqueClientResolver;
  knowledgeBases: readonly string[];
  apiKeys: readonly string[];
  host: string;
  port: number;
  redact: (error: unknown) => string;
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : undefined;
}

function sendJsonRpcError(res: ServerResponse, status: number, code: number, message: string) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code, message }, id: null }));
}

function sendUnauthorized(res: ServerResponse) {
  res.writeHead(401, {
    'Content-Type': 'application/json',
    'WWW-Authenticate': 'Bearer',
  });
  res.end(JSON.stringify({ error: 'Unauthorized' }));
}

export function createHttpRequestHandler(options: HttpHandlerOptions) {
  const isLoopback =
    options.host === '127.0.0.1' || options.host === 'localhost' || options.host === '::1';
  const transports = new Map<string, StreamableHTTPServerTransport>();

  async function handleHttpRequest(req: IncomingMessage, res: ServerResponse) {
    if (req.method === 'GET' && req.url?.split('?')[0] === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', knowledgeBaseCount: options.knowledgeBases.length }));
      return;
    }

    if (!isBearerAuthorized(req.headers.authorization, options.apiKeys)) {
      sendUnauthorized(res);
      return;
    }

    const sessionId = req.headers['mcp-session-id'];
    if (typeof sessionId === 'string') {
      const transport = transports.get(sessionId);
      if (!transport) {
        sendJsonRpcError(res, 404, -32001, 'Session not found');
        return;
      }
      await transport.handleRequest(req, res);
      return;
    }

    if (req.method !== 'POST') {
      sendJsonRpcError(res, 400, -32000, 'Bad Request: Mcp-Session-Id header is required');
      return;
    }

    const body = await readJsonBody(req);
    if (!isInitializeRequest(body)) {
      sendJsonRpcError(res, 400, -32000, 'Bad Request: expected an initialize request');
      return;
    }

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      enableDnsRebindingProtection: isLoopback,
      allowedHosts: isLoopback
        ? ['127.0.0.1', `127.0.0.1:${options.port}`, 'localhost', `localhost:${options.port}`]
        : undefined,
      onsessioninitialized: (sid) => {
        transports.set(sid, transport);
      },
    });
    transport.onclose = () => {
      if (transport.sessionId) transports.delete(transport.sessionId);
    };

    const mcpServer = createMCPServer(options.clientResolver, {
      knowledgeBases: options.knowledgeBases,
      errorRedactor: options.redact,
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, body);
  }

  return (req: IncomingMessage, res: ServerResponse) => {
    handleHttpRequest(req, res).catch((error) => {
      console.error(`Request handling error: ${options.redact(error)}`);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Internal Server Error');
      }
    });
  };
}

function resolvePort(value: string | undefined): number {
  const port = value === undefined ? 3000 : Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return port;
}

export async function startHttpServer(
  env: NodeJS.ProcessEnv = process.env
): Promise<NodeHttpServer> {
  const config = await loadMultiTenantConfig({
    configPath: env.YUQUE_KB_CONFIG,
    env,
    allowInsecureHost: env.NODE_ENV !== 'production' && env.YUQUE_ALLOW_INSECURE_HOST === 'true',
  });
  const apiKeys = parseMcpApiKeys(env.MCP_API_KEYS);
  const knowledgeBases = [...config.credentials.keys()].sort();
  const secrets = [...config.secrets, ...apiKeys];
  const redact = (error: unknown) => redactError(error, secrets);
  const host = env.HOST || '127.0.0.1';
  const port = resolvePort(env.PORT);
  const clientResolver = new MultiTenantYuqueClientResolver(config);

  const httpServer = createNodeServer(
    createHttpRequestHandler({ clientResolver, knowledgeBases, apiKeys, host, port, redact })
  );
  httpServer.listen(port, host, () => {
    console.log(`Yuque MCP Server running on http://${host}:${port}`);
  });
  return httpServer;
}

const entryPath = process.argv[1] ? resolve(process.argv[1]) : undefined;
if (entryPath === fileURLToPath(import.meta.url)) {
  startHttpServer().catch((error) => {
    console.error(`Startup failed: ${redactError(error)}`);
    process.exitCode = 1;
  });
}
