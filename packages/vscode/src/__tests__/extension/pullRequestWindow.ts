// Window check of the pull requests on the screen: hover, code lenses and side bar, with a fake
// `gh` and a fake GitHub on this machine. It runs neither `Copy PR Link` nor `Open PR`,
// which would write the clipboard and open the browser of whoever works on the machine.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { pullAnswers, type SaidPull } from './pullAnswers';
import {
  documentOf,
  hoverText,
  numbered,
  open,
  pause,
  readUntil,
  snapshot,
  tabShown,
  until,
} from './windowHelpers';

const LINES = 14;

/** What the script gives this session; the extension reads the first two as well. */
export interface PullSession {
  /** The folder the extension looks for `gh` in. */
  readonly ghFolder: string;
  /** The address the extension asks instead of GitHub's. */
  readonly api: string;
  /** The token the fake `gh` prints; the script looks for it in what the session wrote. */
  readonly token: string;
  /** The port of this machine by which `textsDrawn` reads the pages. */
  readonly pagePort: number;
}

/** Waits until the hover at the end of a line, counted from 1, has every text. */
async function hoverShows(
  file: string,
  line: number,
  texts: readonly string[],
): Promise<string> {
  const document = await vscode.workspace.openTextDocument(file);
  const end = document.lineAt(line - 1).text.length;
  await open(file, line - 1);
  const hasAll = (hover: string) => texts.every((text) => hover.includes(text));
  const shown = await readUntil(() => hoverText(file, line - 1, end), hasAll);
  assert.ok(
    hasAll(shown),
    `line ${line} lacks ${JSON.stringify(texts)}: ${shown}`,
  );
  return shown;
}

/** Turns the lookups nobody pressed for on or off; `undefined` leaves the default. */
const setAutomatic = (value: boolean | undefined) =>
  vscode.workspace
    .getConfiguration('plumbline')
    .update(
      'pullRequest.lookUpAutomatically',
      value,
      vscode.ConfigurationTarget.Global,
    );

/** Checks the three places and what they cost. */
export async function checkPullRequestWindow(
  session: PullSession,
  measure: (line: string) => void,
): Promise<void> {
  const gh = fakeGh({ tokens: { 'github.com': session.token } });
  gh.install(path.join(session.ghFolder, 'gh'));
  const said = new Map<string, readonly SaidPull[]>();
  const server = await fakeGithub(
    (request) => pullAnswers(request, (commit) => said.get(commit) ?? []),
    Number(new URL(session.api).port),
  );
  const symbols = vscode.languages.registerDocumentSymbolProvider(
    { scheme: 'file', pattern: '**/*.pulltest' },
    {
      provideDocumentSymbols: () =>
        [0, 7].map((start) => {
          const range = new vscode.Range(start, 0, start, 5);
          const kind = vscode.SymbolKind.Function;
          return new vscode.DocumentSymbol(`f${start}`, '', kind, range, range);
        }),
    },
  );
  const repository = TestRepository.create();
  try {
    const edits: Record<number, string> = {};
    const change = (line: number, message: string) => {
      edits[line] = `line ${line} changed`;
      repository.write('p.pulltest', numbered(LINES, edits));
      return repository.commit(message);
    };
    repository.write('p.pulltest', numbered(LINES));
    said.set(repository.commit('Seed (#3)'), [{ number: 12, state: 'MERGED' }]);
    const opened = change(5, 'Change five');
    said.set(opened, [{ number: 21, state: 'OPEN' }]);
    change(8, 'Change eight');
    const pushed = change(10, `Undo\n\nThis reverts commit ${opened}.`);
    const unpushed = change(12, 'Change twelve');
    said.set(unpushed, [{ number: 30, state: 'MERGED' }]);
    // The address holds the token too, so that the search covers its user information.
    const user = `${session.token}:${session.token}`;
    repository.run([
      'config',
      'remote.origin.url',
      `https://${user}@github.com/o/r.git`,
    ]);
    repository.run(['update-ref', 'refs/remotes/origin/main', pushed]);
    const file = path.join(repository.root, 'p.pulltest');
    const uri = vscode.Uri.file(file);

    const started = performance.now();
    await open(file, 0);
    await hoverShows(file, 1, [
      '[Title 12](https://github.com/o/r/pull/12 "Title 12")',
      '#12 merged ',
      'The history names PR #3',
      '](command:plumbline.commit.openOnGithub?',
    ]);
    const firstMs = performance.now() - started;
    await hoverShows(file, 5, [
      '[Title 21](https://github.com/o/r/pull/21',
      '#21 opened ',
    ]);
    await hoverShows(file, 8, ['No pull request']);
    await hoverShows(file, 10, [`[${opened}](command:plumbline.commit.open?`]);
    await hoverShows(file, 12, ['Not on a remote branch as of the last fetch']);
    assert.ok(
      server.seen.every((request) => !request.body.includes(unpushed)),
      'GitHub was asked about a commit it cannot have',
    );

    // The hover's link to the original opens it as Open Commit does.
    const link = { uri: uri.toString(), commit: opened };
    await vscode.commands.executeCommand('plumbline.commit.open', link);
    await tabShown(`${opened.slice(0, 7)} Change five`);
    await open(file, 0);

    /** The lenses of the function on a line, from 0, in their order. */
    const lensesOf = async (line: number) =>
      (
        (await vscode.commands.executeCommand<vscode.CodeLens[]>(
          'vscode.executeCodeLensProvider',
          uri,
          20,
        )) ?? []
      )
        .filter(({ range }) => range.start.line === line)
        .sort((a, b) => a.range.start.compareTo(b.range.start))
        .map(({ command }) => command);
    // The number joins once the names of the function's commits were read.
    const first = await readUntil(
      () => lensesOf(0),
      ({ length }) => length >= 3,
    );
    const [author, time, pull] = first;
    assert.equal(author?.title, 'Synthetic Author');
    assert.match(time?.title ?? '', /^\d.+ ago$/);
    assert.equal(time?.command, 'plumbline.commit.open');
    assert.equal(pull?.title, '$(git-merge)\xa0PR #12');
    assert.equal(pull?.command, 'plumbline.pullRequest.open');
    const eighth = await lensesOf(7);
    assert.equal(eighth.length, 2, 'a lens without a number');

    await vscode.commands.executeCommand('plumbline.commitDetails.focus');
    await open(file, 0);
    const sideBar = await until(
      'the views of the side bar',
      ({ sideBar: all }) =>
        all.commitDetails.pulls?.[0]?.number === 12 &&
        all.commitDetails.files !== undefined &&
        all.changedFiles.kind === 'files' &&
        all.fileHistory.length > 0
          ? all
          : undefined,
    );
    const titleOf = (s: typeof sideBar) =>
      s.commitDetails.title?.map(({ text }) => text).join('');
    assert.equal(titleOf(sideBar), 'Seed (#3)');
    assert.ok(
      sideBar.commitDetails.files?.byKind?.['A'],
      'no added file is counted',
    );
    assert.match(sideBar.lineHistory[0]?.text ?? '', /^#\d+ Seed/);
    assert.equal(sideBar.fileHistory.length, 5);
    const { subject, listed } = sideBar.changedFiles;
    const changed = listed?.files[0]?.path ?? '';
    await vscode.commands.executeCommand('plumbline.changedFiles.openFile', {
      commit: subject?.commit,
      path: changed,
    });
    await tabShown(`${changed} (empty ↔ ${subject?.commit.slice(0, 7) ?? ''})`);
    await pause(500);
    const { sideBar: covered } = await snapshot();
    assert.equal(
      titleOf(covered),
      'Seed (#3)',
      'a comparison emptied the view',
    );
    await open(file, 0);
    await vscode.commands.executeCommand('plumbline.commitDetails.pin');
    await open(file, 7);
    await until('the list to follow the cursor', (s) =>
      s.sideBar.lineHistory.some((row) => /Change eight$/.test(row.text)),
    );
    const { sideBar: pinned } = await snapshot();
    assert.equal(titleOf(pinned), 'Seed (#3)', 'the pin does not hold');
    await vscode.commands.executeCommand('plumbline.commitDetails.unpin');
    await until('Commit Details to follow the cursor', (s) =>
      titleOf(s.sideBar) === 'Change eight' ? true : undefined,
    );

    // A row of the history opens this file as its commit changed it, and Commit Details tells of it.
    const seed = subject?.commit ?? '';
    await vscode.commands.executeCommand('plumbline.history.openChange', {
      view: 'plumbline.fileHistory',
      commit: seed,
    });
    await tabShown(`${changed} (empty ↔ ${seed.slice(0, 7)})`);
    await until('Commit Details to show the opened commit', (s) =>
      titleOf(s.sideBar) === 'Seed (#3)' ? true : undefined,
    );
    await open(file, 7);

    // A commit asks nothing; a push asks about what it brought.
    const before = server.seen.length;
    repository.run(['commit', '-q', '--allow-empty', '-m', 'Only here']);
    await pause(1500);
    assert.equal(server.seen.length, before, 'a commit made requests');
    repository.run(['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    await hoverShows(file, 12, [
      '[Title 30](https://github.com/o/r/pull/30',
      '#30 merged ',
    ]);

    // With automatic lookups off only the user's request leaves; an open one is never stored.
    await setAutomatic(false);
    const silent = server.seen.length;
    await hoverShows(file, 5, [
      'Pull request not looked up',
      'command:plumbline.pullRequest.lookUp',
    ]);
    await hoverShows(file, 1, ['#12 merged ']);
    await pause(1000);
    assert.equal(server.seen.length, silent, 'a request without the user');
    await vscode.commands.executeCommand('plumbline.pullRequest.lookUp', {
      uri: uri.toString(),
      line: 4,
    });
    await hoverShows(file, 5, ['#21 opened ']);
    assert.equal(server.seen.length, silent + 1);

    const state = await snapshot();
    assert.equal(state.ghStarts, 1, 'gh was started more than once');
    assert.equal(gh.calls().length, 1);
    assert.ok(
      server.seen.every(
        ({ headers }) => headers.authorization === `Bearer ${session.token}`,
      ),
      'a request without the token',
    );
    assert.doesNotMatch(documentOf(state, file)?.lineEndText ?? '', /PR/);
    measure(
      `pulls: first answer ${firstMs.toFixed(0)} ms, requests ${server.seen.length}, gh starts ${state.ghStarts}`,
    );
  } finally {
    symbols.dispose();
    await setAutomatic(undefined);
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    server.dispose();
    gh.dispose();
    repository.dispose();
  }
}
