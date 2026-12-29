import {
  createGitWriter,
  type GitWriterOptions,
} from '#core/tools/git/lib/write/createGitWriter';
import type { WriteEnd, WriteStops } from '#core/tools/git/types/gitWriter';
import type { WriteCall } from '#core/tools/git/types/writeCall';
import { systemKind } from '#core/tools/platform';
import type { TestRepository } from './testRepository';

/** What this machine says of git, or of asking for a password, that no test may hear. */
const OF_MACHINE = /^(?:GIT_|SSH_ASKPASS|VSCODE_)/;

/** The identity and the configuration of a test, as the environment of a user. */
const writerEnvironment = (extra: Record<string, string>) => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !OF_MACHINE.test(name)),
  ),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Synthetic Author',
  GIT_AUTHOR_EMAIL: 'author@example.invalid',
  GIT_COMMITTER_NAME: 'Synthetic Committer',
  GIT_COMMITTER_EMAIL: 'committer@example.invalid',
  ...extra,
});

/** A real writer that no setting of this machine reaches. */
export function testWriter(
  extra: Record<string, string> = {},
  more: Partial<GitWriterOptions> = {},
) {
  const writer = createGitWriter({
    environment: writerEnvironment(extra),
    kind: systemKind(),
    isTrusted: () => true,
    ...more,
  });
  return {
    writer,
    /** Runs one call in a repository that nothing else holds. */
    write: async (
      repository: TestRepository,
      call: WriteCall,
      stops?: WriteStops,
    ): Promise<WriteEnd> => {
      const held = await writer.hold(repository.worktree(), (one) =>
        one(call, stops),
      );
      if (!held.held) {
        throw new Error('the repository is held');
      }
      return held.value;
    },
  };
}
