/** The executable, looked up on `PATH`. */
export const CODEX_NAME = 'codex';

export const CODEX_ARGS: readonly string[] = ['app-server'];

/** The variables that hold a key, or another address for its maker. */
export const CODEX_KEY_VARIABLES =
  /^(?:OPENAI_API_KEY|CODEX_API_KEY|OPENAI_BASE_URL)$/i;

/** Its fixed name for its maker, whom the user was told of. */
export const CODEX_MAKER = 'openai';

/** Who speaks, which the server asks for. */
export const CODEX_CLIENT = {
  clientInfo: { name: 'plumbline', title: 'Plumbline', version: '1' },
  // A thread without tools needs it.
  capabilities: { experimentalApi: true },
} as const;

/** What makes a thread one without tools, servers of tools and instructions of the user. */
export const CODEX_ISOLATED = {
  ...{ ephemeral: true, sandbox: 'read-only', approvalPolicy: 'never' },
  ...{ isolatedDynamicTools: true, environments: [], dynamicTools: [] },
} as const;

/** The items of a turn in which no tool is used. */
export const CODEX_PLAIN_ITEMS: readonly unknown[] = [
  'agentMessage',
  'userMessage',
  'reasoning',
];

/** Its word for a sign-in with a key. */
export const CODEX_KEY_ACCOUNT = 'apiKey';

/** Its word for a sign-in that is refused. */
export const CODEX_SIGNED_OUT = 'unauthorized';

/** Its words for a limit that is spent, such as `usageLimitExceeded`. */
export const CODEX_LIMITED = /LimitExceeded$/;

/** The most pages of its list. */
export const CODEX_PAGES = 10;
