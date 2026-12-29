import type { BlameGroup } from '#core/tools/blame-engine/types/fileBlame';
import {
  applyHeader,
  type CommitDetails,
  type GroupMarks,
} from '../applyHeader';
import { buildGroup } from '../buildGroup';
import { readGroupHeader, type GroupHeader } from '../readGroupHeader';

/** A group whose header line has arrived and whose `filename` line has not. */
export interface OpenGroup {
  readonly header: GroupHeader;
  readonly details: CommitDetails;
  readonly marks: GroupMarks;
}

/** What a streamed read of `--incremental` output remembers between lines. */
export interface IncrementalState {
  readonly requested: Uint8Array;
  readonly commits: Map<string, CommitDetails>;
  /** The digit count of the first commit id; every later id and previous id must match. */
  width: number | undefined;
  open: OpenGroup | undefined;
  /** A line failed a check; the output is rejected. */
  broken: boolean;
}

const NO_DETAILS: CommitDetails = {
  file: undefined,
  boundary: false,
  broken: false,
  previous: undefined,
};
const NO_MARKS: GroupMarks = {
  previous: undefined,
  ignored: false,
  unblamable: false,
};

const openGroup = (state: IncrementalState, line: Buffer) => {
  const header = readGroupHeader(line);
  state.width ??= header?.commit.length;
  if (header === undefined || header.commit.length !== state.width) {
    return undefined;
  }
  const details = state.commits.get(header.commit) ?? { ...NO_DETAILS };
  return { header, details, marks: { ...NO_MARKS } };
};

const closeGroup = (state: IncrementalState, open: OpenGroup) => {
  const { header, details, marks } = open;
  state.open = undefined;
  const previousWidth = details.previous?.commit.length ?? state.width;
  if (details.broken || previousWidth !== state.width) {
    return undefined;
  }
  state.commits.set(header.commit, details);
  return buildGroup(header, details, marks, state.requested);
};

/**
 * Feeds one line, without its LF, to a streamed read of `--incremental` output
 * (card `bl-3`). Updating `state` is this function's purpose: a header line opens a
 * group, header lines fill it, its `filename` line closes it, and a line that is not
 * allowed sets `state.broken`.
 * @returns The group the line completed, or `undefined`.
 */
export function stepIncremental(
  state: IncrementalState,
  line: Buffer,
): BlameGroup | undefined {
  const open = state.open;
  if (open === undefined) {
    state.open = openGroup(state, line);
    state.broken ||= state.open === undefined;
    return undefined;
  }
  if (line[0] === 0x09) {
    state.broken = true;
    return undefined;
  }
  if (!applyHeader(line, open.details, open.marks)) {
    return undefined;
  }
  const group = closeGroup(state, open);
  state.broken ||= group === undefined;
  return group;
}
