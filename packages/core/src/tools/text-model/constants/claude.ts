/** The executable, looked up on `PATH`. */
export const CLAUDE_NAME = 'claude';

/**
 * The variables of its own that it keeps: where its sign-in is, and that it sends nothing which is not needed. All others
 * could name a key, a server or a way to run.
 */
export const CLAUDE_KEPT_VARIABLES: readonly string[] = [
  'CLAUDE_CONFIG_DIR',
  'CLAUDE_CODE_OAUTH_TOKEN',
  'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC',
];

/** Its other variables. */
export const CLAUDE_VARIABLES = /^(?:CLAUDE|ANTHROPIC_)/i;

/** One conversation in lines of JSON, without tools, settings of the user and a trace on the disk. */
export const CLAUDE_ARGS: readonly string[] = [
  ...['-p', '--output-format', 'stream-json', '--verbose'],
  ...['--input-format', 'stream-json'],
  ...['--tools', '', '--disallowedTools', 'mcp__*', '--strict-mcp-config'],
  ...['--safe-mode', '--setting-sources', '', '--no-session-persistence'],
];

/** The word for a sign-in that is no key. */
export const NO_KEY = 'none';

/** Its words for a sign-in that is missing or refused. */
export const CLAUDE_SIGNED_OUT: readonly unknown[] = [
  'authentication_failed',
  'oauth_org_not_allowed',
];

/** Its words for a limit that is spent. */
export const CLAUDE_LIMITED: readonly unknown[] = [
  'rate_limit',
  'billing_error',
];

/** Its word for the model that it uses by itself, which is the name of no family. */
export const CLAUDE_USUAL = 'default';
