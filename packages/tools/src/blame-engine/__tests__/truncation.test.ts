// filid:contract AC-blame-truncation
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { countLines } from '../lib/parse/countLines';
import { parseIncremental } from './helpers/parseIncremental';
import { parsePorcelain } from '../lib/parse/parsePorcelain';

/** Commit dates of the cases below: 2024-01-01T12:00Z plus one day per commit. */
const T0 = Date.UTC(2024, 0, 1, 12, 0, 0) / 1000;
const identity = (n: number) => ({
  GIT_AUTHOR_NAME: 'Ann Author',
  GIT_AUTHOR_EMAIL: 'ann@example.test',
  GIT_COMMITTER_NAME: 'Carl Committer',
  GIT_COMMITTER_EMAIL: 'carl@example.test',
  GIT_AUTHOR_DATE: `${T0 + n * 86400} +0000`,
  GIT_COMMITTER_DATE: `${T0 + n * 86400} +0000`,
});
const lines = (rows: string[]) => `${rows.join('\n')}\n`;
const fnBody = (name: string, n: number) => [
  `function ${name}() {`,
  ...Array.from(
    { length: n },
    (_, i) =>
      `  const value_${name}_${i + 1} = compute_${name}(input_${i + 1}) + offset_${i + 1};`,
  ),
  '}',
];

/** A file that is renamed with a small change, and lines that move within a file. */
const buildCases = () => {
  const renamed = TestRepository.create();
  const body = fnBody('alpha', 28);
  renamed.write('src/a.ts', lines(body));
  renamed.commit('C1-add', identity(1));
  renamed.run(['mv', 'src/a.ts', 'src/b.ts']);
  const edited = body.slice();
  edited[5] = '  const EDITED_line = compute_alpha(input_5) * 2;';
  renamed.write('src/b.ts', lines(edited));
  renamed.commit('C2-rename-edit', identity(2));
  const moved = TestRepository.create();
  const [alpha, beta, gamma] = ['alpha', 'beta', 'gamma'].map((name) =>
    fnBody(name, 20),
  );
  moved.write('util.ts', lines([...alpha!, ...beta!, ...gamma!]));
  moved.commit('C1-add', identity(1));
  moved.write('util.ts', lines([...beta!, ...gamma!, ...alpha!]));
  moved.commit('C2-move-down', identity(2));
  return [
    { repository: renamed, file: 'src/b.ts' },
    { repository: moved, file: 'util.ts' },
  ];
};

describe('truncated blame output', () => {
  let cases: Array<{ repository: TestRepository; file: string }>;
  beforeAll(() => {
    cases = buildCases();
  });
  afterAll(() => cases.forEach((c) => c.repository.dispose()));

  it('rejects every byte prefix of four real outputs and accepts each whole output', async () => {
    const runner = testRunner();
    let positions = 0;
    let accepted = 0;
    for (const { repository, file } of cases) {
      const wt = { root: repository.root };
      const blob = await runner.run(wt, ['cat-file', 'blob', `HEAD:${file}`]);
      const lineCount = countLines(blob.ok ? blob.value : new Uint8Array());
      const requested = Buffer.from(file);
      for (const [format, parse] of [
        ['--porcelain', parsePorcelain],
        ['--incremental', parseIncremental],
      ] as const) {
        const run = await runner.run(wt, ['blame', format, 'HEAD', '--', file]);
        const output = run.ok ? Buffer.from(run.value) : Buffer.alloc(0);
        expect(
          parse(output, lineCount, requested).ok,
          `${file} ${format} whole`,
        ).toBe(true);
        for (let cut = 0; cut < output.length; cut++) {
          positions += 1;
          accepted += parse(output.subarray(0, cut), lineCount, requested).ok
            ? 1
            : 0;
        }
      }
    }
    expect({ positions, accepted }).toEqual({ positions: 12337, accepted: 0 });
  });
});
