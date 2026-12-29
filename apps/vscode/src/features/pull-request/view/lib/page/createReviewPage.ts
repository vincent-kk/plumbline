import type { ToHost, ToPage } from '#vscode/features/pull-request/host';
import type { PageParts, Shape, Sized } from '../../types/reviewing';
import {
  createPressHold,
  createScrollHold,
} from '#vscode/tools/page-kit/elements';
import { createPageModel } from '../model/createPageModel';
import { arrivalAfter } from '../model/arrivalAfter';
import { branchLine } from '../words/branchLine';
import { createAnnouncer } from './createAnnouncer';
import {
  createRowsInSight,
  type FillList,
  type LongList,
  type RowsInSight,
} from './createRowsInSight';
import { drawBody, drawHead } from './drawAbout';
import { drawChanges } from './drawChanges';
import { drawCommits } from './drawCommits';
import { drawFinish } from './drawFinish';
import { drawPicking } from './drawPicking';
import { keepPlace } from './keepPlace';
import { moveInRows } from './moveInRows';
import { pullRows, readTabStops, setTabStops } from './tabStops';

/** What VS Code keeps for the page while it is away: how the user set it up. The words of a review are the host's. */
export interface Kept {
  readonly isBodyFolded?: boolean;
  /** The heights that the user chose, in pixels. */
  readonly heights?: Readonly<Partial<Record<Sized, number | undefined>>>;
  /** The ids of the pull requests whose form is open. */
  readonly finishing?: readonly string[];
}

/** What the page is made with. */
export interface ReviewPageNeeds {
  /** The element that it is drawn into. */
  readonly page: HTMLElement;
  readonly say: (message: ToHost) => void;
  /** Gives the time in Unix seconds. */
  readonly now: () => number;
  readonly memory: {
    get(): Kept;
    set(kept: Kept): void;
  };
}

/** The page of the reviewer. */
export interface ReviewPage {
  take(message: ToPage): void;
}

const SIZED = ['preview', 'description', 'commits'] as const;
/** Two presses within this time open the pull request, as in every list of VS Code. */
const DOUBLE_MS = 450;
/** The keys of the two buttons beside `Changes`, from anywhere but a field. */
const STEPS: Readonly<Record<string, string>> = {
  '[': 'arrow-up',
  ']': 'arrow-down',
};

/** Creates it. It draws nothing before it is told of a step, and all of a step after each message and each press. */
export function createReviewPage({
  memory,
  now,
  page,
  say,
}: ReviewPageNeeds): ReviewPage {
  const model = createPageModel();
  const keep = (next: Kept) => memory.set({ ...memory.get(), ...next });
  /** The id of the pull request that `shape` is about. */
  let key = '';
  let last = { number: 0, at: 0 };
  /** When its line was first drawn after the branch of the pull request was checked out, for the light that it shows. */
  let arrivedAt = -Infinity;
  /** The branch was checked out, and its line is not drawn yet, as during a scroll. */
  let isArriving = false;
  const announce = createAnnouncer(page);
  /** Notes whether the branch was just checked out or left, before the model forgets what was told before. */
  const noteArrival = (message: ToPage) => {
    const arrival = arrivalAfter(message, model);
    if (arrival === 'ends') {
      arrivedAt = -Infinity;
      isArriving = false;
      // The same words are heard again only after others.
      announce('');
    } else if (arrival === 'begins' && message.kind === 'branch') {
      isArriving = true;
      const { label, words = '' } = branchLine(message) ?? {};
      announce(`${words} ${label?.name ?? ''}`);
    }
  };
  const newShape = (): Shape => {
    const { finishing = [], isBodyFolded = false } = memory.get();
    return {
      ...{ isBodyFolded, isChangesFolded: false, isCommitsFolded: false },
      ...{ foldedFolders: new Set(), isFinishing: finishing.includes(key) },
    };
  };
  let shape = newShape();
  const remember = () => {
    const { isBodyFolded, isFinishing } = shape;
    const others = (memory.get().finishing ?? []).filter((one) => one !== key);
    const finishing = isFinishing ? [...others, key] : others;
    keep({ isBodyFolded, finishing });
  };
  /** Every height is set on the page, so that a new drawing does not lose it while an edge is held. */
  const showHeights = () =>
    SIZED.forEach((part) => {
      const height = memory.get().heights?.[part];
      page.style.setProperty(
        `--${part}`,
        height === undefined ? null : `${height}px`,
      );
    });
  const parts: PageParts = {
    ...{ model, say, now, redraw: () => draw() },
    size: (part, height) => {
      keep({ heights: { ...memory.get().heights, [part]: height } });
      showHeights();
    },
  };
  const onPull = (pressed: number, at: number) => {
    const isSecond = last.number === pressed && at - last.at < DOUBLE_MS;
    last = { number: pressed, at };
    model.preview(pressed);
    say({ kind: isSecond ? 'start' : 'preview', number: pressed });
    draw();
  };
  const longLists = new Map<LongList, RowsInSight>();
  const fill: FillList = (list, space, rows) =>
    longLists.set(list, createRowsInSight(space, rows));
  const drawStep = (): readonly HTMLElement[] => {
    const { list, pull, step } = model;
    longLists.clear();
    if (step === 'pull' && pull !== undefined) {
      const msSinceArrival = () => performance.now() - arrivedAt;
      const reviewing = { ...parts, pull, shape, msSinceArrival };
      const middle = document.createElement('div');
      middle.className = 'scroll parts';
      middle.append(
        ...drawBody(reviewing),
        ...drawCommits(reviewing, fill),
        ...drawChanges(reviewing, fill),
      );
      return [drawHead(reviewing), middle, drawFinish(reviewing)];
    }
    return list === undefined ? [] : drawPicking(list, parts, onPull);
  };
  /** A letter is being put together from several keys, which a new field would end halfway. */
  let isComposing = false;
  let isDue = false;
  /** Draws what no press of the user changed, at once or when the press or the scroll is over that it would end. */
  const drawWhenFree = () => {
    if (isPressing() || isScrolling()) {
      isDue = true;
    } else if (model.step !== undefined) {
      draw();
    }
  };
  /** Draws what had to wait, once nothing keeps it. */
  const drawDue = () => {
    if (isDue) {
      drawWhenFree();
    }
  };
  // Before the other: a press on a scroll bar is over at its first scroll, which has to be known as one by then.
  const isScrolling = createScrollHold(drawDue);
  const isPressing = createPressHold(drawDue);
  let whenAgain: ReturnType<typeof setTimeout> | undefined;
  /** Draws once more at the time from which a review can be sent again. */
  const awaitAgain = () => {
    clearTimeout(whenAgain);
    const seconds = (model.ended?.again ?? 0) - now();
    if (seconds > 0) {
      whenAgain = setTimeout(drawWhenFree, seconds * 1000);
    }
  };
  const draw = () => {
    isDue = isComposing;
    if (isComposing) {
      return;
    }
    const before = performance.now();
    if (isArriving) {
      arrivedAt = before;
      isArriving = false;
    }
    keepPlace(page, longLists, () => {
      page.className = model.step === 'pull' ? 'reviewing' : 'picking';
      page.replaceChildren(...drawStep());
    });
    if (model.step === 'pull') {
      remember();
    }
    awaitAgain();
    // The scenes' check reads how long a drawing took.
    page.dataset.drawnMs = (performance.now() - before).toFixed(1);
  };

  showHeights();
  moveInRows(page, {
    places: () => pullRows(page).map(() => ({ level: 0 })),
    placeOf: (one) => pullRows(page).findIndex((row) => row === one),
    focus: (place) => pullRows(page)[place]?.focus(),
  });
  page.addEventListener('focusin', () => setTabStops(page, readTabStops(page)));
  page.addEventListener('compositionstart', () => {
    isComposing = true;
  });
  page.addEventListener('compositionend', () => {
    isComposing = false;
    // The field gets the letter after this.
    setTimeout(drawDue);
  });
  window.addEventListener('keydown', ({ key, target }) => {
    const name = STEPS[key];
    const isField =
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;
    if (name !== undefined && !isField) {
      page.querySelector<HTMLElement>(`[data-key=${name}]`)?.click();
    }
  });
  return {
    take: (message) => {
      noteArrival(message);
      model.take(message);
      if (message.kind === 'pull') {
        const { id } = message.pull.about;
        if (id !== key) {
          key = id;
          shape = newShape();
        }
      }
      if (message.kind === 'sent' && message.left === 0) {
        shape.isFinishing = false;
      }
      drawWhenFree();
    },
  };
}
