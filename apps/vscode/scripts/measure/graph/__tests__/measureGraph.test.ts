// The measurement of the branch graph on small repositories: what it prints, and that it leaves
// the source and the temporary folder as they were.
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { temporaryEnvironment } from '@plumbline/tools/src/__tests__/helpers/temporaryEnvironment';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';

const RUNNER = path.join(__dirname, '../../runMeasure.mjs');
const TOOL = path.join(__dirname, '../measureGraph.ts');

let source: TestRepository;
let temporary: string;
beforeEach(() => {
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-test-'));
  source = TestRepository.create();
  source.write('a.txt', '1');
  const one = source.commit('Secret title');
  source.run(['checkout', '-q', '-b', 'side']);
  source.write('b.txt', '1');
  source.commit('Side');
  source.run(['checkout', '-q', 'main']);
  source.tick();
  source.run(['merge', '-q', '--no-ff', '-m', 'Merge', 'side']);
  source.run(['update-ref', 'refs/remotes/origin/old', one]);
  source.run(['commit-graph', 'write', '--reachable']);
});
afterEach(() => {
  source.dispose();
  fs.rmSync(temporary, { recursive: true, force: true });
});

const run = async (...args: string[]) => {
  const child = spawn(process.execPath, [RUNNER, TOOL, ...args], {
    env: { ...process.env, ...temporaryEnvironment(temporary) },
  });
  let text = '';
  child.stdout.on('data', (chunk) => (text += String(chunk)));
  child.stderr.on('data', (chunk) => (text += String(chunk)));
  const code = await new Promise((done) => child.on('close', done));
  return { code, text };
};
const SMALL = ['--refs', '5', '--files', '30', '--untracked', '40'];

it('measures each state and order, checks the lanes and prints numbers only', async () => {
  const before = source.text(['for-each-ref']);
  const { code, text } = await run('--source', source.root, ...SMALL);
  expect(code, text).toBe(0);
  const lines = text.trim().split('\n');
  const about = (name: string) =>
    lines.filter((line) => line.startsWith(`${name} `));
  expect(about('GRAPH_REFS').map((line) => line.split(' ms=')[0])).toEqual([
    'GRAPH_REFS state=no-commit-graph refs=3',
    'GRAPH_REFS state=commit-graph refs=3',
    'GRAPH_REFS state=many-refs refs=8',
  ]);
  const rows = about('GRAPH_ROWS');
  expect(rows).toHaveLength(9);
  for (const line of rows) {
    expect(line).toMatch(
      / rows=3 pieces=1 firstMs=[\d.]+ allMs=[\d.]+ arraysKb=\d+ heapKb=-?\d+$/,
    );
  }
  const lanes = about('GRAPH_LANES');
  expect(lanes).toHaveLength(9);
  for (const line of lanes) {
    const check = line.includes('state=commit-graph') ? 'right' : 'not-run';
    expect(line).toMatch(/ allMs=[\d.]+ width=2 screenMedianMs=[\d.]+ /);
    expect(line.endsWith(`check=${check}`), line).toBe(true);
  }
  expect(about('GRAPH_TEXTS')).toHaveLength(2);
  expect(about('GRAPH_STATUS').map((line) => line.split(' ms=')[0])).toEqual([
    'GRAPH_STATUS state=clean changed=0 untracked=0',
    'GRAPH_STATUS state=untracked-folder changed=0 untracked=40',
    'GRAPH_STATUS state=submodules changed=0 untracked=0',
  ]);
  expect(lines.at(-1)).toBe('GRAPH_OK');
  expect(text).not.toMatch(/Secret|origin|side/);
  expect(source.text(['for-each-ref'])).toBe(before);
  expect(fs.readdirSync(temporary)).toEqual([]);
}, 180_000);

it('needs a source', async () => {
  const { code, text } = await run();
  expect(code).toBe(1);
  expect(text).toContain('--source is required');
});
