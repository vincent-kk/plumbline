import type { Environment, SystemKind } from '../../types/systemKind';
import { envName } from './envName';

/**
 * Reads a variable. A copy of `process.env` has lost that Windows reads its names in any letters, and the search path is
 * `Path` there.
 * @param name - Its usual name, such as `PATH`.
 * @returns The value; nothing when it is not set.
 */
export function envValue(
  environment: Environment,
  name: string,
  kind: SystemKind,
): string | undefined {
  const known = Object.keys(environment).find(
    (one) => envName(one, kind) === envName(name, kind),
  );
  return known === undefined ? undefined : environment[known];
}
