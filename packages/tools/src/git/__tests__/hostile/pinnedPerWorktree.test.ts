// filid:contract AC-git-hostile-per-worktree
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { baseRepository } from './helpers/baseRepository';
import { changeBetween } from './helpers/changeBetween';
import { fileText } from './helpers/fileText';
import type { Pass } from './helpers/hostileEvents';
import {
  hostileSettings,
  type HostileSettings,
} from './helpers/hostileSettings';
import { numberedLines } from './helpers/numberedLines';
import { observePinned } from './helpers/observePinned';
import { observeUnpinned } from './helpers/observeUnpinned';
import { setHostileConfig } from './helpers/setHostileConfig';

describe('pinned blame across worktrees with their own files', () => {
  let settings: HostileSettings;
  beforeAll(() => {
    settings = hostileSettings();
  });
  afterAll(() => settings.dispose());

  it.each<Pass>(['repo', 'global'])(
    '%s pass: a linked worktree with its own .mailmap and ignore file maps like the main worktree',
    async (pass) => {
      const { repository, commits } = baseRepository();
      try {
        repository.run(['branch', 'other']);
        repository.run([
          'worktree',
          'add',
          '-q',
          repository.sibling('linked'),
          'other',
        ]);
        const linked = repository.adopt('linked');
        linked.write(
          'U',
          fileText(numberedLines('u'), { 7: 'c3 7', 1: 'other 1' }),
        );
        linked.commit('o1 edit U 1');
        setHostileConfig({ repository, file: 'F', dispose: () => {} }, pass, {
          'blame.ignoreRevsFile': '.git-blame-ignore-revs',
        });
        repository.write(
          '.git-blame-ignore-revs',
          '# main worktree: nothing ignored\n',
        );
        linked.write('.git-blame-ignore-revs', `${commits.c4}\n`);
        linked.write(
          '.mailmap',
          'Linked Worktree <linked@example.invalid> <author@example.invalid>\n',
        );
        const hostileEnv: Record<string, string> =
          pass === 'global' ? { GIT_CONFIG_GLOBAL: settings.globalConfig } : {};
        const runner = createGitRunner({
          environment: isolatedEnvironment(hostileEnv),
          processorCount: 2,
        });
        const main = await observePinned(runner, repository.root, 'HEAD', 'F');
        const other = await observePinned(runner, linked.root, 'HEAD', 'F');
        expect(['none', 'bytes']).toContain(changeBetween(main, other));
        const controlMain = observeUnpinned(
          repository,
          'HEAD',
          'F',
          hostileEnv,
        );
        const controlLinked = observeUnpinned(linked, 'HEAD', 'F', hostileEnv);
        expect(changeBetween(controlMain, controlLinked)).toBe('mapping');
      } finally {
        repository.dispose();
      }
    },
  );
});
