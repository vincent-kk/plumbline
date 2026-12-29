// filid:contract AC-blame-view-hover-view
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { POLICY } from '../constants/policy';
import { createHoverView } from '../lib/hover/createHoverView';
import { showHoverView } from '../lib/hover/showHoverView';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const URI = 'file:///repo/a.txt';
const CLOSED = { isExpanded: false, hasAllPulls: false };
const HERE = { uri: URI, line: 1, commit: 'a'.repeat(40) };
const noColumn = () => false;
const OPEN = { ...HERE, isExpanded: true, hasAllPulls: false };

describe('a hover that is shown again', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('has the view that was asked for once, for its commit on its line, and not much later', () => {
    let now = 0;
    const views = createHoverView(() => now);
    expect(views.take(HERE)).toEqual(CLOSED);
    views.ask(OPEN);
    now = POLICY.hoverViewMs;
    expect(views.take(HERE)).toEqual({ ...CLOSED, isExpanded: true });
    expect(views.take(HERE)).toEqual(CLOSED);
    for (const other of [
      { line: 2 },
      { uri: 'file:///repo/b.txt' },
      { commit: 'b'.repeat(40) },
    ]) {
      views.ask({ ...OPEN, hasAllPulls: true });
      expect(views.take({ ...HERE, ...other })).toEqual(CLOSED);
      expect(views.take(HERE)).toEqual(CLOSED);
    }
    views.ask(OPEN);
    now += POLICY.hoverViewMs + 1;
    expect(views.take(HERE)).toEqual(CLOSED);
  });

  it('is hidden, and shown with the focus at the end of its line', async () => {
    const editor = new FakeEditor(new FakeDocument('/repo/a.txt', '1\n234\n'));
    showEditors([editor]);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const views = createHoverView(() => 0);
    await showHoverView(new Map(), views, noColumn, OPEN);
    expect(run.mock.calls).toEqual([
      ['editor.action.hideHover'],
      ['editor.action.showHover', { focus: 'autoFocusImmediately' }],
    ]);
    expect(editor.selection.active).toEqual(new vscode.Position(1, 3));
    expect(views.take(HERE).isExpanded).toBe(true);
  });

  it('is shown at the beginning of the line beside the column of commits, where it was open', async () => {
    const editor = new FakeEditor(new FakeDocument('/repo/a.txt', '1\n234\n'));
    showEditors([editor]);
    const views = createHoverView(() => 0);
    await showHoverView(new Map(), views, () => true, OPEN);
    expect(editor.selection.active).toEqual(new vscode.Position(1, 0));
  });

  it('goes to the file that was shown last when the output is active', async () => {
    const editor = new FakeEditor(new FakeDocument('/repo/a.txt', '1\n234\n'));
    showEditors([editor]);
    Object.assign(vscode.window, { activeTextEditor: undefined });
    const go = vi
      .spyOn(vscode.window, 'showTextDocument')
      .mockResolvedValue(editor);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const views = createHoverView(() => 0);
    const records = new Map([[URI, { generation: 1, shownAt: 0 }]]);
    await showHoverView(records, views, noColumn, OPEN);
    expect(go).toHaveBeenCalledWith(editor.document, { viewColumn: 1 });
    expect(run).toHaveBeenCalledTimes(2);
    expect(views.take(HERE).isExpanded).toBe(true);
  });

  it('stays as it is for a wrong argument or another document', async () => {
    const editor = new FakeEditor(new FakeDocument('/repo/a.txt', '1\n2\n'));
    showEditors([editor]);
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const views = createHoverView(() => 0);
    for (const args of [
      undefined,
      null,
      URI,
      { ...OPEN, uri: 7 },
      { ...OPEN, uri: 'file:///repo/b.txt' },
      { ...OPEN, line: 1.5 },
      { ...OPEN, line: '1' },
      { ...OPEN, line: -1 },
      { ...OPEN, line: 3 },
      { ...OPEN, isExpanded: 1 },
      { ...OPEN, hasAllPulls: undefined },
      { ...OPEN, commit: undefined },
      HERE,
    ]) {
      await showHoverView(new Map(), views, noColumn, args);
    }
    showEditors([]);
    await showHoverView(new Map(), views, noColumn, OPEN);
    expect(run).not.toHaveBeenCalled();
    expect(views.take(HERE)).toEqual(CLOSED);
  });
});
