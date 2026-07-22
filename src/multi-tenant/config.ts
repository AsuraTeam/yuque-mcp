import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { KnowledgeBaseCredential, LoadedMultiTenantConfig } from './types.js';

const KNOWLEDGE_BASE_PATTERN = /^[A-Za-z0-9_-]+$/;
const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

interface RawKnowledgeBaseConfig {
  tokenEnv?: unknown;
}

interface RawConfig {
  host?: unknown;
  knowledgeBases?: unknown;
}

export interface LoadMultiTenantConfigOptions {
  configPath?: string;
  env?: NodeJS.ProcessEnv;
  allowInsecureHost?: boolean;
}

function configError(message: string): Error {
  return new Error(`Invalid multi-token configuration: ${message}`);
}

function parseRootHost(value: unknown, allowInsecureHost: boolean): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw configError('host must be a non-empty URL');
  }

  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw configError('host must be a valid absolute URL');
  }

  const insecureAllowed = allowInsecureHost && url.protocol === 'http:';
  if (url.protocol !== 'https:' && !insecureAllowed) {
    throw configError('host must use HTTPS');
  }
  if (url.username || url.password) throw configError('host must not contain user information');
  if (url.port && !insecureAllowed) throw configError('host must not use a non-standard port');
  if ((url.pathname && url.pathname !== '/') || url.search || url.hash) {
    throw configError('host must be a site root without a path, query, or fragment');
  }

  return url.origin;
}

function asRawConfig(value: unknown): RawConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw configError('the config file must contain a JSON object');
  }
  return value as RawConfig;
}

export async function loadMultiTenantConfig(
  options: LoadMultiTenantConfigOptions = {}
): Promise<LoadedMultiTenantConfig> {
  const env = options.env ?? process.env;
  const configPath = resolve(
    options.configPath ?? env.YUQUE_KB_CONFIG ?? 'config/knowledge-bases.json'
  );

  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(configPath, 'utf-8'));
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw configError(`config file is not valid JSON: ${configPath}`);
    }
    throw configError(`cannot read config file: ${configPath}`);
  }

  const raw = asRawConfig(parsed);
  const fileHost = parseRootHost(raw.host, options.allowInsecureHost ?? false);
  const envHost = env.YUQUE_HOST
    ? parseRootHost(env.YUQUE_HOST, options.allowInsecureHost ?? false)
    : undefined;
  if (envHost && envHost !== fileHost) {
    throw configError('YUQUE_HOST must match the host in the routing config');
  }
  const host = envHost ?? fileHost;

  if (
    !raw.knowledgeBases ||
    typeof raw.knowledgeBases !== 'object' ||
    Array.isArray(raw.knowledgeBases)
  ) {
    throw configError('knowledgeBases must be a non-empty object');
  }

  const entries = Object.entries(raw.knowledgeBases as Record<string, RawKnowledgeBaseConfig>);
  if (entries.length === 0) throw configError('at least one knowledge base is required');

  const credentials = new Map<string, KnowledgeBaseCredential>();
  for (const [knowledgeBase, route] of entries) {
    if (!KNOWLEDGE_BASE_PATTERN.test(knowledgeBase)) {
      throw configError(`invalid knowledge base name: ${knowledgeBase}`);
    }
    if (!route || typeof route !== 'object' || Array.isArray(route)) {
      throw configError(`route for ${knowledgeBase} must be an object`);
    }
    if (typeof route.tokenEnv !== 'string' || !ENV_NAME_PATTERN.test(route.tokenEnv)) {
      throw configError(`route for ${knowledgeBase} must declare a valid tokenEnv`);
    }
    const token = env[route.tokenEnv]?.trim();
    if (!token) throw configError(`token is missing for knowledge base ${knowledgeBase}`);

    credentials.set(knowledgeBase, {
      knowledgeBase,
      token,
      baseURL: `${host}/api/v2`,
    });
  }

  return {
    host,
    baseURL: `${host}/api/v2`,
    credentials,
    secrets: [...credentials.values()].map(({ token }) => token),
  };
}
