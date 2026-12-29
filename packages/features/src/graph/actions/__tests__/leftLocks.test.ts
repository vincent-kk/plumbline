// filid:contract AC-graph-actions-locks
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { WriteEnd } from '@plumbline/tools/git';
import { removeCommand } from '../lib/command/removeCommand';
import { unfinishedAnswer } from '../lib/engine/unfinishedAnswer';

describe('the locks that a stopped git leaves', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());

  const answer = (kind: 'forced' | 'cancelled' | 'killed') =>
    unfinishedAnswer(
      ...([testRunner(), repository.worktree()] as const),
      {
        call: { form: 'switch', name: 'side' },
        end: { kind, text: '' } satisfies WriteEnd,
        finished: [],
      },
      { conflicted: 0 },
    );
  const leave = (...names: string[]) =>
    names.map((name) => {
      const file = path.join(repository.worktree().gitDir, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, '');
      return file;
    });

  it.each(['forced', 'cancelled'] as const)(
    'are named when git was ended here: %s',
    async (kind) => {
      const files = leave('index.lock', 'refs/heads/fix/a b.lock');
      leave('info/other.lock.txt');
      const told = await answer(kind);
      expect(told).toMatchObject({ kind: 'cancelled', locks: { files } });
      // The command takes away these files and no other one, and nothing did so before.
      const command = 'locks' in told ? told.locks?.command : undefined;
      const posix = command?.posix ?? 'false';
      expect(files.map((file) => fs.existsSync(file))).toEqual([true, true]);
      repository.run(['-c', `alias.do=!${posix};:`, 'do']);
      expect(files.map((file) => fs.existsSync(file))).toEqual([false, false]);
      expect(repository.text(['status', '--porcelain'])).toBe('');
    },
  );

  it('are named in a repository with tables of references too', async () => {
    const files = leave(
      'reftable/tables.list.lock',
      'reftable/0x01-0x02-ab.ref.lock',
    );
    leave('reftable/tables.list');
    expect(await answer('forced')).toMatchObject({
      locks: { files: files.toSorted() },
    });
  });

  it('are not spoken of when there are none, or when somebody else ended git', async () => {
    expect(await answer('forced')).not.toHaveProperty('locks');
    leave('index.lock');
    expect(await answer('killed')).not.toHaveProperty('locks');
  });

  it('are removed in PowerShell by names in which nothing is a pattern', () => {
    const files = ["C:\\it's\\[a].lock", 'C:\\b\\index.lock'];
    expect(removeCommand(files).powershell).toBe(
      "Remove-Item -LiteralPath 'C:\\it''s\\[a].lock','C:\\b\\index.lock'",
    );
  });
});
