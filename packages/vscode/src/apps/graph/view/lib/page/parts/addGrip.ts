import { element } from '#vscode/tools/page-kit/elements';

/** How far one press of an arrow moves the edge. */
const KEY_STEP = 14;

/** What the edge of a column asks, and what it tells. */
export interface GripNeeds {
  /** What a screen reader and the pointer are told of it. */
  readonly label: string;
  /** Which edge of the column it is; one at the start makes the column wider when it moves to the left. */
  readonly side: 'start' | 'end';
  /** Gives how narrow and how wide the column may be made now, in pixels. */
  readonly limits: () => { readonly least: number; readonly most: number };
  /** Hears each width while the edge moves. */
  readonly onWidth: (width: number) => void;
  /** Hears that the edge was let go somewhere else than it stood. */
  readonly onEnd: () => void;
  /** Hears that the first width is wanted again. */
  readonly onReset: () => void;
}

/**
 * Puts an edge into the name of a column that sets its width: by dragging, by the arrows, and back to the first one
 * by two presses or Enter.
 * @param cell - The name above the column, which is as wide as the column.
 */
export function addGrip(
  cell: HTMLElement,
  { label, limits, onEnd, onReset, onWidth, side }: GripNeeds,
): void {
  const grip = element('div', {
    ...{ class: `grip ${side}`, title: label, role: 'separator', label },
  });
  grip.tabIndex = 0;
  grip.setAttribute('aria-orientation', 'vertical');
  const toRight = side === 'end' ? 1 : -1;
  const width = () => Math.round(cell.getBoundingClientRect().width);
  /** Gives whether the column got another width. */
  const size = (wanted: number, { least, most } = limits()) => {
    const next = Math.round(Math.max(least, Math.min(most, wanted)));
    const isOther = next !== width();
    if (isOther) {
      onWidth(next);
    }
    return isOther;
  };
  grip.addEventListener(
    'pointerdown',
    ({ button, clientX: from, pointerId }) => {
      if (button !== 0) {
        return;
      }
      grip.setPointerCapture(pointerId);
      grip.classList.add('held');
      const [before, room] = [width(), limits()];
      let isMoved = false;
      const move = ({ clientX }: PointerEvent) => {
        isMoved = size(before + toRight * (clientX - from), room) || isMoved;
      };
      const end = () => {
        grip.classList.remove('held');
        grip.removeEventListener('pointermove', move);
        if (isMoved) {
          onEnd();
        }
      };
      grip.addEventListener('pointermove', move);
      // A press that the system takes away ends as well.
      grip.addEventListener('lostpointercapture', end, { once: true });
    },
  );
  grip.addEventListener('dblclick', onReset);
  grip.addEventListener('keydown', ({ key }) => {
    const by = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[key];
    if (key === 'Enter') {
      onReset();
    } else if (by !== undefined && size(width() + toRight * by)) {
      onEnd();
    }
  });
  new ResizeObserver(() =>
    grip.setAttribute('aria-valuenow', String(width())),
  ).observe(cell);
  cell.append(grip);
}
