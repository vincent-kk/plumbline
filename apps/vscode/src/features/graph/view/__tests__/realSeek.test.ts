// filid:contract AC-graph-view-seek
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { heldRows } from '#vscode/features/graph/host/__tests__/helpers/heldRows';
import { pageFixture } from '#vscode/features/graph/host/__tests__/helpers/pageFixture';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { ROW_HEIGHT } from '../constants/sizes';
import { createFinding } from '../lib/model/createFinding';
import { createGraphModel } from '../lib/model/createGraphModel';
import { createPicks } from '../lib/model/createPicks';
import { createSought } from '../lib/model/createSought';
import { broughtScroll } from '../lib/rows/broughtScroll';
import { firstScroll } from '../lib/rows/firstScroll';
import { rowTop } from '../lib/rows/rowTop';
import { seekNote } from '../lib/words/seekNote';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** The list on the screen and the details in it, in pixels. */
const [HEIGHT, DETAILS] = [30 * ROW_HEIGHT, 240];

type Host = Awaited<ReturnType<typeof pageFixture>>;

/** What the page has of the parts that need no browser, joined as the page joins them. */
function screenOf(host: Host) {
  const model = createGraphModel();
  const picks = createPicks(
    () => model.shown,
    () => undefined,
    () => undefined,
  );
  const now = {
    scrollTop: 0,
    waits: undefined as string | undefined,
    notes: [] as ReturnType<typeof seekNote>[],
  };
  const sought = createSought({
    shown: () => model.shown,
    onFound: (row) => {
      picks.pick(row);
      const place = { height: HEIGHT, details: DETAILS };
      now.scrollTop = broughtScroll({ ...place, top: rowTop(row) });
    },
    onWait: (commit) => (now.waits = commit),
    onEnd: (seek) => now.notes.push(seekNote(seek)),
  });
  const finding = createFinding(() => model.shown);
  let words = '';
  let request = 1000;
  /** Looks for the words in the box, as the page does again in another repository. */
  const find = (text = words) => {
    words = text;
    request += 1;
    finding.begin(request);
    host.graph.hear({
      ...{ token: host.token(), request, kind: 'search' },
      search: { text, isCaseSensitive: false, isPattern: false },
    });
  };
  /** Takes what the host has told since the last time. */
  const hear = () => {
    for (const message of host.said.splice(0)) {
      if (message.kind === 'opened') {
        host.setToken(message.token);
        sought.leave();
        picks.clear();
        if (words !== '') {
          find();
        }
      } else if (message.kind === 'seek') {
        if (message.why === undefined) {
          finding.stay();
        }
        sought.take(message);
      } else if (message.kind === 'found' && finding.take(message)) {
        sought.leave();
        picks.pick(finding.step(picks.picked?.row, 0) ?? 0);
      }
      if (model.take(message).rows === 'begun') {
        const { headRow = 0 } = model.shown?.placed ?? {};
        now.scrollTop = firstScroll(headRow, HEIGHT);
      }
      sought.look();
    }
  };
  return {
    ...{ now, model, sought, hear, find },
    /** The commit of the row that is picked. */
    picked: () => {
      const row = picks.picked?.row;
      return row === undefined ? undefined : model.shown?.placed.idOf(row);
    },
    /** Whether the row of a commit is on the screen with all of its details. */
    isSeen: (commit: string) => {
      const row = model.shown?.rowOf(commit) ?? -1;
      const top = rowTop(row) - now.scrollTop;
      return row >= 0 && top >= 0 && top + ROW_HEIGHT + DETAILS <= HEIGHT;
    },
  };
}

describe('a commit that another view named', () => {
  let repository: TestRepository;
  let host: Host;
  let screen: ReturnType<typeof screenOf>;
  let rows: ReturnType<typeof heldRows>;
  /** A commit near the top, one far down, and the one that `HEAD` is on. */
  let [near, far, head] = ['', '', ''];
  beforeEach(async () => {
    repository = TestRepository.create();
    addCommits(repository, 900, (at) => `Commit ${at}`);
    [near = '', far = '', head = ''] = ['main~20', 'main~850', 'main'].map(
      (name) => repository.text(['rev-parse', name]),
    );
    rows = heldRows();
    host = await pageFixture([repository], rows.runner);
    screen = screenOf(host);
    screen.hear();
  });
  afterEach(() => {
    rows.release();
    host.graph.close();
    repository.dispose();
  });
  const seek = async (commit: string, of = repository) => {
    host.graph.seek(of.worktree(), commit);
    await host.host.quiet();
    screen.hear();
  };
  /** Opens the graph anew, as when its tab was closed, and has the host say nothing of the rows at the end. */
  const reopen = async (commit: string) => {
    host.graph.close();
    rows.hold();
    host.graph.setVisible(true);
    host.graph.seek(repository.worktree(), commit);
    host.graph.hear({ kind: 'ready' });
    await expect.poll(() => host.last('rows')).toBeDefined();
    screen.hear();
  };
  const readOn = async () => {
    rows.release();
    await host.host.quiet();
    screen.hear();
  };

  it('is picked and on the screen in the open graph, a third below the edge', async () => {
    expect(screen.isSeen(far)).toBe(false);
    await seek(far);
    expect([screen.picked(), screen.isSeen(far)]).toEqual([far, true]);
    const row = screen.model.shown?.rowOf(far) ?? 0;
    expect(row * ROW_HEIGHT - screen.now.scrollTop).toBe(10 * ROW_HEIGHT);
    expect([screen.now.waits, screen.now.notes]).toEqual([undefined, []]);
  });

  it('is where a closed graph opens, and not `HEAD`', async () => {
    await reopen(near);
    expect([screen.picked(), screen.isSeen(near)]).toEqual([near, true]);
    // The rest of the graph takes the user nowhere else.
    await readOn();
    expect([screen.picked(), screen.isSeen(near)]).toEqual([near, true]);
  });

  it('is waited for while its row is not read, and gone to once it is', async () => {
    await reopen(far);
    expect([screen.picked(), screen.now.waits]).toEqual([undefined, far]);
    expect(screen.isSeen(head)).toBe(true);
    await readOn();
    expect([screen.picked(), screen.now.waits]).toEqual([far, undefined]);
    expect(screen.isSeen(far)).toBe(true);
  });

  it('is given up when the user goes elsewhere meanwhile', async () => {
    await reopen(far);
    screen.sought.leave();
    const { scrollTop } = screen.now;
    expect(screen.now.waits).toBeUndefined();
    await readOn();
    expect([screen.picked(), screen.now.scrollTop]).toEqual([
      ...[undefined, scrollTop],
    ]);
    await reopen('0123456789'.repeat(4));
    screen.sought.leave();
    await readOn();
    expect(screen.now.notes).toEqual([]);
  });

  it('is the last one of two that were named in a row', async () => {
    await reopen(far);
    host.graph.seek(repository.worktree(), near);
    screen.hear();
    expect(screen.picked()).toBe(near);
    await readOn();
    expect([screen.picked(), screen.isSeen(near)]).toEqual([near, true]);
  });

  it('stays when words that are looked for are found after it, also in another repository', async () => {
    const other = TestRepository.create();
    addCommits(other, 40, (at) => (at % 2 === 0 ? 'Door' : 'Wall'));
    host.host.vscode.repositories = [repository, other].map((one) =>
      one.worktree(),
    );
    screen.find('Door');
    await seek(near);
    expect(screen.picked()).toBe(near);
    // The page looks for the words again once the other one is opened.
    const wall = other.text(['rev-parse', 'main~20']);
    expect(other.text(['log', '-1', '--format=%s', wall])).toBe('Wall');
    await seek(wall, other);
    await host.host.quiet();
    expect(host.last('found')?.rows).toHaveLength(20);
    screen.hear();
    expect([screen.picked(), screen.now.waits]).toEqual([wall, undefined]);
    other.dispose();
  });

  it('is told to be hidden by the filters, which a button clears', async () => {
    repository.run(['checkout', '-q', '-b', 'side', near]);
    repository.write('b.txt', '1');
    const beside = repository.commit('Beside');
    repository.run(['checkout', '-q', 'main']);
    host.host.change({ refs: true });
    await host.host.quiet();
    await host.say('filter', {
      filters: {
        hidesInactive: true,
        hidesLocal: true,
        hidesRemote: false,
        inactiveDays: 7,
      },
    });
    screen.hear();
    await seek(beside);
    expect(screen.picked()).toBeUndefined();
    const [note] = screen.now.notes.splice(0);
    expect(note?.text).toBe(
      `Commit ${beside.slice(0, 7)} is hidden by the filters of the graph`,
    );
    const [button] = note?.buttons ?? [];
    expect(button?.label).toBe('Clear Filters and Show');
    // Nothing is cleared before the press.
    expect(host.host.stored.size).toBeGreaterThan(0);
    host.said.length = 0;
    const { act } = button ?? {};
    if (act?.kind !== 'unfilter') {
      throw new Error('the button clears no filter');
    }
    await host.say('unfilter', { seek: act.seek });
    expect(host.last('form')).toMatchObject({
      filters: { hidesInactive: false, hidesLocal: false, inactiveDays: 7 },
    });
    screen.hear();
    expect([screen.picked(), screen.isSeen(beside)]).toEqual([beside, true]);
    expect(screen.now.notes).toEqual([]);
  });

  it('is told to be on no branch, or not in this clone', async () => {
    const apart = repository.text([
      'commit-tree',
      '-m',
      'Apart',
      'HEAD^{tree}',
    ]);
    await seek(apart);
    await seek('0123456789'.repeat(4));
    expect(screen.now.notes.map(({ text }) => text)).toEqual([
      `Commit ${apart.slice(0, 7)} is on no branch or tag, so the graph does not show it`,
      'Commit 0123456 is not in this clone',
    ]);
    expect(screen.now.notes.flatMap(({ buttons }) => buttons)).toEqual([]);
    expect(screen.now.waits).toBeUndefined();
  });
});
