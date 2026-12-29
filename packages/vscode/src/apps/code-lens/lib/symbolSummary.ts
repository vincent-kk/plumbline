import {
  type FileBlame,
  groupsWithin,
  isUncommitted,
} from '@plumbline/core/tools/blame-engine';
import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';

/** What a symbol's code lenses say. */
export interface SymbolSummary {
  /** The latest commit by author time, with a line of it in the symbol (from 0). */
  readonly latest?: { commit: Sha; info: CommitInfo; line: number };
  /** How many people beside the author of `latest` wrote lines that are there, by mapped mail in lowercase. */
  readonly others: number;
  /** Every line of the symbol is uncommitted. */
  readonly uncommittedOnly: boolean;
}

/**
 * Sums a symbol's lines by commit and by author (card `len-18`); uncommitted lines and
 * commits without known names do not count.
 * @param startLine - The symbol's first line, counted from 0.
 * @param endLine - The symbol's last line, counted from 0.
 */
export function symbolSummary(
  blame: FileBlame,
  startLine: number,
  endLine: number,
  infos: ReadonlyMap<Sha, CommitInfo>,
): SymbolSummary {
  let latest: SymbolSummary['latest'];
  const groups = groupsWithin(blame, startLine + 1, endLine + 1);
  const mails = new Set<string>();
  for (const { commit, finalLine } of groups) {
    const info = infos.get(commit);
    if (info === undefined) {
      continue;
    }
    if (latest === undefined || info.authorTime > latest.info.authorTime) {
      // A group can begin before the symbol.
      latest = { commit, info, line: Math.max(finalLine - 1, startLine) };
    }
    mails.add(info.authorMail.toLowerCase());
  }
  return {
    ...(latest === undefined ? {} : { latest }),
    others: Math.max(mails.size - 1, 0),
    uncommittedOnly: groups.every(({ commit }) => isUncommitted(commit)),
  };
}
