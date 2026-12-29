import type { PushedRef } from '../../types/operations';
import { publicAddress } from './publicAddress';

/** The flags of `push --porcelain`; a space is a fast-forward. */
const RESULTS: Readonly<Record<string, PushedRef['result']>> = {
  ' ': 'updated',
  '+': 'overwritten',
  '*': 'new',
  '-': 'deleted',
  '=': 'unchanged',
};
const ADDRESS = 'To ';
/** `<old>...<new> (forced update)`, with shortened ids. */
const FORCED = /^([0-9a-f]+)\.\.\./;

/**
 * Reads what `push --porcelain` printed: the address, and `<flag> <from>:<to> <summary>` for each
 * reference, with tabs between. git prints it for one address after the other. A push that was refused is not read.
 */
export function readPushed(printed: Uint8Array): readonly PushedRef[] {
  const pushed: PushedRef[] = [];
  let address = '';
  for (const line of Buffer.from(printed).toString().split('\n')) {
    if (line.startsWith(ADDRESS)) {
      address = publicAddress(line.slice(ADDRESS.length));
      continue;
    }
    const [flag = '', names = '', summary = ''] = line.split('\t');
    const result = RESULTS[flag];
    if (result !== undefined && names !== '') {
      const ref = names.slice(names.lastIndexOf(':') + 1);
      const [, before] = FORCED.exec(summary) ?? [];
      pushed.push({ address, ref, result, ...(before && { before }) });
    }
  }
  return pushed;
}
