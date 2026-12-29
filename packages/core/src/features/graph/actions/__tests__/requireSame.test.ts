// filid:contract AC-graph-actions-read-back
import { expect, it } from 'vitest';
import type { StepRunner } from '../types/operationSpec';
import type { RawCommit } from '../types/rawCommit';
import { requireSame } from '../lib/rewrite/requireSame';

const WANTED = {
  ...{ commit: 'c', tree: 't', parents: ['p'], encoding: 'EUC-KR' },
  ...{ author: Buffer.from('A <a@x> 1 +0000'), message: Buffer.from('M\n') },
};
/** Reads the one commit back with something else in it. */
const readBack = (other: Partial<RawCommit>) => {
  const stored = { ...WANTED, hasSignature: false, ...other };
  const steps: Pick<StepRunner, 'rawCommits'> = {
    rawCommits: async () => [stored],
  };
  return requireSame(steps, [WANTED]);
};

it('takes a commit that was stored as it was wanted, signed or not', async () => {
  await readBack({});
  await readBack({ hasSignature: true });
});

it.each<[string, Partial<RawCommit>]>([
  ['files', { tree: 'x' }],
  ['parents', { parents: ['p', 'q'] }],
  ['author', { author: Buffer.from('A <a@x> 1 -0000') }],
  ['encoding', { encoding: undefined }],
  ['message', { message: Buffer.from('M') }],
])('refuses a commit with other %s', async (_, other) => {
  await expect(readBack(other)).rejects.toThrow('author-not-kept');
});
