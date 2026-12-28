import type { Environment, SystemKind } from '../../types/systemKind';
import { envValue } from '../environment/envValue';
import { pathOf } from '../paths/pathOf';

/** What the folder depends on. */
export interface CacheFolderHost {
  readonly kind: SystemKind;
  readonly env: Environment;
  /** The home folder of the user; empty when there is none. */
  readonly home: string;
}

/** The variable that names the folder, and where it is below the home without that. */
const PLACES = {
  macos: { below: ['Library', 'Caches'] },
  linux: { variable: 'XDG_CACHE_HOME', below: ['.cache'] },
  windows: { variable: 'LOCALAPPDATA', below: ['AppData', 'Local'] },
} as const satisfies Record<
  SystemKind,
  { variable?: string; below: readonly string[] }
>;

/**
 * Gives the folder in which a system keeps what programs can make again.
 * @returns Nothing without a home. A variable that names no whole path is passed over.
 */
export function userCacheFolder({
  kind,
  env,
  home,
}: CacheFolderHost): string | undefined {
  if (home === '') {
    return undefined;
  }
  const { isAbsolute, join } = pathOf(kind);
  const { below, ...named } = PLACES[kind];
  const value =
    'variable' in named ? envValue(env, named.variable, kind) : undefined;
  return value !== undefined && isAbsolute(value)
    ? value
    : join(home, ...below);
}
