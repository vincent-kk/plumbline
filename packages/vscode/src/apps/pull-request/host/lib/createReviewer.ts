import * as vscode from 'vscode';
import { webAddress } from '@plumbline/core/tools/safe-text';
import { pullUrl, type PullListKind } from '@plumbline/core/tools/github';
import type { PageWay } from '#vscode/tools/revisions';
import { HAS_FILES_CONTEXT_KEY } from '../constants/views';
import type { OpenState, Place } from '../types/review';
import type { ReviewDependencies } from '../types/reviewDependencies';
import type { ToHost } from '../types/toHost';
import type { ToPage } from '../types/toPage';
import { choosePlace } from './entries/choosePlace';
import { createBranchSwitch } from './branch/createBranchSwitch';
import { createCommenting, type Commenting } from './comments/createCommenting';
import { createEntries, type Entries } from './entries/createEntries';
import { giveBack } from './giveBack';
import { createOpener } from './open/createOpener';
import { openAllChanges } from './open/all/openAllChanges';
import { openOtherFiles } from './open/all/openOtherFiles';
import { createSending } from './send/createSending';
import { tellArrival } from './send/tellArrival';
import { createOpenPull } from './state/createOpenPull';
import { pullName } from './state/pullName';
import { createPullList } from './state/createPullList';
import { createForm } from './view/createForm';
import { createReviewView } from './view/createReviewView';
import { createTelling, type Telling } from './view/createTelling';
import { filesShown } from './view/shown/filesShown';
import { listShown } from './view/shown/listShown';
import { pullShown } from './view/shown/pullShown';
import { unsentShown } from './view/shown/unsentShown';
import { tellUser } from './tellUser';
import { countUnsent } from './unsent/countUnsent';
import { createOwnWork } from './unsent/createOwnWork';
import { nothingWaits } from './unsent/nothingWaits';
import { REVIEW_TEXT } from '../constants/presentation';

/** The reviewer's view and what the extension drives on it. */
export interface Reviewer extends Entries, vscode.Disposable {
  /**
   * Asks again for the list, or for the pull request that is read.
   * @returns Whether all of it was read; not when another one was opened meanwhile.
   */
  refresh(): Promise<boolean>;
  /**
   * Opens the files that are shown in one editor.
   * @param beforeOpening - Is waited for right before that, and hears of how many.
   * @returns Whether it was opened.
   */
  openAll(beforeOpening?: (files: number) => Promise<void>): Promise<boolean>;
  /**
   * Opens the files before or after those of a tab that has only some, in its place.
   * @param asked - Its address, which VS Code gives with a press of a button there.
   * @param beforeOpening - Is waited for right before that, and hears of how many.
   * @returns Whether they were opened.
   */
  openOtherFiles(
    way: PageWay,
    asked: unknown,
    beforeOpening?: (files: number) => Promise<void>,
  ): Promise<boolean>;
  /** Leaves the comments out of the comparison in front, and of each that is opened from then on. */
  compareWithoutComments(): Promise<void>;
  /** Turns that off, and goes back to the comparison itself unless that is in front. */
  compareWithComments(): Promise<void>;
  /** Opens the file on the disk from either. */
  openComparedFile(): Promise<void>;
  /** Keeps what the user wrote in a box beside a comparison. */
  readonly addComment: Commenting['add'];
  /** Deletes a comment that was not sent, which VS Code gives with a press of its button. */
  readonly deleteComment: Commenting['remove'];
  /** Applies the filters again after a change of the settings. */
  filtersChanged(): Promise<void>;
  /** Tells the page that `filesView` says something else. */
  filesViewChanged(): void;
  /** Does what a press in the page asks. */
  hear(message: ToHost): Promise<void>;
  /** What the page was told last, by the kind of message, for tests. */
  shown(): ReturnType<Telling['last']>;
  /** Writes down what the user wrote and is not on the disk yet; called before the window ends. */
  flush(): Promise<void>;
}

/** The list of a view that the user opened. */
const FIRST_LIST: PullListKind = { whose: 'requested', state: 'open' };

const openAddress = async (address: string) => {
  await vscode.env.openExternal(vscode.Uri.parse(address, true));
};

/**
 * Creates the reviewer: a list with one pull request beside it, and then the files of one. GitHub is asked for a press,
 * and for the first list once the view is seen.
 */
export function createReviewer(deps: ReviewDependencies): Reviewer {
  let step: 'list' | 'pull' = 'list';
  /** The pull request beside the list is to be read as soon as it is known. */
  let isToStart = false;
  /** What the window was told of it; one that outlived an extension host can hold what that one said. */
  let hasFiles: boolean | undefined;
  const telling = createTelling((message) => view.post(message));
  const filesView = (): ToPage => ({
    ...{ kind: 'files-view', filesView: deps.filesView() },
  });
  const messages = (): readonly ToPage[] => {
    const open = pull.state();
    if (step === 'list' || open?.opened === undefined) {
      const { place, viewer } = list.state();
      const unsentOf = (number: number) =>
        place && viewer ? work.countOf(place, viewer, number) : 0;
      const ofOpen = open ? countUnsent(work.waiting(open)) : 0;
      const shown = listShown(list.state(), open, unsentOf, ofOpen);
      return [filesView(), { kind: 'list', list: shown }];
    }
    const waiting = work.waiting(open);
    const filters = deps.filters(open.place.worktree);
    const files = filesShown(
      open,
      filters,
      pull.filtersOn(),
      work.changed(open),
    );
    const inFront = opener.inFront(open) ?? { of: open.of };
    return [
      filesView(),
      { kind: 'pull', pull: pullShown(open.opened, open, waiting) },
      branch.told(open),
      form.told(open),
      ...(files ? [files] : []),
      unsentShown(waiting),
      { kind: 'sending', isOn: sending.isSending(open) },
      { kind: 'opened', ...inFront },
    ];
  };
  const tell = () => {
    branch.follow(step === 'pull' ? pull.state() : undefined);
    telling.tell(messages());
    const { judged } = pull.state() ?? {};
    const isNow = step === 'pull' && (judged?.visible.length ?? 0) > 0;
    if (isNow !== hasFiles) {
      hasFiles = isNow;
      void vscode.commands.executeCommand(
        ...(['setContext', HAS_FILES_CONTEXT_KEY, isNow] as const),
      );
    }
  };
  /** Goes to a step. The page forgets the other one, so all of this one is told. */
  const goTo = (next: typeof step) => {
    if (step !== next) {
      step = next;
      telling.forget();
    }
    tell();
  };
  const startIfKnown = async () => {
    if (isToStart && pull.state()?.opened !== undefined) {
      isToStart = false;
      goTo('pull');
      await pull.start();
    }
  };
  /** Does what writes on this machine, and tells when it failed. The page is told again what holds then. */
  const keeping = async (act: () => Promise<void>) => {
    try {
      await act();
    } catch {
      tellUser(REVIEW_TEXT.notKept);
      telling.forget();
      tell();
    }
  };
  const work = createOwnWork(
    deps.unsent,
    () => {
      tell();
      commenting.update();
    },
    () => tellUser(REVIEW_TEXT.formNotKept),
    (body) => void giveBack(REVIEW_TEXT.replacing, body),
  );
  const form = createForm(work);
  const list = createPullList(deps, tell, work.readCounts);
  const onPullChanged = () => {
    tell();
    commenting.update();
    const open = pull.state();
    if (open !== undefined) {
      void keeping(() => work.settle(open));
    }
    void startIfKnown();
  };
  const pull = createOpenPull(deps, work, onPullChanged, (name) => {
    const target = sending.target();
    return target !== undefined && pullName(target) === name;
  });
  const commenting = createCommenting(
    deps,
    work,
    () => pull.state(),
    () => void pull.start(),
    (open) => opener.isOfOther(open),
  );
  const branch = createBranchSwitch(deps, () => tell());
  const opener = createOpener(deps, tell, commenting.follow);
  const sending = createSending({ deps, work, learn: pull.learn }, tell);
  const isShown = (open: OpenState) => {
    const now = pull.state();
    return now !== undefined && work.nameOf(now) === work.nameOf(open);
  };
  /** Whether the page of a pull request is seen and can hear. */
  const isPageOf = (open: OpenState) =>
    isShown(open) && step === 'pull' && view.isSeen();
  /** Sends the review, and then shows what GitHub has by now. */
  const send = async (open: OpenState) => {
    const sent = await sending.send(open, form.seen());
    if (sent === undefined) {
      return;
    }
    form.know(open);
    const { end, isBehind } = sent;
    if (isPageOf(open)) {
      telling.forget('sent');
      telling.tell([{ kind: 'sent', ...end }]);
    } else if (end.told !== undefined) {
      // No page is there to say it.
      tellUser(end.told.text);
    } else {
      tellArrival(open.number, end);
    }
    if (isShown(open)) {
      await (isBehind ? pull.renew() : pull.start());
    }
  };
  /** Checks out the branch of the pull request, or what was before. */
  const switchBranch = async (
    open: OpenState,
    act: Extract<ToHost, { kind: 'branch' }>['act'],
  ) => {
    const told = await branch.press(open, act);
    if (told !== undefined && !isPageOf(open)) {
      tellUser(told.text);
    }
  };
  /** Shows a pull request beside the list, and goes on to its files when it is to be read. */
  const show = async (place: Place, number: number, isRead: boolean) => {
    isToStart = false;
    goTo('list');
    isToStart = isRead;
    await pull.open(place, number);
  };
  const showList = async (kind: PullListKind, other?: Place['worktree']) => {
    isToStart = false;
    pull.close();
    goTo('list');
    await list.show(kind, other);
  };
  /** Asks for the list around a pull request that was opened from elsewhere, before anybody asked for one. */
  const listAround = async () => {
    const open = pull.state();
    if (open !== undefined && list.state().kind === undefined) {
      list.choose(open.place);
      await list.show(FIRST_LIST, open.place.worktree);
    }
  };
  const chooseRepository = async () => {
    const { kind = FIRST_LIST, places } = list.state();
    if (places.length === 0) {
      await showList(kind);
      return;
    }
    const place = await choosePlace(places);
    if (place !== undefined) {
      list.choose(place);
      await showList(kind, place.worktree);
    }
  };
  const press = async (number: number, isRead: boolean) => {
    const open = pull.state();
    const { place, pulls } = list.state();
    if (isRead && open?.number === number) {
      isToStart = true;
      await startIfKnown();
    } else if (place && pulls.some((one) => one.number === number)) {
      await show(place, number, isRead);
    }
  };
  const hear = async (message: ToHost): Promise<void> => {
    const open = pull.state();
    switch (message.kind) {
      case 'ready':
        telling.forget();
        return tell();
      case 'list': {
        const { state, whose } = message;
        return showList({ state, whose });
      }
      case 'more':
        return list.more();
      case 'repository':
        return chooseRepository();
      case 'preview':
        return press(message.number, false);
      case 'start':
        return press(message.number, true);
      case 'back':
        goTo('list');
        return listAround();
      case 'retry':
        await Promise.all([step === 'list' && list.retry(), pull.retry()]);
        return;
      case 'signIn':
        return deps.signIn();
      case 'website':
        return open && openAddress(pullUrl(open.place.repository, open.number));
      case 'branch':
        return open?.number === message.number && step === 'pull'
          ? switchBranch(open, message.act)
          : undefined;
      case 'link':
        // What the description leads to is of whoever wrote it.
        return webAddress(message.address) === undefined
          ? undefined
          : openAddress(message.address);
      case 'commit':
        return pull.pick(message.id);
      case 'hide': {
        const { isOn, name } = message;
        const filters = open ? deps.filters(open.place.worktree) : [];
        const isOne = filters.some((filter) => filter.name === name);
        return isOne ? pull.setFilter(name, isOn) : undefined;
      }
      case 'viewMode':
        return deps.keepFilesView(message.isList);
      case 'open':
        return open && opener.open(open, message.of, message.path);
      case 'tick': {
        const { head, isViewed, paths } = message;
        // The page marks a file before the answer, so that it is told what holds also when nothing changed.
        telling.forget('unsent');
        // The files of new commits are shown once the filters have judged them, which is later than they are read.
        if (head !== open?.diff?.facts.head) {
          return tell();
        }
        return open && keeping(() => work.tick(open, paths, isViewed));
      }
      case 'draft': {
        const heard = open && form.hear(open, message);
        if (heard !== undefined) {
          telling.heard(heard);
        }
        return;
      }
      case 'send':
        // What the user has not seen is not sent: another form is on its way to the page.
        return open && step === 'pull' && form.isShown(open, message.turn)
          ? send(open)
          : undefined;
    }
  };
  let isSeen = false;
  const onSight = () => {
    if (!isSeen) {
      void deps.unsent.removeAllOld(nothingWaits).catch(() => undefined);
    }
    isSeen = true;
    const isUntouched =
      list.state().kind === undefined && pull.state() === undefined;
    if (isUntouched) {
      void showList(FIRST_LIST);
    }
  };
  const onAway = () => void keeping(work.flush);
  const view = createReviewView(
    deps,
    (said) => void hear(said),
    onSight,
    onAway,
  );
  const entries = createEntries(deps, list, async (place, number) => {
    const opening = show(place, number, true);
    await Promise.all([view.focus(), opening]);
    const { opened, problems } = pull.state() ?? {};
    // One whose files are shown from before needs no list.
    if (opened === undefined && problems?.opening !== undefined) {
      await listAround();
    }
  });
  return {
    ...entries,
    hear,
    refresh: async () => {
      if (step !== 'pull') {
        await list.show(list.state().kind ?? FIRST_LIST);
        return list.state().problem === undefined;
      }
      const before = pull.state();
      await pull.renew();
      const now = pull.state();
      return (
        before !== undefined &&
        now !== undefined &&
        pullName(now) === pullName(before) &&
        Object.values(now.problems).every((one) => one === undefined)
      );
    },
    openAll: async (beforeOpening) => {
      const open = pull.state();
      return (
        open !== undefined &&
        openAllChanges(open, opener.lastOpened(open), async (title, files) => {
          commenting.followSeveral(title, pullName(open));
          await beforeOpening?.(files);
        })
      );
    },
    openOtherFiles: (way, asked, beforeOpening) =>
      openOtherFiles(deps, way, asked, beforeOpening),
    compareWithoutComments: opener.compareWithoutComments,
    compareWithComments: opener.compareWithComments,
    openComparedFile: opener.openComparedFile,
    addComment: commenting.add,
    deleteComment: (comment) => keeping(() => commenting.remove(comment)),
    filtersChanged: async () => {
      tell();
      await pull.filter();
    },
    filesViewChanged: tell,
    shown: telling.last,
    flush: work.flush,
    dispose: () => {
      list.dispose();
      branch.dispose();
      pull.close();
      opener.dispose();
      commenting.dispose();
      view.dispose();
    },
  };
}
