// filid:contract AC-git-hostile-global-config
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { assessHostileEvent } from './helpers/assessHostileEvent';
import { changeBetween } from './helpers/changeBetween';
import { productKey } from './helpers/productKey';
import { HOSTILE_EVENTS } from './helpers/hostileEvents';
import {
  hostileSettings,
  type HostileSettings,
} from './helpers/hostileSettings';
import { observePinned } from './helpers/observePinned';
import { reformattedSubject } from './helpers/reformattedSubject';
import { writeOutsideFile } from './helpers/writeOutsideFile';

describe('pinned blame under a hostile global configuration file', () => {
  let settings: HostileSettings;
  beforeAll(() => {
    settings = hostileSettings();
  });
  afterAll(() => settings.dispose());

  it.each(HOSTILE_EVENTS.map((event) => [event.name, event] as const))(
    '%s',
    async (_name, event) => {
      const assessment = await assessHostileEvent(event, 'global', settings);
      expect(assessment.control).toBe(event.control.global);
      if (event.allowed) {
        expect(assessment.pinned).toBe('mapping');
        expect(assessment.keyChanged).toBe(true);
      } else {
        expect(['none', 'bytes']).toContain(assessment.pinned);
        expect(assessment.nonIdentityChanged).toBe(false);
      }
    },
  );

  it('explicitIgnoreRevsFile: a caller-supplied ignore file changes the mapping and the key and marks the lines it moved', async () => {
    const subject = reformattedSubject();
    try {
      const runner = createGitRunner({
        environment: isolatedEnvironment({
          GIT_CONFIG_GLOBAL: settings.globalConfig,
        }),
        processorCount: 2,
      });
      const { repository } = subject;
      const revision = repository.head();
      const ignoreFile = writeOutsideFile(subject, `${subject.reformat}\n`);
      const gitDir = path.join(repository.root, '.git');
      const before = await observePinned(
        runner,
        repository.root,
        revision,
        'F',
      );
      const after = await observePinned(
        runner,
        repository.root,
        revision,
        'F',
        ['--ignore-revs-file', ignoreFile],
      );
      expect(changeBetween(before, after)).toBe('mapping');
      expect('nonIdentity' in after && after.nonIdentity.split('\n')).toContain(
        'ignored',
      );
      expect(
        await productKey(
          runner,
          repository.root,
          gitDir,
          revision,
          'F',
          ignoreFile,
        ),
      ).not.toBe(
        await productKey(runner, repository.root, gitDir, revision, 'F'),
      );
    } finally {
      subject.dispose();
    }
  });
});
