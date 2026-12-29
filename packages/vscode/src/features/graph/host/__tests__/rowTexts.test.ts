// filid:contract AC-graph-host-texts
import { beforeEach, describe, expect, it } from 'vitest';
import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { Sha } from '@plumbline/core/tools/git';
import { createHeldGraph } from '../lib/graph/createHeldGraph';
import { createRowTexts } from '../lib/rows/createRowTexts';
import type { HostMessage } from '../types/hostMessage';
import { idOf, line, piecesOf } from './helpers/piecesOf';

const WORKTREE = {
  ...{ root: '/r', gitDir: '/r/.git', commonDir: '/r/.git' },
  partialClone: false,
};

describe('the texts of the rows', () => {
  let said: HostMessage[];
  /** The commits of each read, and what lets it end. */
  let reads: { readonly ids: readonly Sha[]; end(isRight?: boolean): void }[];
  let commits: CommitInfoReader;
  beforeEach(() => {
    said = [];
    reads = [];
    commits = {
      read: (_, ids) =>
        new Promise((done) =>
          reads.push({
            ids,
            end: (isRight = true) =>
              done(
                isRight
                  ? {
                      ok: true,
                      value: new Map(ids.map((id) => [id, infoOf(id)])),
                    }
                  : { ok: false, error: { kind: 'cancelled' } },
              ),
          }),
        ),
    };
  });
  const infoOf = (id: Sha) => ({
    ...{
      authorName: `by ${Number(id.slice(8))}`,
      authorMail: 'x@example.invalid',
    },
    ...{
      authorTime: Number(id.slice(8)),
      summary: id === idOf(3) ? 'x'.repeat(1_001) : 'Title',
    },
  });
  const graphOf = (count: number, rows = 200) => {
    const graph = createHeldGraph(count);
    piecesOf(line(0, rows - 1), 70).forEach(graph.add);
    return graph;
  };
  const turn = () => new Promise((done) => setImmediate(done));

  it('come with those of some rows before and after, and are cut', async () => {
    const show = createRowTexts(commits, WORKTREE, (one) => said.push(one));
    show({ graph: graphOf(4), first: 26, last: 30 });
    expect(reads[0]?.ids).toEqual(
      Array.from({ length: 53 }, (_, at) => idOf(at + 2)),
    );
    reads[0]?.end();
    await turn();
    const [message] = said;
    expect(message).toMatchObject({ kind: 'texts', graph: 4, first: 2 });
    const texts = message?.kind === 'texts' ? message.texts : [];
    expect(texts[0]).toEqual({ author: 'by 2', authorTime: 2, title: 'Title' });
    expect(texts[1]?.title).toBe(`${'x'.repeat(999)}\u2026`);
  });

  it('end with the graph, and are none for none', async () => {
    const show = createRowTexts(commits, WORKTREE, (one) => said.push(one));
    show({ graph: graphOf(1, 5), first: 0, last: 9 });
    expect(reads[0]?.ids).toHaveLength(5);
    reads[0]?.end();
    await turn();
    show({ graph: graphOf(2, 0), first: 0, last: 9 });
    reads[1]?.end();
    await turn();
    expect(said).toHaveLength(1);
  });

  it('are read for the last rows only while the page is scrolled, also after a failure', async () => {
    const show = createRowTexts(commits, WORKTREE, (one) => said.push(one));
    const graph = graphOf(1);
    [30, 60, 90, 120].forEach((first) =>
      show({ graph, first, last: first + 5 }),
    );
    expect(reads).toHaveLength(1);
    reads[0]?.end(false);
    await turn();
    expect(reads.map(({ ids }) => ids[0])).toEqual([idOf(6), idOf(96)]);
    reads[1]?.end();
    await turn();
    expect(said.map((one) => one.kind === 'texts' && one.first)).toEqual([96]);
    expect(reads).toHaveLength(2);
  });
});
