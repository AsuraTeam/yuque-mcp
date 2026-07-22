import { describe, expect, it } from 'vitest';
import { isBearerAuthorized, parseMcpApiKeys } from '../../src/multi-tenant/http-auth.js';
import { redactError, redactSensitiveText } from '../../src/multi-tenant/redaction.js';

describe('HTTP authentication and redaction', () => {
  it('supports multiple API keys for rotation', () => {
    const keys = parseMcpApiKeys('current-key, next-key, current-key');
    expect(keys).toHaveLength(2);
    expect(isBearerAuthorized('Bearer current-key', keys)).toBe(true);
    expect(isBearerAuthorized('bearer next-key', keys)).toBe(true);
    expect(isBearerAuthorized('Bearer wrong-key', keys)).toBe(false);
    expect(isBearerAuthorized(undefined, keys)).toBe(false);
  });

  it('rejects an empty key configuration', () => {
    expect(() => parseMcpApiKeys(' , ')).toThrow('MCP_API_KEYS');
  });

  it('redacts configured secrets and authentication headers', () => {
    expect(redactSensitiveText('failed with token-a and token-b', ['token-a', 'token-b'])).toBe(
      'failed with [REDACTED] and [REDACTED]'
    );
    expect(redactError(new Error('Authorization: Bearer private-key'))).toBe(
      'Authorization: [REDACTED]'
    );
    expect(redactError(new Error('X-Auth-Token=private-token'))).toBe('X-Auth-Token: [REDACTED]');
  });
});
