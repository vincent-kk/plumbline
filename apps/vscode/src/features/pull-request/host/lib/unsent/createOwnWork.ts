import type { Sha } from '@plumbline/core/tools/git';
import type { OpenedPull } from '@plumbline/core/tools/github';
import type { OpenState, Place } from '../../types/review';
import type {
  Unsent,
  UnsentDraft,
  UnsentFiles,
  UnsentOperation,
  UnsentOwner,
} from '../../types/unsent';
import { KEPT } from '../../constants/kept';
import { keepLast } from '../keepLast';
import { countUnsent } from './countUnsent';
import { createDrafts } from './createDrafts';
import { createUnsent } from './createUnsent';
import { NOTHING_UNSENT } from './foldUnsent';
import { tickOperations } from './tickOperations';
import { ticksToDrop } from './ticksToDrop';

/** A comment that the user wrote, before it is kept. */
export interface WrittenComment {
  readonly path: string;
  readonly line: number;
  readonly startLine?: number;
  readonly body: string;
}

/** What the user did with pull requests and did not send. */
export interface OwnWork {
  /** What waits for the pull request that is shown. */
  waiting(open: OpenState): Unsent;
  /** Names the pull request and the account that its work belongs to, whatever worktree it is read in. */
  nameOf(open: OpenState): string | undefined;
  /** The files whose tick fell because they changed, by path. */
  changed(open: OpenState): ReadonlySet<string>;
  /** Counts what waits for a pull request of a list. */
  countOf(place: Place, login: string, number: number): number;
  /** Reads what waits for the pull requests of a list. */
  readCounts(
    place: Place,
    login: string,
    numbers: readonly number[],
  ): Promise<void>;
  /**
   * Reads what waits for one, which another window can have added to.
   * @param opened - The answer of GitHub that has just come; what is read now can be judged by it.
   */
  read(place: Place, opened: OpenedPull): Promise<void>;
  /**
   * Tells which commit is to be read: the one that comments wait for, since their lines are counted in it, else the head.
   */
  headOf(place: Place, opened: OpenedPull): Sha;
  /** Lets go of the ticks that need not be sent or must not. It fails once for the same ones when that was not written. */
  settle(open: OpenState): Promise<void>;
  /** Marks files as read or not. It fails when that was not written. */
  tick(
    open: OpenState,
    paths: readonly string[],
    isViewed: boolean,
  ): Promise<void>;
  /**
   * Keeps a comment on the commit that is read. It fails when that was not written.
   * @returns Whether it was kept; not when comments wait for another commit, as another window can have written.
   */
  comment(open: OpenState, written: WrittenComment): Promise<boolean>;
  /** Deletes a comment that waits. It fails when that was not written. */
  drop(open: OpenState, id: string): Promise<void>;
  /** Takes what the form of a review holds. It is on the disk after a pause, or after `flush`. */
  say(open: OpenState, draft: UnsentDraft): void;
  /** Writes the forms down that are not yet. It fails when that was not written. */
  flush(): Promise<void>;
  /**
   * Writes the forms down and reads again what waits for the pull request that is shown. It fails when the disk does.
   */
  reread(open: OpenState): Promise<Unsent>;
  /** Writes down what becomes of it while it is sent. It fails when that was not written. */
  note(open: OpenState, operations: readonly UnsentOperation[]): Promise<void>;
}

const ownerOf = (
  { repository: { host, owner, repo } }: Place,
  number: number,
  login: string,
): UnsentOwner => ({
  // GitHub knows no difference between large and small letters here, and two remotes can write them otherwise.
  ...{ host: host.toLowerCase(), owner: owner.toLowerCase() },
  ...{ repo: repo.toLowerCase(), number, login: login.toLowerCase() },
});

/** The commit to read: the one that comments wait for, else the head. */
const commitToRead = ({ comments }: Unsent, { facts }: OpenedPull): Sha =>
  comments[0]?.commit ?? facts.head;

/**
 * Creates it over the files that keep it.
 * @param onChange - Called when something else waits.
 * @param onLate - Called when a form could not be written down after a pause.
 * @param onReplaced - Called with the text of a form of another window, which nobody here has seen and which is written over.
 */
export function createOwnWork(
  files: UnsentFiles,
  onChange: () => void,
  onLate: () => void,
  onReplaced: (body: string) => void,
): OwnWork {
  const unsent = createUnsent(files);
  const drafts = createDrafts(unsent, onLate, onReplaced);
  /** The ticks that fell in this window, by what they belonged to; none is empty. */
  const fallen = new Map<string, ReadonlySet<string>>();
  /**
   * What was read right after the last answer, with what was ticked in this window since, and the head by that answer, by
   * the owner.
   */
  const judgeable = new Map<
    string,
    { readonly head: Sha; readonly ticks: Unsent['ticks'] }
  >();
  const ownerIn = ({ number, opened, place }: OpenState) =>
    opened && ownerOf(place, number, opened.viewer);
  /** Lets go of what is to be judged and waits no more: one that is made anew is another one. */
  const forgetGone = (owner: UnsentOwner) => {
    const key = JSON.stringify(owner);
    const read = judgeable.get(key);
    if (read !== undefined) {
      const { ticks: now } = unsent.of(owner);
      const ticks = new Map(
        [...read.ticks].filter(([path, { blob, isViewed }]) => {
          const one = now.get(path);
          return one?.blob === blob && one.isViewed === isViewed;
        }),
      );
      judgeable.set(key, { ...read, ticks });
    }
  };
  const fallenOf = (owner: UnsentOwner): ReadonlySet<string> =>
    fallen.get(JSON.stringify(owner)) ?? new Set();
  const waiting: OwnWork['waiting'] = (open) => {
    const owner = ownerIn(open);
    return owner
      ? { ...unsent.of(owner), draft: drafts.of(owner) }
      : NOTHING_UNSENT;
  };
  let isSettling = false;
  /** The ticks that could not be let go, so that the same ones are not told at every change. */
  let unsettled = '';
  return {
    waiting,
    nameOf: (open) => {
      const owner = ownerIn(open);
      return owner && JSON.stringify(owner);
    },
    changed: (open) => {
      const owner = ownerIn(open);
      return owner ? fallenOf(owner) : new Set();
    },
    countOf: (place, login, number) => {
      const owner = ownerOf(place, number, login);
      return countUnsent({ ...unsent.of(owner), draft: drafts.of(owner) });
    },
    readCounts: async (place, login, numbers) => {
      const owners = numbers.map((number) => ownerOf(place, number, login));
      // A row says nothing of what cannot be read; to open the pull request tells of it.
      await Promise.allSettled(owners.map((owner) => unsent.look(owner)));
      owners.forEach(forgetGone);
      onChange();
    },
    read: async (place, { facts, viewer }) => {
      const owner = ownerOf(place, facts.number, viewer);
      const { ticks } = await unsent.read(owner);
      const now = { head: facts.head, ticks };
      keepLast(judgeable, JSON.stringify(owner), now, KEPT.pulls);
    },
    headOf: (place, opened) => {
      const owner = ownerOf(place, opened.facts.number, opened.viewer);
      return commitToRead(unsent.of(owner), opened);
    },
    settle: async (open) => {
      const { diff, opened } = open;
      const owner = ownerIn(open);
      if (diff === undefined || !opened || !owner || isSettling) {
        return;
      }
      const { head } = opened.facts;
      const read = judgeable.get(JSON.stringify(owner));
      if (diff.facts.head !== head || read?.head !== head) {
        return;
      }
      // One of the same content that was made since is judged alike.
      const ticks = [...unsent.of(owner).ticks].filter(
        ([path, { blob, isViewed }]) => {
          const one = read.ticks.get(path);
          return one?.blob === blob && one.isViewed === isViewed;
        },
      );
      const { changed, settled } = ticksToDrop(ticks, diff.files, opened);
      const dropped = new Set([...changed, ...settled]);
      const operations = ticks
        .filter(([path]) => dropped.has(path))
        .map(([path, was]) => ({ op: 'untick', path, was }) as const);
      const words = JSON.stringify([owner, head, operations]);
      if (operations.length === 0 || words === unsettled) {
        return;
      }
      isSettling = true;
      try {
        if (changed.length > 0) {
          const all = new Set([...fallenOf(owner), ...changed]);
          keepLast(fallen, JSON.stringify(owner), all, KEPT.fallen);
        }
        await unsent.add(owner, operations);
        forgetGone(owner);
        unsettled = '';
      } catch (error) {
        unsettled = words;
        throw error;
      } finally {
        isSettling = false;
      }
      onChange();
    },
    tick: async (open, paths, isViewed) => {
      const { diff, opened } = open;
      const owner = ownerIn(open);
      if (diff === undefined || !opened || !owner) {
        return;
      }
      const { ticks: before } = unsent.of(owner);
      await unsent.read(owner);
      forgetGone(owner);
      // A second press can come before the first one is written.
      await unsent.add(owner, (now) =>
        tickOperations(now, diff.files, opened, paths, isViewed, before),
      );
      const key = JSON.stringify(owner);
      const left = [...fallenOf(owner)].filter((one) => !paths.includes(one));
      if (left.length > 0) {
        fallen.set(key, new Set(left));
      } else {
        fallen.delete(key);
      }
      const read = judgeable.get(key);
      if (read !== undefined) {
        const pressed = new Set(paths);
        const others = [...read.ticks].filter(([path]) => !pressed.has(path));
        // One that the last answer agrees with would be let go by it, before the next one comes.
        const ticked = [...unsent.of(owner).ticks].filter(
          ([path, one]) =>
            pressed.has(path) &&
            (opened.viewed.get(path) === 'viewed') !== one.isViewed,
        );
        const ticks = new Map([...others, ...ticked]);
        judgeable.set(key, { ...read, ticks });
      }
      onChange();
    },
    comment: async (open, written) => {
      const owner = ownerIn(open);
      const commit = open.diff?.facts.head;
      if (owner === undefined || commit === undefined) {
        return false;
      }
      const { comments } = await unsent.read(owner);
      forgetGone(owner);
      if (comments.some((one) => one.commit !== commit)) {
        onChange();
        return false;
      }
      const id = crypto.randomUUID();
      await unsent.add(owner, [{ op: 'comment', ...written, id, commit }]);
      onChange();
      return true;
    },
    drop: async (open, id) => {
      const owner = ownerIn(open);
      if (owner !== undefined) {
        await unsent.add(owner, [{ op: 'drop', id }]);
        onChange();
      }
    },
    say: (open, draft) => {
      const owner = ownerIn(open);
      if (owner !== undefined) {
        drafts.say(owner, draft);
      }
    },
    flush: () => drafts.flush(),
    reread: async (open) => {
      const owner = ownerIn(open);
      if (owner === undefined) {
        return NOTHING_UNSENT;
      }
      await drafts.flush(owner);
      await unsent.read(owner);
      forgetGone(owner);
      onChange();
      return waiting(open);
    },
    note: async (open, operations) => {
      const owner = ownerIn(open);
      if (owner !== undefined) {
        await unsent.add(owner, operations);
        forgetGone(owner);
        onChange();
      }
    },
  };
}
