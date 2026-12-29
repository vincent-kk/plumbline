import type { GithubRepository } from './remote';

/** The host a token is for. */
export type ApiHost = Pick<GithubRepository, 'host' | 'kind'>;

/** Where the token in use came from; the lenses show it. */
export type AuthSource = 'gh' | 'vscode';

/** A token and its source. It stays in memory. */
export interface HostToken {
  readonly token: string;
  readonly source: AuthSource;
}

/**
 * When VS Code may show its sign-in dialog: never, when it has no session, or also when it
 * has one, to replace it. All but `never` are only for a user's sign-in command.
 */
export type SessionDialog = 'never' | 'if-needed' | 'always';

/** VS Code's own sign-in, which the extension passes so that this module needs no `vscode`. */
export interface BuiltInSignIn {
  /**
   * Reads a session of a provider.
   * @returns The session, or `undefined` when there is none; may reject when the user
   *   closes the dialog.
   */
  readSession(
    provider: 'github' | 'github-enterprise',
    dialog: SessionDialog,
  ): Promise<
    { readonly accessToken: string; readonly accountLabel: string } | undefined
  >;
  /** The servers VS Code's `github-enterprise` settings name now, as written there. */
  enterpriseServers(): readonly string[];
}

/** How `gh` is found and started. */
export interface GhOptions {
  /** The environment to start from, such as `process.env`. */
  readonly environment: Readonly<Record<string, string | undefined>>;
  /** Where to look after `PATH`; a test passes its own, never the machine's. */
  readonly fixedPaths: readonly string[];
  /** Milliseconds after which nobody waits for it any more; it goes on. */
  readonly waitMs?: number;
  /** Called once per started process, for the count of card `gh-7`. */
  readonly onStart?: () => void;
}
