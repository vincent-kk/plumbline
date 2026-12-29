import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { REF_FOLDER } from '#features/graph/data';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { publicAddress } from './publicAddress';

/** Names a reference of a remote as git notes it; only what a pull request has is asked for besides branches. */
const noted = (remoteRef: string) =>
  remoteRef.startsWith(REF_FOLDER.branches)
    ? `branch '${remoteRef.slice(REF_FOLDER.branches.length)}'`
    : `'${remoteRef}'`;

/**
 * Reads whether the last fetch brought a reference, from the file in which git notes each that came, whether it moved or not.
 * Another program can have fetched since, so an answer of no is only a reason to ask.
 * @param address - That of the remote.
 * @param remoteRef - The whole name there.
 */
export async function readWasFetched(
  { gitDir }: Pick<RepoWorktree, 'gitDir'>,
  address: string,
  remoteRef: string,
): Promise<boolean> {
  const file = path.join(gitDir, 'FETCH_HEAD');
  const text = await fs.readFile(file, 'utf8').catch(() => '');
  const wanted = `${noted(remoteRef)} of ${publicAddress(address)}`;
  return text.split('\n').some((line) => line.split('\t')[2] === wanted);
}
