/**
 * The variables of `git rev-parse --local-env-vars`: each says which repository, index, objects
 * or history a call uses, or holds settings that a git which started the editor passed on.
 */
export const REPOSITORY_VARIABLES: readonly string[] = [
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_CONFIG',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'GIT_DIR',
  'GIT_GRAFT_FILE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_OBJECT_DIRECTORY',
  'GIT_PREFIX',
  'GIT_REPLACE_REF_BASE',
  'GIT_SHALLOW_FILE',
  'GIT_WORK_TREE',
];

/** Are set only by a git that started the editor, and tell that the ones below came from it. */
export const FROM_GIT_VARIABLES: readonly string[] = [
  'GIT_INDEX_FILE',
  'GIT_PREFIX',
];

/**
 * What such a git says of the one commit it makes. The author and the date would be those of every
 * later commit. A user may set some of them too, and those are kept when no git started the editor.
 */
export const COMMIT_VARIABLES: readonly string[] = [
  'GIT_AUTHOR_DATE',
  'GIT_AUTHOR_EMAIL',
  'GIT_AUTHOR_NAME',
  'GIT_CHERRY_PICK_HELP',
  'GIT_COMMITTER_DATE',
  'GIT_EXEC_PATH',
  'GIT_REFLOG_ACTION',
];

/** The settings that `GIT_CONFIG_COUNT` counts. */
export const COUNTED_SETTING = /^GIT_CONFIG_(?:KEY|VALUE)_\d+$/;

/** What the names of the variables begin with that VS Code gives its terminals for git. */
export const EDITOR_VARIABLE_PREFIX = 'VSCODE_GIT_';

/** Holds the path of the program that asks a window of VS Code for a password. */
export const EDITOR_ASKPASS_VARIABLE = 'VSCODE_GIT_ASKPASS_MAIN';

/** The variables that name a program which asks for a password. */
export const ASKPASS_VARIABLES: readonly string[] = [
  'GIT_ASKPASS',
  'SSH_ASKPASS',
];

/** Keeps a write from waiting for a terminal or an editor; `:` keeps the message as it is. */
export const NO_WAITING: Readonly<Record<string, string>> = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_EDITOR: ':',
  GIT_SEQUENCE_EDITOR: ':',
};

/**
 * Keeps git's messages English in a network step, where they tell that a sign-in is needed.
 * `LC_ALL=C` would also change the encoding, and a hook would no longer read names in Korean.
 */
export const ENGLISH: Readonly<Record<string, string>> = { LANGUAGE: 'en' };
