export function redactSensitiveText(value: string, secrets: readonly string[] = []): string {
  let redacted = value;
  for (const secret of [...new Set(secrets)].filter(Boolean).sort((a, b) => b.length - a.length)) {
    redacted = redacted.split(secret).join('[REDACTED]');
  }

  return redacted.replace(
    /\b(authorization|x-auth-token)\b\s*[:=]\s*(?:bearer\s+)?[^\s,;}\]]+/gi,
    '$1: [REDACTED]'
  );
}

export function redactError(error: unknown, secrets: readonly string[] = []): string {
  const message = error instanceof Error ? error.message : String(error);
  return redactSensitiveText(message, secrets);
}
