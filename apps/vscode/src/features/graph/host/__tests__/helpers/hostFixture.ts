import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import { createCommitInfoReader } from '@plumbline/core/tools/blame-engine';
import { parseChanges } from '@plumbline/core/tools/blame-engine/history';
import { fakeCommitPieces } from '#vscode/features/commit-details/__tests__/helpers/fakeCommitPieces';
import { createGraphActions } from '@plumbline/core/src/features/graph/actions/lib/createGraphActions';
import { testWriter } from '@plumbline/core/src/__tests__/helpers/testWriter';
import {
  countingRunner,
  testRunner,
} from '@plumbline/core/src/__tests__/helpers/countingRunner';
import type { GitError, GitRunner } from '@plumbline/core/tools/git';
import type { RepoChange, RepoWorktree } from '@plumbline/core/tools/repo';
import { POLICY } from '../../constants/policy';
import type { HostDeps } from '../../types/hostDeps';
import type { Note, NoteAct } from '../../types/note';

/**
 * Counting what is not committed rests for as long as the last count took and more. `quiet` cannot see such a rest, and a
 * count would come in the middle of what a test does next.
 */
Object.assign(POLICY, { workRestMinMs: 0, workRestTimes: 0 });

/** Tells whether Node waits for a file: what git is in the middle of is read from some, and slowly on a busy disk. */
const isReadingFile = () =>
  process.getActiveResourcesInfo().some((name) => name.startsWith('FSReq'));

/** A watch that hears of what the test says. */
export function hostFixture(
  from: GitRunner = testRunner(),
  environment: Record<string, string> = {},
) {
  const { calls, runner, running } = countingRunner(from);
  const watches = new Map<string, (change: RepoChange) => void>();
  const indexes = new Set<() => void>();
  const looks: string[] = [];
  /** How many watches were not disposed of, and what happens just before another one opens. */
  const watching = { open: 0, onOpen: () => {} };
  const pulls = fakePullRequests();
  let number = 0;
  /** Tells the watch of a change. */
  const change = (kinds: Partial<RepoChange>) =>
    watches.forEach((on) =>
      on({
        ...{ head: false, refs: false, shallow: false, grafts: false },
        ...{ gone: false, stopped: false, ...kinds },
      }),
    );
  /** What VS Code was made to do; the user says yes to a deletion unless `declines`. */
  const commitPieces = fakeCommitPieces();
  const stored = new Map<string, unknown>();
  const vscode = {
    repositories: [] as readonly RepoWorktree[],
    /** Why one of the window could not be looked for. */
    unfound: undefined as GitError['kind'] | undefined,
    shell: '/bin/zsh',
    did: [] as string[][],
    declines: false,
    /** Whether changed files are shown as a list. */
    isList: false,
    /** Hears of a change of the settings, which the extension tells the host of. */
    onSettings: (): void => undefined,
    unsaved: [] as string[],
    notes: [] as Note[],
    /** Gives what the user presses beside a note. */
    onNote: async (): Promise<Exclude<NoteAct, { kind: 'copy' }> | undefined> =>
      undefined,
  };
  const deps: HostDeps = {
    runner,
    nextNumber: () => (number += 1),
    commits: createCommitInfoReader(runner),
    pullRequests: pulls.pullRequests,
    watch: ({ gitDir }, on, onIndex) => {
      watching.onOpen();
      if (onIndex !== undefined) {
        indexes.add(onIndex);
      }
      watching.open += 1;
      watches.set(gitDir, on);
      return {
        check: async () => void looks.push(gitDir),
        dispose: () => {
          watching.open -= 1;
          watches.delete(gitDir);
        },
      };
    },
    actions: createGraphActions({
      ...{ runner, writer: testWriter(environment).writer },
      gate: {
        // As the real one, which tells nothing of a run that changed nothing.
        hold: () => async (isChanged) => {
          if (isChanged) {
            change({ head: true, refs: true });
          }
        },
      },
    }),
    commitPieces: commitPieces.pieces,
    compare: async (wt, older, newer, signal) => {
      const args = ['diff', '--raw', '--no-abbrev', '--numstat', '-z'];
      const read = await runner.run(wt, [...args, older, newer], { signal });
      return read.ok ? { ok: true, value: parseChanges(read.value) } : read;
    },
    store: {
      get: (key: string) => stored.get(key),
      update: async (key, value) => void stored.set(key, value),
    },
    filesView: () => ({ isList: vscode.isList, isCompact: true }),
    keepFilesView: async (isList) => {
      if (vscode.declines) {
        throw new Error('the settings cannot be written');
      }
      vscode.isList = isList;
      vscode.onSettings();
    },
    repositories: async () => {
      const { repositories: worktrees, unfound: error } = vscode;
      return { worktrees, ...(error && { error }) };
    },
    optimize: async ({ root }) => {
      vscode.did.push(['optimize', root]);
      return !vscode.declines;
    },
    window: {
      kind: 'macos',
      shell: () => vscode.shell,
      unsavedFiles: async () => vscode.unsaved,
      openTerminal: (...what) => void vscode.did.push(['terminal', ...what]),
      notify: (note) => {
        vscode.notes.push(note);
        return vscode.onNote();
      },
      reveal: () => void vscode.did.push(['reveal']),
    },
    nowSeconds: () => Date.UTC(2026, 0, 2) / 1000,
  };
  return {
    ...{
      deps,
      watches,
      watching,
      looks,
      pulls,
      change,
      /** Tells the watch that the index was written. */
      staged: () => indexes.forEach((onIndex) => onIndex()),
      vscode,
      commitPieces,
      stored,
    },
    /** Gives the subcommands that were called since the last time. */
    called: () => calls.splice(0).map(([, subcommand]) => subcommand),
    /** Waits until no call runs and no file is read, and nothing of that was started for a while. */
    quiet: async () => {
      let turns = 0;
      while (turns < 4) {
        const before = calls.length;
        await new Promise((done) => setTimeout(done, 20));
        const isStill = running() === 0 && calls.length === before;
        turns = isStill && !isReadingFile() ? turns + 1 : 0;
      }
    },
  };
}
