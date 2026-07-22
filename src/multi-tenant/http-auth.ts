import { createHash, timingSafeEqual } from 'node:crypto';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function parseMcpApiKeys(value: string | undefined): string[] {
  const keys = [
    ...new Set(
      (value ?? '')
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean)
    ),
  ];
  if (keys.length === 0) throw new Error('MCP_API_KEYS must contain at least one API key');
  return keys;
}

export function isBearerAuthorized(
  authorization: string | string[] | undefined,
  apiKeys: readonly string[]
): boolean {
  if (typeof authorization !== 'string') return false;
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;

  const actual = digest(match[1]);
  let authorized = false;
  for (const apiKey of apiKeys) {
    authorized = timingSafeEqual(actual, digest(apiKey)) || authorized;
  }
  return authorized;
}
