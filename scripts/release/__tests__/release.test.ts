import { describe, expect, it } from 'vitest';
import { jobsFor } from '../../ci/plan/jobsFor.mjs';
import { notesOf } from '../lib/notesOf.mjs';
import { testedRun } from '../lib/testedRun.mjs';
import { whyNot } from '../lib/whyNot.mjs';

const CHANGELOG = [
  ...['# plumbline', '', '## 1.0.1', '', '### Patch Changes', '', '- One', ''],
  ...['## 1.0.0', '', '- First', '  ## not a heading', ''],
].join('\n');

describe('the text of a release', () => {
  it.each([
    ['1.0.1', '### Patch Changes\n\n- One'],
    ['1.0.0', '- First\n  ## not a heading'],
    ['1.0', undefined],
  ])('is that of the version %s alone', (version, wanted) => {
    expect(notesOf(CHANGELOG, version)).toBe(wanted);
    expect(notesOf(CHANGELOG.replaceAll('\n', '\r\n'), version)).toBe(wanted);
  });

  it('is missing for a version with a heading alone', () => {
    expect(notesOf('## 2.0.0\n\n## 1.0.0\n\n- First', '2.0.0')).toBe(undefined);
  });
});

describe('what is in the way of a release', () => {
  const READY = {
    ...{ version: '1.0.1', branch: 'master', changed: [], waiting: [] },
    ...{ notes: '- One', isTagged: false, isBehind: false },
  };

  it('is nothing when all is ready', () => {
    expect(whyNot(READY)).toEqual([]);
  });

  it.each([
    [{ branch: 'topic' }, 'topic'],
    [{ branch: '' }, 'none'],
    [{ changed: ['a.ts', 'b.ts'] }, 'a.ts, b.ts'],
    [{ waiting: ['brave-doors.md'] }, 'changeset:version'],
    [{ isTagged: true }, 'v1.0.1 is on GitHub already'],
    [{ notes: undefined }, 'no text for 1.0.1'],
    [{ isBehind: true }, 'Pull first'],
  ])('is told for %j', (more, wanted) => {
    const reasons = whyNot({ ...READY, ...more });
    expect(reasons).toHaveLength(1);
    expect(reasons[0]).toContain(wanted);
  });

  it('is told all at once', () => {
    const all = { changed: ['a.ts'], isTagged: true, isBehind: true };
    expect(whyNot({ ...READY, ...all })).toHaveLength(3);
  });
});

describe('the checks of a release', () => {
  const job = (name: string, conclusion = 'success') => ({ name, conclusion });
  const { jobs: planned } = jobsFor({
    ...{ isByHand: false, isRelease: true, changed: [], inputs: {} },
  });
  const ALL = [
    ...[job('Plan'), ...planned.map(({ name }) => job(name)), job('ci')],
  ];

  it('are enough when the tests that GitHub plans for a release have passed', () => {
    expect(testedRun({ conclusion: 'success', jobs: ALL })).toBe(undefined);
  });

  it.each([
    ['skipped', ALL.map(({ name }) => job(name, 'skipped')), 'on windows'],
    ['related', ALL.map(({ name }) => job(`Related ${name}`)), 'on windows'],
    [
      ...['without macOS', ALL.filter(({ name }) => !name.includes('macos'))],
      'The checks left out: unit tests on macos, window tests on macos.',
    ],
    [
      ...['without a window', ALL.filter(({ name }) => !/\(window/.test(name))],
      'left out: window tests on ubuntu',
    ],
  ] as const)('are not enough when tests were %s', (_, jobs, wanted) => {
    expect(testedRun({ conclusion: 'success', jobs })).toContain(wanted);
  });

  it('name what failed or got no machine', () => {
    const jobs = [job('Tests on macos-26 (unit 1/2)', 'cancelled'), ...ALL];
    const told = testedRun({ conclusion: 'failure', jobs });
    expect(told).toBe('The checks did not pass: Tests on macos-26 (unit 1/2).');
  });
});
