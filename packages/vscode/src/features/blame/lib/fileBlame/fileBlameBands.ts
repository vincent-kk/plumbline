import {
  isUncommitted,
  type CommitInfo,
  type FileBlame,
} from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import { FILE_BLAME } from '../../constants/fileBlame';
import type { LineSpan } from '../../types/lineSpan';
import { ageBand } from './ageBand';

/** The lines of each age band, newest first, and of uncommitted lines. */
export interface FileBlameBands {
  readonly ages: LineSpan[][];
  readonly uncommitted: LineSpan[];
}

/** Appends a group's lines to `spans`, extending the last span when they touch it. */
const add = (spans: LineSpan[], start: number, end: number) => {
  const last = spans.at(-1);
  if (last !== undefined && last.end + 1 === start) {
    spans[spans.length - 1] = { start: last.start, end };
  } else {
    spans.push({ start, end });
  }
};

/**
 * Splits a table's lines into the age bands over the whole file (card `len-19`), each
 * band's lines merged into spans; lines of a commit without known names are left out.
 */
export function fileBlameBands(
  blame: FileBlame,
  infos: ReadonlyMap<Sha, CommitInfo>,
  nowSeconds: number,
): FileBlameBands {
  const bands: FileBlameBands = {
    ages: Array.from({ length: FILE_BLAME.ageDays.length + 1 }, () => []),
    uncommitted: [],
  };
  for (const group of blame.groups) {
    const info = infos.get(group.commit);
    const spans = isUncommitted(group.commit)
      ? bands.uncommitted
      : info === undefined
        ? undefined
        : bands.ages[ageBand(nowSeconds, info.authorTime)];
    if (spans !== undefined) {
      add(spans, group.finalLine - 1, group.finalLine + group.count - 2);
    }
  }
  return bands;
}
