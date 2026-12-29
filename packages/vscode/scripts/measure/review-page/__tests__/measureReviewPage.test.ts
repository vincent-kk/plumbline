// The measurement of the reviewer's page on a small pull request: what it prints, what it refuses, and that what is made up
// is as large as it says. It needs the browser of the preview, which not every machine has.
import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import { madeUpCommits, madeUpFiles } from '../madeUpPull.mjs';

const TOOL = path.join(__dirname, '../measureReviewPage.mjs');
const run = async (...args: string[]) => {
  const child = spawn(process.execPath, [TOOL, ...args]);
  let text = '';
  child.stdout.on('data', (chunk) => (text += String(chunk)));
  child.stderr.on('data', (chunk) => (text += String(chunk)));
  const code = await new Promise((done) => child.on('close', done));
  return { code, text };
};

it('tells of each act and of the frames of both lists', async (context) => {
  const small = ['--files', '400', '--folders', '80', '--commits', '60'];
  const { code, text } = await run(
    ...[...small, '--times', '1', '--seconds', '0.3'],
  );
  context.skip(
    text.includes("Executable doesn't exist"),
    'the browser of the preview is not installed',
  );
  expect(code, text).toBe(0);
  const about = (start: string) =>
    text.split('\n').filter((line) => line.startsWith(start));
  expect(about('REVIEW_PAGE_TAKES')).toHaveLength(33);
  expect(text).toMatch(/scriptMs=[\d.]+ seenMs=[\d.]+ a tick of a folder/);
  expect(about('REVIEW_PAGE_FRAMES').map((line) => line.split(' ')[1])).toEqual(
    ['list=.files', 'list=.commits'],
  );
  expect(about('REVIEW_PAGE_SUMMARY')).toHaveLength(1);
  expect(text).toMatch(/^REVIEW_PAGE_(OK|SLOW .+)$/m);
}, 60_000);

it('refuses more folders than files, and a folder without the page', async () => {
  const many = await run('--files', '3', '--folders', '4');
  expect(many).toMatchObject({ code: 1 });
  expect(many.text).toContain('--folders are more than --files');
  const elsewhere = await run('--source', __dirname);
  expect(elsewhere).toMatchObject({ code: 1 });
  expect(elsewhere.text).toContain('--source is no checkout');
});

it('makes up as many files, folders and commits as asked for', () => {
  const paths = madeUpFiles(6106, 1334).map(({ path: one }) => one);
  expect(new Set(paths).size).toBe(6106);
  const folders = new Set(
    paths.flatMap((one) => {
      const names = one.split('/').slice(0, -1);
      return names.map((_, at) => names.slice(0, at + 1).join('/'));
    }),
  );
  expect(folders.size).toBe(1334);
  expect(new Set(madeUpCommits(1554).map(({ id }) => id)).size).toBe(1554);
});
