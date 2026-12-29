import { ROW_HEIGHT } from '../../constants/sizes';
import { dropTarget } from '../model/dropTarget';
import type { Place } from '../operations/planRows';
import { dropText } from '../words/dropText';
import { DRAG_PX, element, icon } from '#vscode/tools/page-kit/elements';

/** What dragging needs from the graph. */
export interface DragNeeds {
  /** The rows whose commits can be joined or moved, from the top. */
  readonly own: () => readonly number[];
  /** The rows that go along when this one is dragged. */
  readonly movingWith: (row: number) => readonly number[];
  readonly titleOf: (row: number) => string;
  readonly topOf: (row: number) => number;
  readonly rowAt: (top: number) => number;
  readonly rowOf: (target: EventTarget | null) => number | undefined;
  /** Whether anything would be different afterwards. */
  readonly changes: (moving: readonly number[], place: Place) => boolean;
  /** Gets also what undoes the press, for when the user does not agree to the drop. */
  readonly onDrop: (
    moving: readonly number[],
    place: Place,
    pickAgain: () => void,
  ) => void;
  /** Called with each press that may become a drag, before it picks its row; gives what undoes that. */
  readonly remember: (row: number) => () => void;
  /** Changes when the rows are others, so that the pointer is over another commit than the user saw. */
  readonly version: () => unknown;
  /** Called when a drag is let go of because of that. */
  readonly onLost: () => void;
}

/** What the page asks of dragging. */
export interface Dragging {
  /** Whether the release that comes, or came just now, is that of a drag, however that ended, and so no press. */
  readonly hasDragged: () => boolean;
  /** Ends a drag that goes on, without a drop. */
  readonly cancel: () => void;
}

/**
 * Lets commits be dragged: onto another one to join them, between two to move them. A frame around
 * the row or a line between two rows shows which it will be, and a text beside the pointer names
 * the commits. A place that changes nothing takes no drop.
 *
 * @param page - What the text beside the pointer is put into.
 * @param scroller - What scrolls.
 * @param space - What holds the rows.
 */
export function dragCommits(
  page: HTMLElement,
  scroller: HTMLElement,
  space: HTMLElement,
  needs: DragNeeds,
): Dragging {
  const mark = element('div', {});
  const hint = element('div', { class: 'hint' });
  let isReleaseOfDrag = false;
  let cancel: () => void = () => undefined;
  const begin = (from: number, pointer: PointerEvent) => {
    let place: Place | undefined;
    let isDragging = false;
    const pickAgain = needs.remember(from);
    const moving = needs.movingWith(from);
    const version = needs.version();
    const follow = ({ clientX, clientY }: PointerEvent) => {
      if (version !== needs.version()) {
        lose();
        return;
      }
      const distance = Math.hypot(
        clientX - pointer.clientX,
        clientY - pointer.clientY,
      );
      if (!isDragging && distance < DRAG_PX) {
        return;
      }
      if (!isDragging) {
        isDragging = true;
        isReleaseOfDrag = true;
        scroller.classList.add('dragging');
        space.append(mark);
        page.append(hint);
      }
      const top =
        clientY - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const row = needs.rowAt(top);
      const within = (top - needs.topOf(row)) / ROW_HEIGHT;
      const target = dropTarget(needs.own(), row, within);
      const canDrop =
        target !== undefined && needs.changes(moving, target.place);
      place = canDrop ? target.place : undefined;
      const isOnto = target?.place.how === 'onto';
      mark.className = canDrop ? `drop ${isOnto ? 'onto' : 'between'}` : '';
      mark.style.top = `${target === undefined ? 0 : needs.topOf(target.edge)}px`;
      const told = dropText(target, canDrop, moving.length, needs.titleOf);
      const parts = told.parts.map((one) =>
        typeof one === 'string' ? one : element('b', {}, one.name),
      );
      hint.replaceChildren(
        icon(told.icon),
        ...(canDrop ? [element('span', {}, ...parts)] : parts),
      );
      const { height, width } = hint.getBoundingClientRect();
      hint.style.left = `${Math.min(clientX + 14, innerWidth - width - 8)}px`;
      hint.style.top = `${Math.min(clientY + 14, innerHeight - height - 8)}px`;
    };
    const end = () => {
      window.removeEventListener('pointermove', follow);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', giveUp);
      window.removeEventListener('keydown', leave, true);
      scroller.classList.remove('dragging');
      mark.remove();
      hint.remove();
    };
    /** Ends a drag that moved nothing, after which all is as it was before. */
    const giveUp = () => {
      end();
      if (isDragging) {
        pickAgain();
      }
    };
    const lose = () => {
      const wasDragging = isDragging;
      end();
      if (wasDragging) {
        pickAgain();
        needs.onLost();
      }
    };
    const drop = () => {
      if (version !== needs.version()) {
        lose();
        return;
      }
      if (place === undefined) {
        giveUp();
      } else {
        end();
        needs.onDrop(moving, place, pickAgain);
      }
    };
    const leave = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isDragging) {
        event.stopPropagation();
        giveUp();
      }
    };
    cancel = end;
    window.addEventListener('pointermove', follow);
    window.addEventListener('pointerup', drop);
    // A finger that scrolls: the browser takes the pointer, and no `pointerup` follows.
    window.addEventListener('pointercancel', giveUp);
    window.addEventListener('keydown', leave, true);
  };
  space.addEventListener('pointerdown', (event) => {
    const row = needs.rowOf(event.target);
    // With one of these a press picks more commits.
    const isPicking = event.shiftKey || event.metaKey || event.ctrlKey;
    const isDrag = event.button === 0 && !isPicking;
    if (isDrag && row !== undefined && needs.own().includes(row)) {
      begin(row, event);
    }
  });
  // A drag can end before its release, by a key or because the graph changed. The click comes right after it.
  const forgetDrag = () => setTimeout(() => (isReleaseOfDrag = false));
  window.addEventListener('pointerup', forgetDrag);
  window.addEventListener('pointercancel', forgetDrag);
  return { hasDragged: () => isReleaseOfDrag, cancel: () => cancel() };
}
