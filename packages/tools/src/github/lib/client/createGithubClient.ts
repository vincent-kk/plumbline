import type { ApiAddresses } from '../../constants/api';
import { QUESTION } from '../../constants/questions';
import { WRITE_REST_MS } from '../../constants/writing';
import type { ApiHost, BuiltInSignIn, GhOptions } from '../../types/auth';
import type { PullPart } from '../../types/openedPull';
import type { GithubClient, Question, RequestEnd } from '../../types/pulls';
import type { GithubRepository } from '../../types/remote';
import { createTokenMemory } from '../auth/createTokenMemory';
import { isSignedInTo } from '../auth/isSignedInTo';
import { askPullMarks } from '../reviewer/list/askPullMarks';
import { askPulls } from '../reviewer/list/askPulls';
import { askMorePull } from '../reviewer/opened/askMorePull';
import { askOpenedPull } from '../reviewer/opened/askOpenedPull';
import { openWriting } from '../writing/openWriting';
import { apiAddresses } from './apiAddresses';
import { askGraphql } from './askGraphql';
import { askNumbers } from './askNumbers';
import { askRest } from './askRest';
import { createSender } from './createSender';
import type { Endpoint } from './endpoint';
import type { AnsweredEnd } from './sendOnce';
import { sendWithToken, type Ask } from './sendWithToken';

/** What a client needs from outside. */
export interface GithubClientOptions {
  readonly gh: GhOptions;
  readonly builtIn: BuiltInSignIn;
  /** The `gh` account the user named for a host (card `gh-4`). */
  readonly accountOf: (host: string) => string | undefined;
  /** Replaces the documented API addresses; only for a test server on this machine. */
  readonly addressesOf?: (api: ApiHost) => ApiAddresses;
  /** Replaces the rest between two requests that write; only for a test. */
  readonly writeRestMs?: number;
  /** Called once per request with what the log may hold. */
  readonly onRequestEnd?: (end: RequestEnd) => void;
}

/**
 * Creates the GitHub client of cards `gh-3` to `gh-11`: one token memory and one sender, for
 * github.com and every registered Enterprise host.
 * @returns The client; it reads no token and opens no connection before the first lookup.
 */
export function createGithubClient(options: GithubClientOptions): GithubClient {
  const { gh, builtIn, accountOf, addressesOf = apiAddresses } = options;
  const tokens = createTokenMemory(gh, builtIn, accountOf);
  const sender = createSender();
  /** What the server of a host was found not to know. */
  const unknown = new Map<string, Set<PullPart>>();
  const unknownOf = (host: string) => {
    const parts = unknown.get(host) ?? new Set();
    unknown.set(host, parts);
    return parts;
  };
  const tell = (question: Question) => (end: AnsweredEnd) =>
    options.onRequestEnd?.({ question, ...end });
  const askHost =
    (api: ApiHost, question: Question): Ask =>
    (request, stop, read) =>
      sendWithToken(
        ...([sender, tokens, api, request, stop] as const),
        (response, sendSame) =>
          read(response, (next, readNext) =>
            sendSame(next, readNext, tell(QUESTION.write)),
          ),
        tell(question),
      );
  const endpointOf = (
    question: Question,
    repository: GithubRepository,
  ): Endpoint => ({
    ask: askHost(repository, question),
    addresses: addressesOf(repository),
    repository,
  });
  return {
    pullsOfCommit: (repository, commit, stop) =>
      askRest(endpointOf(QUESTION.pullsOfCommit, repository), commit, stop),
    pullsOfCommits: (repository, commits, stop) =>
      askGraphql(
        endpointOf(QUESTION.pullsOfCommits, repository),
        commits,
        stop,
      ),
    pullsByNumber: (repository, numbers, stop) =>
      askNumbers(endpointOf(QUESTION.pullsByNumber, repository), numbers, stop),
    pulls: (repository, kind, after, signal) =>
      askPulls(endpointOf(QUESTION.pulls, repository), kind, after, signal),
    pullMarks: (repository, numbers, signal, parts) =>
      askPullMarks(
        endpointOf(QUESTION.pullMarks, repository),
        numbers,
        signal,
        parts,
      ),
    openedPull: (repository, number, signal) =>
      askOpenedPull(
        endpointOf(QUESTION.openedPull, repository),
        number,
        unknownOf(repository.host),
        signal,
      ),
    morePull: (repository, number, next, signal) =>
      askMorePull(
        endpointOf(QUESTION.morePull, repository),
        number,
        next,
        signal,
      ),
    openWriting: (repository, number, author) =>
      openWriting(
        endpointOf(QUESTION.openWriting, repository),
        number,
        author,
        options.writeRestMs ?? WRITE_REST_MS,
      ),
    authSource: tokens.sourceOf,
    isSignedInTo: (host) => isSignedInTo(tokens, host),
    signIn: async (api) => (await tokens.signIn(api))?.source,
    forgetTokens: tokens.forget,
    sessionsChanged: tokens.sessionsChanged,
    retryMissingTokens: tokens.retryMissing,
    dispose: () => {
      sender.dispose();
      tokens.forget();
    },
  };
}
