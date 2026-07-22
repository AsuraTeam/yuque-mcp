import type { ToolCallContext } from './types.js';

const URL_FIELDS = ['doc_url', 'book_url', 'knowledge_base_url', 'url'] as const;
const NAMESPACE_FIELDS = ['repo_id', 'id_or_namespace', 'namespace'] as const;

interface Candidate {
  knowledgeBase: string;
  source: string;
}

export class KnowledgeBaseResolver {
  private readonly host: URL;
  private readonly registered: ReadonlySet<string>;
  private readonly registeredList: string;

  constructor(host: string, registeredKnowledgeBases: Iterable<string>) {
    this.host = new URL(host);
    const names = [...registeredKnowledgeBases].sort();
    this.registered = new Set(names);
    this.registeredList = names.join('、');
  }

  resolve(context: ToolCallContext): string {
    const candidates: Candidate[] = [];
    const explicit = context.arguments.knowledge_base;
    if (explicit !== undefined) {
      if (typeof explicit !== 'string' || !explicit.trim()) {
        throw new Error('knowledge_base 必须是非空字符串');
      }
      candidates.push({ knowledgeBase: explicit.trim(), source: 'knowledge_base' });
    }

    for (const field of URL_FIELDS) {
      const value = context.arguments[field];
      if (value === undefined) continue;
      if (typeof value !== 'string' || !value.trim())
        throw new Error(`${field} 必须是完整语雀 URL`);
      candidates.push({ knowledgeBase: this.fromUrl(value, field), source: field });
    }

    for (const field of NAMESPACE_FIELDS) {
      const value = context.arguments[field];
      if (typeof value !== 'string') continue;
      const parts = value.split('/');
      if (parts.length >= 2 && parts[0]) {
        candidates.push({ knowledgeBase: parts[0], source: field });
      }
    }

    if (candidates.length === 0) {
      throw new Error(`无法确定目标知识库，请提供 knowledge_base。可选值：${this.registeredList}`);
    }

    for (const candidate of candidates) this.assertRegistered(candidate.knowledgeBase);
    const first = candidates[0];
    const conflict = candidates.find(
      (candidate) => candidate.knowledgeBase !== first.knowledgeBase
    );
    if (conflict) throw new Error(`${first.source} 与 ${conflict.source} 指向不同知识库`);

    return first.knowledgeBase;
  }

  private fromUrl(value: string, field: string): string {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`${field} 必须是有效的绝对 URL`);
    }
    if (url.username || url.password) throw new Error(`${field} 不得包含用户信息`);
    if (url.protocol !== this.host.protocol || url.host !== this.host.host) {
      throw new Error(`${field} 的协议和 Host 必须与已配置语雀 Host 完全匹配`);
    }

    const [knowledgeBase] = url.pathname.split('/').filter(Boolean);
    if (!knowledgeBase) throw new Error(`${field} 中缺少知识库标识`);
    return knowledgeBase;
  }

  private assertRegistered(knowledgeBase: string): void {
    if (!this.registered.has(knowledgeBase)) {
      throw new Error(`未注册的知识库：${knowledgeBase}。可选值：${this.registeredList}`);
    }
  }
}
