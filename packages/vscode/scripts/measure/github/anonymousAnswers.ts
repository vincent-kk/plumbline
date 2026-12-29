import type { ReviewedPull } from '#vscode/__tests__/extension/reviewAnswers';
import type {
  FakeAnswer,
  SeenRequest,
} from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';

/** The requests the fake GitHub says are left. */
const LEFT = 40;

/**
 * Answers a rehearsed question without a sign-in, as GitHub's REST does.
 * @returns The answer; one that carries a token is refused, so that a rehearsal shows it.
 */
export function anonymousAnswers(
  { path, headers }: SeenRequest,
  pulls: readonly ReviewedPull[],
): FakeAnswer {
  if (headers.authorization !== undefined) {
    return { status: 401 };
  }
  if (path === '/rate_limit') {
    const core = { remaining: LEFT, reset: 2_000_000_000 };
    return { body: { resources: { core } } };
  }
  const pull = pulls.find(({ number }) => path.endsWith(`/pulls/${number}`));
  return pull === undefined
    ? { status: 404 }
    : {
        body: {
          number: pull.number,
          title: `Work ${pull.number}`,
          state: 'open',
          merged: false,
          base: { ref: 'main', sha: pull.base },
          head: { sha: pull.head },
          changed_files: pull.files,
          additions: pull.additions,
          deletions: pull.deletions,
        },
      };
}
