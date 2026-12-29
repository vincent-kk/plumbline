import * as fs from 'node:fs';
import * as path from 'node:path';
import { createGitRunner } from '#core/tools/git/lib/runner/createGitRunner';
import { isolatedEnvironment } from '#core/__tests__/helpers/isolatedEnvironment';
import type { BlameObservation } from './blameObservation';
import { changeBetween, type Change } from './changeBetween';
import { productKey } from './productKey';
import type { HostileEvent, Pass } from './hostileEvents';
import type { HostileSettings } from './hostileSettings';
import { observePinned } from './observePinned';
import { observeUnpinned } from './observeUnpinned';

/** What one hostile event did to the pinned and the plain blame. */
export interface HostileAssessment {
  readonly before: BlameObservation;
  readonly after: BlameObservation;
  /** Change of the pinned blame through the invocation layer. */
  readonly pinned: Change;
  /** Change of the plain `git blame` control run. */
  readonly control: Change;
  /** Whether the cache key of the product changed. */
  readonly keyChanged: boolean;
  /** Whether the pinned output changed outside the author and committer lines. */
  readonly nonIdentityChanged: boolean;
}

/**
 * Blames the event's subject before and after the event, pinned and plain. In the
 * global pass the "after" runs read the hostile global configuration file.
 *
 * @returns The observations and their changes; the subject is disposed.
 */
export async function assessHostileEvent(
  event: HostileEvent,
  pass: Pass,
  settings: HostileSettings,
): Promise<HostileAssessment> {
  const subject = event.build();
  try {
    const { repository, file } = subject;
    const revision = repository.head();
    const hostileEnv: Record<string, string> =
      pass === 'global' ? { GIT_CONFIG_GLOBAL: settings.globalConfig } : {};
    const clean = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 4,
    });
    const hostile = createGitRunner({
      environment: isolatedEnvironment(hostileEnv),
      processorCount: 4,
    });
    const gitDir = path.join(repository.root, '.git');

    const before = await observePinned(clean, repository.root, revision, file);
    const controlBefore = observeUnpinned(repository, revision, file);
    const keyBefore = await productKey(
      clean,
      repository.root,
      gitDir,
      revision,
      file,
    );
    // The hostile global file names .git-blame-ignore-revs; an empty one keeps the plain
    // control run from failing, so the control shows what each other key does.
    const ignoreFile = path.join(repository.root, '.git-blame-ignore-revs');
    if (pass === 'global' && !fs.existsSync(ignoreFile)) {
      fs.writeFileSync(ignoreFile, '');
    }
    event.apply(subject, pass, settings);
    const after = await observePinned(hostile, repository.root, revision, file);
    const controlAfter = observeUnpinned(
      repository,
      revision,
      file,
      hostileEnv,
    );
    const keyAfter = await productKey(
      hostile,
      repository.root,
      gitDir,
      revision,
      file,
    );

    return {
      before,
      after,
      pinned: changeBetween(before, after),
      control: changeBetween(controlBefore, controlAfter),
      keyChanged: keyBefore !== keyAfter,
      nonIdentityChanged: !(
        'nonIdentity' in before &&
        'nonIdentity' in after &&
        before.nonIdentity === after.nonIdentity
      ),
    };
  } finally {
    subject.dispose();
  }
}
