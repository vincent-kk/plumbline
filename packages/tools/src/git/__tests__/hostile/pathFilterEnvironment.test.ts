// filid:contract AC-git-hostile-path-filter-environment
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildPathFilteredInvocation } from '../../lib/pathFilter/buildPathFilteredInvocation';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import {
  hostileEnvironment,
  HOSTILE_VARIABLE_ROWS,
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
  LIST_LOG,
  pathFilterFixture,
  type PathFilterFixture,
} from './helpers/pathFilterFixture';

/**
 * Rows whose variables change the G′ listings when nothing is scrubbed (observed on
 * git 2.56.1). The other rows are defensive: unscrubbed, their variables showed no effect
 * on these listings, so those rows cannot fail and record that fact.
 */
const EFFECT_WITHOUT_SCRUB = ['GIT_DIR', 'GIT_COMMON_DIR', 'ALL'];

describe('path-filter listings under hostile GIT_* variables', () => {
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

  it.each(HOSTILE_VARIABLE_ROWS)('%s', async (label) => {
    const clean = await filteredListings(
      createGitRunner({
        environment: isolatedEnvironment(),
        processorCount: 2,
      }),
      fixture,
    );
    expect(clean).toBe('diff=c.ts,sub/d.ts; log=c.ts,sub/d.ts');
    const vars = Object.fromEntries(
      hostile.groups.get(label)!.map((name) => [name, hostile.vars[name]!]),
    );
    const runner = createGitRunner({
      environment: isolatedEnvironment(vars),
      processorCount: 2,
    });
    expect(await filteredListings(runner, fixture)).toBe(clean);
    expect(
      unscrubbedListings(vars) !== clean,
      `${label} without any scrub`,
    ).toBe(EFFECT_WITHOUT_SCRUB.includes(label));
  });

  /** The same G′ listings run by a plain git with `vars` and no scrub. */
  const unscrubbedListings = (vars: Readonly<Record<string, string>>) => {
    const list = (args: string[]) => {
      const outcome = fixture.repository.run(
        buildPathFilteredInvocation(args, CARD_FILTER, {}),
        { env: vars, allowFail: true },
      );
      return outcome.code === 0
        ? outcome.stdout.toString().split('\0').filter(Boolean).sort().join(',')
        : 'fatal';
    };
    return `diff=${list([...LIST_DIFF, fixture.added, fixture.changed])}; log=${list([...LIST_LOG, `${fixture.added}..${fixture.changed}`])}`;
  };
});
