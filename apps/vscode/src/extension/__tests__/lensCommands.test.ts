// filid:contract AC-extension-commands
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { createLenses } from '../lib/lenses/createLenses';
import { lensCommands } from '../lib/commands/lensCommands';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

type Lens = ReturnType<typeof createLenses>;

describe('the commands of the lenses', () => {
  /** Lenses that write down what is done with them. */
  const setUp = () => {
    const did: unknown[][] = [];
    const recorder = (start: string): object =>
      new Proxy(
        {},
        {
          get: (_, name) =>
            name === 'history'
              ? recorder('history.')
              : (...given: unknown[]) =>
                  void did.push([start + String(name), ...given]),
        },
      );
    return { did, commands: lensCommands(recorder('') as Lens) };
  };

  it('do what their name says, and take an argument only where they need one', () => {
    const { commands, did } = setUp();
    const told = Object.entries(commands).map(([id, run]) => {
      run('given');
      return [id.replace('plumbline.', ''), ...(did.pop() ?? [])];
    });
    expect(told).toEqual([
      ['blame.fetchMissingObjects', 'fetchActive'],
      ['commit.open', 'openCommit', 'given'],
      ['commit.openPatch', 'openCommitPatch', 'given'],
      ['commit.copyId', 'copyCommitId', 'given'],
      ['commit.openOnGithub', 'openCommitOnGithub', 'given'],
      ['commit.showInGraph', 'showCommitInGraph', 'given'],
      ['file.openAtCommit', 'openFileAtCommit', 'given'],
      ['line.openPreviousChange', 'openPreviousChange', 'given'],
      ['file.showHistory', 'showFileHistory', 'given'],
      ['fileBlame.toggle', 'toggleFileBlame', 'given'],
      ['fileBlame.toggleCommits', 'toggleCommits', 'given'],
      ['fileBlame.hideCommits', 'showCommits', false, 'given'],
      ['fileBlame.showCommits', 'showCommits', true, 'given'],
      ['pullRequest.lookUp', 'lookUpPullRequest', 'given'],
      ['pullRequest.open', 'openPullRequest', 'given'],
      ['pullRequest.copyLink', 'copyPullRequestLink', 'given'],
      ['commitDetails.pin', 'pinCommitDetails', true],
      ['commitDetails.unpin', 'pinCommitDetails', false],
      ['history.openPull', 'history.openPull', 'given'],
      ['history.openCommit', 'history.openCommit', 'given'],
      ['history.copyCommitId', 'history.copyCommitId', 'given'],
      ['history.showInGraph', 'history.showInGraph', 'given'],
      ['changedFiles.openFile', 'openChangedFile', 'given'],
      ['history.openChange', 'history.openChange', 'given'],
      ['history.fetchRest', 'history.fetchRest', 'given'],
      ['hover.showView', 'showHoverView', 'given'],
      ['function.showHistory', 'showFunctionHistory', 'given'],
      ['menu.show', 'showMenu'],
    ]);
  });

  it('are all that the manifest names for them', () => {
    const manifest = path.join(import.meta.dirname, '../../../package.json');
    const { contributes } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    const others =
      /^plumbline\.(?:commitMessage|files|graph|repository|github|review)\.|\.review$|\.changedFiles\.openAll|\.commit\.open(?:Previous|Next)Files/;
    const named = contributes.commands
      .map(({ command }: { command: string }) => command)
      .filter((id: string) => !others.test(id));
    expect(Object.keys(setUp().commands)).toEqual(
      expect.arrayContaining(named),
    );
  });
});
