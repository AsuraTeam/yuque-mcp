import type { YuqueClient } from '../services/yuque-client.js';

export interface KnowledgeBaseCredential {
  knowledgeBase: string;
  token: string;
  baseURL: string;
}

export interface ToolCallContext {
  toolName: string;
  arguments: Record<string, unknown>;
}

export interface YuqueClientResolver {
  resolve(context: ToolCallContext): Promise<YuqueClient>;
}

export interface LoadedMultiTenantConfig {
  host: string;
  baseURL: string;
  credentials: ReadonlyMap<string, KnowledgeBaseCredential>;
  secrets: readonly string[];
}
