import { describe, expect, it } from 'vitest';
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
  const ALL = [
    ...[job('Types'), job('Tests 1/2 on macos-26')],
    ...[job('Window tests on windows-2025'), job('ci')],
  ];

  it('are enough when the tests have passed', () => {
    expect(testedRun({ conclusion: 'success', jobs: ALL })).toBe(undefined);
  });

  it('are not enough when they left out tests, as for documents', () => {
    const left = ALL.map(({ name }) =>
      name.includes('ests') ? job(name, 'skipped') : job(name),
    );
    expect(testedRun({ conclusion: 'success', jobs: left })).toContain('left');
    const half = ALL.filter(({ name }) => !name.startsWith('Window'));
    expect(testedRun({ conclusion: 'success', jobs: half })).toContain('left');
  });

  it('name what failed or got no machine', () => {
    const jobs = [job('Tests 2/2 on macos-26', 'cancelled'), ...ALL];
    const told = testedRun({ conclusion: 'failure', jobs });
    expect(told).toContain('Tests 2/2 on macos-26');
    expect(told).not.toContain('Types');
  });
});
