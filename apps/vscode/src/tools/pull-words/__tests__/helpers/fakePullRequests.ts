import type { Sha } from '@plumbline/core/tools/git';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { PullRequests } from '../../types/pullRequests';

/** Pull requests that know what the test puts in `traces`, and record every call. */
export function fakePullRequests() {
  const traces = new Map<Sha, PullTrace>();
  const calls: unknown[][] = [];
  const knownOnly = new Map<string, readonly Sha[]>();
  const pictures = new Map<Sha, string>();
  const authors = new Map<string, readonly Sha[]>();
  const state = { mayLookUp: true };
  const listeners = new Set<(wt: RepoWorktree) => void>();
  const pullRequests: PullRequests = {
    watch: (view, _wt, commits, details) => {
      calls.push(['watch', view, ...commits]);
      const known = details?.knownOnly ?? [];
      knownOnly.set(view, known);
      authors.set(view, details?.showsAuthors ? [...commits, ...known] : []);
    },
    picture: (_wt, commit) => pictures.get(commit) ?? 'data:the-figure',
    unwatch: (view) => calls.push(['unwatch', view]),
    ask: (_wt, commit) => calls.push(['ask', commit]),
    reopened: (_wt, commit) => calls.push(['reopened', commit]),
    get: (_wt, commit) => traces.get(commit),
    refsChanged: async (wt) => {
      calls.push(['refsChanged', wt.gitDir]);
    },
    mayLookUp: () => state.mayLookUp,
    authSource: () => 'gh',
    onChange: (listener) => {
      listeners.add(listener);
      return { dispose: () => listeners.delete(listener) };
    },
  };
  return {
    pullRequests,
    traces,
    calls,
    /** The commits of each view whose stored answers are enough. */
    knownOnly,
    state,
    /** The pictures that are there; the others are the figure. */
    pictures,
    /** The commits of each view that shows their authors. */
    authors,
    /** Tells the listeners that a trace of the worktree may have changed. */
    changed: (wt: RepoWorktree) =>
      listeners.forEach((listener) => listener(wt)),
  };
}
