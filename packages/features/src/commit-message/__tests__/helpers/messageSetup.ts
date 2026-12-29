import type { GitRunner, Result } from '@plumbline/tools/git';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { writeCommitMessage } from '../../lib/writeCommitMessage';
import type { MessageRequest } from '../../types/commitMessage';

type Settings = MessageRequest['settings'];

/** What a test changes of a request. */
export interface Asked extends Partial<Settings> {
  readonly hint?: string;
  readonly signal?: AbortSignal;
}

/** A repository, and one who writes and keeps what was asked. */
export const messageSetup = (runner: GitRunner = testRunner()) => {
  const repository = TestRepository.create();
  const asked: { instructions: string; text: string }[] = [];
  const now = {
    answer: { ok: true, value: 'Add it' } as Result<string, { kind: 'busy' }>,
    /** What happens while the answer is waited for. */
    meanwhile: (): void => undefined,
  };
  const write = ({ hint = '', signal, ...settings }: Asked = {}) =>
    writeCommitMessage(
      {
        runner,
        write: async (question) => {
          asked.push(question);
          now.meanwhile();
          return now.answer;
        },
      },
      {
        ...{ wt: repository.worktree(), hint },
        settings: {
          ...{ instructions: '', language: 'auto', namesOnly: [] },
          ...settings,
        },
      },
      signal ?? new AbortController().signal,
    );
  /** One part of the last question; empty when it is not there. */
  const part = (name: string) =>
    new RegExp(`<${name}>\n([^]*?)\n</${name}>`).exec(
      asked.at(-1)?.text ?? '',
    )?.[1] ?? '';
  return {
    ...{ asked, now, part, repository, write },
    files: () => part('files').split('\n'),
    /** The lines of each file that were sent, by its name. */
    changes: () =>
      Object.fromEntries(
        part('changes')
          .split(/^=== /m)
          .slice(1)
          .map((block) => {
            const [name = '', ...lines] = block.trimEnd().split('\n');
            return [name, lines];
          }),
      ),
  };
};
