import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { GIT_NOTE } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';

/** Where each of the two ways to rebase notes the commit it began at. */
const NOTES = [
  `${GIT_NOTE.rebaseMerge}/orig-head`,
  `${GIT_NOTE.rebaseApply}/orig-head`,
];

/** Gives the commit where the branch was that git is rebasing; nothing without a rebase. */
export async function readRebasedFrom({
  gitDir,
}: Pick<RepoWorktree, 'gitDir'>): Promise<Sha | undefined> {
  const read = (name: string) =>
    fs.readFile(path.join(gitDir, name), 'utf8').catch(() => '');
  const [merging, applying] = await Promise.all(NOTES.map(read));
  return (merging || applying || '').trim() || undefined;
}
