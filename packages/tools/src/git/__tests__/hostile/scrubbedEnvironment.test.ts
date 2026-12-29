// filid:contract AC-git-hostile-environment
import * as crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildInvocation } from '../../lib/invocation/buildInvocation';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { baseRepository, type BaseRepository } from './helpers/baseRepository';
import { blameMapping } from './helpers/blameMapping';
import {
  hostileEnvironment,
  HOSTILE_VARIABLE_ROWS,
  type HostileEnvironment,
} from './helpers/hostileEnvironment';
import {
  hostileSettings,
  type HostileSettings,
} from './helpers/hostileSettings';

/** A shorter removal list, there only to show what it would miss. */
const SHORT_REMOVAL_LIST = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_NAMESPACE',
  'GIT_CEILING_DIRECTORIES',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_LITERAL_PATHSPECS',
  'GIT_GLOB_PATHSPECS',
  'GIT_NOGLOB_PATHSPECS',
  'GIT_ICASE_PATHSPECS',
  'GIT_EXTERNAL_DIFF',
  'GIT_PAGER',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
];
/** Variables the removal list missed and that changed results (card `git-3`). */
const MISSED_BY_REMOVAL_LIST = [
  'GIT_SHALLOW_FILE',
  'GIT_GRAFT_FILE',
  'GIT_COMMON_DIR',
  'ALL',
];

/**
 * Rows whose variables change the pinned key, mapping or bytes when nothing is scrubbed
 * (observed on git 2.56.1). The other rows are defensive: their variables showed no effect
 * on these calls even unscrubbed, so those rows cannot fail and record that fact.
 */
const EFFECT_WITHOUT_SCRUB = [
  'GIT_DIR',
  'GIT_GRAFT_FILE',
  'GIT_SHALLOW_FILE',
  'GIT_COMMON_DIR',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'ALL',
];

const sha1 = (bytes: Uint8Array) =>
  crypto.createHash('sha1').update(bytes).digest('hex');

describe('pinned key and blame under hostile GIT_* variables', () => {
  let base: BaseRepository;
  let settings: HostileSettings;
  let hostile: HostileEnvironment;
  beforeAll(() => {
    base = baseRepository();
    settings = hostileSettings();
    hostile = hostileEnvironment(base, settings);
  });
  afterAll(() => {
    hostile.dispose();
    settings.dispose();
    base.repository.dispose();
  });

  /** Key, mapping hash and bytes hash of F and U at c5, through the invocation layer. */
  const observeLayer = async (
    environment: Record<string, string | undefined>,
  ) => {
    const runner = createGitRunner({ environment, processorCount: 4 });
    const root = base.repository.root;
    const rows: string[] = [];
    for (const file of ['F', 'U']) {
      const key = await runner.run({ root }, [
        'rev-list',
        '-1',
        base.commits.c5,
        '--',
        file,
      ]);
      const blame = await runner.run({ root }, [
        'blame',
        '--porcelain',
        base.commits.c5,
        '--',
        file,
      ]);
      rows.push(
        `${file} key=${key.ok ? Buffer.from(key.value).toString().trim() : key.error.kind}` +
          ` map=${blame.ok ? sha1(Buffer.from(blameMapping(Buffer.from(blame.value)))) : blame.error.kind}` +
          ` bytes=${blame.ok ? sha1(blame.value) : '-'}`,
      );
    }
    return rows.join('\n');
  };

  /** The same observation with the pinned arguments, removing only `removal` instead of scrubbing. */
  const observeWithoutScrub = (
    names: readonly string[],
    removal: readonly string[],
  ) => {
    const env: Record<string, string> = {
      GIT_OPTIONAL_LOCKS: '0',
      LC_ALL: 'C',
      GIT_TERMINAL_PROMPT: '0',
    };
    for (const name of names) {
      if (!removal.includes(name)) {
        env[name] = hostile.vars[name]!;
      }
    }
    const rows: string[] = [];
    for (const file of ['F', 'U']) {
      const key = base.repository.run(
        buildInvocation(['rev-list', '-1', base.commits.c5, '--', file], {}),
        { env, allowFail: true },
      );
      const blame = base.repository.run(
        buildInvocation(
          ['blame', '--porcelain', base.commits.c5, '--', file],
          {},
        ),
        { env, allowFail: true },
      );
      rows.push(
        `${file} key=${key.code === 0 ? key.stdout.toString().trim() : 'fatal'}` +
          ` map=${blame.code === 0 ? sha1(Buffer.from(blameMapping(blame.stdout))) : 'fatal'}` +
          ` bytes=${blame.code === 0 ? sha1(blame.stdout) : '-'}`,
      );
    }
    return rows.join('\n');
  };

  it('in small letters, which Windows takes for the same names', async () => {
    const small = Object.fromEntries(
      hostile.groups
        .get('ALL')!
        .map((name) => [name.toLowerCase(), hostile.vars[name]!]),
    );
    expect(await observeLayer(isolatedEnvironment(small))).toBe(
      await observeLayer(isolatedEnvironment()),
    );
  });

  it.each(HOSTILE_VARIABLE_ROWS)('%s', async (label) => {
    const names = hostile.groups.get(label)!;
    const clean = await observeLayer(isolatedEnvironment());
    expect(clean).not.toMatch(/key=[a-z-]+ |map=[a-z-]+ |bytes=-/);
    const hostileVars = Object.fromEntries(
      names.map((name) => [name, hostile.vars[name]!]),
    );
    expect(await observeLayer(isolatedEnvironment(hostileVars)), label).toBe(
      clean,
    );
    expect(
      observeWithoutScrub(names, SHORT_REMOVAL_LIST) !== clean,
      `${label} under a shorter removal list`,
    ).toBe(MISSED_BY_REMOVAL_LIST.includes(label));
    expect(
      observeWithoutScrub(names, []) !== clean,
      `${label} without any scrub`,
    ).toBe(EFFECT_WITHOUT_SCRUB.includes(label));
  });
});
