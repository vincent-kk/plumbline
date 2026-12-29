import type { RawCommit } from '#core/features/graph/actions/types/rawCommit';

const HEADERS_END = '\n\n';
/** The second is for the other length of ids. */
const SIGNATURES = ['gpgsig', 'gpgsig-sha256'];

/** Finds the bytes of every header of a name; a signature goes on in lines with a space. */
const headersOf = (head: Buffer, name: string): Buffer[] => {
  const found: Buffer[] = [];
  for (let at = 0; at < head.length;) {
    const next = head.indexOf('\n', at);
    const end = next === -1 ? head.length : next;
    const line = head.subarray(at, end);
    if (line.subarray(0, name.length + 1).equals(Buffer.from(`${name} `))) {
      found.push(line.subarray(name.length + 1));
    }
    at = end + 1;
  }
  return found;
};

/** Reads the bytes of a commit object. */
export function parseRawCommit(commit: string, bytes: Buffer): RawCommit {
  const end = bytes.indexOf(HEADERS_END);
  // A commit without a message can end with its headers.
  const head = end === -1 ? bytes : bytes.subarray(0, end);
  const text = (name: string) =>
    headersOf(head, name).map((value) => value.toString());
  const [encoding] = text('encoding');
  return {
    commit,
    tree: text('tree')[0] ?? '',
    parents: text('parent'),
    author: headersOf(head, 'author')[0] ?? Buffer.alloc(0),
    ...(encoding !== undefined && { encoding }),
    hasSignature: SIGNATURES.some((name) => text(name).length > 0),
    message: end === -1 ? Buffer.alloc(0) : bytes.subarray(end + 2),
  };
}
