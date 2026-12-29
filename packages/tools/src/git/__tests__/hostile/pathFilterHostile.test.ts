// filid:contract AC-git-hostile-path-filter
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildPathFilteredInvocation } from '../../lib/pathFilter/buildPathFilteredInvocation';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import {
  hostileEnvironment,
  type HostileEnvironment,
} from './helpers/hostileEnvironment';
import {
  hostileSettings,
  type HostileSettings,
} from './helpers/hostileSettings';
import {
  CARD_FILTER,
  filteredListings,
  LIST_DIFF,
  pathFilterFixture,
  type PathFilterFixture,
} from './helpers/pathFilterFixture';

const EXPECTED = 'diff=c.ts,sub/d.ts; log=c.ts,sub/d.ts';

/** The variables that change how git reads a pathspec (card `git-11`); not among the 18 of `hostileEnvironment`. */
const PATHSPEC_VARIABLES: Readonly<Record<string, string>> = {
  GIT_LITERAL_PATHSPECS: '1',
  GIT_GLOB_PATHSPECS: '1',
  GIT_NOGLOB_PATHSPECS: '1',
  GIT_ICASE_PATHSPECS: '1',
};

describe('path-filter listings under hostile configuration and pathspec variables', () => {
  let fixture: PathFilterFixture;
  let settings: HostileSettings;
  let hostile: HostileEnvironment;
  beforeAll(() => {
    fixture = pathFilterFixture();
    settings = hostileSettings();
    hostile = hostileEnvironment(fixture, settings);
  });
  afterAll(() => {
    hostile.dispose();
    settings.dispose();
    fixture.repository.dispose();
  });

  /** A plain run of the same G′ arguments with `vars`, the control for a pathspec variable. */
  const plainDiff = (vars: Readonly<Record<string, string>>) => {
    const argv = buildPathFilteredInvocation(
      [...LIST_DIFF, fixture.added, fixture.changed],
      CARD_FILTER,
      {},
    );
    const outcome = fixture.repository.run(argv, {
      env: vars,
      allowFail: true,
    });
    return outcome.code === 0
      ? outcome.stdout.toString().split('\0').filter(Boolean).sort().join(',')
      : 'error';
  };
  /** A plain diff of a pathspec without magic, where the glob variables do act. */
  const plainUnmagicked = (vars: Readonly<Record<string, string>>) => {
    const outcome = fixture.repository.run(
      [
        'diff',
        '--name-only',
        '-z',
        fixture.added,
        fixture.changed,
        '--',
        '*.ts',
      ],
      { env: vars, allowFail: true },
    );
    return outcome.code === 0
      ? outcome.stdout.toString().split('\0').filter(Boolean).sort().join(',')
      : 'error';
  };

  /**
   * The rename range under hostile settings: G′ (with --no-renames) lists the deleted and
   * the added name; a plain listing with the same rules shows only the new name. What this
   * control guards is the caller's --no-renames; the six -c pins of the G′ prefix show no
   * effect on this listing and are defensive here.
   */
  const renameListings = async (vars: Readonly<Record<string, string>>) => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(vars),
      processorCount: 2,
    });
    const wt = { root: fixture.repository.root };
    const names = (bytes: Uint8Array) =>
      Buffer.from(bytes)
        .toString()
        .split('\0')
        .filter(Boolean)
        .sort()
        .join(',');
    const diff = await runner.runPathFiltered(
      wt,
      [...LIST_DIFF, fixture.changed, fixture.renamed],
      CARD_FILTER,
    );
    const rules = ['--', ':(glob)**/*.ts', ':(exclude,glob)**/*.md'];
    const plain = fixture.repository.run(
      ['diff', '--name-only', '-z', fixture.changed, fixture.renamed, ...rules],
      { env: vars },
    );
    return {
      pinned: diff.ok ? names(diff.value) : diff.error.kind,
      plain: names(plain.stdout),
    };
  };

  it('all 22 hostile keys in the global configuration file', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment({
        GIT_CONFIG_GLOBAL: settings.globalConfig,
      }),
      processorCount: 2,
    });
    expect(await filteredListings(runner, fixture)).toBe(EXPECTED);
    expect(
      await renameListings({ GIT_CONFIG_GLOBAL: settings.globalConfig }),
    ).toEqual({ pinned: 'c.ts,moved.ts', plain: 'moved.ts' });
  });

  it.each([
    ['GIT_LITERAL_PATHSPECS', ''],
    ['GIT_ICASE_PATHSPECS', 'G.TS,c.ts,sub/d.ts'],
  ])(
    '%s alone (a plain run of the same arguments lists %j)',
    async (name, plainExpected) => {
      const vars = { [name]: PATHSPEC_VARIABLES[name]! };
      const runner = createGitRunner({
        environment: isolatedEnvironment(vars),
        processorCount: 2,
      });
      expect(await filteredListings(runner, fixture)).toBe(EXPECTED);
      expect(plainDiff(vars)).toBe(plainExpected);
    },
  );

  // Explicit :(glob) magic overrides these two variables, so G′ cannot show them; a plain
  // pathspec without magic shows they are live: '*.ts' lists both files without either.
  it.each([
    ['GIT_GLOB_PATHSPECS', 'c.ts'],
    ['GIT_NOGLOB_PATHSPECS', ''],
  ])(
    '%s alone (a plain unmagicked *.ts lists %j)',
    async (name, plainExpected) => {
      const vars = { [name]: PATHSPEC_VARIABLES[name]! };
      const runner = createGitRunner({
        environment: isolatedEnvironment(vars),
        processorCount: 2,
      });
      expect(await filteredListings(runner, fixture)).toBe(EXPECTED);
      expect(plainUnmagicked({})).toBe('c.ts,sub/d.ts');
      expect(plainUnmagicked(vars)).toBe(plainExpected);
    },
  );

  it('the four pathspec variables together', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(PATHSPEC_VARIABLES),
      processorCount: 2,
    });
    expect(await filteredListings(runner, fixture)).toBe(EXPECTED);
    expect(plainDiff(PATHSPEC_VARIABLES)).toBe('error');
  });

  it('all 22 hostile variables together: the 18 of every suite and the four pathspec variables', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment({
        ...hostile.vars,
        ...PATHSPEC_VARIABLES,
      }),
      processorCount: 2,
    });
    expect(await filteredListings(runner, fixture)).toBe(EXPECTED);
  });

  it('all 22 hostile keys in the repository configuration (runs last: it changes the fixture)', async () => {
    for (const [key, value] of Object.entries(settings.keys)) {
      fixture.repository.run(['config', key, value]);
    }
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    expect(await filteredListings(runner, fixture)).toBe(EXPECTED);
    expect(await renameListings({})).toEqual({
      pinned: 'c.ts,moved.ts',
      plain: 'moved.ts',
    });
  });
});
