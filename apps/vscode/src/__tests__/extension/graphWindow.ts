// Window check of the branch graph: its tab, a page that hears typed numbers and says what the test says, and
// what the host makes of it in a real extension host.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { checkRemoteWork } from './graphCheck/checkRemoteWork';
import { openGraph, until, type Message } from './graphCheck/openGraph';
import { numbered, open, pause } from './windowHelpers';

const gitRuns = async () => {
  const shown = await vscode.commands.executeCommand<{ gitRuns: number }>(
    'plumbline.test.snapshot',
  );
  return shown.gitRuns;
};

/** Longer than a run of git takes here on a busy machine; a run is counted when it ends. */
const QUIET_MS = 1_000;
const QUIET_LIMIT_MS = 20_000;

/** Waits until no run of git has ended for a while, and gives how many there were. */
const gitRunsAtRest = async () => {
  let before = await gitRuns();
  for (let waited = 0; waited < QUIET_LIMIT_MS; waited += QUIET_MS) {
    await pause(QUIET_MS);
    const now = await gitRuns();
    if (now === before) {
      return now;
    }
    before = now;
  }
  return assert.fail('git goes on running');
};

/**
 * Checks the tab with a repository of three commits, then what is left after many openings.
 * @param deactivate - That of the extension in this window; it ends nothing by itself.
 */
export async function checkGraphWindow(
  deactivate: () => unknown,
): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('f.txt', numbered(3));
    // The last one is what a bad pattern takes for ever with.
    const titles = ['One', 'Two', `Three ${'a'.repeat(40)}!`];
    for (const title of titles) {
      repository.write('g.txt', title);
      repository.commit(title);
    }
    const file = path.join(repository.root, 'f.txt');
    await open(file, 0);
    const page = await openGraph();
    await page.whole(3);
    const name = path.basename(repository.root);
    const { repositories } = page.last('opened') as unknown as {
      repositories: readonly string[];
    };
    assert.equal(repositories[0], name, 'another repository was opened first');
    // The numbers arrive as what they were.
    const piece = page.last('rows')?.piece as Message | undefined;
    assert.deepEqual(piece?.commits, {
      ...{ isTyped: true, count: 3, first: [0, 1, 2] },
    });

    await page.ask('visible', { first: 0, last: 2, offset: 0 });
    const texts = await until('the texts', () => page.last('texts'));
    assert.deepEqual(
      (texts.texts as readonly Message[]).map(({ title }) => title),
      titles.toReversed(),
    );
    await checkStrangeWords(page);

    // An engine of a window has to end a pattern as that of the unit tests does.
    const search = { text: '(a+)+$', isPattern: true, isCaseSensitive: false };
    const endless = await page.ask('search', { search });
    assert.equal(endless.state, 'too-slow');
    const found = await page.ask('search', {
      search: { ...search, text: 'TW', isPattern: false },
    });
    assert.deepEqual(found.rows, { isTyped: true, count: 1, first: [1] });

    await checkOperation(page, repository);
    await checkTwoAtOnce(page, repository);
    await checkRemoteWork(page, repository);
    await checkFailureBehind(page, repository, file);
    await checkHidden(page, repository, file);
    await checkShowing(page, repository, file);
    await checkClosing(page, repository, deactivate);
    page.panel.dispose();
    await checkManyOpenings();
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}

type Page = Awaited<ReturnType<typeof openGraph>>;

/** What a page may not say starts no git and gets a reason or nothing. */
async function checkStrangeWords(page: Page): Promise<void> {
  const before = await gitRunsAtRest();
  const count = page.heard.length;
  const commit = 'a'.repeat(40);
  const tag = { operation: 'create-tag' };
  page.say('refresh', { token: 'old' });
  page.say('explode');
  page.say('preview', { operation: 'gc', input: {} });
  page.say('preview', {
    ...{ ...tag, input: { row: 0, commit, name: 'x'.repeat(251) } },
  });
  const answers = [
    await page.ask('details', { row: 3 }),
    await page.ask('preview', { ...tag, input: { row: 0, commit, name: 'x' } }),
  ];
  assert.deepEqual(
    answers.map(({ reason }) => reason),
    ['not-shown', 'stale-graph'],
  );
  assert.equal(page.heard.length, count + answers.length);
  assert.equal(await gitRuns(), before, 'a strange word started git');
}

/** An operation makes what it says, and has the graph read once. */
async function checkOperation(
  page: Page,
  repository: TestRepository,
): Promise<void> {
  const operation = 'create-branch';
  const commit = repository.text(['rev-parse', 'HEAD~1']);
  const input = { row: 1, commit, name: 'made-here' };
  const { preview } = await page.ask('preview', { operation, input });
  page.heard.length = 0;
  page.say('run', { operation, preview, choice: {} });
  const end = await until(
    'the end of the operation',
    () => page.last('run-ended'),
    page.heard,
  );
  assert.deepEqual(end.answer, { kind: 'done', done: {} });
  assert.equal(repository.text(['rev-parse', 'made-here']), commit);
  await until('the new branch', () => page.last('refs'));
  await pause(1_500);
  const told = page.heard.filter(({ kind }) => kind === 'refs');
  assert.equal(told.length, 1, 'the references were read more than once');
}

/** A window that closes waits for an operation, so that it is not left halfway. */
async function checkClosing(
  page: Page,
  repository: TestRepository,
  deactivate: () => unknown,
): Promise<void> {
  const hook = path.join(repository.root, '.git/hooks/reference-transaction');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, '#!/bin/sh\nsleep 0.5\n', { mode: 0o755 });
  const operation = 'create-branch';
  const commit = repository.text(['rev-parse', 'HEAD']);
  const input = { row: 0, commit, name: 'made-last' };
  const { preview } = await page.ask('preview', { operation, input });
  await page.ask('run', { operation, preview, choice: {} });
  assert.equal(page.tab.runs(), 1, 'the operation had ended already');
  await deactivate();
  assert.equal(page.tab.runs(), 0, 'the window did not wait');
  assert.equal(repository.text(['rev-parse', 'made-last']), commit);
  fs.rmSync(hook);
}

/** Has every change of a reference wait, and then fail when that is wanted; gives what takes the hook away. */
function holdReferences(
  repository: TestRepository,
  seconds: number,
  code = 0,
): () => void {
  const hook = path.join(repository.root, '.git/hooks/reference-transaction');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  const script = `#!/bin/sh\nsleep ${seconds}\nexit ${code}\n`;
  fs.writeFileSync(hook, script, { mode: 0o755 });
  return () => fs.rmSync(hook);
}

/** The second of two operations ends by itself, under a number of its own, and the first one goes on. */
async function checkTwoAtOnce(
  page: Page,
  repository: TestRepository,
): Promise<void> {
  const release = holdReferences(repository, 1);
  const operation = 'create-branch';
  const commit = repository.text(['rev-parse', 'HEAD']);
  const begin = async (name: string) => {
    const input = { row: 0, commit, name };
    const { preview } = await page.ask('preview', { operation, input });
    page.say('run', { operation, preview, choice: {} });
    return preview;
  };
  page.heard.length = 0;
  const first = await begin('at-once-1');
  const step = await until('the first step', () => page.last('step'));
  const second = await begin('at-once-2');
  const endOf = (preview: unknown) =>
    until(`the end of ${String(preview)}`, () =>
      page.heard.find(
        (one) => one.kind === 'run-ended' && one.preview === preview,
      ),
    );
  const refused = await endOf(second);
  assert.equal((refused.answer as Message).reason, 'busy');
  assert.notEqual(refused.run, step.run, 'two runs have the same number');
  assert.equal(page.tab.runs(), 1, 'the first operation ended with the second');
  const { answer } = await endOf(first);
  assert.deepEqual(answer, { kind: 'done', done: {} });
  release();
  await pause(1_500);
}

/** An operation that fails while the user looks at a file is told of at once. */
async function checkFailureBehind(
  page: Page,
  repository: TestRepository,
  file: string,
): Promise<void> {
  const operation = 'create-branch';
  const commit = repository.text(['rev-parse', 'HEAD']);
  const input = { row: 0, commit, name: 'never-made' };
  const { preview } = await page.ask('preview', { operation, input });
  const release = holdReferences(repository, 2, 1);
  page.heard.length = 0;
  page.say('run', { operation, preview, choice: {} });
  await open(file, 0);
  await until('the tab to be hidden', () => !page.panel.visible || undefined);
  const end = await until('the failure', () => page.last('run-ended'));
  assert.equal(page.panel.visible, false, 'it was told only when it was seen');
  assert.equal((end.answer as Message).kind, 'failed');
  assert.equal(end.isLate, undefined);
  release();
  page.tab.open();
  await until('the tab to be seen', () => page.panel.visible || undefined);
  await pause(1_500);
}

/** A page behind another tab has nothing read, and hears of it when it is seen. */
async function checkHidden(
  page: Page,
  repository: TestRepository,
  file: string,
): Promise<void> {
  await open(file, 0);
  await until('the tab to be hidden', () => !page.panel.visible || undefined);
  page.heard.length = 0;
  repository.run(['tag', 'while-hidden']);
  await pause(1_500);
  assert.deepEqual(page.heard, [], 'a hidden page was told something');
  page.tab.open();
  await until('the tag', () => {
    const told = JSON.stringify(page.last('refs') ?? '');
    return told.includes('while-hidden') || undefined;
  });
  // It is the same page, which kept what the user did there.
  assert.equal(page.last('opened'), undefined, 'the page was made anew');
}

/** The command on a line of a file brings the tab to the front, and names the commit of that line to its page. */
async function checkShowing(
  page: Page,
  repository: TestRepository,
  file: string,
): Promise<void> {
  await open(file, 0);
  await until('the tab to be hidden', () => !page.panel.visible || undefined);
  page.heard.length = 0;
  const commit = repository.text(['log', '-1', '--format=%H', '--', file]);
  const link = { uri: vscode.Uri.file(file).toString(), commit };
  await vscode.commands.executeCommand('plumbline.commit.showInGraph', link);
  await until('the tab to be seen', () => page.panel.visible || undefined);
  const seek = await until('the commit', () => page.last('seek'));
  assert.equal(seek.commit, commit);
  assert.equal(seek.why, undefined, 'the commit was not found');
}

/** Opens and closes the tab many times; then nothing goes on. */
async function checkManyOpenings(): Promise<void> {
  for (let time = 0; time < 10; time++) {
    const page = await openGraph();
    await page.whole(3);
    page.panel.dispose();
  }
  const before = await gitRunsAtRest();
  await pause(1_500);
  assert.equal(await gitRuns(), before, 'a closed tab went on reading');
}
