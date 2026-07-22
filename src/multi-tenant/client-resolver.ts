import { YuqueClient } from '../services/yuque-client.js';
import { CredentialResolver } from './credential-resolver.js';
import { KnowledgeBaseResolver } from './knowledge-base-resolver.js';
import type { LoadedMultiTenantConfig, ToolCallContext, YuqueClientResolver } from './types.js';

export class MultiTenantYuqueClientResolver implements YuqueClientResolver {
  private readonly knowledgeBaseResolver: KnowledgeBaseResolver;
  private readonly credentialResolver: CredentialResolver;

  constructor(config: LoadedMultiTenantConfig) {
    this.knowledgeBaseResolver = new KnowledgeBaseResolver(config.host, config.credentials.keys());
    this.credentialResolver = new CredentialResolver(config.credentials);
  }

  async resolve(context: ToolCallContext): Promise<YuqueClient> {
    const knowledgeBase = this.knowledgeBaseResolver.resolve(context);
    const credential = this.credentialResolver.resolve(knowledgeBase);
    return new YuqueClient(credential.token, credential.baseURL);
  }
}
