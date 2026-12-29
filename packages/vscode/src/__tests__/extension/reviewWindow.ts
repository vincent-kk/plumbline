// Window check of the pull request reviewer: what it asks, what it leaves in the repository, and
// how long VS Code takes to open its diffs. GitHub and `gh` are fakes on this machine, and the
// address on github.com is reached through a fake `ssh` that starts git's server here.
import * as assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { ToHost } from '#vscode/features/pull-request/host';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { editorButtons, type EditorButton } from './editorButtons';
import { evaluateInPages } from './evaluateInPages';
import { longestStall } from './longestStall';
import { pressEditorButton } from './pressEditorButton';
import { pullAnswers } from './pullAnswers';
import type { PullSession } from './pullRequestWindow';
import { reviewAnswers, type ReviewedPull } from './reviewAnswers';
import { textsDrawn } from './textsDrawn';
import {
  blamedText,
  open,
  pathInWindow,
  pause,
  readUntil,
  snapshot,
  until,
} from './windowHelpers';

/** The files of the large pull request. */
const MANY = 300;
/** All of its files: beside those, seven whose changes are told apart by what is comment in them. */
const ALL = MANY + 7;
/** The files of one that has more than are opened at once. */
const WIDE = 1200;
/** The pull requests the user hurries through, and the size of the file each one brings. */
const HURRIED = 10;
const HURRIED_BYTES = 4 * 1024 * 1024;

const run = (command: string, argument?: unknown) =>
  vscode.commands.executeCommand(command, argument);
/** Does what a press in the page asks. */
const press = (message: ToHost) => run('plumbline.test.pressReview', message);
const hide = (name: string, isOn: boolean) =>
  press({ kind: 'hide', name, isOn });
const openFile = (path: string, of = '') => press({ kind: 'open', of, path });
type Told = Awaited<ReturnType<typeof snapshot>>['review'];
/** The paths of the files that no filter hides. */
const pathsOf = ({ files }: Told) =>
  files?.files
    .filter((_, at) => !files.hidden.includes(at))
    .map(({ path: name }) => name) ?? [];
const filterOf = ({ files }: Told, name: string) =>
  files?.filters.find((filter) => filter.name === name);

/** Gives the texts of what the page itself shows, once they are right or the time to wait is over. */
const drawnUntil = (
  port: number,
  selector: string,
  isRight: (texts: readonly string[]) => boolean,
) => readUntil(() => textsDrawn(port, selector), isRight);

/** Gives the buttons of the editor in front once the first one has this name, and the second one leads to the file. */
async function buttonsFrom(
  port: number,
  first: string,
): Promise<readonly EditorButton[]> {
  const isRight = ([one, two]: readonly EditorButton[]) =>
    one?.[0].startsWith(first) === true &&
    two?.[0].startsWith('Open File') === true;
  const buttons = await readUntil(() => editorButtons(port), isRight);
  assert.ok(isRight(buttons), `the buttons are ${JSON.stringify(buttons)}`);
  return buttons;
}

/**
 * Checks that the tab in front, which has the first thousand of `WIDE` files, gives its place to the others and back, also once the user
 * keeps or pins it, and that the files of a kept one are gone before others come.
 */
async function checkPages(
  port: number,
  measure: (line: string) => void,
): Promise<void> {
  const group = () => vscode.window.tabGroups.activeTabGroup;
  const place = () => group().tabs.findIndex(({ isActive }) => isActive);
  const countOpen = () =>
    vscode.workspace.textDocuments.filter(
      ({ uri }) => uri.scheme === 'plumbline-revision',
    ).length;
  const [first, last] = ['1–1,000 of 1,200', '1,001–1,200 of 1,200'];
  /** Turns a page, and gives the most documents that were open meanwhile. */
  const turn = async (way: 'Next' | 'Previous', look: string) => {
    const [at, tabs] = [place(), group().tabs.length];
    const name = `Open ${way} 1,000 Files`;
    const before = countOpen();
    let most = 0;
    const counting = setInterval(
      () => (most = Math.max(most, countOpen())),
      10,
    );
    const began = performance.now();
    try {
      const isPressed = await readUntil(
        () => pressEditorButton(port, name),
        Boolean,
      );
      assert.ok(isPressed, `no button ${name}`);
      const [title, count] =
        way === 'Next' ? [last, WIDE - 1000] : [first, 1000];
      await until(`the files ${title} of a tab that is ${look}`, () => {
        const { isPinned, isPreview, label = '' } = group().activeTab ?? {};
        const isRight =
          label.startsWith(`#8 · ${title} · Work 8`) &&
          label.includes(`(${count} `) &&
          isPreview === (look === 'in italics') &&
          isPinned === (look === 'pinned') &&
          place() === at;
        return isRight ? true : undefined;
      });
      assert.equal(group().tabs.length, tabs, 'a tab was left or lost');
    } finally {
      clearInterval(counting);
    }
    measure(
      `review: ${way} files of a tab that is ${look} in ${(performance.now() - began).toFixed(0)} ms, documents ${before} before, ${most} at most, ${countOpen()} after`,
    );
    return { before, most };
  };
  await turn('Next', 'in italics');
  await turn('Previous', 'in italics');
  await run('workbench.action.keepEditor');
  // Another tab stands behind it, so that its place is not the end.
  await run('moveActiveEditor', { to: 'first', by: 'tab' });
  assert.ok(group().tabs.length > 1, 'no tab is beside it');
  await turn('Next', 'kept');
  const { before, most } = await turn('Previous', 'kept');
  assert.ok(most < before + 1000, `${most} documents were open at once`);
  await run('workbench.action.pinEditor');
  await turn('Next', 'pinned');
  await turn('Previous', 'pinned');
  await run('workbench.action.unpinEditor');
}

/**
 * Checks that code only stays on from file to file, and turns it off.
 * @param strip - The first button of a comparison before it was turned on, whose place all the others take.
 * @param others - The buttons after it.
 */
async function checkCodeOnlyStays(
  port: number,
  strip: EditorButton | undefined,
  others: readonly EditorButton[],
): Promise<void> {
  const front = () => vscode.window.tabGroups.activeTabGroup.activeTab;
  const seen: string[] = [];
  const listening = vscode.window.tabGroups.onDidChangeTabs(
    ({ changed, opened }) =>
      seen.push(...[...opened, ...changed].map(({ label }) => label)),
  );
  try {
    for (const name of ['second.ts', 'first.ts']) {
      await openFile(name);
      assert.ok(
        front()?.label.startsWith(`${name} without comments`),
        `${front()?.label} is in front`,
      );
      await run('workbench.action.keepEditor');
    }
    // It is offered beside these too, and none was seen with its comments before.
    const [back, ...same] = await buttonsFrom(port, 'Compare With');
    assert.deepEqual([back?.[1], same], [strip?.[1], others]);
    assert.deepEqual(
      seen.filter((label) => /^(?:first|second)\.ts \(/.test(label)),
      [],
    );
    // A file that is there already is shown from the same texts, also when its tab is in another group.
    const { input } = front() ?? {};
    assert.ok(input instanceof vscode.TabInputTextDiff);
    const isSame = () => {
      const now = front()?.input;
      return (
        now instanceof vscode.TabInputTextDiff &&
        String(now.modified) === String(input.modified)
      );
    };
    await openFile('second.ts');
    assert.ok(!isSame(), 'the other file is not in front');
    await openFile('first.ts');
    assert.ok(isSame(), 'the file was made anew');
    await run('workbench.action.moveEditorToRightGroup');
    await run('workbench.action.focusFirstEditorGroup');
    await until('the other file in the first group', () =>
      vscode.window.tabGroups.all.length === 2 && !isSame() ? true : undefined,
    );
    await openFile('first.ts');
    assert.ok(isSame(), 'the file was made anew beside another group');
    await run('workbench.action.closeEditorsInOtherGroups');
    // Where nothing is left out the same button is there, and turns it off.
    await openFile('judged.ts');
    const [stop, ...still] = await buttonsFrom(port, 'Compare With');
    assert.deepEqual([stop?.[1], still], [strip?.[1], others]);
  } finally {
    listening.dispose();
    await run('plumbline.review.compareWithComments');
  }
  const [again, ...rest] = await buttonsFrom(port, 'Compare Code Only');
  assert.deepEqual([again, rest], [strip, others]);
}

/** Waits until the button for the branch of the pull request has this name, and presses it in the page. */
async function branchButton(
  port: number,
  key: 'branch' | 'branch line',
  name: string,
  isPressed = true,
): Promise<void> {
  const button = `page?.querySelector('#review [data-key="${key}"]')`;
  const names = await readUntil(
    () => evaluateInPages(port, `${button}?.title`),
    (found) => found.includes(name),
  );
  assert.ok(names.includes(name), `the button is ${JSON.stringify(names)}`);
  await (isPressed && evaluateInPages(port, `${button}?.click()`));
}

/** Waits until the page itself tells of so many files, and gives the names of those in sight, for it draws no other. */
async function filesDrawn(
  port: number,
  count: number,
): Promise<readonly string[]> {
  // `0 / 305` beside boxes, and `305 files` for a commit.
  const told = await drawnUntil(
    ...([port, '#review .changes .end'] as const),
    ([text]) => Number(/(\d+)(?: files?)?$/.exec(text ?? '')?.[1]) === count,
  );
  const names = await drawnUntil(
    ...([port, '#review .row.file .name'] as const),
    ({ length }) => length > 0 && length <= count,
  );
  assert.match(told[0] ?? '', new RegExp(`\\b${count}\\b`), 'another number');
  return names;
}

/** Makes a server with the pull requests 7 (many files), 8 (too many to open at once) and 101 to 110 (one large file each). */
function serverWithPulls(server: TestRepository): ReviewedPull[] {
  server.write('a.txt', 'one\ntwo\n');
  server.write('judged.ts', '// a\nf();\n');
  server.write('wrong.ts', '// a\nf(;\n');
  server.write('words.go', '// a\nf("/*")\n');
  server.write('code.go', 'f(`\n// a\n`)\n');
  server.write('words.lua', '-- a\nf()\n');
  server.write('first.ts', '// a\nf(1);\n');
  server.write('second.ts', '// a\ng(1);\n');
  const base = server.commit('Seed');
  const pulls: ReviewedPull[] = [];
  const commit = (
    number: number,
    files: number,
    lines: number,
    deletions = 0,
  ) => {
    const head = server.commit(`Work ${number}`);
    server.run(['update-ref', `refs/pull/${number}/head`, head]);
    pulls.push({ number, base, head, files, additions: lines, deletions });
    server.run(['checkout', '-q', 'main']);
  };
  server.run(['checkout', '-q', '-b', 'many']);
  for (let at = 0; at < MANY; at++) {
    server.write(`src/${at}.${at % 3 === 0 ? 'md' : 'txt'}`, `${at}\n`);
  }
  // Each has one line changed, which is a comment but in `code.go`.
  server.write('judged.ts', '// b\nf();\n');
  server.write('wrong.ts', '// b\nf(;\n');
  server.write('words.go', '// b\nf("/*")\n');
  server.write('code.go', 'f(`\n// b\n`)\n');
  server.write('words.lua', '-- b\nf()\n');
  // Two have code beside it that changed too.
  server.write('first.ts', '// b\nf(2);\n');
  server.write('second.ts', '// b\ng(2);\n');
  commit(7, ALL, MANY + 9, 9);
  server.run(['checkout', '-q', '-b', 'wide']);
  for (let at = 0; at < WIDE; at++) {
    server.write(`wide/${at}.txt`, `${at}\n`);
  }
  commit(8, WIDE, WIDE);
  for (let at = 1; at <= HURRIED; at++) {
    server.run(['checkout', '-q', '-b', `large${at}`]);
    server.write('large.bin', randomBytes(HURRIED_BYTES));
    commit(100 + at, 1, 0);
  }
  return pulls;
}

/** Files that a stopped fetch left in a repository, by the start of their names. */
function leftBehind(root: string): Record<string, number> {
  const names = fs.readdirSync(path.join(root, '.git/objects/pack'));
  const locks = fs
    .readdirSync(path.join(root, '.git'), { recursive: true })
    .filter((name) => String(name).endsWith('.lock'));
  return {
    temporary: names.filter((name) => name.startsWith('tmp_')).length,
    keep: names.filter((name) => name.endsWith('.keep')).length,
    locks: locks.length,
  };
}

/** Checks the reviewer from the first press to the diffs. */
export async function checkReviewWindow(
  session: PullSession,
  measure: (line: string) => void,
): Promise<void> {
  const gh = fakeGh({ tokens: { 'github.com': session.token } });
  gh.install(path.join(session.ghFolder, 'gh'));
  const source = TestRepository.create();
  const pulls = serverWithPulls(source);
  const server = await fakeGithub(
    (request) =>
      reviewAnswers(request, pulls) ??
      pullAnswers(request, () => [{ number: 7, state: 'OPEN' }]),
    Number(new URL(session.api).port),
  );
  /** Requests of the reviewer, and those about the pull request of a line. */
  const asked = () => {
    const all = server.seen;
    const own = all.filter((request) => reviewAnswers(request, pulls));
    return { review: own.length, lines: all.length - own.length };
  };
  try {
    source.run(['clone', '-q', '--bare', source.root, source.sibling('s.git')]);
    source.run(['fetch', '-q', source.root, '+refs/pull/*:refs/pull/*'], {
      cwd: source.sibling('s.git'),
    });
    source.run([
      ...['clone', '-q', '--no-local', '--single-branch'],
      `file://${source.sibling('s.git')}`,
      source.sibling('clone'),
    ]);
    const clone = source.adopt('clone');
    const ssh = source.sibling('ssh.sh');
    fs.writeFileSync(
      ssh,
      `#!/bin/sh\nexec git upload-pack '${source.sibling('s.git')}'\n`,
    );
    clone.run(['config', 'core.sshCommand', `sh '${ssh}'`]);
    clone.run(['config', 'ssh.variant', 'simple']);
    clone.run(['config', 'remote.origin.url', 'git@github.com:o/r.git']);
    const references = clone.text(['for-each-ref']);

    // Nothing is asked before the user opens the view, and then one list with the marks of its rows.
    await open(path.join(clone.root, 'a.txt'), 0);
    await until('the pull request of the line', () =>
      asked().lines > 0 ? true : undefined,
    );
    await pause(2000);
    assert.equal(asked().review, 0, 'the reviewer asked without a press');
    await run('plumbline.reviewer.focus');
    await until('the first list', ({ review }) =>
      review.list?.list.marks === 'here' && review.list.list.rows.length > 0
        ? true
        : undefined,
    );
    assert.equal(asked().review, 2, 'the first list and its marks');

    await press({ kind: 'list', whose: 'all', state: 'open' });
    const listed = await until('the list', ({ review }) =>
      review.list?.list.rows.some(({ number }) => number === 7)
        ? review.list.list
        : undefined,
    );
    assert.equal(listed.repository, 'o/r');
    assert.equal(listed.rows[0]?.title, 'Work 7');
    assert.equal(asked().review, 4, 'the second list and its marks');
    const linesBefore = asked().lines;
    const opening = performance.now();
    await press({ kind: 'preview', number: 7 });
    await press({ kind: 'start', number: 7 });
    const openMs = performance.now() - opening;
    const opened = await until('the files and the commits', ({ review }) =>
      (review.files?.files.length ?? 0) > MANY &&
      review.pull?.pull.commits.length === 1
        ? review
        : undefined,
    );
    assert.equal(opened.pull?.pull.about.title, 'Work 7');
    assert.deepEqual(opened.pull.pull.told, [], 'the counts differ');
    const [commit] = opened.pull.pull.commits;
    assert.equal(commit?.title, 'Work 7');
    // No filter is on, so that the files are ready before the commits. The page has to show them all the same.
    const names = await filesDrawn(session.pagePort, ALL);
    assert.ok(names.includes('0.md'), 'the page shows other files');
    await press({ kind: 'commit', id: commit.id });
    await until('the files of the commit', ({ review }) =>
      review.files?.of === commit.id ? true : undefined,
    );
    await openFile('src/3.md', commit.id);
    await until('the comparison of the commit', ({ review }) =>
      review.opened?.path === 'src/3.md' ? true : undefined,
    );
    // The commit stays picked over a look at the list. Its files alone are told then, so the page has to pick it too.
    await press({ kind: 'back' });
    const lists = await drawnUntil(
      ...([session.pagePort, '#review.picking'] as const),
      ({ length }) => length === 1,
    );
    assert.equal(lists.length, 1, 'the page does not show the list');
    await press({ kind: 'start', number: 7 });
    const picked = await drawnUntil(
      ...([session.pagePort, '#review .commit.picked .grow'] as const),
      ([title]) => title === commit.title,
    );
    assert.deepEqual(picked, [commit.title], 'another commit is picked');
    const ofCommit = await filesDrawn(session.pagePort, ALL);
    assert.ok(ofCommit.includes('0.md'), 'the commit has other files');
    const returned = await until('the pull request again', ({ review }) =>
      review.files === undefined ? undefined : review,
    );
    assert.equal(returned.files?.of, commit.id, 'files of something else');
    await press({ kind: 'commit', id: '' });
    await until('the files of all changes', ({ review }) =>
      review.files?.of === '' ? true : undefined,
    );
    await pause(2000);
    assert.equal(clone.text(['for-each-ref']), references);
    assert.ok(!fs.existsSync(path.join(clone.root, '.git/FETCH_HEAD')));
    assert.equal(asked().lines, linesBefore, 'a line was asked about again');
    assert.equal(asked().review, 5, 'a pull request costs one question');

    // The filters of the default, the user and the workspace are joined by their names.
    const settings = vscode.workspace.getConfiguration('plumbline');
    const inspected = settings.inspect('pullRequest.filters');
    assert.ok(inspected?.workspaceValue, 'the workspace has no filter');
    await settings.update(
      'pullRequest.filters',
      { Mine: { exclude: ['*.txt'] }, 'Hide tests': null },
      vscode.ConfigurationTarget.Global,
    );
    const named = ['Hide docs', 'Mine', 'Theirs'];
    await until('the filters of every scope', ({ review }) =>
      named.every((name) => filterOf(review, name)) &&
      !filterOf(review, 'Hide tests')
        ? true
        : undefined,
    );
    await hide('Hide docs', true);
    await until('the hidden files', ({ review }) =>
      filterOf(review, 'Hide docs')?.hidden === MANY / 3 ? true : undefined,
    );
    await hide('Hide docs', false);
    await until('every file', ({ review }) =>
      pathsOf(review).length > MANY ? true : undefined,
    );
    await hide('Theirs', true);
    await until('a filter without a match', ({ review }) =>
      filterOf(review, 'Theirs')?.hidden === 0 ? true : undefined,
    );
    await hide('Theirs', false);

    // What the setting says of a language gets to the thread that judges, by default and from the user.
    const words = 'Hide comment-only changes';
    const shownWith = async (hidden: number) => {
      await hide(words, true);
      const shown = await until(
        `${hidden} files of comments alone`,
        ({ review }) =>
          filterOf(review, words)?.hidden === hidden ? review : undefined,
      );
      await hide(words, false);
      await until('every file again', ({ review }) =>
        review.files?.hidden.length === 0 ? true : undefined,
      );
      return shown;
    };
    const judging = performance.now();
    const first = await shownWith(2);
    measure(
      `review: first judgement ${(performance.now() - judging).toFixed(0)} ms`,
    );
    // Only the compiler, in its thread, tells the one file of TypeScript from the other.
    assert.match(filterOf(first, words)?.told ?? '', /^Comments of 1 file /);
    const byDefault = pathsOf(first);
    assert.ok(byDefault.includes('wrong.ts'), 'an unjudged file is hidden');
    assert.ok(!byDefault.includes('judged.ts'), 'a file is not judged');
    assert.ok(!byDefault.includes('words.go'), 'words alone are shown in Go');
    assert.ok(byDefault.includes('code.go'), 'code is hidden in Go');
    assert.ok(byDefault.includes('words.lua'), 'an unknown language is hidden');
    await settings.update(
      'pullRequest.commentSyntax',
      { Lua: { endings: ['.lua'], line: ['--'] } },
      vscode.ConfigurationTarget.Global,
    );
    const withLua = pathsOf(await shownWith(3));
    assert.ok(
      !withLua.includes('words.lua'),
      'an added language is not judged',
    );
    assert.ok(withLua.includes('code.go'), 'code is hidden once one is added');

    const one = performance.now();
    await openFile('src/1.txt');
    const oneMs = performance.now() - one;
    const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
    assert.ok(tab?.input instanceof vscode.TabInputTextDiff, 'no diff editor');
    assert.equal(tab.input.modified.scheme, 'plumbline-revision');
    const { modified } = tab.input;
    const right = await vscode.workspace.openTextDocument(modified);
    assert.equal(right.getText(), '1\n');
    // A tick and a comment wait on this machine, and nobody is asked about them.
    const before = asked().review;
    const head = pulls[0]?.head ?? '';
    await press({ kind: 'tick', head, paths: ['src/1.txt'], isViewed: true });
    const written = {
      text: 'Why?',
      thread: {
        uri: modified,
        range: new vscode.Range(0, 0, 0, 0),
        dispose: () => undefined,
      },
    };
    await run('plumbline.review.addComment', written);
    await until('what waits', ({ review }) =>
      review.unsent?.ticks['src/1.txt'] === true &&
      review.unsent.comments['src/1.txt'] === 1
        ? true
        : undefined,
    );
    assert.equal(asked().review, before, 'a tick or a comment asked');

    const all = performance.now();
    await run('plumbline.review.openAll');
    const allMs = performance.now() - all;
    await until('the tab of all changes', () =>
      // The comments know this tab by the title that was given to it.
      vscode.window.tabGroups.activeTabGroup.activeTab?.label.startsWith(
        '#7 Work 7',
      )
        ? true
        : undefined,
    );
    measure(
      `review: opened ${MANY} files in ${openMs.toFixed(0)} ms, one diff ${oneMs.toFixed(0)} ms, all changes ${allMs.toFixed(0)} ms`,
    );

    // Nobody can write into a comparison, also when its commit is checked out. A button leads to the file.
    clone.run(['checkout', '-q', '--detach', pulls[0]?.head ?? '']);
    await openFile('src/2.txt');
    const compared = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
    assert.ok(compared instanceof vscode.TabInputTextDiff);
    assert.equal(compared.modified.scheme, 'plumbline-revision');
    await run('plumbline.review.openComparedFile');
    const real = vscode.window.activeTextEditor?.document.uri;
    assert.equal(
      real?.fsPath,
      pathInWindow(path.join(clone.root, 'src/2.txt')),
    );
    // Every button stays in its place on the way to the texts without comments and back.
    await openFile('first.ts');
    const { pagePort } = session;
    const [strip, ...others] = await buttonsFrom(pagePort, 'Compare Code Only');
    await run('plumbline.review.compareWithoutComments');
    const [back, ...same] = await buttonsFrom(pagePort, 'Compare With');
    assert.deepEqual([back?.[1], same], [strip?.[1], others]);
    await run('plumbline.review.openComparedFile');
    const file = vscode.window.activeTextEditor?.document.uri;
    assert.equal(file?.fsPath, pathInWindow(path.join(clone.root, 'first.ts')));
    await checkCodeOnlyStays(pagePort, strip, others);
    clone.run(['checkout', '-q', 'main']);

    // Of one with more files than VS Code opens without a long pause, some are opened, and the title says so.
    await press({ kind: 'start', number: 8 });
    await until('the files of the wide one', ({ review }) =>
      pathsOf(review).length === WIDE ? true : undefined,
    );
    const wide = performance.now();
    const stall = await longestStall(pagePort, async () => {
      await run('plumbline.review.openAll');
      await until('some files of the wide one', () =>
        vscode.window.tabGroups.activeTabGroup.activeTab?.label.startsWith(
          '#8 · 1–1,000 of 1,200 · Work 8',
        )
          ? true
          : undefined,
      );
    });
    assert.ok(stall, 'nobody told how long the window stood still');
    assert.ok(stall.hasTurned, 'the button did not turn before');
    measure(
      `review: opened 1000 of ${WIDE} files in ${(performance.now() - wide).toFixed(0)} ms, the window stood still for ${stall.ms.toFixed(0)} ms`,
    );
    await checkPages(pagePort, measure);

    // The user hurries through pull requests, so that fetches end at different moments.
    const { gitRuns } = await snapshot();
    const hurried = performance.now();
    const presses: Thenable<unknown>[] = [];
    for (let at = 1; at <= HURRIED; at++) {
      presses.push(press({ kind: 'start', number: 100 + at }));
      await pause(20 * at);
    }
    await Promise.all(presses);
    const last = await until('the last pull request', ({ review }) =>
      pathsOf(review).includes('large.bin') ? review.pull : undefined,
    );
    assert.equal(last.pull.about.number, 100 + HURRIED);
    assert.deepEqual(await filesDrawn(session.pagePort, 1), ['large.bin']);
    const left = leftBehind(clone.root);
    assert.equal(left.locks, 0, 'a lock file was left');
    assert.equal(clone.text(['for-each-ref']), references);
    measure(
      `review: ${HURRIED} pull requests in a hurry ${(performance.now() - hurried).toFixed(0)} ms, git runs ${(await snapshot()).gitRuns - gitRuns}, left ${JSON.stringify(left)}`,
    );

    const idle = asked().review;
    await pause(3000);
    assert.equal(asked().review, idle, 'an idle window asked');

    // The row of a line leads to its pull request, once its blame is there.
    const lineFile = path.join(clone.root, 'a.txt');
    await open(lineFile, 0);
    await until('the blame of the line again', (s) => blamedText(s, lineFile));
    await run('plumbline.pullRequest.reviewLine');
    await until('the pull request of the line in the reviewer', ({ review }) =>
      review.pull?.pull.about.number === 7 ? true : undefined,
    );
    const { review: again } = await snapshot();
    assert.equal(again.unsent?.comments['src/1.txt'], 1, 'a comment is lost');

    // All that waits leaves with one press: a question and one request that writes.
    const unsent = asked().review;
    const turn = again.draft?.turn ?? 0;
    await press({
      ...{ kind: 'draft', turn, verdict: 'approve' },
      message: 'Well done',
    });
    await press({ kind: 'send', turn });
    const { review: after } = await snapshot();
    assert.deepEqual(after.sent, {
      ...{ kind: 'sent', marks: 1, left: 0 },
      review: pulls[0]?.head,
    });
    assert.deepEqual(after.unsent, { kind: 'unsent', ticks: {}, comments: {} });
    assert.equal(asked().review, unsent + 2, 'a review costs two requests');
    const writes = server.seen.filter(({ body }) => body.includes('mutation'));
    assert.equal(writes.length, 1, 'more than one request writes');
    const reviewed = JSON.parse(writes[0]?.body ?? '{}') as {
      variables: object;
    };
    assert.deepEqual(reviewed.variables, {
      review: {
        ...{ pullRequestId: 'PR_7', commitOID: pulls[0]?.head },
        ...{ event: 'APPROVE', body: 'Well done' },
        threads: [{ path: 'src/1.txt', line: 1, side: 'RIGHT', body: 'Why?' }],
      },
      m0: { pullRequestId: 'PR_7', path: 'src/1.txt' },
    });
    // The button in the page goes to the branch of the pull request, which this clone does not fetch, and back.
    const checkedOut = () =>
      [
        ['symbolic-ref', '--short', 'HEAD'],
        ['rev-parse', 'HEAD'],
      ].map((args) => clone.text(args).trim());
    const cameFrom = checkedOut();
    await branchButton(pagePort, 'branch', 'Switch to “work”');
    await branchButton(pagePort, 'branch line', 'Back to “main”', false);
    await branchButton(pagePort, 'branch', 'You are on “work”', false);
    assert.deepEqual(checkedOut(), ['work', pulls[0]?.head]);
    await branchButton(pagePort, 'branch line', 'Back to “main”');
    await branchButton(pagePort, 'branch', 'Switch to “work”', false);
    assert.deepEqual(checkedOut(), cameFrom);
    // With the settings of the system, as the extension has them: by those, Git for Windows writes other line ends.
    const env = { GIT_CONFIG_NOSYSTEM: '0' };
    assert.equal(clone.text(['status', '--porcelain'], { env }), '');

    await press({ kind: 'back' });
    await until('the list again', ({ review }) =>
      review.list?.list.preview !== undefined && review.pull === undefined
        ? true
        : undefined,
    );
    assert.ok(
      server.seen.every(
        ({ headers }) => headers.authorization === `Bearer ${session.token}`,
      ),
      'a request without the token',
    );
  } finally {
    for (const key of ['pullRequest.filters', 'pullRequest.commentSyntax']) {
      await vscode.workspace
        .getConfiguration('plumbline')
        .update(key, undefined, vscode.ConfigurationTarget.Global);
    }
    await run('workbench.action.closeAllEditors');
    server.dispose();
    gh.dispose();
    source.dispose();
  }
}
