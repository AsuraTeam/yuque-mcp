import type { KnowledgeBaseCredential } from './types.js';

export class CredentialResolver {
  constructor(private readonly credentials: ReadonlyMap<string, KnowledgeBaseCredential>) {}

  resolve(knowledgeBase: string): KnowledgeBaseCredential {
    const credential = this.credentials.get(knowledgeBase);
    if (!credential) throw new Error(`未注册的知识库：${knowledgeBase}`);
    return credential;
  }
}
