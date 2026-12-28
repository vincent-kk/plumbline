// The environment rule of card `git-3`.

/** The only `GIT_*` variables kept: they choose which configuration files git reads. */
export const PASSED_GIT_VARIABLES: readonly string[] = [
  'GIT_CONFIG_GLOBAL',
  'GIT_CONFIG_SYSTEM',
  'GIT_CONFIG_NOSYSTEM',
];

/** Locale variables removed as well, so git's messages stay English under `LC_ALL=C`. */
export const REMOVED_LOCALE_VARIABLES: readonly string[] = ['LANG', 'LANGUAGE'];

/** Variables every git process gets, overriding inherited values. */
export const PINNED_VARIABLES: Readonly<Record<string, string>> = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_OPTIONAL_LOCKS: '0',
  LC_ALL: 'C',
};

/** What the name of every variable that steers git starts with. */
export const GIT_VARIABLE_PREFIX = 'GIT_';
