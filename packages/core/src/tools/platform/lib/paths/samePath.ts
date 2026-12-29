import type { SystemKind } from '../../types/systemKind';
import { pathKey } from './pathKey';

/** Tells whether two whole paths name the same place, whoever wrote them. */
export const samePath = (
  one: string,
  other: string,
  kind: SystemKind,
): boolean => pathKey(one, kind) === pathKey(other, kind);
