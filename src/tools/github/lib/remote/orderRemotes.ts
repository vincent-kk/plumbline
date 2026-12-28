import { REMOTE_NAME } from '../../constants/remotes';

/** Puts `upstream` and `origin` before the other remotes, which keep their order. */
export function orderRemotes(names: readonly string[]): readonly string[] {
  const preferred: readonly string[] = Object.values(REMOTE_NAME);
  return [
    ...preferred.filter((name) => names.includes(name)),
    ...names.filter((name) => !preferred.includes(name)),
  ];
}
