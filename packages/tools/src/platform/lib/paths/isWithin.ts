import type { SystemKind } from '../../types/systemKind';
import { pathKey } from './pathKey';
import { pathOf } from './pathOf';

/** Tells whether a whole path is a folder itself or below it, whoever wrote the two. */
export function isWithin(
  root: string,
  path: string,
  kind: SystemKind,
): boolean {
  const { sep } = pathOf(kind);
  const ended = (one: string) => (one.endsWith(sep) ? one : one + sep);
  return ended(pathKey(path, kind)).startsWith(ended(pathKey(root, kind)));
}
