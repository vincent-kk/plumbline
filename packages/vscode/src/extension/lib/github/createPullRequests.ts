import * as vscode from 'vscode';
import type { CommitInfoReader } from '@plumbline/core/tools/blame-engine';
import type { CacheStore } from '@plumbline/core/tools/cache-store';
import type { GitRunner } from '@plumbline/core/tools/git';
import {
  createGithubClient,
  registeredHosts,
  type RequestEnd,
} from '@plumbline/core/tools/github';
import { requestBytes } from '@plumbline/core/tools/https-request';
import type { PullRequests } from '#vscode/tools/pull-words';
import { createPullTracer } from '@plumbline/core/tools/pr-trace';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { GithubSettings } from '../settings/readGithubSettings';
import { PUBLIC_HOST } from '../../constants/github';
import { apiHostOf } from './apiHostOf';
import { connectionFor, type GhSurroundings } from './connectionFor';
import { createHostWarning } from './createHostWarning';
import type { ReviewOptions } from '../review/createReview';
import { readMails } from './readMails';
import { signInToGithub } from './signInToGithub';
import { withPictures } from './withPictures';

/** VS Code's sign-ins whose change may give or take a token. */
const SIGN_IN_PROVIDERS: readonly string[] = ['github', 'github-enterprise'];

/** What the pull requests are looked up with. */
export interface PullRequestsOptions extends GhSurroundings {
  readonly runner: GitRunner;
  readonly store: CacheStore;
  /** Read at every use, so that a changed setting applies at once. */
  readonly settings: () => GithubSettings;
  /** Whether the pull requests of the commits on the screen are looked up without a request. */
  readonly mayLookUp: () => boolean;
  /** Tells who wrote a commit, by whom its picture is found. */
  readonly commits: CommitInfoReader;
  /** Whether the user wants the pictures of authors. */
  readonly showsPictures: () => boolean;
  readonly isTest: boolean;
  readonly nowSeconds: () => number;
  readonly onRequestEnd: (end: RequestEnd) => void;
}

/** The pull requests of the lenses, and what the extension drives on them. */
export interface PullRequestsControls extends vscode.Disposable {
  readonly pullRequests: PullRequests;
  /** The questions of the reviewer, each asked because the user pressed something. */
  readonly reviewClient: ReviewOptions['client'];
  /** Names the registered hosts that cannot be used, once. */
  warnOfHosts(): void;
  /** Looks everything up again after the settings about GitHub changed. */
  settingsChanged(): void;
  /** Follows a change of `mayLookUp`; the tokens stay. */
  mayLookUpChanged(): void;
  /** Runs the sign-in command. */
  signIn(): Promise<void>;
  /** How often `gh` was started. */
  ghStarts(): number;
}

/**
 * Joins the GitHub client and the tracer. Neither reads a token, starts `gh` or sends a
 * request before a view shows a commit.
 */
export function createPullRequests(
  options: PullRequestsOptions,
): PullRequestsControls {
  const { settings, isTest } = options;
  let ghStarts = 0;
  const { gh, ...connection } = connectionFor(isTest, options);
  const client = createGithubClient({
    ...connection,
    gh: { ...gh, onStart: () => (ghStarts += 1) },
    accountOf: (host) => settings().accountOf(host),
    onRequestEnd: options.onRequestEnd,
  });
  const listeners = new Set<(wt: RepoWorktree) => void>();
  const tell = (wt: RepoWorktree) =>
    listeners.forEach((listener) => listener(wt));
  const mails = readMails(options.commits);
  const tracer = createPullTracer({
    runner: options.runner,
    store: options.store,
    client,
    hosts: () => settings().hosts,
    mayAsk: options.mayLookUp,
    mailReader: () => (options.showsPictures() ? mails : undefined),
    nowSeconds: options.nowSeconds,
    onChange: (wt) => {
      pictures.addressesChanged();
      tell(wt);
    },
  });
  const pictures = withPictures(tracer, {
    request: requestBytes,
    // A window test names no host, so that it reaches no real server.
    hosts: () =>
      isTest
        ? []
        : [
            PUBLIC_HOST,
            ...registeredHosts(settings().hosts.enterpriseHosts).hosts,
          ].map(apiHostOf),
    isWanted: options.showsPictures,
    nowSeconds: options.nowSeconds,
    onLoaded: tell,
  });
  const warn = createHostWarning();
  const warnOfHosts = () => warn(settings().hosts.enterpriseHosts);
  const sessions = vscode.authentication.onDidChangeSessions(({ provider }) => {
    if (SIGN_IN_PROVIDERS.includes(provider.id)) {
      client.sessionsChanged();
      tracer.forget();
    }
  });
  /** The user may have signed in with `gh` in a terminal, which nothing tells. */
  const asUser = () => {
    client.retryMissingTokens();
    return client;
  };
  return {
    reviewClient: {
      pulls: (...asked) => asUser().pulls(...asked),
      openedPull: (...asked) => asUser().openedPull(...asked),
      openWriting: (...asked) => asUser().openWriting(...asked),
      ...{ morePull: client.morePull, pullMarks: client.pullMarks },
    },
    pullRequests: {
      ...{ watch: pictures.watch, unwatch: pictures.unwatch },
      ask: (wt, commit) => {
        asUser();
        tracer.ask(wt, commit);
      },
      reopened: (wt, commit) => {
        asUser();
        tracer.reopened(wt, commit);
      },
      mayLookUp: options.mayLookUp,
      get: tracer.get,
      picture: pictures.picture,
      refsChanged: tracer.refsChanged,
      authSource: (host) => client.authSource(apiHostOf(host)),
      onChange: (listener) => {
        listeners.add(listener);
        return { dispose: () => listeners.delete(listener) };
      },
    },
    warnOfHosts,
    settingsChanged: () => {
      warnOfHosts();
      client.forgetTokens();
      tracer.forget();
    },
    mayLookUpChanged: tracer.forget,
    signIn: async () => {
      await signInToGithub(client, settings().hosts.enterpriseHosts);
      client.retryMissingTokens();
      tracer.forget();
    },
    ghStarts: () => ghStarts,
    dispose: () => {
      sessions.dispose();
      pictures.dispose();
      tracer.dispose();
      client.dispose();
    },
  };
}
