import * as path from 'node:path';
import type { SystemKind } from '../../types/systemKind';

/** Gives what Node knows of the paths of a system, which need not be this one. */
export const pathOf = (kind: SystemKind): path.PlatformPath =>
  kind === 'windows' ? path.win32 : path.posix;
