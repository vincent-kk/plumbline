import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { HOST_REFUSAL } from '../../constants/refusals';
import type { HostDeps } from '../../types/hostDeps';
import type { HostMessage, HostRefusal } from '../../types/hostMessage';
import type { PageInputs } from '../../types/pageInput';
import type { PageMessage } from '../../types/pageMessage';
import { CHOICE_READERS } from '../messages/choiceReaders';
import { askAboutRun, type RunWord } from './askAboutRun';
import { beginRun } from './beginRun';
import { createFinder, NotTold, type Told } from './createFinder';
import { INPUT_MAKERS } from './inputMakers';
import { isRightChoice } from './isRightChoice';
import type { GoneBranches } from './learnGone';
import type { RepositoryRuns } from './types/repositoryRuns';
import { isGoneThere } from './utils/isGoneThere';
import { operationMessage } from './utils/operationMessage';
import { unsavedIn } from './utils/unsavedIn';

type Post = (message: HostMessage) => void;
type Of<K extends PageMessage['kind']> = Extract<
  PageMessage,
  { readonly kind: K }
>;

/** What is asked about one operation. */
interface Asked<N extends OperationName> {
  readonly request: number;
  readonly graph: number;
  readonly operation: N;
  readonly input: PageInputs[N];
}

/** A preview that the page was told of and did not use yet. */
interface Pending {
  readonly number: number;
  readonly operation: OperationName;
  /** Starts it, or gives why not. */
  start(choice: unknown): HostRefusal | undefined;
}

/** The operations as one page of a repository sees them. */
export interface PageRuns {
  /** Reads what an operation would do, and tells it; or tells why what it names cannot be used. */
  preview(message: Of<'preview'>): Promise<void>;
  run(message: Of<'run'>): void;
  /** Does what was asked for about a run. */
  about(message: Of<RunWord>): Promise<void>;
  /** Tells the step of a run that goes on, and what ended while nobody saw it. */
  tellAgain(): void;
  /**
   * Tells the page of its runs from the time it is seen first, also while it is hidden afterwards. An end that comes
   * before that is kept for the next page when this one never is seen.
   */
  setVisible(isVisible: boolean): void;
  /** The page is closed or shows another repository. A run goes on. */
  close(): void;
}

/** The operations of the window. */
export interface Runs {
  /** @param told - Gives what the page was told last, by which alone it may name things. */
  open(worktree: RepoWorktree, told: () => Told, post: Post): PageRuns;
  /** Gives the branches of a repository that their remotes have no more. Whoever finds one moved takes it out. */
  gone(worktree: RepoWorktree): GoneBranches;
  /** How many go on. */
  count(): number;
  /** Resolves when all that go on now have ended. */
  rest(): Promise<void>;
}

/**
 * Creates it. A run belongs to its repository and not to the page: what was begun is not left halfway because
 * a tab was closed, and its end is told to the next page of the repository.
 */
export function createRuns(
  deps: Pick<HostDeps, 'actions' | 'nextNumber' | 'window'>,
): Runs {
  const { actions, nextNumber, window } = deps;
  /** The ends of those that go on. */
  const going = new Set<Promise<void>>();
  const repositories = new Map<string, RepositoryRuns>();
  const runsOf = ({ commonDir }: RepoWorktree) => {
    const known: RepositoryRuns = repositories.get(commonDir) ?? {
      ...{ late: [], ended: new Map(), gone: new Map() },
    };
    repositories.set(commonDir, known);
    return known;
  };
  const open: Runs['open'] = (worktree, told, post) => {
    const own = runsOf(worktree);
    own.post = post;
    let isClosed = false;
    let wasSeen = false;
    let pending: Pending | undefined;
    /** Counts the previews; only the last one that was asked for can be run. */
    let asked = 0;
    const ask = async <N extends OperationName>(
      request: number,
      operation: N,
      input: Operations[N]['input'],
    ) => {
      pending = undefined;
      const mine = (asked += 1);
      const about = { kind: 'preview', request, operation, input } as const;
      const read = await actions.preview(worktree, operation, input);
      const files = await window.unsavedFiles();
      if (isClosed) {
        return;
      }
      if (!read.ok) {
        post(operationMessage<N>({ ...about, error: read.error.kind }));
        return;
      }
      const preview = read.value;
      if (preview.kind === 'refused') {
        post(operationMessage<N>({ ...about, refusal: preview }));
        return;
      }
      const unsaved = unsavedIn(worktree.root, files);
      const number = nextNumber();
      if (mine === asked) {
        pending = {
          ...{ number, operation },
          start: (given) => {
            const choice = CHOICE_READERS[operation](given)?.value;
            const isRight =
              choice !== undefined && isRightChoice(preview, choice);
            if (!isRight) {
              return HOST_REFUSAL.wrongChoice;
            }
            const ended = beginRun(deps, own, number, preview, choice);
            going.add(ended);
            void ended.then(() => going.delete(ended));
            return undefined;
          },
        };
      }
      post(
        operationMessage<N>({
          ...{ ...about, preview: number, facts: preview.facts },
          ...(unsaved.length > 0 && { unsaved }),
          ...(isGoneThere(preview.facts, own.gone) && { isGoneThere: true }),
        }),
      );
    };
    const makeAndAsk = async <N extends OperationName>({
      graph,
      input,
      operation,
      request,
    }: Asked<N>) => {
      let made: Operations[N]['input'];
      try {
        const known = { ...told(), gone: own.gone };
        made = INPUT_MAKERS[operation](createFinder(known, graph), input);
      } catch (error) {
        if (!(error instanceof NotTold)) {
          throw error;
        }
        post({ kind: 'refused', request, reason: error.reason });
        return;
      }
      await ask(request, operation, made);
    };
    const tellAgain = () => {
      if (own.post !== post) {
        return;
      }
      own.running?.tellStep();
      own.late.splice(0).forEach(post);
    };
    return {
      preview: (message) => makeAndAsk(message),
      run: ({ choice, operation, preview, request }) => {
        const isRight =
          pending?.number === preview && pending.operation === operation;
        const reason = isRight
          ? pending?.start(choice)
          : HOST_REFUSAL.noPreview;
        if (reason === undefined) {
          pending = undefined;
        }
        post(
          reason === undefined
            ? { kind: 'done', request }
            : { kind: 'refused', request, reason },
        );
      },
      about: async (message) => {
        const answer = askAboutRun(own, message, window);
        if (!isClosed) {
          post(answer);
        }
      },
      tellAgain,
      setVisible: (isVisible) => {
        wasSeen ||= isVisible;
        if (isVisible && own.post !== post) {
          own.post = post;
          tellAgain();
        } else if (!wasSeen && own.post === post) {
          own.post = undefined;
        }
      },
      close: () => {
        pending = undefined;
        isClosed = true;
        if (own.post === post) {
          own.post = undefined;
        }
      },
    };
  };
  return {
    open,
    gone: (worktree) => runsOf(worktree).gone,
    count: () => going.size,
    rest: async () => void (await Promise.all(going)),
  };
}
