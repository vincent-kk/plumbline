import type { RowPick } from '../model/createPicks';

/** Shows on a row that is drawn how it stands to what is picked. */
export function showPick(
  made: HTMLElement,
  { isApart, isPicked, isReached }: RowPick,
): void {
  made.setAttribute('aria-selected', String(isPicked));
  made.classList.toggle('reached', isReached);
  made.classList.toggle('apart', isApart);
  if (isApart) {
    made.setAttribute('aria-disabled', 'true');
  } else {
    made.removeAttribute('aria-disabled');
  }
}
