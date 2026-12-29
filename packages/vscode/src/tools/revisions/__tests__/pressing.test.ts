// filid:contract AC-revisions-pressing
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { REVISION_KIND } from '../constants/revisionKinds';
import { createDocumentStates } from '../lib/documents/createDocumentStates';
import { createRevisionProvider } from '../lib/documents/createRevisionProvider';
import { permitFetch } from '../lib/documents/permitFetch';
import { revisionUri } from '../lib/documents/revisionUri';
import { selectOnceRead } from '../lib/documents/selectOnceRead';
import type { RevisionSource } from '../types/revisionSource';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const gitDir = '/repo/.git';
const CONTENT = 'one\ntwo\nthree\n';
const LACKING = {
  ok: false,
  error: { kind: 'data-not-fetched', stderr: '' },
} as const;
const UNREACHED = {
  ok: false,
  error: { kind: 'fatal', code: 128, stderr: 'from promisor remote' },
} as const;
type Read = Awaited<ReturnType<RevisionSource['history']['readFile']>>;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Every test has an address of its own, since what is pressed is known for the whole window. */
let nextCommit = 1;
const nextUri = () => {
  const commit = String(nextCommit++).padStart(40, 'a');
  return revisionUri(
    { kind: REVISION_KIND.file, gitDir, commit, path: '61' },
    'a.txt',
  );
};

/**
 * VS Code as far as it matters here: it asks for the text of a document, opens the document some time after it has it, and
 * hears that one has changed only while it is open.
 */
function setUp(uri = nextUri()) {
  /** The readings on their way, and whether each may ask the remote. */
  const readings: { mayFetch: boolean; end: (read: Read) => void }[] = [];
  const register = vi.spyOn(
    vscode.workspace,
    'registerTextDocumentContentProvider',
  );
  const registered = createRevisionProvider({
    history: {
      readFile: (_wt, _commit, _path, { mayFetch }) =>
        new Promise((end) => void readings.push({ mayFetch, end })),
      readPatch: async () => LACKING,
    },
    locator: {
      known: () => ({
        ...{ root: '/repo', gitDir, commonDir: gitDir, partialClone: true },
      }),
      onKnown: () => ({ dispose: () => undefined }),
    },
  });
  const provider = register.mock.calls.at(-1)![1];
  let open: { text: string } | undefined;
  const ask = async () =>
    (await provider.provideTextDocumentContent(
      uri,
      {} as vscode.CancellationToken,
    )) ?? '';
  provider.onDidChange?.(async () => {
    if (open !== undefined) {
      open.text = await ask();
      fire('changeDocument', { document: { uri } });
    }
  });
  return {
    uri,
    readings,
    registered,
    ask,
    open: (text: string) => {
      open = { text };
      fire('openDocument', { uri });
    },
    close: () => {
      open = undefined;
      fire('closeDocument', { isClosed: true, uri });
    },
    text: () => open?.text,
    /** Ends each reading as a clone without the content would, until none is left. */
    finish: async (fetched: Read) => {
      for (let round = 0; round < 6; round += 1) {
        await settle();
        readings
          .splice(0)
          .forEach(({ mayFetch, end }) => end(mayFetch ? fetched : LACKING));
      }
    },
  };
}

describe('a document that is pressed while VS Code restores it', () => {
  let host: ReturnType<typeof setUp>;
  let fetches: number;
  beforeEach(() => {
    host = setUp();
    fetches = 0;
    const { push } = host.readings;
    host.readings.push = (...all) => {
      fetches += all.filter(({ mayFetch }) => mayFetch).length;
      return push.apply(host.readings, all);
    };
  });
  afterEach(() => {
    host.registered.dispose();
    resetHost();
    vi.restoreAllMocks();
  });
  const good = { ok: true, value: Buffer.from(CONTENT) } as const;

  it.each([
    'before it is read',
    'while it is read',
    'between its text and its opening',
    'once it is open',
  ])('has its content, and is fetched once: %s', async (when) => {
    const pressAt = (moment: string) => {
      if (moment === when) {
        permitFetch(host.uri);
      }
    };
    pressAt('before it is read');
    const asked = host.ask();
    await settle();
    pressAt('while it is read');
    await host.finish(good);
    const text = await asked;
    pressAt('between its text and its opening');
    host.open(text);
    pressAt('once it is open');
    await host.finish(good);
    expect([host.text(), fetches]).toEqual([CONTENT, 1]);
  });

  it('is fetched once when VS Code asks for it twice at a time', async () => {
    const first = host.ask();
    await settle();
    permitFetch(host.uri);
    const second = host.ask();
    await host.finish(good);
    expect([await first, await second, fetches]).toEqual([CONTENT, CONTENT, 1]);
  });

  it('has its content for whoever asked before the press, when that answer comes last', async () => {
    const before = host.ask();
    await settle();
    permitFetch(host.uri);
    const after = host.ask();
    await settle();
    const [local, fetching] = host.readings.splice(0);
    fetching?.end(good);
    await settle();
    local?.end(LACKING);
    await host.finish(good);
    expect([await after, await before]).toEqual([CONTENT, CONTENT]);
  });

  it('ends its press when it closes, and is read without the remote from then on', async () => {
    permitFetch(host.uri);
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    // Whoever opens it again while it is open presses once more.
    permitFetch(host.uri);
    host.close();
    const again = host.ask();
    await settle();
    expect(host.readings.map(({ mayFetch }) => mayFetch)).toEqual([false]);
    host.readings.splice(0).forEach(({ end }) => end(good));
    expect(await again).toBe(CONTENT);
  });

  it('is fetched for a press that came while it was closing unread', async () => {
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    host.registered.dispose();
    const next = setUp(host.uri);
    permitFetch(next.uri);
    next.close();
    const again = next.ask();
    await next.finish(good);
    next.registered.dispose();
    expect(await again).toBe(CONTENT);
  });

  it.each([
    ['not fetched yet', false],
    ['not reached', true],
  ])(
    'has its content after a press when its language was changed: %s',
    async (_, isPressedBefore) => {
      if (isPressedBefore) {
        permitFetch(host.uri);
      }
      const asked = host.ask();
      await host.finish(UNREACHED);
      const text = await asked;
      expect(text).toMatch(/fetched/);
      host.open(text);
      // VS Code closes and opens it for that, and asks for no text.
      const uri = vscode.Uri.parse(String(host.uri), true);
      const document = { isClosed: false, uri };
      fire('closeDocument', document);
      fire('openDocument', document);
      permitFetch(host.uri);
      await host.finish(good);
      expect(host.text()).toBe(CONTENT);
    },
  );

  it('asks the remote once for each press that fails, and never by itself', async () => {
    permitFetch(host.uri);
    const asked = host.ask();
    await host.finish(UNREACHED);
    host.open(await asked);
    await host.finish(UNREACHED);
    expect(fetches).toBe(1);
    expect(host.text()).toMatch(/could not be fetched/);
    void host.ask();
    await host.finish(UNREACHED);
    expect(fetches).toBe(1);
    permitFetch(host.uri);
    await host.finish(good);
    expect([host.text(), fetches]).toEqual([CONTENT, 2]);
  });

  it('is not asked about while nobody presses it', async () => {
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    await host.finish(good);
    expect(fetches).toBe(0);
    expect(host.text()).toMatch(/not been fetched yet/);
  });

  it('is not read again by a press once it has its content', async () => {
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    permitFetch(host.uri);
    await host.finish(good);
    expect(host.text()).toBe(CONTENT);
    permitFetch(host.uri);
    await settle();
    expect(host.readings).toHaveLength(0);
  });

  it('is heard of no more once the documents are given up', async () => {
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    host.registered.dispose();
    permitFetch(host.uri);
    await host.finish(good);
    expect(fetches).toBe(0);
  });

  it('has the cursor at the line once its content comes, and only then', async () => {
    const place = new vscode.Range(2, 0, 2, 0);
    const editor = () => ({
      ...{ document: { uri: host.uri }, revealRange: vi.fn() },
      selection: undefined as unknown,
    });
    const shown = editor();
    const other = {
      ...editor(),
      document: { uri: vscode.Uri.file('/other') },
    };
    showEditors([shown, other]);
    selectOnceRead(host.uri, place);
    fire('changeDocument', { document: { uri: host.uri } });
    expect(shown.selection).toBeUndefined();
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    selectOnceRead(host.uri, place);
    fire('changeDocument', other);
    fire('closeDocument', other.document);
    expect(shown.selection).toBeUndefined();
    permitFetch(host.uri);
    await host.finish(good);
    expect(shown.selection).toMatchObject({ start: { line: 2 } });
    expect(shown.revealRange).toHaveBeenCalledOnce();
    expect(other.selection).toBeUndefined();
    fire('changeDocument', { document: { uri: host.uri } });
    expect(shown.revealRange).toHaveBeenCalledOnce();
  });

  it('has the cursor where it is when it was closed before its content came', async () => {
    const asked = host.ask();
    await host.finish(good);
    host.open(await asked);
    const editor = {
      ...{ document: { uri: host.uri }, revealRange: vi.fn() },
    };
    showEditors([editor]);
    selectOnceRead(host.uri, new vscode.Range(2, 0, 2, 0));
    fire('closeDocument', { uri: vscode.Uri.file('/other') });
    selectOnceRead(host.uri, new vscode.Range(1, 0, 1, 0));
    fire('closeDocument', { uri: host.uri });
    fire('changeDocument', { document: { uri: host.uri } });
    expect(editor.revealRange).not.toHaveBeenCalled();
  });
});

describe('the states of documents', () => {
  it('end with their document, but for a press on one without its content', () => {
    const states = createDocumentStates();
    const [read, unread] = ['/a', '/b'].map((name) => vscode.Uri.file(name));
    for (const uri of [read!, unread!]) {
      states.press(uri);
      states.setRead(uri, uri === read);
      states.close(uri);
      expect(states.isUnread(uri)).toBe(false);
    }
    expect(states.isPressed(read!)).toBe(false);
    expect(states.isPressed(unread!)).toBe(true);
  });

  it('are told only to those who still listen', () => {
    const states = createDocumentStates();
    const heard = vi.fn();
    const listening = states.onPressed(heard);
    const uri = vscode.Uri.file('/a');
    states.press(uri);
    listening.dispose();
    states.press(uri);
    expect(heard).toHaveBeenCalledOnce();
  });
});
