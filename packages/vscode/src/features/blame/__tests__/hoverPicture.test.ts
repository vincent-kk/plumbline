// filid:contract AC-blame-view-hover-picture
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { createBlameAlone } from './helpers/createBlameAlone';
import { commitOf, frameOf } from './helpers/hoverValues';
import { commitCard } from '../lib/hover/commitCard';
import { picture } from '../lib/hover/markup/picture';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { fakePullRequests } from '#vscode/tools/pull-words/__tests__/helpers/fakePullRequests';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const EMBEDDED = 'data:image/png;base64,iVBORw0KGgo=';
const TOKEN = {
  isCancellationRequested: false,
  onCancellationRequested: () => ({ dispose: () => undefined }),
};
const FIGURE = 'data:the-figure';

describe('the picture of an author', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    resetHost();
  });

  /** A blamed document whose lines are each of another commit; the cursor is on the first one. */
  const setup = async () => {
    const register = vi.spyOn(vscode.languages, 'registerHoverProvider');
    const item = { show: () => undefined, hide: () => undefined };
    vi.spyOn(vscode.window, 'createStatusBarItem').mockReturnValue({
      ...{ ...item, dispose: () => undefined },
    } as unknown as vscode.StatusBarItem);
    const fake = fakeDependencies(HEAD);
    const pulls = fakePullRequests();
    const setting = { showAuthorPicture: true };
    const document = new FakeDocument('/repo/a.txt', 'one\ntwo\n');
    const editor = new FakeEditor(document, 0);
    editor.visibleRanges = [new vscode.Range(0, 0, 1, 0)];
    showEditors([editor]);
    const blame = createBlameAlone({
      ...{ ...fake.deps, pullRequests: pulls.pullRequests },
      hoverSettings: () => setting,
    });
    await vi.advanceTimersByTimeAsync(0);
    fake.calls[0]?.answer({
      ...answerOf(HEAD, 2),
      blame: {
        lineCount: 2,
        groups: [HEAD, OTHER].map((commit, at) => ({
          ...{ commit, origLine: 1, finalLine: at + 1, count: 1 },
        })),
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    fire('selection', { textEditor: editor });
    await vi.advanceTimersByTimeAsync(0);
    const hover = async () => {
      const shown = await register.mock.calls[0]![1].provideHover(
        document,
        new vscode.Position(0, 3),
        TOKEN,
      );
      return (shown?.contents[0] as vscode.MarkdownString).value;
    };
    return { blame, hover, pulls, setting };
  };

  it('is put into the row as it is given, 1.67 times as large as the letters', () => {
    expect(picture(EMBEDDED, 20, { size: 12, line: 18 })).toContain(
      `<img src="${EMBEDDED}" alt="" align="top" width="20" height="20">`,
    );
    expect(commitCard(commitOf({ picture: EMBEDDED }), frameOf())).toContain(
      `<img src="${EMBEDDED}" alt="" align="top" width="20" height="20">`,
    );
  });

  it('is what is there at that moment, and another one in the next hover', async () => {
    const { blame, hover, pulls } = await setup();
    expect(await hover()).toContain(`src="${FIGURE}"`);
    pulls.pictures.set(HEAD, EMBEDDED);
    expect(await hover()).toContain(`src="${EMBEDDED}"`);
    blame.dispose();
  });

  it('comes into the card of the status bar once it is told of', async () => {
    const { blame, pulls } = await setup();
    const item = vi.mocked(vscode.window.createStatusBarItem).mock.results[0]
      ?.value as vscode.StatusBarItem;
    const card = () => (item.tooltip as vscode.MarkdownString).value;
    await vi.advanceTimersByTimeAsync(5000);
    expect(card()).toContain(FIGURE);
    pulls.pictures.set(HEAD, EMBEDDED);
    pulls.changed(WORKTREE);
    await vi.advanceTimersByTimeAsync(1000);
    expect(card()).toContain(EMBEDDED);
    blame.dispose();
  });

  it('is wanted for the commit of the cursor, and with whole-file blame for the visible ones', async () => {
    const { blame, pulls } = await setup();
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.authors.get('file:///repo/a.txt')).toEqual([HEAD]);
    blame.toggleFileBlame(undefined);
    await vi.advanceTimersByTimeAsync(300);
    expect(pulls.authors.get('file:///repo/a.txt')).toEqual([
      ...[HEAD, HEAD, OTHER],
    ]);
    blame.dispose();
  });

  it('has no place and is not asked for when turned off', async () => {
    const { blame, hover, pulls, setting } = await setup();
    const ask = vi.spyOn(pulls.pullRequests, 'picture');
    setting.showAuthorPicture = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect(await hover()).not.toContain('codicon-picture');
    expect(ask).not.toHaveBeenCalled();
    blame.dispose();
  });
});
