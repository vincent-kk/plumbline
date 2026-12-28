/** Names an error for a log line, which must hold no path: its code, or else the name of its class. */
export function errorCode(error: unknown): string {
  const { code, name } = Object(error) as { code?: unknown; name?: unknown };
  return String(code ?? name);
}
