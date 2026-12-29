// filid:contract AC-git-subcommands
import { describe, expect, it } from 'vitest';
import { GIT_FETCH } from '../constants/fetchForms';
import { PINNED_PREFIX } from '../constants/pinnedInvocation';
import { buildInvocation } from '../lib/invocation/buildInvocation';

describe('subcommand tables', () => {
  it.each([['my-alias'], ['gc'], ['update-ref'], ['constructor']])(
    'throws TypeError for %s, which is in neither table (git would resolve an unknown name as an alias)',
    (subcommand) => {
      expect(() => buildInvocation([subcommand], {})).toThrow(TypeError);
      expect(() => buildInvocation([subcommand], { userAction: true })).toThrow(
        TypeError,
      );
    },
  );

  it.each([
    [['diff', '--output=/tmp/x', 'A', 'B']],
    [['log', '--output', 'f']],
  ])('throws TypeError for a read command told to write a file: %j', (args) => {
    expect(() => buildInvocation(args, {})).toThrow(TypeError);
  });

  it('accepts --output after -- , where it is a path', () => {
    expect(buildInvocation(['diff', 'A', 'B', '--', '--output=x'], {})).toEqual(
      [
        ...PINNED_PREFIX,
        '-c',
        'diff.autoRefreshIndex=false',
        'diff',
        'A',
        'B',
        '--',
        '--output=x',
      ],
    );
  });

  it('reads configuration with each read form of config', () => {
    for (const form of ['--get', '--get-all', '--get-regexp']) {
      expect(
        buildInvocation(['config', form, 'extensions.partialclone'], {}),
        form,
      ).toEqual([...PINNED_PREFIX, 'config', form, 'extensions.partialclone']);
    }
  });

  it.each([
    [['config', 'core.pager', 'less']],
    [['config', '--unset', 'x']],
    [['config']],
    [['config', '--list']],
    [['config', '--comment', '--get', 'core.hooksPath', '/x']],
    [['config', 'set', '--comment', '--list', 'core.hooksPath', '/x']],
    [['config', '--file', '--get', 'core.hooksPath', '/x']],
  ])(
    'throws TypeError for config without a read form right after it: %j',
    (args) => {
      expect(() => buildInvocation(args, {})).toThrow(TypeError);
    },
  );

  it('runs fetch and commit-graph, which write to the repository, only with userAction', () => {
    for (const args of [
      ['fetch', ...GIT_FETCH.pull, 'origin', 'refs/pull/7/head'],
      ['commit-graph', 'x'],
    ]) {
      const [subcommand] = args;
      expect(() => buildInvocation(args, {}), subcommand).toThrow(TypeError);
      expect(
        () => buildInvocation(args, { userAction: false }),
        subcommand,
      ).toThrow(TypeError);
      expect(buildInvocation(args, { userAction: true }), subcommand).toEqual([
        ...PINNED_PREFIX,
        ...args,
      ]);
    }
  });
});
