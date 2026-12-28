/** The host of github.com's repositories, as `gh` and the API settings name it. */
export const GITHUB_HOST = 'github.com';

/** The names under which github.com serves repositories; the last one serves SSH on 443. */
export const GITHUB_HOST_NAMES: readonly string[] = [
  GITHUB_HOST,
  'www.github.com',
  'ssh.github.com',
];

/** The transports git uses over a network, with the default port of each. */
export const DEFAULT_PORTS: ReadonlyMap<string, number> = new Map([
  ['https', 443],
  ['http', 80],
  ['ssh', 22],
  ['git', 9418],
  ['git+ssh', 22],
  ['ssh+git', 22],
]);

/** The schemes that connect over SSH, where the host may be an alias. */
export const SSH_SCHEMES: readonly string[] = ['ssh', 'git+ssh', 'ssh+git'];

/** The schemes whose port is the port of the web server, and so of the API. */
export const WEB_SCHEMES: readonly string[] = ['https', 'http'];
