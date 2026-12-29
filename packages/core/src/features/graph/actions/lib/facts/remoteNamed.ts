import type { FactReader } from '../../types/operationSpec';
import { refuse } from '../engine/refuse';

/** Gives a remote that is there, or the only one when none is named; refuses otherwise. */
export async function remoteNamed(
  read: FactReader,
  name: string | undefined,
): Promise<string> {
  const remotes = await read.remotes();
  const wanted = name ?? (remotes.length === 1 ? remotes[0] : undefined);
  return wanted !== undefined && remotes.includes(wanted)
    ? wanted
    : refuse('no-remote');
}
