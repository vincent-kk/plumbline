import type {
  ApiHost,
  AuthSource,
  BuiltInSignIn,
  GhOptions,
  HostToken,
  SessionDialog,
} from '../../types/auth';
import { GH_WAIT_MS } from '../../constants/gh';
import { readGhToken } from '../gh/readGhToken';
import { readBuiltInToken } from './readBuiltInToken';

/** The tokens of one client, by host and account; they are never written anywhere. */
export interface TokenMemory {
  /** The token of a host, read once; `undefined` when there is none (card `gh-8`). */
  read(api: ApiHost): Promise<HostToken | undefined>;
  /**
   * The host answered 401 to `rejected`: reads the token again, once for all the requests
   * that were rejected with it.
   * @returns Another token, or `undefined`; the host then has none until `forget`.
   */
  renew(api: ApiHost, rejected: string): Promise<HostToken | undefined>;
  /**
   * Lets VS Code show its sign-in dialog, also when it has a session the host refused; for
   * the user's sign-in command only.
   * @returns The token used from now on. `undefined` changes nothing: the dialog was
   *   closed, or the user named an account for the host, which only `gh` can give.
   */
  signIn(api: ApiHost): Promise<HostToken | undefined>;
  /** The host refused `rejected`, which was read again already: it has none until `forget`. */
  drop(api: ApiHost, rejected: string): Promise<void>;
  /** Where the token in use for a host came from. */
  sourceOf(api: ApiHost): AuthSource | undefined;
  /** Forgets every token and every "no token", so the next request reads again. */
  forget(): void;
  /**
   * VS Code's sign-ins changed: asks VS Code again for the tokens it gave and forgets every
   * "no token". A token of `gh` stays.
   */
  sessionsChanged(): void;
  /** Forgets every "no token" and keeps the tokens, and the reads on their way. */
  retryMissing(): void;
}

/**
 * Creates the token memory of cards `gh-3`, `gh-4` and `gh-7`.
 * @param gh - How `gh` is found and started.
 * @param builtIn - VS Code's own sign-in, asked when `gh` gives nothing.
 * @param accountOf - The `gh` account the user named for a host. With one, neither the
 *   active account nor VS Code's sign-in stands in for it.
 * @returns The memory, holding nothing yet.
 */
export function createTokenMemory(
  gh: GhOptions,
  builtIn: BuiltInSignIn,
  accountOf: (host: string) => string | undefined,
): TokenMemory {
  const reads = new Map<string, Promise<HostToken | undefined>>();
  /** The hosts and accounts whose last read found no token. */
  const missing = new Set<string>();
  /** Each `gh` that has not ended, which may be waiting for the user. */
  const running = new Map<string, Promise<string | undefined>>();
  const sources = new Map<string, { api: ApiHost; source: AuthSource }>();
  /** The last token each host refused, which VS Code would give again. */
  const refused = new Map<string, string>();
  const keyOf = (api: ApiHost) =>
    JSON.stringify([api.host, accountOf(api.host) ?? null]);
  const keep = (
    key: string,
    api: ApiHost,
    read: Promise<HostToken | undefined>,
  ) => {
    reads.set(key, read);
    sources.delete(key);
    missing.delete(key);
    void read.then((found) => {
      if (reads.get(key) !== read) {
        return;
      }
      if (found === undefined) {
        sources.delete(key);
        missing.add(key);
      } else {
        sources.set(key, { api, source: found.source });
      }
    });
    return read;
  };
  const builtInToken = async (
    api: ApiHost,
    dialog: SessionDialog,
  ): Promise<HostToken | undefined> => {
    const token = await readBuiltInToken(builtIn, api, dialog).catch(
      () => undefined,
    );
    return token === undefined ? undefined : { token, source: 'vscode' };
  };
  /** Asks `gh`, or the one that still runs: a second one would only show a second dialog. */
  const ghToken = async (api: ApiHost, account: string | undefined) => {
    const key = keyOf(api);
    const asked =
      running.get(key) ??
      readGhToken(gh, api.host, account).finally(() => running.delete(key));
    running.set(key, asked);
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<undefined>((done) => {
      timer = setTimeout(() => done(undefined), gh.waitMs ?? GH_WAIT_MS);
    });
    return Promise.race([asked, late]).finally(() => clearTimeout(timer));
  };
  const readNow = async (api: ApiHost): Promise<HostToken | undefined> => {
    const account = accountOf(api.host);
    const token = await ghToken(api, account);
    if (token !== undefined) {
      return { token, source: 'gh' };
    }
    return account === undefined ? builtInToken(api, 'never') : undefined;
  };
  const read = (api: ApiHost) => {
    const key = keyOf(api);
    return reads.get(key) ?? keep(key, api, readNow(api));
  };
  const forgetAll = (keys: Iterable<string>) =>
    [...keys].forEach((key) => {
      reads.delete(key);
      missing.delete(key);
    });
  return {
    read,
    renew: async (api, rejected) => {
      const key = keyOf(api);
      const before = read(api);
      const known = await before;
      if (known?.token !== rejected) {
        return known;
      }
      if (keyOf(api) !== key) {
        // The user named another account meanwhile; its token is not this key's.
        return read(api);
      }
      // Another request that was rejected with the same token may have come first.
      const now = reads.get(key);
      if (now !== undefined && now !== before) {
        return now;
      }
      refused.set(key, rejected);
      return keep(
        key,
        api,
        readNow(api).then((found) =>
          found?.token === rejected ? undefined : found,
        ),
      );
    },
    signIn: async (api) => {
      if (accountOf(api.host) !== undefined) {
        return undefined;
      }
      const key = keyOf(api);
      const existing = await builtInToken(api, 'if-needed');
      const isRefused =
        existing !== undefined && existing.token === refused.get(key);
      const found = isRefused ? await builtInToken(api, 'always') : existing;
      // The user may have named an account while the dialog was open.
      return found === undefined || keyOf(api) !== key
        ? undefined
        : keep(key, api, Promise.resolve(found));
    },
    drop: async (api, rejected) => {
      const key = keyOf(api);
      const current = reads.get(key);
      const found = await current;
      if (found?.token === rejected && reads.get(key) === current) {
        refused.set(key, rejected);
        await keep(key, api, Promise.resolve(undefined));
      }
    },
    sourceOf: (api) => sources.get(keyOf(api))?.source,
    forget: () => {
      reads.clear();
      sources.clear();
      missing.clear();
    },
    sessionsChanged: () => {
      // One on its way may have asked VS Code already.
      forgetAll([...reads.keys()].filter((key) => !sources.has(key)));
      [...sources]
        .filter(([, { source }]) => source === 'vscode')
        .forEach(([key, { api }]) => {
          const again = builtInToken(api, 'never');
          void keep(
            key,
            api,
            again.then((found) => found ?? readNow(api)),
          );
          // Another change before the answer must ask VS Code again, not `gh` first.
          sources.set(key, { api, source: 'vscode' });
        });
    },
    retryMissing: () => forgetAll(missing),
  };
}
