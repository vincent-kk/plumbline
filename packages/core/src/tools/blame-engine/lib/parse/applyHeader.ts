import type { Sha } from '#core/tools/git';
import { readPrevious } from './readPrevious';
import { unquoteCPath } from './unquoteCPath';

/** A previous commit and its path, from a `previous` header. */
export interface PreviousOrigin {
  readonly commit: Sha;
  readonly path: Uint8Array;
}

/** What a commit's details tell about its lines; later groups of the commit inherit it. */
export interface CommitDetails {
  /** The path from the last `filename` header; `undefined` until one is read. */
  file: Uint8Array | undefined;
  boundary: boolean;
  /** A `filename` or `previous` value that could not be read. */
  broken: boolean;
  /** The previous origin given with the last `filename` header. */
  previous: PreviousOrigin | undefined;
}

/** What one group's header lines tell about that group only; made new for every group. */
export interface GroupMarks {
  previous: PreviousOrigin | undefined;
  ignored: boolean;
  unblamable: boolean;
}

const FILENAME = Buffer.from('filename ');
const PREVIOUS = Buffer.from('previous ');
const BOUNDARY = Buffer.from('boundary');
const IGNORED = Buffer.from('ignored');
const UNBLAMABLE = Buffer.from('unblamable');
const startsWith = (line: Buffer, key: Buffer) =>
  line.subarray(0, key.length).equals(key);

/**
 * Applies one header line of a blame group. A `filename` header sets the commit's
 * path and its previous origin to the group's `previous`, or to none; `ignored` and
 * `unblamable` mark the group. Identity lines, `summary` and unknown keys change
 * nothing (card `bl-4`). Updating `details` and `marks` is this function's purpose.
 * @returns Whether the line was a `filename` header.
 */
export function applyHeader(
  line: Buffer,
  details: CommitDetails,
  marks: GroupMarks,
): boolean {
  if (startsWith(line, FILENAME)) {
    const file = unquoteCPath(line.subarray(FILENAME.length));
    details.file = file;
    details.previous = marks.previous;
    details.broken ||= file === undefined;
    return true;
  }
  if (startsWith(line, PREVIOUS)) {
    marks.previous = readPrevious(line.subarray(PREVIOUS.length));
    details.broken ||= marks.previous === undefined;
  } else if (line.equals(BOUNDARY)) {
    details.boundary = true;
  } else if (line.equals(IGNORED)) {
    marks.ignored = true;
  } else if (line.equals(UNBLAMABLE)) {
    marks.unblamable = true;
  }
  return false;
}
