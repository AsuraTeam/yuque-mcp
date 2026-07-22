import { beforeEach, describe, expect, it, vi } from 'vitest';
import axios from 'axios';
import { MultiTenantYuqueClientResolver } from '../../src/multi-tenant/client-resolver.js';
import type { LoadedMultiTenantConfig } from '../../src/multi-tenant/types.js';
import { createServer } from '../../src/server.js';

vi.mock('axios');

const mockedAxios = vi.mocked(axios, true);

const config: LoadedMultiTenantConfig = {
  host: 'https://space.yuque.com',
  baseURL: 'https://space.yuque.com/api/v2',
  credentials: new Map([
    [
      'team_a',
      {
        knowledgeBase: 'team_a',
        token: 'route-token-a',
        baseURL: 'https://space.yuque.com/api/v2',
      },
    ],
    [
      'team_b',
      {
        knowledgeBase: 'team_b',
        token: 'route-token-b',
        baseURL: 'https://space.yuque.com/api/v2',
      },
    ],
    [
      'team_c',
      {
        knowledgeBase: 'team_c',
        token: 'route-token-c',
        baseURL: 'https://space.yuque.com/api/v2',
      },
    ],
  ]),
  secrets: ['route-token-a', 'route-token-b', 'route-token-c'],
};

function getRequestHandler<T>(server: unknown, method: string) {
  return (
    server as {
      _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<T>>;
    }
  )._requestHandlers.get(method);
}

async function callTool(
  handler: ((request: unknown, extra: unknown) => Promise<unknown>) | undefined,
  name: string,
  arguments_: Record<string, unknown>
) {
  return handler?.({ method: 'tools/call', params: { name, arguments: arguments_ } }, {});
}

describe('multi-token MCP routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedAxios.create.mockImplementation(
      () =>
        ({
          get: vi.fn().mockResolvedValue({ data: { data: { id: 1, slug: 'repo', name: 'Repo' } } }),
          post: vi.fn(),
          put: vi.fn(),
          delete: vi.fn(),
        }) as never
    );
  });

  it('routes consecutive calls in one MCP server across three knowledge bases', async () => {
    const resolver = new MultiTenantYuqueClientResolver(config);
    const server = createServer(resolver, { knowledgeBases: [...config.credentials.keys()] });
    const handler = getRequestHandler(server, 'tools/call');

    await callTool(handler, 'yuque_get_book', { repo_id: 'team_a/repo' });
    await callTool(handler, 'yuque_get_book', { repo_id: 'team_b/repo' });
    await callTool(handler, 'yuque_get_book', { repo_id: 'team_c/repo' });
    await callTool(handler, 'yuque_get_book', { repo_id: 'team_a/repo' });

    expect(
      mockedAxios.create.mock.calls.map(([options]) => options?.headers?.['X-Auth-Token'])
    ).toEqual(['route-token-a', 'route-token-b', 'route-token-c', 'route-token-a']);
    expect(mockedAxios.create.mock.calls.map(([options]) => options?.baseURL)).toEqual(
      Array(4).fill('https://space.yuque.com/api/v2')
    );
  });

  it('adds optional knowledge_base to every tool schema without changing tool names', async () => {
    const server = createServer(new MultiTenantYuqueClientResolver(config), {
      knowledgeBases: [...config.credentials.keys()],
    });
    const handler = getRequestHandler<{
      tools: Array<{
        name: string;
        inputSchema: { properties: Record<string, unknown>; required?: string[] };
      }>;
    }>(server, 'tools/list');
    const result = await handler?.({ method: 'tools/list', params: {} }, {});

    expect(result?.tools).toHaveLength(19);
    for (const tool of result?.tools ?? []) {
      expect(tool.inputSchema.properties.knowledge_base).toBeDefined();
      expect(tool.inputSchema.required ?? []).not.toContain('knowledge_base');
    }
  });

  it('requires knowledge_base for context-free tools and strips it before Zod parsing', async () => {
    const server = createServer(new MultiTenantYuqueClientResolver(config));
    const handler = getRequestHandler<{ isError?: boolean; content: Array<{ text: string }> }>(
      server,
      'tools/call'
    );

    const missing = await callTool(handler, 'yuque_search', { query: 'x', type: 'doc' });
    expect(missing).toMatchObject({ isError: true });
    expect(JSON.stringify(missing)).toContain('无法确定目标知识库');

    const routed = await callTool(handler, 'yuque_get_user', { knowledge_base: 'team_b' });
    expect(routed).not.toMatchObject({ isError: true });
  });
});
