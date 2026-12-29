// filid:contract AC-graph-host-view
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { piece } from '@plumbline/core/tools/safe-text';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { POLICY } from '../constants/policy';
import { createGraphTab, type GraphTab } from '../lib/view/createGraphTab';
import { createHostWindow } from '../lib/view/createHostWindow';
import { graphShell } from '../lib/view/graphShell';
import { fakePanel } from './helpers/fakePanel';
import { hostFixture } from './helpers/hostFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const READY = { kind: 'ready' };
const PLACES = {
  ...{ nonce: 'n1', cspSource: 'https://csp.invalid' },
  scriptAddress: 'https://x.invalid/a"b.js',
  fontAddress: 'https://x.invalid/codicon.ttf',
  ownFontAddress: 'https://x.invalid/own.ttf',
};

/** What its page may do. */
const MAY = {
  enableScripts: true,
  localResourceRoots: [vscode.Uri.file('/ext/webview')],
};

describe('the tab of the graph', () => {
  let repository: TestRepository;
  let host: ReturnType<typeof hostFixture>;
  let tab: GraphTab;
  let made: ReturnType<typeof fakePanel>[];
  const forgotten = vi.fn();
  /** What brings back a tab of the last window. */
  let restore: (panel: vscode.WebviewPanel, state?: unknown) => Promise<void>;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
    host = hostFixture();
    host.vscode.repositories = [repository.worktree()];
    made = [];
    const real = vi.mocked(vscode.window);
    vi.spyOn(real, 'createWebviewPanel').mockImplementation(() => {
      const next = fakePanel();
      made.push(next);
      return next.panel as unknown as vscode.WebviewPanel;
    });
    vi.spyOn(real, 'registerWebviewPanelSerializer').mockImplementation(
      (_type, { deserializeWebviewPanel }) => {
        restore = async (panel, state) => deserializeWebviewPanel(panel, state);
        return { dispose: forgotten };
      },
    );
    tab = createGraphTab({
      icon: 'git-branch',
      ...host.deps,
      folder: () => vscode.Uri.file('/ext/webview'),
      noteLog: { write: () => undefined, show: () => undefined },
    });
  });
  afterEach(() => {
    tab.dispose();
    vi.restoreAllMocks();
    repository.dispose();
  });

  it('is one, and nothing is read before its page can hear', async () => {
    expect([made, tab.panel()]).toEqual([[], undefined]);
    tab.open();
    tab.open();
    expect(made.map(({ calls }) => calls)).toEqual([['reveal']]);
    await host.quiet();
    expect(host.called()).toEqual([]);
    const [first] = made;
    first?.say(READY);
    await host.quiet();
    expect(first?.kinds()).toEqual(
      expect.arrayContaining(['opened', 'refs', 'rows', 'place', 'state']),
    );
    const { webview } = tab.panel() ?? {};
    const [call] = vi.mocked(vscode.window.createWebviewPanel).mock.calls;
    // What the user began on the page would else go with a look at another tab.
    const options = { ...MAY, retainContextWhenHidden: true };
    expect(JSON.stringify(call?.[3])).toBe(JSON.stringify(options));
    // VS Code loads the page anew, still empty, when these are set later.
    expect(webview?.options).toEqual({});
    expect(tab.panel()?.iconPath).toEqual(new vscode.ThemeIcon('git-branch'));
    expect(webview?.html).toContain('/ext/webview/graph.js');
  });

  it('is opened for a commit, or comes to the front for it', async () => {
    const commit = repository.head();
    tab.showCommit(repository.worktree(), commit);
    expect(made).toHaveLength(1);
    made[0]?.say(READY);
    await host.quiet();
    expect(made[0]?.last('seek')).toMatchObject({ commit });
    made[0]?.kinds();
    tab.showCommit(repository.worktree(), commit);
    expect(made[0]?.calls).toEqual(['reveal']);
    expect(made[0]?.kinds()).toEqual(['seek']);
    expect(made).toHaveLength(1);
  });

  it('rests while it is hidden, and is another one after it was closed', async () => {
    tab.open();
    const [first] = made;
    first?.say(READY);
    await host.quiet();
    first?.turn(false);
    first?.kinds();
    host.called();
    repository.run(['branch', 'side']);
    host.change({ refs: true });
    await host.quiet();
    expect([first?.kinds(), host.called()]).toEqual([[], []]);
    first?.turn(true);
    await host.quiet();
    expect(first?.kinds()).toContain('refs');
    first?.panel.dispose();
    expect([tab.panel(), host.watches.size]).toEqual([undefined, 0]);
    tab.open();
    expect(made).toHaveLength(2);
  });

  it('is brought back with the window, unless there is one already', async () => {
    const other = TestRepository.create();
    other.write('b.txt', '1');
    other.commit('Other');
    host.vscode.repositories = [repository, other].map((one) => one.worktree());
    const back = fakePanel();
    const panel = back.panel as unknown as vscode.WebviewPanel;
    const { gitDir } = other.worktree();
    const key = createHash('sha256').update(gitDir).digest('hex');
    const more = fakePanel();
    await restore(panel, { repository: key });
    await restore(more.panel as unknown as vscode.WebviewPanel, {
      repository: 7,
    });
    expect([back.calls, more.calls]).toEqual([[], ['dispose']]);
    expect(tab.panel()).toBe(panel);
    expect(panel.iconPath).toEqual(new vscode.ThemeIcon('git-branch'));
    expect(JSON.stringify(panel.webview.options)).toBe(JSON.stringify(MAY));
    back.say(READY);
    await host.quiet();
    expect(back.last('opened')).toMatchObject({ place: 1 });
    expect(back.kinds()).toContain('rows');
    other.dispose();
    forgotten.mockClear();
    tab.dispose();
    expect(back.calls).toEqual(['dispose']);
    expect(forgotten).toHaveBeenCalledOnce();
  });

  it('counts what is not committed when a file is saved, or the user comes back', async () => {
    tab.open();
    made[0]?.say(READY);
    await host.quiet();
    host.called();
    const { fire } = await import('#vscode/__tests__/helpers/fakeVscode');
    fire('windowState', { focused: false });
    // Longer than two counts are apart.
    await new Promise((done) => setTimeout(done, POLICY.workRestMinMs + 200));
    expect(host.called()).toEqual([]);
    fire('windowState', { focused: true });
    await expect.poll(host.called).toEqual(['status']);
    await new FakeDocument('/repo/a.txt', '1').save();
    await expect.poll(host.called).toEqual(['status']);
  });

  it('loads its own script and fonts, and no image of any server', () => {
    const html = graphShell({ ...PLACES, style: piece`main { margin: 0 }` });
    expect(html).toContain('main { margin: 0 }</style>');
    // Without the range the second font would take the characters of the first one.
    const [usual = '', own = ''] = html.split('@font-face').slice(1);
    expect(usual).toContain('/codicon.ttf")');
    expect(own).toMatch(/\/own\.ttf"\).*unicode-range: /);
    const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/;
    expect(policy.exec(html)?.[1]?.split('; ')).toEqual([
      ...["default-src 'none'", "base-uri 'none'", "form-action 'none'"],
      ...['img-src data:', 'font-src https://csp.invalid'],
      ...["style-src 'nonce-n1'", "script-src 'nonce-n1'"],
    ]);
    expect(html).toContain('nonce="n1" src="https://x.invalid/a&#34;b.js"');
  });

  it('writes a command into a terminal without starting it', () => {
    const terminal = { show: vi.fn(), sendText: vi.fn() };
    const create = vi
      .spyOn(vscode.window, 'createTerminal')
      .mockReturnValue(terminal as unknown as vscode.Terminal);
    const nothing = () => undefined;
    const window = createHostWindow(nothing, { write: nothing, show: nothing });
    window.openTerminal('/r', 'git fetch o');
    expect(create.mock.calls).toEqual([
      [{ cwd: '/r', env: {}, name: 'Plumbline' }],
    ]);
    expect(terminal.sendText.mock.calls).toEqual([['git fetch o', false]]);
    expect(terminal.show).toHaveBeenCalledOnce();
  });
});
