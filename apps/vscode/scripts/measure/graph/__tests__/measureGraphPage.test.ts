// The measurement of the graph's page on a small graph: what it prints, and what it refuses. It needs the browser of
// the preview, which not every machine has.
import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { addCommits } from '@plumbline/core/src/features/graph/data/__tests__/helpers/addCommits';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';

const TOOL = path.join(__dirname, '../measureGraphPage.mjs');
const run = async (...args: string[]) => {
  const child = spawn(process.execPath, [TOOL, ...args]);
  let text = '';
  child.stdout.on('data', (chunk) => (text += String(chunk)));
  child.stderr.on('data', (chunk) => (text += String(chunk)));
  const code = await new Promise((done) => child.on('close', done));
  return { code, text };
};

it('tells of the frames and of the messages, alone and while the graph is read again', async (context) => {
  const small = ['--commits', '12000', '--row', '3000', '--times', '1'];
  const { code, text } = await run(...small, '--seconds', '0.3');
  context.skip(
    text.includes("Executable doesn't exist"),
    'the browser of the preview is not installed',
  );
  expect(code, text).toBe(0);
  const about = (start: string) =>
    text.split('\n').filter((line) => line.startsWith(start));
  expect(about('GRAPH_PAGE_FRAMES').map((line) => line.split(' ')[2])).toEqual([
    'case=alone',
    'case=reading',
  ]);
  // Two pieces, a state after each, and one at the end.
  const reading = about('GRAPH_PAGE_TAKES run=1 case=reading').join('\n');
  expect(reading).toMatch(/kind=rows count=2 medianMs=[\d.]+ maxMs=[\d.]+/);
  expect(reading).toMatch(/kind=state count=3 /);
  expect(reading).toMatch(/kind=place count=1 /);
  expect(about('GRAPH_PAGE_SUMMARY')).toHaveLength(2);
}, 180_000);

it('tells how a repository opens, and changes nothing in it', async (context) => {
  const repository = TestRepository.create();
  try {
    addCommits(repository, 400, (at) => `Commit ${at}`);
    const before = repository.text(['for-each-ref']);
    const { code, text } = await run(
      ...['--repository', repository.root, '--times', '1'],
    );
    context.skip(
      text.includes("Executable doesn't exist"),
      'the browser of the preview is not installed',
    );
    expect(code, text).toBe(0);
    expect(text).toMatch(/OPENING run=1 rowsMs=\d+ titlesMs=\d+ allRowsMs=\d+/);
    expect(text).toMatch(/_GIT run=1 .*for-each-ref=\d+-\d+ .*rev-list=\d+-/);
    expect(text).toMatch(/_JUMP run=1 when=later ms=\d+,\d+,\d+,\d+/);
    expect(text).toMatch(
      /_SCROLL run=1 speed=3000 rows=\d+ blank=[\d.]+% medianMs=\d+/,
    );
    expect(text).toMatch(/_FIND run=1 firstMs=\d+ secondMs=\d+/);
    expect(repository.text(['for-each-ref'])).toBe(before);
  } finally {
    repository.dispose();
  }
}, 180_000);

it('refuses a row that is not there, and a folder without the page', async () => {
  const below = await run('--commits', '10', '--row', '10');
  expect(below).toMatchObject({ code: 1 });
  expect(below.text).toContain('--row lies below the last commit');
  const elsewhere = await run('--source', __dirname);
  expect(elsewhere).toMatchObject({ code: 1 });
  expect(elsewhere.text).toContain('--source is no checkout');
});
