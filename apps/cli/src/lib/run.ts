import { cleanText } from '@plumbline/tools/safe-text';
import { EXIT } from '../constants/exitCodes';
import { COMMITS_MAX } from '../constants/limits';
import { SEE_HELP, USAGE } from '../constants/usage';
import type { PullAnswer, Reason } from '../types/answers';
import type { Command } from '../types/command';
import type { Session } from '../types/session';
import type { Surroundings } from '../types/surroundings';
import { readCommand } from './arguments/readCommand';
import { readLanded } from './landed/readLanded';
import { readPulls } from './pulls/readPulls';
import { openSession } from './session/openSession';
import { landedText } from './texts/landedText';
import { pullsText } from './texts/pullsText';
import { traceText } from './texts/traceText';
import { readTrace } from './trace/readTrace';

const SIGN_IN =
  'GitHub gave no answer for some commits: gh is missing or not signed in, or its account may not see the repository. Run gh auth login, for a GitHub Enterprise server with --hostname, or use --offline.';
const IS_SHALLOW =
  'This clone is shallow: lines can be older than its history, a range can lack commits or have too many, others can be told as absent, and a merge can be a wrong one. git fetch --unshallow gets the rest.';
const IS_CUT = `There are more commits; these are the first ${COMMITS_MAX}, in the order asked and the newest of a range first.`;

/** Answers one command: as a value, as a text for a reader, and with what is known of each pull request in it. */
async function answerOf(session: Session, command: Command, folder: string) {
  switch (command.name) {
    case 'trace': {
      const read = await readTrace(session, command, folder);
      return read.ok
        ? {
            ...{ ok: true as const, value: read.value },
            ...{ text: traceText(read.value), pulls: read.value.groups },
          }
        : read;
    }
    case 'pulls': {
      const read = await readPulls(session, command, folder);
      return read.ok
        ? {
            ...{ ok: true as const, value: read.value },
            ...{ text: pullsText(read.value), pulls: read.value.groups },
          }
        : read;
    }
    case 'landed': {
      const read = await readLanded(session, command, folder);
      return read.ok
        ? {
            ...{ ok: true as const, value: read.value },
            text: landedText(read.value),
            pulls: read.value.commits.map(({ pull }) => pull),
          }
        : read;
    }
  }
}

const isTold = (pulls: readonly PullAnswer[], reason: Reason) =>
  pulls.some(({ why }) => why === reason);

/**
 * Runs the program once.
 * @param words - Its arguments.
 * @returns The code that it ends with.
 */
export async function run(
  words: readonly string[],
  surroundings: Surroundings,
): Promise<number> {
  const { answer, folder, version } = surroundings;
  /** What is told can hold words of the user, such as a name that a file of somebody else gave them. */
  const tell = (text: string) => surroundings.tell(cleanText(text));
  const request = readCommand(words);
  switch (request.kind) {
    case 'help':
      answer(USAGE);
      return EXIT.answered;
    case 'version':
      answer(version);
      return EXIT.answered;
    case 'misused':
      tell(`${request.fault} ${SEE_HELP}`);
      return EXIT.misused;
    case 'command': {
      const { command } = request;
      const session = await openSession(surroundings, command.isOffline);
      if (!session.ok) {
        tell(session.error);
        return EXIT.failed;
      }
      try {
        const read = await answerOf(session.value, command, folder);
        if (!read.ok) {
          tell(read.error);
          return EXIT.failed;
        }
        const { pulls, text, value } = read;
        answer(command.isJson ? JSON.stringify(value) : text);
        if (isTold(pulls, 'auth-required')) tell(SIGN_IN);
        if ('isCut' in value && value.isCut) tell(IS_CUT);
        const isShallow = 'isShallow' in value && value.isShallow;
        if (isShallow || isTold(pulls, 'history-cut')) tell(IS_SHALLOW);
        return EXIT.answered;
      } finally {
        session.value.close();
      }
    }
  }
}
