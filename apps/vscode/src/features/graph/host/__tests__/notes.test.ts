// filid:contract AC-graph-host-notes
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { showNote } from '../lib/view/showNote';
import type { Note } from '../types/note';
import { collectGarbage } from '@plumbline/tools/src/__tests__/helpers/collectGarbage';
import { createRuns } from '../lib/runs/createRuns';
import { createChoices } from '../lib/session/createChoices';
import { createOpenedGraph } from '../lib/session/createOpenedGraph';
import { hostFixture } from './helpers/hostFixture';
import { pageFixture } from './helpers/pageFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

afterEach(() => void vi.restoreAllMocks());

describe('a note', () => {
  const NOTE: Note = { tone: 'attention', text: 'Merged', buttons: [] };
  /** Shows it, and has the user press the button with this name. */
  const show = async (note: Partial<Note>, pressed?: string) => {
    const shown: unknown[] = [];
    const kinds = ['Information', 'Warning', 'Error'] as const;
    for (const kind of kinds) {
      vi.spyOn(vscode.window, `show${kind}Message`).mockImplementation(
        async (text: string, ...items: unknown[]) => {
          const buttons = items as { readonly title: string }[];
          shown.push(kind, text, ...buttons.map(({ title }) => title));
          return buttons.find(({ title }) => title === pressed);
        },
      );
    }
    const copied = vi.spyOn(vscode.env.clipboard, 'writeText');
    const log = { write: vi.fn(), show: vi.fn() };
    const act = await showNote({ ...NOTE, ...note }, log);
    return {
      ...{ shown, act, written: log.write.mock.calls },
      isLogShown: log.show.mock.calls.length > 0,
      copied: copied.mock.calls.flat(),
    };
  };

  it('has the look of its tone', async () => {
    const kinds = [];
    for (const tone of ['attention', 'failed'] as const) {
      kinds.push((await show({ tone })).shown[0]);
    }
    expect(kinds).toEqual(['Warning', 'Error']);
  });

  it('is a line of the status bar for what went well, with all of it in the log', async () => {
    const say = vi.spyOn(vscode.window, 'setStatusBarMessage');
    const text = 'Deleted “$(x)” (was abc)';
    const { act, shown, written } = await show({
      ...{ tone: 'done', text, output: 'Deleted\nabcdef' },
    });
    expect([shown, act]).toEqual([[], undefined]);
    // No icon is made of a name.
    expect(say.mock.calls).toEqual([
      [String.raw`Deleted “\$(x)” (was abc)`, 8000],
    ]);
    expect(written).toEqual([['done', 'Deleted\nabcdef']]);
  });

  it('makes no link of what others wrote, and shows what hides in it', async () => {
    const turning = String.fromCodePoint(0x202e);
    const text = `Merged “[x](command:evil)”\nfatal: a${turning}b`;
    const [, told] = (await show({ text })).shown;
    expect(told).toContain('“[x] (command:evil)” fatal: a');
    expect(told).not.toContain(turning);
  });

  it('copies at once, and gives any other act back', async () => {
    const fetch = { kind: 'operation', operation: 'fetch' } as const;
    const buttons: Note['buttons'] = [
      { label: 'Copy abc', act: { kind: 'copy', text: 'abcdef' } },
      { label: 'Fetch', act: fetch },
    ];
    const copy = await show({ buttons }, 'Copy abc');
    expect([copy.copied, copy.act]).toEqual([['abcdef'], undefined]);
    vi.restoreAllMocks();
    const other = await show({ buttons }, 'Fetch');
    expect([other.copied, other.act]).toEqual([[], fetch]);
    expect((await show({ buttons })).act).toBeUndefined();
  });

  it('has the words of git in the log at once, which a button shows', async () => {
    const output = 'Push failed\nline 1';
    const unread = await show({ output, tone: 'failed' });
    expect(unread.shown).toEqual(['Error', 'Merged', 'Show Output']);
    expect(unread.written).toEqual([['failed', output]]);
    expect(unread.isLogShown).toBe(false);
    const read = await show({ output }, 'Show Output');
    expect([read.isLogShown, read.act]).toEqual([true, undefined]);
    expect((await show({})).written).toEqual([]);
  });
});

describe('a button of a note', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const act = { kind: 'operation', operation: 'fetch' } as const;
  const NOTE: Note = { tone: 'done', text: 'Pushed', buttons: [] };

  it('is told to the page, which comes into sight', async () => {
    const page = await pageFixture([repository]);
    page.host.vscode.onNote = async () => act;
    expect(await page.say('notify', NOTE)).toBe('done');
    expect(page.host.vscode.notes).toEqual([NOTE]);
    expect(page.last('note-act')).toEqual({ kind: 'note-act', act });
    expect(page.host.vscode.did).toEqual([['reveal']]);
  });

  it('says so when its graph is closed, also when it was opened again', async () => {
    const page = await pageFixture([repository]);
    let press = (): void => undefined;
    page.host.vscode.onNote = () =>
      new Promise((done) => {
        press = () => done(act);
      });
    await page.say('notify', NOTE);
    page.graph.close();
    page.graph.setVisible(true);
    await page.ready();
    press();
    await expect.poll(() => page.host.vscode.notes).toHaveLength(2);
    expect(page.host.vscode.notes[1]?.text).toMatch(/is closed/);
    expect(page.last('note-act')).toBeUndefined();
    expect(page.host.vscode.did).toEqual([]);
  });

  it('holds nothing of its graph once that is closed, however long nobody presses one', async () => {
    const host = hostFixture();
    const pressing: (() => void)[] = [];
    host.vscode.onNote = () =>
      new Promise((done) => pressing.push(() => done(act)));
    const openAndClose = async () => {
      const tell = () => undefined;
      const graph = createOpenedGraph(
        ...([host.deps, repository.worktree()] as const),
        {
          choices: createChoices(host.deps.store),
          runs: createRuns(host.deps),
        },
        tell,
      );
      graph.setVisible(true);
      await host.quiet();
      graph.hear({
        ...NOTE,
        kind: 'notify',
        token: 't',
        request: 1,
      });
      await host.quiet();
      graph.dispose();
      return new WeakRef(tell);
    };
    const tell = await openAndClose();
    await collectGarbage();
    expect(tell.deref()).toBeUndefined();
    pressing.forEach((press) => press());
    await expect.poll(() => host.vscode.notes).toHaveLength(2);
    expect(host.vscode.notes[1]?.text).toMatch(/is closed/);
  });

  it('tells the page when VS Code refuses what it does', async () => {
    const page = await pageFixture([repository]);
    page.host.vscode.onNote = () => Promise.reject(new Error('no clipboard'));
    expect(await page.say('notify', NOTE)).toBe('read-failed');
  });

  it('is of no use when none was pressed', async () => {
    const page = await pageFixture([repository]);
    await page.say('notify', NOTE);
    expect(page.last('note-act')).toBeUndefined();
    expect(page.host.vscode.did).toEqual([]);
  });
});
