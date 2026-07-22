import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const cliMocks = vi.hoisted(() => ({
  handleCliSubcommands: vi.fn(),
  runStdioServer: vi.fn(),
  runStdioServerWithResolver: vi.fn(),
  loadMultiTenantConfig: vi.fn(),
  multiTenantResolver: { resolve: vi.fn() },
  multiTenantResolverConstructor: vi.fn(),
  existsSync: vi.fn(),
}));

vi.mock('node:fs', () => ({
  existsSync: cliMocks.existsSync,
}));

vi.mock('../src/cli-install.js', () => ({
  handleCliSubcommands: cliMocks.handleCliSubcommands,
}));

vi.mock('../src/server.js', () => ({
  runStdioServer: cliMocks.runStdioServer,
  runStdioServerWithResolver: cliMocks.runStdioServerWithResolver,
}));

vi.mock('../src/multi-tenant/index.js', () => ({
  loadMultiTenantConfig: cliMocks.loadMultiTenantConfig,
  MultiTenantYuqueClientResolver: function (config: unknown) {
    cliMocks.multiTenantResolverConstructor(config);
    return cliMocks.multiTenantResolver;
  },
  redactError: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));

const originalArgv = process.argv;
const originalToken = process.env.YUQUE_TOKEN;
const originalLegacyToken = process.env.YUQUE_PERSONAL_TOKEN;
const originalHost = process.env.YUQUE_HOST;
const originalLegacyBaseURL = process.env.YUQUE_BASE_URL;
const originalKnowledgeBaseConfig = process.env.YUQUE_KB_CONFIG;
const originalIsTTY = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');
let cliImportRun = 0;

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

function setIsTTY(value: boolean) {
  Object.defineProperty(process.stdin, 'isTTY', {
    value,
    configurable: true,
  });
}

async function importCli() {
  const importers = [
    () => import('../src/cli.js?case=0'),
    () => import('../src/cli.js?case=1'),
    () => import('../src/cli.js?case=2'),
    () => import('../src/cli.js?case=3'),
    () => import('../src/cli.js?case=4'),
    () => import('../src/cli.js?case=5'),
    () => import('../src/cli.js?case=6'),
  ];
  const importer = importers[cliImportRun++];
  if (!importer) throw new Error('No CLI import slot left');
  return importer();
}

function mockExit(throws = true) {
  return vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null) => {
    if (throws) {
      throw new Error(`exit:${code}`);
    }
    return undefined as never;
  });
}

describe('CLI entry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    cliMocks.handleCliSubcommands.mockReturnValue(false);
    cliMocks.runStdioServer.mockResolvedValue(undefined);
    cliMocks.runStdioServerWithResolver.mockResolvedValue(undefined);
    cliMocks.existsSync.mockReturnValue(false);
    cliMocks.loadMultiTenantConfig.mockResolvedValue({
      host: 'https://space.yuque.com',
      baseURL: 'https://space.yuque.com/api/v2',
      credentials: new Map([
        [
          'team_a',
          {
            knowledgeBase: 'team_a',
            token: 'token-a',
            baseURL: 'https://space.yuque.com/api/v2',
          },
        ],
        [
          'team_b',
          {
            knowledgeBase: 'team_b',
            token: 'token-b',
            baseURL: 'https://space.yuque.com/api/v2',
          },
        ],
      ]),
      secrets: ['token-a', 'token-b'],
    });
    process.argv = ['node', 'cli.js'];
    delete process.env.YUQUE_TOKEN;
    delete process.env.YUQUE_PERSONAL_TOKEN;
    delete process.env.YUQUE_HOST;
    delete process.env.YUQUE_BASE_URL;
    delete process.env.YUQUE_KB_CONFIG;
    setIsTTY(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.argv = originalArgv;
    restoreEnv('YUQUE_TOKEN', originalToken);
    restoreEnv('YUQUE_PERSONAL_TOKEN', originalLegacyToken);
    restoreEnv('YUQUE_HOST', originalHost);
    restoreEnv('YUQUE_BASE_URL', originalLegacyBaseURL);
    restoreEnv('YUQUE_KB_CONFIG', originalKnowledgeBaseConfig);
    if (originalIsTTY) {
      Object.defineProperty(process.stdin, 'isTTY', originalIsTTY);
    }
  });

  it('should stop when an install/setup subcommand is handled', async () => {
    cliMocks.handleCliSubcommands.mockReturnValue(true);
    process.argv = ['node', 'cli.js', 'install'];

    await importCli();

    expect(cliMocks.handleCliSubcommands).toHaveBeenCalledWith(process.argv);
    expect(cliMocks.runStdioServer).not.toHaveBeenCalled();
  });

  it('should exit when token is missing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockExit();

    await expect(importCli()).rejects.toThrow('exit:1');

    expect(error).toHaveBeenCalledWith(
      'Error: YUQUE_TOKEN environment variable, YUQUE_PERSONAL_TOKEN environment variable, or --token argument is required'
    );
  });

  it('should print terminal guidance when run directly in a TTY', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    process.env.YUQUE_TOKEN = 'env-token';
    setIsTTY(true);
    mockExit();

    await expect(importCli()).rejects.toThrow('exit:0');

    expect(log.mock.calls[0]?.[0]).toContain('Yuque MCP Server');
    expect(cliMocks.runStdioServer).not.toHaveBeenCalled();
  });

  it('should start stdio server with token and base URL arguments', async () => {
    process.argv = ['node', 'cli.js', '--token=arg-token', '--host=https://yuque.internal'];

    await importCli();

    expect(cliMocks.runStdioServer).toHaveBeenCalledWith(
      'arg-token',
      'https://yuque.internal/api/v2'
    );
  });

  it('should start multi-token stdio when YUQUE_KB_CONFIG is configured', async () => {
    process.env.YUQUE_KB_CONFIG = '/secure/knowledge-bases.json';
    process.env.YUQUE_TOKEN = 'legacy-token';

    await importCli();
    await vi.waitFor(() => expect(cliMocks.runStdioServerWithResolver).toHaveBeenCalled());

    expect(cliMocks.loadMultiTenantConfig).toHaveBeenCalledWith({
      configPath: '/secure/knowledge-bases.json',
    });
    expect(cliMocks.multiTenantResolverConstructor).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'https://space.yuque.com' })
    );
    expect(cliMocks.runStdioServerWithResolver).toHaveBeenCalledWith(
      cliMocks.multiTenantResolver,
      expect.objectContaining({
        knowledgeBases: ['team_a', 'team_b'],
        errorRedactor: expect.any(Function),
      })
    );
    expect(cliMocks.runStdioServer).not.toHaveBeenCalled();
  });

  it('should discover the default knowledge-bases.json when no token is configured', async () => {
    cliMocks.existsSync.mockReturnValue(true);

    await importCli();
    await vi.waitFor(() => expect(cliMocks.runStdioServerWithResolver).toHaveBeenCalled());

    expect(cliMocks.loadMultiTenantConfig).toHaveBeenCalledWith({
      configPath: expect.stringMatching(/config\/knowledge-bases\.json$/),
    });
    expect(cliMocks.runStdioServer).not.toHaveBeenCalled();
  });

  it('should exit when stdio startup fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    process.env.YUQUE_TOKEN = 'env-token';
    cliMocks.runStdioServer.mockRejectedValue(new Error('stdio failed'));
    mockExit(false);

    await importCli();
    await Promise.resolve();

    expect(error).toHaveBeenCalledWith('Fatal error:', expect.any(Error));
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
