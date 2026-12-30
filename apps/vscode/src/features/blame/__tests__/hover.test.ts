// filid:contract AC-blame-view-hover
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameGroup } from '@plumbline/tools/blame-engine';
import type { FileBlameStyle } from '../constants/fileBlame';
import { createBlameAlone } from './helpers/createBlameAlone';
import type { LineOrigin } from '@plumbline/tools/blame-engine/history';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { decoded } from './helpers/hoverValues';
import {
  CIRCUMSTANCE_TRACES,
  GRADE_TRACES,
} from '#vscode/tools/pull-words/__tests__/helpers/pullTraces';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const URI = 'file:///repo/a.txt';
const group = (commit: string, finalLine: number): BlameGroup => ({
  commit,
  origLine: finalLine,
  finalLine,
  count: 1,
});
const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const token = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};

describe('the hover', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** Lenses over a file of three lines whose blame has not answered, cursor on line 2. */
  const setup = async ({
    body = '',
    cut = { now: [] as readonly string[] },
    isRead = true,
    style = { now: 'bands' as FileBlameStyle },
    text = 'one\ntwo\nsix\n',
  } = {}) => {
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    const heads: string[] = [];
    const origins: LineOrigin[] = [];
    const looked: string[] = [];
    const setting = { showAuthorPicture: true };
    const names = { hasFailed: false };
    const document = new FakeDocument('/repo/a.txt', text);
    const editor = new FakeEditor(document, 1);
    showEditors([editor]);
    const blame = createBlameAlone({
      ...fake.deps,
      pullRequests: pulls.pullRequests,
      readCutCommits: async () => new Set(cut.now),
      hoverSettings: () => setting,
      fileBlameStyle: () => style.now,
      commits: {
        read: async (wt, commits) =>
          names.hasFailed
            ? { ok: false, error: { kind: 'cancelled' } }
            : fake.deps.commits.read(wt, commits),
      },
      history: {
        ...fake.deps.history,
        readLineDiff: async (_wt, origin) => {
          origins.push(origin);
          const removed = `before ${origin.line}`;
          const added = `after ${origin.line}`;
          return { ok: true, value: { removed, added } };
        },
        resolveCommitId: async (_wt, id) => {
          looked.push(id);
          return { ok: true, value: id === OLD ? id : undefined };
        },
        readBody: async () =>
          isRead
            ? { ok: true, value: body }
            : { ok: false, error: { kind: 'cancelled' } },
        list: async (_wt, head) => {
          heads.push(head);
          return { ok: true, value: { entries: [], truncated: false } };
        },
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    /** The hover's text at the end of the cursor line, once it was moved to `line`. */
    const hover = async (line: number) => {
      editor.selection = new vscode.Selection(line, 0, line, 0);
      fire('selection', { textEditor: editor });
      await vi.advanceTimersByTimeAsync(0);
      const at = new vscode.Position(line, 3);
      const shown = await register.mock.calls[0]![1].provideHover(
        document,
        at,
        token,
      );
      return shown?.contents.map((content) =>
        typeof content === 'object' && 'value' in content
          ? decoded(content.value)
          : '',
      )[0];
    };
    /** What the hover gives at a line without moving the cursor there. */
    const over = async (line: number, character: number) =>
      register.mock.calls[0]![1].provideHover(
        document,
        new vscode.Position(line, character),
        token,
      );
    const at = (line: number) => over(line, 3);
    return {
      over,
      fake,
      pulls,
      blame,
      heads,
      looked,
      names,
      origins,
      setting,
      document,
      editor,
      hover,
      at,
    };
  };

  it('answers on the lines that arrived while a blame streams, with working actions', async () => {
    const { fake, pulls, blame, heads, hover, document } = await setup();
    pulls.traces.set(OLD, GRADE_TRACES.confirmed);
    fake.calls[0]?.progress?.([group(OLD, 2)], 3);
    await vi.advanceTimersByTimeAsync(300);
    const text = await hover(1);
    for (const part of [
      'bbbb',
      '(https://github.com/o/r/pull/12 "',
      '](command:open?',
      '](command:previous?',
      '](command:history?',
    ]) {
      expect(text).toContain(part);
    }
    expect(await hover(0)).toBeUndefined();
    const link = { uri: URI, line: 1, commit: OLD };
    expect(text).toContain(encodeURIComponent(JSON.stringify([link])));
    const opened = vi
      .spyOn(vscode.workspace, 'openTextDocument')
      .mockResolvedValue(document);
    await blame.openCommit(link);
    expect(String(opened.mock.calls[0]?.[0])).toContain(OLD);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    await blame.openPreviousChange(link);
    expect(run.mock.calls[0]?.[0]).toBe('vscode.diff');
    await blame.showFileHistory(link);
    expect(heads).toEqual([HEAD]);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.calls).toContainEqual(['watch', 'plumbline.hover', OLD]);
    blame.dispose();
  });

  it('shows no streamed line over unsaved edits', async () => {
    const { fake, blame, hover, document } = await setup();
    fake.calls[0]?.progress?.([group(OLD, 2)], 3);
    await vi.advanceTimersByTimeAsync(300);
    expect(await hover(1)).toContain('bbbb');
    await document.type('x', [0, 0]);
    expect(await hover(1)).toBeUndefined();
    blame.dispose();
  });

  it('says that nobody asked only while nobody will', async () => {
    const { fake, pulls, blame, hover } = await setup();
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    pulls.traces.set(HEAD, CIRCUMSTANCE_TRACES['not-looked-up']);
    expect(await hover(1)).toContain('Looking up on GitHub');
    pulls.state.mayLookUp = false;
    expect(await hover(1)).toContain('Pull request not looked up');
    blame.dispose();
  });

  it('answers only at a line that shows blame', async () => {
    const { fake, blame, hover, at } = await setup();
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    expect(await hover(1)).toContain('aaaa');
    expect(await at(0)).toBeUndefined();
    blame.toggleFileBlame();
    expect(await at(0)).toBeDefined();
    blame.dispose();
  });

  it('answers over the whole column of commits, also at a blank line, and not over the code', async () => {
    const style = { now: 'bands' as FileBlameStyle };
    const text = 'one\n  \ntwo\nsix\n';
    const { fake, blame, over } = await setup({ style, text });
    fake.calls[0]?.answer(answerOf(HEAD, 4));
    await vi.advanceTimersByTimeAsync(0);
    blame.toggleFileBlame();
    expect(await over(0, 0)).toBeUndefined();
    style.now = 'bandsAndCommits';
    blame.redraw();
    for (const line of [0, 1, 3]) {
      const shown = await over(line, 0);
      expect(shown?.range).toEqual(new vscode.Range(line, 0, line, 0));
      expect(shown?.contents).toHaveLength(1);
    }
    expect(await over(0, 1)).toBeUndefined();
    expect(await over(1, 1)).toBeUndefined();
    // The end of a line has it as before.
    expect((await over(0, 3))?.range?.start).toEqual(new vscode.Position(0, 3));
    blame.toggleFileBlame();
    expect(await over(3, 0)).toBeUndefined();
    blame.dispose();
  });

  it('answers on the cursor line of every editor of the document', async () => {
    const { fake, blame, at, document, editor } = await setup();
    const other = new FakeEditor(document, 0);
    showEditors([editor, other]);
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    expect(await at(0)).toBeDefined();
    expect(await at(1)).toBeDefined();
    expect(await at(2)).toBeUndefined();
    const elsewhere = new FakeDocument('/repo/b.txt', 'one\ntwo\n');
    showEditors([editor, new FakeEditor(elsewhere, 0)]);
    expect(await at(0)).toBeUndefined();
    blame.dispose();
  });

  it('answers before the text of the line end is drawn, and when it could not be', async () => {
    const { fake, blame, at, editor, names } = await setup();
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    names.hasFailed = true;
    editor.selection = new vscode.Selection(2, 0, 2, 0);
    fire('selection', { textEditor: editor });
    await vi.advanceTimersByTimeAsync(0);
    expect(blame.snapshot().documents[0]?.lineEndText).toBeUndefined();
    names.hasFailed = false;
    expect(await at(2)).toBeDefined();
    blame.dispose();
  });

  it('trusts the commands it links to, and allows HTML', async () => {
    const { fake, blame, hover, at } = await setup();
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    await hover(1);
    const [content] = (await at(1))?.contents ?? [];
    const { actionCommands, pullCommands } = fake.deps;
    const { isTrusted, ...allowed } = content as vscode.MarkdownString;
    expect(allowed).toMatchObject({
      supportHtml: true,
      supportThemeIcons: true,
    });
    const { enabledCommands } = isTrusted as {
      enabledCommands: readonly string[];
    };
    expect([...enabledCommands].sort()).toEqual(
      [
        ...Object.values(actionCommands),
        pullCommands.signIn,
        pullCommands.lookUp,
      ].sort(),
    );
    blame.dispose();
  });

  it('links a revert to its original when that is here, and then only', async () => {
    const other = 'c'.repeat(40);
    const more = Array.from({ length: 9 }, (_, at) => `ab${at}`.repeat(3));
    const { fake, blame, hover, looked } = await setup({
      body: `Revert "x"\n\nThis reverts commit ${OLD}.\nSee ${other}.\n${more.join(' ')}`,
    });
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    const args = encodeURIComponent(
      JSON.stringify([{ uri: URI, commit: OLD }]),
    );
    const text = await hover(1);
    expect(text).toContain(`[${OLD}](command:open?${args} "Open Commit")`);
    expect(text).toContain(`See ${other}`);
    expect(looked).toEqual([OLD, other, ...more.slice(0, 2)]);
    blame.dispose();
  });

  it('loses only the message when it cannot be read', async () => {
    const { fake, blame, hover } = await setup({ isRead: false });
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    expect(await hover(1)).toContain('aaaaaaa');
    blame.dispose();
  });

  it('shows the change of its own line, and none where nothing is known before it', async () => {
    const { fake, blame, hover, origins } = await setup();
    const moved = {
      ...group(OLD, 2),
      origLine: 8,
      origPath: bytes('then.txt'),
      previousCommit: HEAD,
      previousPath: bytes('old.txt'),
    };
    const first = { ...group(OLD, 1), boundary: true as const };
    fake.calls[0]?.answer({
      ...answerOf(HEAD, 3),
      blame: { lineCount: 3, groups: [first, { ...moved, count: 2 }] },
    });
    await vi.advanceTimersByTimeAsync(0);
    const text = await hover(2);
    expect(text).toContain('- before 9\n+ after 9');
    expect(origins).toEqual([
      {
        commit: OLD,
        path: bytes('then.txt'),
        line: 9,
        previous: { commit: HEAD, path: bytes('old.txt') },
      },
    ]);
    const oldest = await hover(0);
    expect(oldest).toContain('bbbbbbb');
    expect(oldest).not.toContain('```diff');
    expect(oldest).not.toContain('command:previous');
    expect(origins).toHaveLength(1);
    blame.dispose();
  });

  it.each([
    ['says where a shallow clone ends', [OLD], true],
    [
      'does not take the first commit of a whole repository for that',
      [],
      false,
    ],
  ])('%s', async (_name, cut, isTold) => {
    const { fake, pulls, blame, hover } = await setup({ cut: { now: cut } });
    pulls.traces.set(OLD, GRADE_TRACES.confirmed);
    const first = { ...group(OLD, 1), boundary: true as const };
    fake.calls[0]?.answer({
      ...answerOf(HEAD, 3),
      blame: { lineCount: 3, groups: [first, { ...group(HEAD, 2), count: 2 }] },
    });
    await vi.advanceTimersByTimeAsync(0);
    const told = 'This clone ends at this commit, so the line can be older';
    const oldest = await hover(0);
    expect(oldest).toContain('PR #12');
    expect(oldest?.includes(told)).toBe(isTold);
    expect(await hover(1)).not.toContain(told);
    blame.dispose();
  });

  it('says where the clone ended when the table was made, also once it was deepened', async () => {
    const told = 'This clone ends at this commit, so the line can be older';
    const cut = { now: [OLD] as readonly string[] };
    const { fake, blame, hover } = await setup({ cut });
    fake.calls[0]?.progress?.([group(OLD, 1)], 3);
    await vi.advanceTimersByTimeAsync(300);
    expect(await hover(0)).toContain(told);
    const table = answerOf(OLD, 3);
    fake.calls[0]?.answer(table);
    await vi.advanceTimersByTimeAsync(0);
    cut.now = [];
    fake.change({ shallow: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.calls).toHaveLength(2);
    expect(await hover(0)).toContain(told);
    fake.calls[1]?.answer(table);
    await vi.advanceTimersByTimeAsync(0);
    expect(await hover(0)).toContain('bbbbbbb');
    expect(await hover(0)).not.toContain(told);
    blame.dispose();
  });

  it('gives its author no place for a picture when the setting is off', async () => {
    const { fake, blame, hover, setting } = await setup();
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    expect(await hover(1)).toContain('codicon-picture');
    setting.showAuthorPicture = false;
    expect(await hover(1)).not.toContain('codicon-picture');
    blame.dispose();
  });

  it('tells what is known of the blame, the repository and the sign-in', async () => {
    const { fake, pulls, blame, hover } = await setup();
    pulls.traces.set(OLD, CIRCUMSTANCE_TRACES['auth-required']);
    fake.calls[0]?.answer({
      ...answerOf(HEAD, 3),
      blame: {
        lineCount: 3,
        groups: [
          { ...group(HEAD, 1), count: 1 },
          { ...group(OLD, 2), count: 2, ignored: true },
        ],
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    const text = await hover(1);
    for (const part of [
      '](command:github?',
      'Blame skipped a newer change',
      'No access with the sign-in of the GitHub CLI',
    ]) {
      expect(text).toContain(part);
      expect(await hover(0)).not.toContain(part);
    }
    blame.dispose();
  });

  it('is shown in the view that a link of it asks for', async () => {
    const { fake, blame, hover } = await setup({
      body: `Title\n\n${'One\n\n'.repeat(5)}The end`,
    });
    fake.calls[0]?.answer(answerOf(HEAD, 3));
    await vi.advanceTimersByTimeAsync(0);
    expect(await hover(1)).not.toContain('The end');
    const view = {
      ...{ uri: URI, line: 1, commit: HEAD },
      ...{ isExpanded: true, hasAllPulls: false },
    };
    await blame.showHoverView(view);
    expect(await hover(1)).toContain('The end');
    expect(await hover(1)).not.toContain('The end');
    blame.dispose();
  });

  it('asks for no commit on a line that is not committed', async () => {
    const { fake, blame, hover, origins } = await setup();
    fake.calls[0]?.answer(answerOf('0'.repeat(40), 3));
    await vi.advanceTimersByTimeAsync(0);
    const text = await hover(1);
    expect(text).toContain('Not committed yet');
    expect(text).not.toContain('command:open?');
    expect(origins).toEqual([]);
    blame.dispose();
  });
});
