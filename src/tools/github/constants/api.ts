/** The addresses of a host's two APIs. */
export interface ApiAddresses {
  /** Without a slash at the end. */
  readonly rest: string;
  readonly graphql: string;
}

/** The documented API addresses of github.com. */
export const GITHUB_API: ApiAddresses = {
  rest: 'https://api.github.com',
  graphql: 'https://api.github.com/graphql',
};

/** The documented API paths of a GitHub Enterprise server, under its own host. */
export const ENTERPRISE_API_PATH: ApiAddresses = {
  rest: '/api/v3',
  graphql: '/api/graphql',
};

/**
 * A tenant of GitHub Enterprise Cloud with data residency, such as `acme.ghe.com`. Its API
 * is at `api.<host>`, without the paths of a server.
 */
export const TENANT_HOST = /^(?!api\.)[a-z0-9-]+\.ghe\.com$/;

/** The headers of every request; GitHub refuses a request without a `User-Agent`. */
export const API_HEADERS: Readonly<Record<string, string>> = {
  Accept: 'application/vnd.github+json',
  'User-Agent': 'Plumbline',
  'X-GitHub-Api-Version': '2022-11-28',
};

/** The limits of the transport; policy values chosen without measurement. */
export const HTTP_LIMITS = {
  /** GitHub stops its own work after 10 seconds, so a longer silence is a dead link. */
  timeoutMs: 30_000,
  /** Redirects followed for one request, each to the same server. */
  redirects: 3,
  /** Requests to one server at once; card `prt-6` sends at most five single lookups. */
  atOnce: 8,
  /** Those of them that nobody waits for any more; one more is ended. */
  leftAtOnce: 4,
} as const;

/** The most pull requests one page holds: the REST maximum, and the GraphQL request. */
export const PULLS_PER_PAGE = { rest: 100, graphql: 10 } as const;

/** The most characters kept of a title; GitHub itself allows no more than 256. */
export const TITLE_LENGTH_MAX = 256;

/** The pull requests of one page of a list; more come when the user asks. */
export const LIST_PAGE = 30;

/** The pages read for one commit before the rest is left out; far above any real commit. */
export const MAX_PAGES = 10;

/** The longest wait for a limit; an hour is the longest GitHub's own limits last. */
export const LIMIT_WAIT_MAX_SECONDS = 3600;
