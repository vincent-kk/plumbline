import { hideUserOf } from './hideUserOf';

/** The replacement for every hidden secret. */
const MASK = '***';

/**
 * Patterns of secrets in text that may reach a log line, applied in order. `\b` keeps
 * a token pattern from matching inside a longer word.
 */
const SECRET_PATTERNS: ReadonlyArray<
  readonly [RegExp, string | ((found: string) => string)]
> = [
  // All of a private key, or to the end of a text that was cut in it. A key in quotation marks has its lines in one.
  [
    /-----BEGIN (?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?-----[^]*?(?:-----END (?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?-----|$)/g,
    MASK,
  ],
  // Credential values in a query or as a bare word: token=, access_token= and other words before it,
  // password=, api_key=, accessKey= and jwt=, also after -- or with a colon. In quotation marks, which text in
  // text writes as \", the value goes on to the closing one, or to the end of the line without it. A type of text may
  // stand before the value. What is compared or mapped is a value only in quotation marks. A bare value can have a `#`, and
  // an `&` that begins no other word of a query.
  [
    /((?:^|[?&\s'"{,($#]|--)(?:(?:[a-z0-9]+[_.-])*[a-z0-9]*(?:token|password|passwd|secret|(?:api|access|secret|private)[_-]?key)|jwt)(?:\\?["'])?\]?(?:[ \t]*(?:={2,3}|=>)[ \t]*(?=\\?["'])|[ \t]*(?::[ \t]*str(?:ing)?[ \t]*)?:?=(?!={1,2}[ \t]|>[ \t])[ \t]*|:\s*))(?:\\?"(?:\\.|[^"\\\r\n])*"?|\\?'(?:\\.|[^'\\\r\n])*'?|[^&#\s'"](?:[^&\s'"]|&(?![\w.-]+=))*)/gi,
    `$1${MASK}`,
  ],
  // All of an Authorization line: some schemes have several words, and each can be the secret one.
  [/\b(authorization["']?\s*[:=]\s*)[^\r\n]+/gi, `$1${MASK}`],
  // A bare bearer or token credential.
  [/\b(bearer|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${MASK}`],
  // scheme://user:password@host and scheme://user@host: a user name alone can be a token. They
  // come last, or an @ in one of the values above would leave its end behind.
  [/:\/\/[^\s'"<>]+/g, (address) => hideUserOf(address, MASK)],
  // A quotation mark in a password, which ends an address otherwise; the mask itself stays.
  [/:\/\/(?!\*{3}@)[^/\s?#]*@/g, '://'],
  // What stood behind that mark.
  [/:\/\/[^\s'"<>]+/g, (address) => hideUserOf(address, MASK)],
  // GitHub classic and fine-grained tokens, which hold no @.
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, MASK],
  // Keys that are known by their beginning: those of AWS, Slack, Google, GitLab, npm and Stripe, and `sk-` of those who
  // offer models. The two that can begin a word have a digit.
  [/(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])/g, MASK],
  [/(?<![\w-])xox[a-z]-(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{10,}/g, MASK],
  [/(?<![\w-])AIza[\w-]{35}/g, MASK],
  [/(?<![\w-])sk-(?=[\w-]*\d)[\w-]{20,}/g, MASK],
  [/(?<![\w-])glpat-[\w-]{20,}(?:\.[\w-]+)*/g, MASK],
  [/(?<![\w-])npm_[A-Za-z0-9]{36}(?![A-Za-z0-9])/g, MASK],
  [/(?<![\w-])sk_live_[A-Za-z0-9]{16,}/g, MASK],
];

/**
 * Hides credentials in a remote address, git argument or error text before it is
 * logged (card `sh-12`): the user information of URL addresses, token, `api_key` and
 * `jwt` values, authorization values, tokens and keys that are known by their form, and private keys.
 *
 * @param text - Any text that may contain an address or a credential.
 * @returns The text with every match replaced; text without secrets is unchanged.
 */
export function redactSecrets(text: string): string {
  return SECRET_PATTERNS.reduce(
    (current, [pattern, replacement]) =>
      typeof replacement === 'string'
        ? current.replace(pattern, replacement)
        : current.replace(pattern, replacement),
    text,
  );
}
