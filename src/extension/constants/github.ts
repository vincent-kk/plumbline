/** The permissions asked of VS Code's sign-in: the smallest that reads private repositories. */
export const SIGN_IN_SCOPES: readonly string[] = ['repo'];

/** The host every user can sign in to. */
export const PUBLIC_HOST = 'github.com';

/** The section and keys of VS Code's own settings that name Enterprise servers. */
export const ENTERPRISE_SERVER_SETTINGS = {
  section: 'github-enterprise',
  keys: ['uri', 'uris'],
} as const;

/** The variables that give a window test its fake `gh` and server. */
export const TEST_CONNECTION_VARIABLES = {
  ghFolder: 'PLUMBLINE_TEST_GH_FOLDER',
  api: 'PLUMBLINE_TEST_API',
} as const;
