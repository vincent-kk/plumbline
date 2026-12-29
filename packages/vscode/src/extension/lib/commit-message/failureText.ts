import type { ModelFailure } from '@plumbline/core/tools/text-model';
import type { writeCommitMessage } from '@plumbline/core/features/commit-message';
import {
  KEY_PLACE,
  MESSAGE_TEXT,
  PROVIDER_NAME,
} from '../../constants/commitMessage';
import type { Writer } from './modelOf';

type Written = Awaited<ReturnType<typeof writeCommitMessage<ModelFailure>>>;

/** Why there is no message. */
export type WriteFailure = Extract<Written, { ok: false }>['error'];

/** Puts the words of the one who was asked after ours, if there are some. */
const withWords = (text: string, words: string) =>
  words === '' ? text : `${text} ${words}`;

/** Tells why there is no message; nothing when the user stopped it. */
export function failureText(
  failure: WriteFailure,
  writer: Writer,
): string | undefined {
  const { failure: text } = MESSAGE_TEXT;
  const name = PROVIDER_NAME[writer];
  switch (failure.kind) {
    case 'cancelled':
      return undefined;
    case 'no-changes':
      return text.noChanges;
    case 'conflicts':
      return text.conflicts;
    case 'git':
      return text.git;
    case 'empty-answer':
      return text.emptyAnswer;
    case 'long-answer':
      return text.longAnswer;
    case 'not-found':
      return `${name} ${text.notFound}`;
    case 'signed-out':
      return `${name} ${text.signedOut}`;
    case 'other-provider':
      return `${name} ${text.otherProvider}`;
    case 'uses-key':
      return `${name} ${text.usesKey}`;
    case 'has-tools':
      return `${name} ${text.hasTools}`;
    case 'no-answer':
      return `${name} ${text.noAnswer}`;
    case 'limited':
      return withWords(
        `${name} ${KEY_PLACE[writer] ? text.limitedKey : text.limited}`,
        failure.words,
      );
    case 'key-refused':
      return `${name} ${text.keyRefused}`;
    case 'unknown-model':
      return `${name} ${text.unknownModel}`;
    case 'refused-effort':
      return withWords(`${name} ${text.refusedEffort}`, failure.words);
    case 'unreachable':
      return `${name} ${text.unreachable} (${failure.code})`;
    case 'failed':
      return withWords(`${name} ${text.failed}`, failure.words);
  }
}
