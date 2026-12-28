import { publicAddress } from './publicAddress';

const ADDRESS = 'To ';
/** What `push --porcelain` prints of a reference that is not where the push expects it, also of one that is not there. */
const STALE = /^!\t.*\t\[rejected\] \(stale info\)$/;

/**
 * Tells whether a push of one reference failed for that alone.
 * @param printed - What `push --porcelain` printed.
 * @param address - The only address that counts: what another one has cannot be asked by the name of the remote.
 */
export function isStaleAt(printed: Uint8Array, address: string): boolean {
  const lines = Buffer.from(printed).toString().split('\n');
  const pushedTo = lines
    .filter((line) => line.startsWith(ADDRESS))
    .map((line) => publicAddress(line.slice(ADDRESS.length)));
  return (
    pushedTo.length === 1 &&
    pushedTo[0] === publicAddress(address) &&
    lines.some((line) => STALE.test(line))
  );
}
