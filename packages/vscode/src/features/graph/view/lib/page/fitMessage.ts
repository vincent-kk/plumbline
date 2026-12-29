import { setText } from '#vscode/tools/page-kit/elements';

/**
 * Shows as many lines of a message as leave all that stands below it in sight, by what is really drawn, since the size
 * of the letters, the number of pull requests and the width differ. One line is always left, and only when that is too
 * much does the place scroll. The button for the whole message is there while something is cut.
 * @param place - What scrolls and holds the piece of `Commit Details`; nothing is done while it is not on the page.
 * @param isOpen - The user wants the whole message.
 * @param most - The height that a cut message leaves to the rest, in pixels; more only for its one line.
 */
export function fitMessage(
  place: HTMLElement,
  isOpen: boolean,
  most: number,
): void {
  const piece = place.querySelector<HTMLElement>('main');
  const body = place.querySelector<HTMLElement>('.body');
  const more = place.querySelector<HTMLElement>('.more');
  if (!place.isConnected || !piece || !body || !more) {
    return;
  }
  let hasButton = false;
  /** Hidden, the button would lose the focus; out of the flow it takes no room and keeps it. */
  const setButton = (isThere: boolean) => {
    hasButton = isThere;
    more.style.position = isThere ? '' : 'absolute';
  };
  const isFitting = () => place.scrollHeight <= place.clientHeight;
  const fold = (lines: string) => {
    body.classList.add('folded');
    body.style.setProperty('--lines', lines);
  };
  setText(more, (isOpen ? more.dataset.less : more.dataset.all) ?? '');
  more.setAttribute('aria-expanded', String(isOpen));
  // A scroll bar would make the lines shorter while they are measured.
  place.style.overflowY = 'hidden';
  body.classList.remove('folded');
  more.hidden = false;
  setButton(false);
  if (!isFitting() && isOpen) {
    setButton(true);
  } else if (!isFitting()) {
    // A folded message has no room between its paragraphs, which can be enough.
    fold('none');
    if (!isFitting()) {
      fold('1');
      setButton(true);
      const room = most - piece.offsetHeight;
      const height = parseFloat(getComputedStyle(body).lineHeight);
      let lines = 1 + Math.max(0, Math.floor(room / height));
      fold(String(lines));
      // A line with other letters in it can be higher than the rest.
      while (lines > 1 && !isFitting()) {
        lines -= 1;
        fold(String(lines));
      }
    }
  }
  place.style.overflowY = '';
  more.style.position = '';
  more.hidden = !hasButton;
}
