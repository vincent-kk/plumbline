import type { Environment, SystemKind } from '../../types/systemKind';
import { envValue } from '../environment/envValue';

/** The endings of what can be started, of which `PATHEXT` gives the order; it also names scripts of other programs. */
const STARTABLE = ['.com', '.exe', '.bat', '.cmd'];

/**
 * Gives the names of the files that a bare name can stand for, the first one first.
 * @returns The name alone on macOS and Linux, and on Windows where it has such an ending already.
 */
export function namesOf(
  name: string,
  env: Environment,
  kind: SystemKind,
): readonly string[] {
  if (
    kind !== 'windows' ||
    STARTABLE.some((ending) => name.toLowerCase().endsWith(ending))
  ) {
    return [name];
  }
  const told = envValue(env, 'PATHEXT', kind)?.toLowerCase().split(';') ?? [];
  const endings = told.filter((ending) => STARTABLE.includes(ending));
  return (endings.length > 0 ? endings : STARTABLE).map(
    (ending) => name + ending,
  );
}
