import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createRequire } from 'node:module';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { YuqueClient } from './services/yuque-client.js';
import { userTools } from './tools/user.js';
import { bookTools } from './tools/book.js';
import { docTools } from './tools/doc.js';
import { tocTools } from './tools/toc.js';
import { searchTools } from './tools/search.js';
import { noteTools } from './tools/note.js';
import { resourceTools } from './tools/resource.js';
import type { YuqueClientResolver } from './multi-tenant/types.js';
import { redactError } from './multi-tenant/redaction.js';

const require = createRequire(import.meta.url);
const packageJson = require('../package.json');

export const MCP_SERVER_VERSION = packageJson.version;

export interface CreateServerOptions {
  knowledgeBases?: readonly string[];
  errorRedactor?: (error: unknown) => string;
}

export function createStaticClientResolver(token: string, baseURL?: string): YuqueClientResolver {
  const client = new YuqueClient(token, baseURL);
  return {
    async resolve() {
      return client;
    },
  };
}

function isClientResolver(value: string | YuqueClientResolver): value is YuqueClientResolver {
  return typeof value !== 'string';
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Tool arguments must be an object');
  }
  return value as Record<string, unknown>;
}

function withoutRoutingArguments(args: Record<string, unknown>): Record<string, unknown> {
  const businessArguments = { ...args };
  delete businessArguments.knowledge_base;
  return businessArguments;
}

function addKnowledgeBaseSchema(schema: unknown, knowledgeBases: readonly string[]) {
  const jsonSchema = schema as {
    properties?: Record<string, unknown>;
    [key: string]: unknown;
  };
  return {
    ...jsonSchema,
    properties: {
      ...jsonSchema.properties,
      knowledge_base: {
        type: 'string',
        ...(knowledgeBases.length > 0 && { enum: [...knowledgeBases] }),
        description:
          knowledgeBases.length > 0
            ? `目标语雀知识库标识。可选值：${knowledgeBases.join('、')}`
            : '目标语雀知识库标识。多知识库模式下必需或可从 URL/namespace 推导。',
      },
    },
  };
}

export function createServer(token: string, baseURL?: string): Server;
export function createServer(
  clientResolver: YuqueClientResolver,
  options?: CreateServerOptions
): Server;
export function createServer(
  tokenOrResolver: string | YuqueClientResolver,
  baseURLOrOptions?: string | CreateServerOptions
): Server {
  const clientResolver = isClientResolver(tokenOrResolver)
    ? tokenOrResolver
    : createStaticClientResolver(
        tokenOrResolver,
        typeof baseURLOrOptions === 'string' ? baseURLOrOptions : undefined
      );
  const options =
    isClientResolver(tokenOrResolver) && typeof baseURLOrOptions !== 'string'
      ? (baseURLOrOptions ?? {})
      : {};
  const knowledgeBases = options.knowledgeBases ?? [];
  const errorRedactor = options.errorRedactor ?? ((error: unknown) => redactError(error));
  const server = new Server(
    {
      name: 'yuque-mcp',
      version: MCP_SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Combine all tools
  const allTools = {
    ...userTools,
    ...bookTools,
    ...docTools,
    ...tocTools,
    ...searchTools,
    ...noteTools,
    ...resourceTools,
  };

  // Register list_tools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: Object.entries(allTools).map(([name, tool]) => ({
        name,
        description: tool.description,
        inputSchema: addKnowledgeBaseSchema(zodToJsonSchema(tool.inputSchema), knowledgeBases),
      })),
    };
  });

  // Register call_tool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;
    const tool = allTools[toolName as keyof typeof allTools];

    if (!tool) {
      throw new Error(`Unknown tool: ${toolName}`);
    }

    try {
      const rawArguments = asRecord(request.params.arguments);
      const client = await clientResolver.resolve({
        toolName,
        arguments: rawArguments,
      });
      const args = tool.inputSchema.parse(withoutRoutingArguments(rawArguments));
      // Call the tool handler
      return await tool.handler(client, args as never);
    } catch (error) {
      const message = errorRedactor(error);
      return {
        content: [{ type: 'text' as const, text: `Tool execution failed: ${message}` }],
        isError: true,
      };
    }
  });

  return server;
}

export async function runStdioServer(token: string, baseURL?: string) {
  await runStdioServerWithResolver(createStaticClientResolver(token, baseURL), {
    errorRedactor: (error) => redactError(error, [token]),
  });
}

export async function runStdioServerWithResolver(
  clientResolver: YuqueClientResolver,
  options: CreateServerOptions = {}
) {
  const server = createServer(clientResolver, options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Yuque MCP Server running on stdio');
}
