import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadMultiTenantConfig } from '../../src/multi-tenant/config.js';

const tempDirectories: string[] = [];

async function writeConfig(config: unknown): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'yuque-multi-token-'));
  tempDirectories.push(directory);
  const path = join(directory, 'knowledge-bases.json');
  await writeFile(path, JSON.stringify(config));
  return path;
}

afterEach(async () => {
  await Promise.all(
    tempDirectories.splice(0).map((directory) => rm(directory, { recursive: true }))
  );
});

describe('multi-token configuration', () => {
  it('loads registered knowledge bases and resolves tokens from the environment', async () => {
    const configPath = await writeConfig({
      host: 'https://space.yuque.com',
      knowledgeBases: {
        team_a: { tokenEnv: 'TOKEN_A' },
        team_b: { tokenEnv: 'TOKEN_B' },
        team_c: { tokenEnv: 'TOKEN_C' },
      },
    });

    const config = await loadMultiTenantConfig({
      configPath,
      env: { YUQUE_HOST: 'https://space.yuque.com', TOKEN_A: 'a', TOKEN_B: 'b', TOKEN_C: 'c' },
    });

    expect(config.host).toBe('https://space.yuque.com');
    expect(config.baseURL).toBe('https://space.yuque.com/api/v2');
    expect([...config.credentials.keys()]).toEqual(['team_a', 'team_b', 'team_c']);
  });

  it('rejects a missing or invalid config without exposing token values', async () => {
    await expect(
      loadMultiTenantConfig({ configPath: '/missing/knowledge-bases.json', env: {} })
    ).rejects.toThrow('cannot read config file');

    const configPath = await writeConfig({
      host: 'https://space.yuque.com',
      knowledgeBases: { 'bad/name': { tokenEnv: 'TOKEN_A' } },
    });
    await expect(
      loadMultiTenantConfig({ configPath, env: { TOKEN_A: 'secret-value' } })
    ).rejects.not.toThrow('secret-value');
    await expect(loadMultiTenantConfig({ configPath, env: {} })).rejects.toThrow(
      'invalid knowledge base name'
    );
  });

  it('requires every registered token and at least one knowledge base', async () => {
    const missingTokenPath = await writeConfig({
      host: 'https://space.yuque.com',
      knowledgeBases: { team_a: { tokenEnv: 'TOKEN_A' } },
    });
    await expect(loadMultiTenantConfig({ configPath: missingTokenPath, env: {} })).rejects.toThrow(
      'token is missing for knowledge base team_a'
    );

    const emptyPath = await writeConfig({
      host: 'https://space.yuque.com',
      knowledgeBases: {},
    });
    await expect(loadMultiTenantConfig({ configPath: emptyPath, env: {} })).rejects.toThrow(
      'at least one knowledge base is required'
    );
  });

  it('enforces HTTPS and matching host configuration', async () => {
    const insecurePath = await writeConfig({
      host: 'http://localhost:8080',
      knowledgeBases: { team_a: { tokenEnv: 'TOKEN_A' } },
    });
    await expect(
      loadMultiTenantConfig({ configPath: insecurePath, env: { TOKEN_A: 'a' } })
    ).rejects.toThrow('host must use HTTPS');
    await expect(
      loadMultiTenantConfig({
        configPath: insecurePath,
        env: { TOKEN_A: 'a' },
        allowInsecureHost: true,
      })
    ).resolves.toMatchObject({ host: 'http://localhost:8080' });

    const securePath = await writeConfig({
      host: 'https://space.yuque.com',
      knowledgeBases: { team_a: { tokenEnv: 'TOKEN_A' } },
    });
    await expect(
      loadMultiTenantConfig({
        configPath: securePath,
        env: { YUQUE_HOST: 'https://other.yuque.com', TOKEN_A: 'a' },
      })
    ).rejects.toThrow('YUQUE_HOST must match');
  });
});
