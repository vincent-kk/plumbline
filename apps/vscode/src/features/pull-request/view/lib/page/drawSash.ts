import { element } from '#vscode/tools/page-kit/elements';

/** How far one press of an arrow moves the edge. */
const KEY_STEP = 22;

/** What an edge between two parts of the page sizes, and between which heights. */
export interface SashNeeds {
  readonly label: string;
  /** Whether it sizes the part above it or the one below. */
  readonly sizes: 'above' | 'below';
  readonly least: number;
  /** Gives how high the part can be made now, in pixels. */
  readonly most: (part: Element) => number;
  /** Hears the height that the user chose, or nothing when the first one is wanted again. */
  readonly keep: (height?: number) => void;
}

/** Draws an edge that sets the height of the part beside it: by dragging, by the arrows, and back by two presses or Enter. */
export function drawSash({
  keep,
  label,
  least,
  most,
  sizes,
}: SashNeeds): HTMLElement {
  const sash = element('div', { class: 'sash', role: 'separator', label });
  sash.tabIndex = 0;
  sash.dataset.key = label;
  sash.setAttribute('aria-orientation', 'horizontal');
  const way = sizes === 'above' ? 1 : -1;
  const part = () =>
    (sizes === 'above'
      ? sash.previousElementSibling
      : sash.nextElementSibling) ?? sash;
  const height = () => part().getBoundingClientRect().height;
  const size = (wanted: number) =>
    keep(Math.round(Math.max(least, Math.min(most(part()), wanted))));
  sash.addEventListener('pointerdown', ({ clientY: from, pointerId }) => {
    sash.setPointerCapture(pointerId);
    sash.classList.add('held');
    const before = height();
    const move = ({ clientY }: PointerEvent) =>
      size(before + way * (clientY - from));
    const end = () => {
      sash.classList.remove('held');
      sash.removeEventListener('pointermove', move);
    };
    sash.addEventListener('pointermove', move);
    sash.addEventListener('lostpointercapture', end, { once: true });
  });
  sash.addEventListener('dblclick', () => keep());
  sash.addEventListener('keydown', (event) => {
    const by = { ArrowUp: -KEY_STEP, ArrowDown: KEY_STEP }[event.key];
    if (by !== undefined) {
      event.preventDefault();
      size(height() + way * by);
    } else if (event.key === 'Enter') {
      keep();
    }
  });
  return sash;
}
