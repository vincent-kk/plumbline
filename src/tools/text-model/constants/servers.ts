/** The server of Anthropic's API, and the version of the API that is spoken. */
export const ANTHROPIC = {
  server: 'https://api.anthropic.com',
  version: '2026-10-21',
  /** The most models of one page, and the pages after which the rest is left out. */
  ...{ pageSize: 1000, pages: 10 },
} as const;

/** The efforts from the least to the most. It only orders those that the server names. */
export const EFFORT_ORDER: readonly string[] = [
  ...['low', 'medium', 'high', 'xhigh', 'max'],
];

/** The server of OpenAI's API. */
export const OPENAI = { server: 'https://api.openai.com' } as const;

/** The most tokens of an answer with its thinking. A policy value: a message has some hundreds, and each one is paid for. */
export const TOKENS_MAX = 16_000;

/** What is said of a good answer that should have a list and has none. */
export const NO_LIST = 'The answer has no list of models.';

/** Stands for the key in what is shown. */
export const KEY_MASK = '***';
