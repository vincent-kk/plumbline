import type { LineChange } from '../../types/history';
import { parseEntry } from './parseEntry';
import { parsePlace } from './parsePlace';

/** Reads one commit of `log -L`, as Latin-1: its own line, then its patch, if git printed one. */
export function parseLineChange(text: string): LineChange | undefined {
  const [header = '', ...patch] = text.split('\n');
  const [parents = '', ...fields] = Buffer.from(header, 'latin1')
    .toString('utf8')
    .split('\0');
  const entry = parseEntry(fields);
  const [parent = ''] = parents.split(' ');
  const { before, after } = parsePlace(patch);
  return (
    entry && {
      ...entry,
      ...after,
      ...(before && { previous: { commit: parent, ...before } }),
    }
  );
}
