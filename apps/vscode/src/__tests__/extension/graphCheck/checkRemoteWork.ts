// How the graph of a window follows a branch and its remote: what a terminal does with them, and a branch that is gone there.
import * as assert from 'node:assert/strict';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { until, type Message, type openGraph } from './openGraph';

type Page = Awaited<ReturnType<typeof openGraph>>;

/** Waits until the page was told so of the branch that is checked out. */
const standing = (page: Page, ahead: number, behind: number) =>
  until(
    `a distance of ${ahead} and ${behind}`,
    () => {
      const distance = page.last('refs')?.distance;
      const { ahead: own, behind: theirs } = (distance ?? {}) as Partial<
        Record<'ahead' | 'behind', number>
      >;
      return (own === ahead && theirs === behind) || undefined;
    },
    page.heard,
  );

/** Previews an operation, runs it and gives its end. */
async function press(page: Page, operation: string, input: object) {
  const { preview } = await page.ask('preview', { operation, input });
  page.heard.length = 0;
  page.say('run', { operation, preview, choice: {} });
  const end = await until(
    `the end of ${operation}`,
    () => page.last('run-ended'),
    page.heard,
  );
  return end.answer as Message;
}

/**
 * Checks it on a remote beside the repository, which is as before afterwards.
 * @param page - It is seen, and shows a graph of three commits.
 */
export async function checkRemoteWork(
  page: Page,
  repository: TestRepository,
): Promise<void> {
  const before = repository.head();
  const branch = repository.text(['branch', '--show-current']);
  const address = repository.sibling('server.git');
  repository.run(['init', '-q', '--bare', '-b', branch, address]);
  const server = repository.adopt('server.git');
  repository.run(['remote', 'add', 'origin', address]);
  repository.run(['push', '-q', '-u', 'origin', branch]);
  await standing(page, 0, 0);
  repository.run(['clone', '-q', address, repository.sibling('other')]);
  const other = repository.adopt('other');
  other.write('theirs.txt', '1');
  other.commit('Theirs');
  other.run(['push', '-q']);

  repository.run(['fetch', '-q']);
  await standing(page, 0, 1);
  repository.run(['pull', '-q', '--ff-only']);
  await standing(page, 0, 0);
  await page.whole(4);
  repository.write('own.txt', '1');
  repository.commit('Own');
  await standing(page, 1, 0);
  await page.whole(5);
  repository.run(['push', '-q']);
  await standing(page, 0, 0);

  // A press is answered by a graph that is read, also when nothing is new.
  page.heard.length = 0;
  await page.ask('refresh');
  await page.whole(5);

  server.run(['update-ref', '-d', `refs/heads/${branch}`]);
  const ref = `refs/remotes/origin/${branch}`;
  const pulled = await press(page, 'pull', {});
  assert.equal(pulled.kind, 'done');
  const { gone } = pulled.done as { readonly gone?: Message };
  assert.equal(gone?.ref, ref);
  const told = await until(
    'that the branch is gone',
    () => page.heard.findLast((one) => one.goneUpstream === ref),
    page.heard,
  );
  assert.equal(told.distance, undefined);
  const { commit } = gone;
  const removed = await press(page, 'forget-remote-branch', { ref, commit });
  assert.deepEqual(removed, { kind: 'done', done: { removed: commit } });

  repository.run(['remote', 'remove', 'origin']);
  repository.run(['reset', '-q', '--hard', before]);
  await page.whole(3);
}
