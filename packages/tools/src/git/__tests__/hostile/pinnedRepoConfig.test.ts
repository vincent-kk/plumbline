// filid:contract AC-git-hostile-repo-config
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGitRunner } from '../../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { assessHostileEvent } from './helpers/assessHostileEvent';
import { baseRepository } from './helpers/baseRepository';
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

describe('pinned blame under hostile repository configuration', () => {
  let settings: HostileSettings;
  beforeAll(() => {
    settings = hostileSettings();
  });
  afterAll(() => settings.dispose());

  it.each(HOSTILE_EVENTS.map((event) => [event.name, event] as const))(
    '%s',
    async (_name, event) => {
      const assessment = await assessHostileEvent(event, 'repo', settings);
      expect(assessment.control).toBe(event.control.repo);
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
        environment: isolatedEnvironment(),
        processorCount: 2,
      });
      const { repository } = subject;
      const revision = repository.head();
      const ignoreFile = writeOutsideFile(subject, `${subject.reformat}\n`);
      const gitDir = path.join(repository.root, '.git');
      repository.run(['config', 'blame.markIgnoredLines', 'false']);
      repository.run(['config', 'blame.markUnblamableLines', 'false']);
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

  it('legacyGrafts: an info/grafts file changes the mapping and the key', async () => {
    const { repository, commits } = baseRepository();
    try {
      const runner = createGitRunner({
        environment: isolatedEnvironment(),
        processorCount: 2,
      });
      const gitDir = path.join(repository.root, '.git');
      const before = await observePinned(
        runner,
        repository.root,
        commits.c5,
        'F',
      );
      const keyBefore = await productKey(
        runner,
        repository.root,
        gitDir,
        commits.c5,
        'F',
      );
      fs.mkdirSync(path.join(gitDir, 'info'), { recursive: true });
      fs.writeFileSync(
        path.join(gitDir, 'info', 'grafts'),
        `${commits.c4} ${commits.c1}\n`,
      );
      const after = await observePinned(
        runner,
        repository.root,
        commits.c5,
        'F',
      );
      expect(changeBetween(before, after)).toBe('mapping');
      expect(
        await productKey(runner, repository.root, gitDir, commits.c5, 'F'),
      ).not.toBe(keyBefore);
    } finally {
      repository.dispose();
    }
  });
});
