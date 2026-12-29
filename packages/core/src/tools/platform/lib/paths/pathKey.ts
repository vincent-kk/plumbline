import type { SystemKind } from '../../types/systemKind';
import { pathOf } from './pathOf';

/**
 * Gives a whole path in a form that is the same for each way to write it: git writes `C:/x` where VS Code writes `c:\x`.
 * It is for comparing and for the keys of a map, never for opening a file.
 * @returns The path as it is on macOS and Linux, whose git writes paths as Node does.
 */
export function pathKey(path: string, kind: SystemKind): string {
  if (kind !== 'windows') {
    return path;
  }
  const { normalize, parse, sep } = pathOf(kind);
  const whole = normalize(path);
  const hasEnd = whole.endsWith(sep) && whole !== parse(whole).root;
  return (hasEnd ? whole.slice(0, -sep.length) : whole).toLowerCase();
}
