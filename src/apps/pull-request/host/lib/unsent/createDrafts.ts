import type { UnsentDraft, UnsentOwner } from '../../types/unsent';
import type { UnsentWork } from './createUnsent';
import { plainText } from './plainText';
import { hasWords, NO_WORDS } from './words';

/** How long nobody writes before what was written goes to the disk. */
const PAUSE_MS = 500;

/** What the user writes into the forms of reviews, before and after it is on the disk. */
export interface Drafts {
  /** What a form holds: the last that was written here, or else what is on the disk. */
  of(owner: UnsentOwner): UnsentDraft | undefined;
  /** Takes what a form holds now. It is written down after a pause. */
  say(owner: UnsentOwner, draft: UnsentDraft): void;
  /**
   * Writes down now what is not yet. It fails when something was not written, which stays known, after all of it was tried.
   * @param owner - Whose form alone is written; every one when it is missing.
   */
  flush(owner?: UnsentOwner): Promise<void>;
}

/** What a form holds, and whose it is. */
interface SaidDraft {
  readonly owner: UnsentOwner;
  readonly draft: UnsentDraft;
  /**
   * The texts that the disk can have and this window knows of: the one that the form began with, and what was written since.
   * Any other is of another window. They go with the draft once that is on the disk.
   */
  readonly held: Set<string>;
}

/**
 * Creates it over the unsent work.
 * @param onLate - Called with a write after a pause that failed.
 * @param onReplaced - Called with the text of another window, which nobody here has seen, before it is written over.
 */
export function createDrafts(
  unsent: Pick<UnsentWork, 'add' | 'cameSince' | 'of' | 'readCounted'>,
  onLate: () => void,
  onReplaced: (body: string) => void,
): Drafts {
  /** What is not on the disk yet. One is let go of only after it was written, and not when another text took its place. */
  const said = new Map<string, SaidDraft>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Whose form cannot be written. The user is told once of each, and again only after it could be. */
  const late = new Set<string>();
  /** Tells of the text of another window, once. */
  const tell = (held: Set<string>, other: string) => {
    const text = plainText(other);
    if (text !== '' && !held.has(text)) {
      onReplaced(other);
      held.add(text);
    }
  };
  /** Another window can have written between the read and this write, whose text stands before the own one then. */
  const lookBack = async (
    { held, owner }: SaidDraft,
    body: string,
    lines: number,
  ) => {
    // The text is on the disk by now, and not to be able to look once more takes nothing from that.
    const since = await unsent.cameSince(owner, lines).catch(() => []);
    const drafts = since.flatMap((one) => (one.op === 'draft' ? [one] : []));
    const own = plainText(body);
    const at = drafts.findLastIndex((one) => plainText(one.body) === own);
    drafts.slice(0, Math.max(at, 0)).forEach((one) => {
      if (plainText(one.body) !== own) {
        tell(held, one.body);
      }
    });
  };
  const write = async (key: string, one: SaidDraft) => {
    const { body, verdict } = one.draft;
    const { held } = one;
    try {
      const read = await unsent.readCounted(one.owner);
      const { draft: kept = NO_WORDS } = read.unsent;
      if (plainText(kept.body) !== plainText(body)) {
        tell(held, kept.body);
      }
      await unsent.add(one.owner, [{ op: 'draft', verdict, body }]);
      held.add(plainText(body));
      await lookBack(one, body, read.lines);
    } catch (error) {
      late.add(key);
      throw error;
    }
    late.delete(key);
    if (said.get(key) === one) {
      said.delete(key);
    }
  };
  const flush: Drafts['flush'] = async (owner) => {
    const only = owner && JSON.stringify(owner);
    if (only === undefined) {
      clearTimeout(timer);
    }
    const due = [...said].filter(([key]) => (only ?? key) === key);
    const ends = await Promise.allSettled(due.map((one) => write(...one)));
    const failed = ends.find((end) => end.status === 'rejected');
    if (failed !== undefined) {
      throw failed.reason;
    }
  };
  return {
    of: (owner) => {
      const { draft = unsent.of(owner).draft } =
        said.get(JSON.stringify(owner)) ?? {};
      return hasWords(draft) ? draft : undefined;
    },
    say: (owner, draft) => {
      const key = JSON.stringify(owner);
      const { draft: shown = NO_WORDS } = unsent.of(owner);
      const held = said.get(key)?.held ?? new Set([plainText(shown.body)]);
      said.set(key, { owner, draft, held });
      clearTimeout(timer);
      timer = setTimeout(() => {
        const before = new Set(late);
        flush().catch(() => {
          if ([...late].some((one) => !before.has(one))) {
            onLate();
          }
        });
      }, PAUSE_MS);
    },
    flush,
  };
}
