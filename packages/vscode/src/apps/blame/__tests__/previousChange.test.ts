// filid:contract AC-blame-view-oldest-commit
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { countedEngine } from '@plumbline/core/src/tools/blame-engine/__tests__/helpers/blameFixture';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { readCutCommits } from '@plumbline/core/tools/repo';
import { openPreviousChange } from '../lib/commands/openPreviousChange';
import type { CommittedTarget } from '../lib/commands/resolveCommitted';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('the previous change of a line that git has nothing before', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', 'one\n');
    repository.commit('One');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
    repository.dispose();
  });

  /** Presses it at the first line, whose commit real git tells. */
  const press = async (at: TestRepository) => {
    const worktree = at.worktree();
    const path = Buffer.from('a.txt');
    const { engine } = countedEngine();
    const answer = await engine.blameFile(worktree, path, at.head());
    const group = answer.ok ? answer.value.blame.groups[0] : undefined;
    expect(group?.boundary).toBe(true);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    const target = { group, line: 0, record: { file: { path, worktree } } };
    await openPreviousChange(target as unknown as CommittedTarget, {
      readCutCommits,
    });
    return { opened: run.mock.calls, told: tell.mock.calls };
  };

  it('is a comparison with nothing at the first commit of a whole repository', async () => {
    const { opened, told } = await press(repository);
    expect(told).toEqual([]);
    const id = repository.head().slice(0, 7);
    expect(opened).toEqual([
      [
        'vscode.diff',
        expect.objectContaining({ path: expect.stringMatching(/a\.txt$/) }),
        expect.objectContaining({ path: `${repository.root}/a.txt` }),
        expect.stringContaining(id),
        expect.anything(),
      ],
    ]);
  });

  it('is told of where a shallow clone ends', async () => {
    repository.write('a.txt', 'two\n');
    repository.commit('Two');
    const target = repository.sibling('shallow');
    const address = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth=1', address, target]);
    const { opened, told } = await press(repository.adopt('shallow'));
    expect(opened).toEqual([]);
    expect(told).toEqual([
      [expect.stringMatching(/^This clone has no history before this commit/)],
    ]);
  });
});
