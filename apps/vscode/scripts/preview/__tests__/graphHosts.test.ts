import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostMessage, PageMessage } from '#vscode/features/graph/host';
import {
  FIRST_FILTERS,
  FIRST_FORM,
} from '#vscode/features/graph/host/constants/choices';
import { pageFixture } from '#vscode/features/graph/host/__tests__/helpers/pageFixture';
import { window as fakeWindow } from '#vscode/__tests__/helpers/fakeVscode';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { HostChoice } from '../app/graph/host/createGraphHost';
import { bothPages, NUMBER, type Page } from './helpers/bothPages';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** One thing that a page says, and what comes before it. */
interface Case {
  /** Where the operation before it goes on, or ends in a way of its own. */
  readonly at?: keyof typeof PLACES;
  readonly before?: (page: Page) => Promise<void>;
  readonly more?: (page: Page) => object;
  /** Whether a run ends by it, which the host tells by itself. */
  readonly endsRun?: true;
}

/** Longer than the host has to be still to count as resting. */
const SLOW_MS = 400;

let repository: TestRepository;
let server: http.Server | undefined;

/** Lets the remote answer so. */
const serve = async (answer: http.RequestListener) => {
  const made = (server = http.createServer(answer));
  await new Promise<void>((done) => made.listen(0, '127.0.0.1', done));
  const { port } = made.address() as AddressInfo;
  repository.run(['remote', 'set-url', 'o', `http://127.0.0.1:${port}/r`]);
};
/** Makes the real repository such that an operation ends as `ending` has the made-up host end it. */
const PLACES = {
  'a hook that never ends': {
    ending: 'runs-locally',
    make: async () => {
      const hooks = `${repository.root}/.git/hooks`;
      fs.mkdirSync(hooks, { recursive: true });
      const script = '#!/bin/sh\nwhile :; do sleep 0.05; done\n';
      fs.writeFileSync(`${hooks}/post-checkout`, script, { mode: 0o755 });
    },
  },
  'a remote that is silent': {
    ending: 'runs',
    make: () => serve(() => undefined),
  },
  'a remote that wants a name': {
    ending: 'needs-input',
    make: () =>
      serve((_, response) =>
        response
          .writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' })
          .end(),
      ),
  },
} as const satisfies Record<
  string,
  { ending: HostChoice['ending']; make: () => Promise<void> }
>;

const previewOf = (page: Page) => {
  const told = page.last('preview');
  return { preview: told && 'preview' in told ? told.preview : 0 };
};
const begin = async (
  page: Page,
  asked: { readonly operation: string; readonly input: object },
  until: 'step' | 'run-ended',
) => {
  await page.say('preview', asked);
  const { operation } = asked;
  await page.say('run', { operation, ...previewOf(page), choice: {} });
  await expect.poll(() => page.last(until)).toBeDefined();
  if (until === 'run-ended') {
    // What the end has changed is told after it, and belongs to nothing that is said next.
    await page.rest();
  }
};
const runOf = (page: Page) => ({ run: page.last('step')?.run });
const SWITCH = {
  ...{ operation: 'switch-branch', input: { ref: 'refs/heads/side' } },
};
const FETCH = { operation: 'fetch', input: {} };
const switching = (page: Page) => begin(page, SWITCH, 'step');
const comparing = { more: () => ({ rows: [2, 0] }) };
const ROW = { more: () => ({ row: 0 }) };

const following = {
  before: (page: Page) => page.say('follow-pull', ROW.more()),
};

const CASES: { readonly [K in PageMessage['kind']]: Case } = {
  ready: {},
  'choose-repository': { more: () => ({ place: 0 }) },
  filter: {
    more: () => ({ filters: { ...FIRST_FILTERS, hidesRemote: true } }),
  },
  form: {
    more: () => ({
      form: { ...FIRST_FORM, onlyBranches: ['refs/heads/side'] },
    }),
  },
  columns: {
    more: () => ({
      columns: { date: true, author: false, commit: true },
    }),
  },
  'files-view': { more: () => ({ isList: true }) },
  notify: { more: () => ({ tone: 'done', text: 'x', buttons: [] }) },
  refresh: {},
  visible: { more: () => ({ first: 0, last: 2 }) },
  select: { more: () => ({ rows: [0] }) },
  details: ROW,
  compare: comparing,
  file: {
    before: (page) => page.say('compare', comparing.more()),
    more: (page) => {
      const { details, files } = page.last('compared') ?? {};
      const { path } = files?.files[0] ?? {};
      return { details, file: 0, path, act: 'copy-path' };
    },
  },
  'piece-act': {
    before: (page) => page.say('details', ROW.more()),
    more: (page) => ({
      details: page.last('details')?.details,
      name: 'openCommit',
    }),
  },
  'follow-pull': ROW,
  'leave-pull': following,
  'look-up-pull': {
    ...following,
    more: (page) => ({ follow: page.last('pull-request')?.request }),
  },
  'open-pull': {
    ...following,
    more: () => ({ ...ROW.more(), number: NUMBER }),
  },
  search: {
    more: () => ({
      search: { text: 'c', isCaseSensitive: false, isPattern: false },
    }),
  },
  'open-source-control': {},
  unfilter: {
    before: async (page) => {
      const form = { ...FIRST_FORM, onlyBranches: ['refs/heads/side'] };
      await page.say('form', { form });
      await page.seek(repository.head(), 'Commit 3');
    },
    more: (page) => ({ seek: page.last('seek')?.seek }),
  },
  optimize: {},
  preview: { more: () => SWITCH },
  run: {
    before: (page) => page.say('preview', SWITCH),
    more: (page) => ({
      ...{ operation: 'switch-branch', ...previewOf(page), choice: {} },
    }),
    endsRun: true,
  },
  cancel: {
    at: 'a remote that is silent',
    before: (page) => begin(page, FETCH, 'step'),
    ...{ more: runOf, endsRun: true },
  },
  'force-stop': {
    ...{ at: 'a hook that never ends', before: switching, endsRun: true },
    more: (page) => ({ ...runOf(page), step: 'local' }),
  },
  'open-terminal': {
    at: 'a remote that wants a name',
    before: (page) => begin(page, FETCH, 'run-ended'),
    more: runOf,
  },
};
const isKind = (name: string): name is PageMessage['kind'] => name in CASES;

/** Says one thing after what comes before it, and gives what is told from then on. */
const toldFor = async (page: Page, kind: PageMessage['kind']) => {
  const { before, endsRun, more } = CASES[kind];
  await before?.(page);
  const from = page.told.length;
  await page.say(kind, more?.(page));
  const told = () => page.told.slice(from);
  const isAnswered = () =>
    endsRun
      ? told().some((one) => one.kind === 'run-ended')
      : told().length > 0;
  // The page rests while git does, also when files are still deleted, or what the end of a run changed is still read.
  await expect.poll(isAnswered).toBe(true);
  await page.rest();
  return told();
};

describe('the host of the preview', () => {
  let pages: Awaited<ReturnType<typeof bothPages>> | undefined;
  beforeEach(() => {
    repository = TestRepository.create();
    for (const text of ['1', '2', '3']) {
      repository.write('a.txt', text);
      repository.commit(`Commit ${text}`);
    }
    repository.run(['branch', 'side', 'HEAD~1']);
    repository.run(['remote', 'add', 'o', repository.sibling('none')]);
    repository.run(['update-ref', 'refs/remotes/o/main', 'HEAD~2']);
    vi.spyOn(fakeWindow, 'showQuickPick').mockImplementation(async (items) =>
      Array.isArray(items)
        ? items.filter(({ ref }) => ref === 'refs/heads/side')
        : undefined,
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    pages?.real.close();
    server?.closeAllConnections();
    server?.close();
    server = undefined;
    repository.dispose();
  });

  it.each(Object.keys(CASES).filter(isKind))(
    'tells for `%s` what the product tells',
    async (kind) => {
      const { at } = CASES[kind];
      await (at && PLACES[at].make());
      const { madeUp, real } = (pages = await bothPages(repository, {
        ...(at && { ending: PLACES[at].ending }),
      }));
      const kindsOf = (told: readonly HostMessage[]) =>
        [...new Set(told.map((one) => one.kind))].toSorted();
      const product = await toldFor(real, kind);
      expect(product).not.toEqual([]);
      const preview = await toldFor(madeUp, kind);
      // A failure that comes once in a while has to say what was told, and in which order.
      const [here, there] = [preview, product].map((told) =>
        told.map((one) => one.kind).join(', '),
      );
      expect(
        kindsOf(preview),
        `the preview told ${here}; the product told ${there}`,
      ).toEqual(kindsOf(product));
    },
  );

  needs('namedPipes').it(
    'is compared with all that the product tells, however slowly files are read',
    async () => {
      // As many as Node reads at once wait for a pipe that nobody writes to, so that every other file waits too.
      const pipe = repository.sibling('pipe');
      execFileSync('mkfifo', [pipe]);
      const held = Array.from({ length: 4 }, () => fsPromises.open(pipe));
      const written = new Promise<number>((done) => {
        setTimeout(() => done(fs.openSync(pipe, 'r+')), SLOW_MS);
      });
      const { graph, last } = await pageFixture([repository]);
      const isWhole = last('rows') !== undefined;
      graph.close();
      for (const one of await Promise.all(held)) {
        await one.close();
      }
      fs.closeSync(await written);
      expect(isWhole).toBe(true);
    },
  );

  it('tells the same of the same commits, and the end of a run before what it changed', async () => {
    const { madeUp, real } = (pages = await bothPages(repository, {}));
    const seen = async (page: Page) => {
      await page.say('visible', { first: 0, last: 2 });
      const { rows: own } = page.last('own') ?? {};
      const { changes } = page.last('changes') ?? {};
      const { piece } = page.last('rows') ?? {};
      const { texts } = page.last('texts') ?? {};
      const { refs, remotes } = page.last('refs') ?? {};
      const order = (await toldFor(page, 'run')).map(({ kind }) => kind);
      const isEndFirst = order.indexOf('run-ended') < order.indexOf('refs');
      return { changes, isEndFirst, own, piece, refs, remotes, texts };
    };
    const expected = await seen(real);
    expect(expected).toMatchObject({ isEndFirst: true, own: [0, 1, 2] });
    expect(await seen(madeUp)).toEqual(expected);
  });
});
