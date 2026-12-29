/** A repository on github.com or on a registered GitHub Enterprise server. */
export interface GithubRepository {
  /** The host as the API and `gh` know it, with a port other than the default one. */
  readonly host: string;
  readonly kind: 'github' | 'enterprise';
  readonly owner: string;
  readonly repo: string;
}

/** What a remote points to; it never holds the address. */
export type RemoteTarget =
  | { readonly support: 'supported'; readonly repository: GithubRepository }
  /** A host that is neither github.com nor registered; `gh` is not asked about it. */
  | { readonly support: 'unsupported-host'; readonly host: string }
  /** An SSH host the user's SSH configuration may rename; a setting can map it. */
  | { readonly support: 'unresolved-alias'; readonly host: string }
  /** A local path, a refused address, or a path GitHub does not use. */
  | { readonly support: 'not-github' };

/** The user's settings that decide which hosts are GitHub. */
export interface RemoteHosts {
  /** Registered Enterprise hosts, each `name` or `name:port`. */
  readonly enterpriseHosts: readonly string[];
  /** SSH aliases by name, each with the host it stands for. */
  readonly sshHostAliases: Readonly<Record<string, string>>;
}

/** A remote address split by its syntax, without its user part. */
export interface RemoteAddress {
  readonly form: 'url' | 'scp' | 'local' | 'invalid';
  /** In lower case; an scp-like address counts as `ssh`. */
  readonly scheme?: string;
  /** In lower case. */
  readonly host?: string;
  readonly port?: number;
  /** The path segments before the owner; GitHub uses none. */
  readonly pathPrefix: string;
  readonly owner?: string;
  readonly repo?: string;
  /** Whether owner and repository form a path GitHub uses. */
  readonly isRepositoryPath: boolean;
  /** Whether the address held, or may have held, a secret. */
  readonly hadCredentials: boolean;
}
