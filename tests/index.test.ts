import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { YuqueClientResolver } from '../src/multi-tenant/types.js';

type HttpHandler = (req: unknown, res: MockRes) => void;

interface MockRes {
  statusCode: number;
  headersSent: boolean;
  writeHead: ReturnType<typeof vi.fn>;
  end: ReturnType<typeof vi.fn>;
}

interface MockTransport {
  handleRequest: ReturnType<typeof vi.fn>;
  sessionId?: string;
  onclose?: () => void;
  options: {
    sessionIdGenerator: () => string;
    enableDnsRebindingProtection?: boolean;
    allowedHosts?: string[];
    onsessioninitialized?: (sid: string) => void;
  };
}

const indexMocks = vi.hoisted(() => ({
  createMCPServer: vi.fn(),
  connect: vi.fn(),
  handleRequest: vi.fn(),
  transports: [] as MockTransport[],
}));

vi.mock('../src/server.js', () => ({
  createServer: indexMocks.createMCPServer,
}));

vi.mock('@modelcontextprotocol/sdk/server/streamableHttp.js', () => ({
  StreamableHTTPServerTransport: vi.fn(function (
    this: MockTransport,
    options: MockTransport['options']
  ) {
    this.options = options;
    this.handleRequest = indexMocks.handleRequest;
    indexMocks.transports.push(this);
  }),
}));

vi.mock('node:crypto', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:crypto')>();
  return { ...original, randomUUID: vi.fn(() => 'uuid-1') };
});

import { createHttpRequestHandler } from '../src/index.js';

const initializeBody = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'test-client', version: '1.0.0' },
  },
};

function makeReq(
  method: string,
  headers: Record<string, string> = {},
  body?: unknown,
  url = '/yuque'
) {
  return {
    method,
    headers,
    url,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body));
    },
  };
}

function makeRes(): MockRes {
  const res: MockRes = {
    statusCode: 200,
    headersSent: false,
    writeHead: vi.fn((status: number) => {
      res.statusCode = status;
      res.headersSent = true;
      return res;
    }),
    end: vi.fn(),
  };
  return res;
}

async function dispatch(handler: HttpHandler, req: unknown, res: MockRes) {
  handler(req, res);
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function createHandler(host = '127.0.0.1') {
  const clientResolver: YuqueClientResolver = {
    resolve: vi.fn(),
  };
  return {
    clientResolver,
    handler: createHttpRequestHandler({
      clientResolver,
      knowledgeBases: ['team_a', 'team_b', 'team_c'],
      apiKeys: ['current-key', 'next-key'],
      host,
      port: 4242,
      redact: (error) => String(error).replace('route-token-a', '[REDACTED]'),
    }) as HttpHandler,
  };
}

describe('HTTP entry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    indexMocks.connect.mockResolvedValue(undefined);
    indexMocks.handleRequest.mockResolvedValue(undefined);
    indexMocks.createMCPServer.mockReturnValue({ connect: indexMocks.connect });
    indexMocks.transports = [];
  });

  it('returns a minimal unauthenticated health response', async () => {
    const { handler } = createHandler();
    const res = makeRes();
    await dispatch(handler, makeReq('GET', {}, undefined, '/healthz'), res);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(String(res.end.mock.calls[0][0]))).toEqual({
      status: 'ok',
      knowledgeBaseCount: 3,
    });
  });

  it('requires a valid Bearer key for initialize and session requests', async () => {
    const { handler } = createHandler();

    for (const headers of [
      {},
      { authorization: 'Bearer wrong-key' },
      { 'mcp-session-id': 'uuid-1' },
    ]) {
      const res = makeRes();
      await dispatch(handler, makeReq('POST', headers, initializeBody), res);
      expect(res.statusCode).toBe(401);
      expect(res.writeHead).toHaveBeenCalledWith(
        401,
        expect.objectContaining({ 'WWW-Authenticate': 'Bearer' })
      );
    }
    expect(indexMocks.transports).toHaveLength(0);
  });

  it('creates one authenticated session and reuses it for authenticated follow-ups', async () => {
    const { handler, clientResolver } = createHandler();
    const authorization = { authorization: 'Bearer current-key' };
    const initReq = makeReq('POST', authorization, initializeBody);
    const initRes = makeRes();
    await dispatch(handler, initReq, initRes);

    expect(indexMocks.transports).toHaveLength(1);
    expect(indexMocks.createMCPServer).toHaveBeenCalledWith(
      clientResolver,
      expect.objectContaining({ knowledgeBases: ['team_a', 'team_b', 'team_c'] })
    );
    expect(indexMocks.connect).toHaveBeenCalledTimes(1);
    expect(indexMocks.handleRequest).toHaveBeenCalledWith(initReq, initRes, initializeBody);

    const transport = indexMocks.transports[0];
    expect(transport.options.enableDnsRebindingProtection).toBe(true);
    expect(transport.options.allowedHosts).toContain('127.0.0.1:4242');
    expect(transport.options.sessionIdGenerator()).toBe('uuid-1');
    transport.sessionId = 'uuid-1';
    transport.options.onsessioninitialized?.('uuid-1');

    const followUpReq = makeReq('POST', {
      authorization: 'Bearer next-key',
      'mcp-session-id': 'uuid-1',
    });
    const followUpRes = makeRes();
    await dispatch(handler, followUpReq, followUpRes);
    expect(indexMocks.handleRequest).toHaveBeenCalledWith(followUpReq, followUpRes);

    transport.onclose?.();
    const staleRes = makeRes();
    await dispatch(
      handler,
      makeReq('POST', { ...authorization, 'mcp-session-id': 'uuid-1' }),
      staleRes
    );
    expect(staleRes.statusCode).toBe(404);
  });

  it('rejects authenticated non-initialize requests without a session id', async () => {
    const { handler } = createHandler();
    const headers = { authorization: 'Bearer current-key' };

    const getRes = makeRes();
    await dispatch(handler, makeReq('GET', headers), getRes);
    expect(getRes.statusCode).toBe(400);

    const postRes = makeRes();
    await dispatch(
      handler,
      makeReq('POST', headers, { jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      postRes
    );
    expect(postRes.statusCode).toBe(400);
  });

  it('disables SDK host checking when explicitly bound to a non-loopback interface', async () => {
    const { handler } = createHandler('0.0.0.0');
    const res = makeRes();
    await dispatch(
      handler,
      makeReq('POST', { authorization: 'Bearer current-key' }, initializeBody),
      res
    );

    expect(indexMocks.transports[0].options.enableDnsRebindingProtection).toBe(false);
    expect(indexMocks.transports[0].options.allowedHosts).toBeUndefined();
  });

  it('redacts request handling errors before logging', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    indexMocks.connect.mockRejectedValue(new Error('failed route-token-a'));
    const { handler } = createHandler();
    const res = makeRes();
    await dispatch(
      handler,
      makeReq('POST', { authorization: 'Bearer current-key' }, initializeBody),
      res
    );

    expect(log).toHaveBeenCalledWith(expect.stringContaining('[REDACTED]'));
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining('route-token-a'));
    expect(res.statusCode).toBe(500);
  });
});
