import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertCliStartsAndFailsWithoutToken } from './cli-smoke-utils.js';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'yuque-mcp-smoke-dist-'));
const isolatedDist = path.join(tempRoot, 'dist');
const cliPath = path.join(isolatedDist, 'cli.js');

try {
  await cp(path.join(repoRoot, 'dist'), isolatedDist, { recursive: true });
  await cp(path.join(repoRoot, 'package.json'), path.join(tempRoot, 'package.json'));
  await symlink(
    path.join(repoRoot, 'node_modules'),
    path.join(tempRoot, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir'
  );
  await assertCliStartsAndFailsWithoutToken(cliPath, {
    cwd: tempRoot,
    label: 'dist CLI smoke test',
  });
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}

console.log(`dist CLI smoke test passed: ${path.join(repoRoot, 'dist', 'cli.js')}`);
