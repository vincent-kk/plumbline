// filid:contract AC-git-environment
import { describe, expect, it } from 'vitest';
import { scrubEnvironment } from '../lib/invocation/scrubEnvironment';

describe('scrubEnvironment', () => {
  const inherited = {
    PATH: '/usr/bin:/bin',
    HOME: '/home/someone',
    GIT_DIR: '/elsewhere/.git',
    GIT_WORK_TREE: '/elsewhere',
    GIT_CONFIG_PARAMETERS: "'core.pager'='less'",
    GIT_SOMETHING_NEW: '1',
    GIT_CONFIG_GLOBAL: '/tmp/global.gitconfig',
    GIT_CONFIG_SYSTEM: '/tmp/system.gitconfig',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '1',
    LANG: 'fr_FR.UTF-8',
    LANGUAGE: 'fr',
    LC_ALL: 'fr_FR.UTF-8',
    UNSET: undefined,
  };

  it('removes every GIT_* variable except the three that choose configuration files', () => {
    const scrubbed = scrubEnvironment(inherited);
    expect(
      Object.keys(scrubbed)
        .filter((name) => name.startsWith('GIT_'))
        .sort(),
    ).toEqual([
      'GIT_CONFIG_GLOBAL',
      'GIT_CONFIG_NOSYSTEM',
      'GIT_CONFIG_SYSTEM',
      'GIT_OPTIONAL_LOCKS',
      'GIT_TERMINAL_PROMPT',
    ]);
    expect(scrubbed.GIT_CONFIG_GLOBAL).toBe('/tmp/global.gitconfig');
  });

  it('removes LANG and LANGUAGE and sets the pinned variables over inherited values', () => {
    const scrubbed = scrubEnvironment(inherited);
    expect(scrubbed.LANG).toBeUndefined();
    expect(scrubbed.LANGUAGE).toBeUndefined();
    expect(scrubbed.LC_ALL).toBe('C');
    expect(scrubbed.GIT_TERMINAL_PROMPT).toBe('0');
    expect(scrubbed.GIT_OPTIONAL_LOCKS).toBe('0');
  });

  it('takes a name in small letters for the same on Windows alone, where git does so too', () => {
    const small = {
      git_dir: '/elsewhere/.git',
      git_index_file: '/elsewhere/index',
      Git_Work_Tree: '/elsewhere',
      git_config_global: '/tmp/global.gitconfig',
      lang: 'fr_FR.UTF-8',
      lc_all: 'fr_FR.UTF-8',
      Path: 'C:\\bin',
    };
    expect(scrubEnvironment(small, 'windows')).toEqual({
      git_config_global: '/tmp/global.gitconfig',
      Path: 'C:\\bin',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      LC_ALL: 'C',
    });
    expect(scrubEnvironment(small, 'linux')).toMatchObject(small);
  });

  it('keeps other variables, drops undefined ones and leaves the input unchanged', () => {
    const copy = { ...inherited };
    const scrubbed = scrubEnvironment(inherited);
    expect(scrubbed.PATH).toBe('/usr/bin:/bin');
    expect(scrubbed.HOME).toBe('/home/someone');
    expect('UNSET' in scrubbed).toBe(false);
    expect(inherited).toEqual(copy);
  });
});
