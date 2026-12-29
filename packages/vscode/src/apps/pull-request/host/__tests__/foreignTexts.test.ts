// filid:contract AC-pr-review-foreign
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  window as host,
} from '#vscode/__tests__/helpers/fakeVscode';
import { createStripped } from '../lib/stripped/createStripped';
import {
  changed,
  diffOf,
  FACTS,
  HEAD,
  openedOf,
  pageOf,
  reviewSetup,
} from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** Turns the letters after it round wherever it is shown. */
const TURN = String.fromCodePoint(0x202e);
const NAME = `a${TURN}txt.exe`;
const CLEAN = 'atxt.exe';

describe('a text of whoever made the pull request', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it('turns nothing round in what the page is told, or in a tab', async () => {
    const title = `Fix ${TURN}it`;
    const [pull] = pageOf([2]).value.pulls;
    const facts = { ...FACTS, number: 2, title };
    const { press, read, told } = reviewSetup({
      listPulls: async () => ({
        ok: true,
        value: { pulls: [{ ...pull!, title, author: NAME }], viewer: 'me' },
      }),
      openedPull: async () => ({
        ok: true,
        value: openedOf(2, {
          ...{ facts, author: NAME, branch: NAME },
          bodyHtml: `<p>${TURN}Hello\u0000\u2066\n\tyou</p>`,
        }),
      }),
      openDiff: async () => ({ ok: true, value: diffOf([changed(NAME)]) }),
      listCommits: async () => ({
        ok: true,
        value: [{ id: HEAD, title, author: NAME, authorTime: 0 }],
      }),
    });
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    await read();
    await press({ kind: 'open', of: '', path: NAME });
    const { list } = told('list') ?? {};
    expect(list?.rows[0]).toMatchObject({ title: 'Fix it', author: CLEAN });
    const { about, commits } = told('pull')?.pull ?? {};
    expect(about).toMatchObject({
      ...{ title: 'Fix it', author: CLEAN, branch: CLEAN },
      bodyHtml: '<p>Hello\n\tyou</p>',
    });
    expect(commits).toEqual([
      { id: HEAD, title: 'Fix it', author: CLEAN, at: 0 },
    ]);
    // A press names the file by its path, which the page draws in its own way.
    expect(told('files')?.files[0]?.path).toBe(NAME);
    const titles = run.mock.calls
      .filter(([command]) => command === 'vscode.diff')
      .map(([, , , of]) => String(of));
    expect(titles).toEqual([expect.stringMatching(/^atxt\.exe \(/)]);
  });

  it.each([
    ['https://example.org/a', 1],
    ['http://example.org', 1],
    ['command:workbench.action.quit', 0],
    ['file:///etc/passwd', 0],
    ['vscode://x.y/z', 0],
    ['//example.org', 0],
  ])(
    'leads by a press to an address of the web alone: %s',
    async (address, times) => {
      const browse = vi.spyOn(vscode.env, 'openExternal');
      const { press, read } = reviewSetup();
      await read();
      await press({ kind: 'link', address });
      expect(browse).toHaveBeenCalledTimes(times);
    },
  );

  it('is no link in a message, which would run what it names', async () => {
    const [left, right] = ['/old', '/new'].map((path) => vscode.Uri.file(path));
    const activeTab = { input: new vscode.TabInputTextDiff(left!, right!) };
    host.tabGroups.activeTabGroup = { activeTab, tabs: [activeTab] };
    const told = vi.spyOn(vscode.window, 'setStatusBarMessage');
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const stripped = createStripped({
      offer: () => undefined,
      restore: () => undefined,
    });
    const pair = { left: String(left), right: String(right) };
    const path = `$(bug)[Read more](command:workbench.action.quit)${TURN}`;
    const texts = {
      ...({ kind: 'stripped', base: 'f();', head: 'f();' } as const),
      ...{ baseLines: [0], headLines: [0], isWhole: false },
    };
    const answers = [
      { kind: 'not-judged', why: 'size' } as const,
      texts,
      { ...texts, head: 'g();' },
    ];
    for (const answer of answers) {
      stripped.offer(pair, {
        ...{ path, span: 'a ↔ b', read: async () => answer },
        ...{ back: async () => undefined, onMade: () => undefined },
      });
      await stripped.open();
      // It is offered again where nothing was left out.
      await stripped.back();
    }
    stripped.dispose();
    const messages = told.mock.calls.map(([message]) => String(message));
    expect(messages).toHaveLength(2);
    messages.forEach((message) => {
      expect(message).toContain('[Read more] (command:');
      expect(message).not.toContain(TURN);
      // Nor a picture of VS Code, which the status bar draws.
      expect(message).toContain('\\$(bug)');
    });
    const [, , , title] =
      run.mock.calls.find(([command]) => command === 'vscode.diff') ?? [];
    expect(String(title)).not.toContain(TURN);
    fire('tabs', {});
  });
});
