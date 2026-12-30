// filid:contract AC-blame-view-oldest-commit
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { countedEngine } from '@plumbline/tools/src/blame-engine/__tests__/helpers/blameFixture';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readCutCommits } from '@plumbline/tools/repo';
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

  /**
   * Presses it at the first line, whose commit real git tells.
   * @param meanwhile - What happens between the blame and the press.
   */
  const press = async (
    at: TestRepository,
    meanwhile: () => void = () => undefined,
  ) => {
    const worktree = at.worktree();
    const path = Buffer.from('a.txt');
    const { engine } = countedEngine();
    const answer = await engine.blameFile(worktree, path, at.head());
    const group = answer.ok ? answer.value.blame.groups[0] : undefined;
    expect(group?.boundary).toBe(true);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const tell = vi.spyOn(vscode.window, 'showInformationMessage');
    const cut = await readCutCommits(worktree);
    meanwhile();
    const record = { cut, file: { path, worktree } };
    const target = { group, line: 0, record };
    await openPreviousChange(target as unknown as CommittedTarget);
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

  it.each([
    ['is told of where a shallow clone ends', false],
    ['is told of where the clone ended when its table was made', true],
  ])('%s', async (_name, isDeepened) => {
    repository.write('a.txt', 'two\n');
    repository.commit('Two');
    const target = repository.sibling('shallow');
    const address = `file://${repository.root}`;
    repository.run(['clone', '-q', '--depth=1', address, target]);
    const shallow = repository.adopt('shallow');
    const { opened, told } = await press(shallow, () => {
      if (isDeepened) shallow.run(['fetch', '-q', '--unshallow']);
    });
    expect(opened).toEqual([]);
    expect(told).toEqual([
      [expect.stringMatching(/^This clone has no history before this commit/)],
    ]);
  });
});
