import { describe, expect, it } from 'vitest';
import { KnowledgeBaseResolver } from '../../src/multi-tenant/knowledge-base-resolver.js';

const resolver = new KnowledgeBaseResolver('https://space.yuque.com', [
  'team_a',
  'team_b',
  'team_c',
]);

function resolve(arguments_: Record<string, unknown>) {
  return resolver.resolve({ toolName: 'test_tool', arguments: arguments_ });
}

describe('KnowledgeBaseResolver', () => {
  it('resolves explicit knowledge_base, repo namespace, and Yuque URLs', () => {
    expect(resolve({ knowledge_base: 'team_a' })).toBe('team_a');
    expect(resolve({ repo_id: 'team_b/product-docs' })).toBe('team_b');
    expect(resolve({ namespace: 'team_c/product-docs' })).toBe('team_c');
    expect(resolve({ url: 'https://space.yuque.com/team_a/product-docs/api-design' })).toBe(
      'team_a'
    );
    expect(resolve({ doc_url: 'https://space.yuque.com/team_b/product-docs/api-design' })).toBe(
      'team_b'
    );
    expect(resolve({ book_url: 'https://space.yuque.com/team_c/product-docs' })).toBe('team_c');
    expect(resolve({ knowledge_base_url: 'https://space.yuque.com/team_a' })).toBe('team_a');
    expect(resolve({ id_or_namespace: 'team_b/product-docs' })).toBe('team_b');
  });

  it('rejects unknown knowledge bases and conflicting routing inputs', () => {
    expect(() => resolve({ knowledge_base: 'unknown' })).toThrow('未注册的知识库');
    expect(() => resolve({ knowledge_base: 'team_a', repo_id: 'team_b/product-docs' })).toThrow(
      'knowledge_base 与 repo_id 指向不同知识库'
    );
  });

  it.each([
    'http://space.yuque.com/team_a/repo/doc',
    'https://evil-space.yuque.com/team_a/repo/doc',
    'https://user:password@space.yuque.com/team_a/repo/doc',
    'https://space.yuque.com:8443/team_a/repo/doc',
    '//space.yuque.com/team_a/repo/doc',
    'not a url',
  ])('rejects unsafe or malformed URL %s', (url) => {
    expect(() => resolve({ url })).toThrow();
  });

  it('requires explicit routing when no namespace or URL is available', () => {
    expect(() => resolve({ query: 'release notes' })).toThrow(
      '无法确定目标知识库，请提供 knowledge_base。可选值：team_a、team_b、team_c'
    );
    expect(() => resolve({ repo_id: 123 })).toThrow('无法确定目标知识库');
  });
});
